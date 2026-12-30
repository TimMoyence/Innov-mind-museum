import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { MAESTRO_DIR } from './maestro-flows.mjs';

const RUNNER = resolve(MAESTRO_DIR, '../scripts/maestro-run-shard.sh');

const FAKE_MAESTRO = `#!/usr/bin/env bash
flow="$(basename "\${!#}")"
resumes=false
for arg in "$@"; do [ "$arg" = "SESSION_OPEN=true" ] && resumes=true; done
echo "$flow $resumes" >> "$FAKE_ROOT/calls"
failures="$FAKE_ROOT/failures/$flow"
if [ -s "$failures" ]; then
  sed '1d' "$failures" > "$failures.next" && mv "$failures.next" "$failures"
  exit 1
fi
exit 0
`;

const FAKE_SEED = `#!/usr/bin/env bash
echo "seed false" >> "$FAKE_ROOT/calls"
`;

export const CONNECTED = `appId: test
---
- runFlow:
    file: helpers/signed-in.yaml
`;
export const CONNECTED_BY_CHAT = `appId: test
---
- runFlow:
    file: helpers/chat-entry.yaml
`;
export const ISOLATED = `appId: test
---
- launchApp:
    clearState: true
`;

const runIn = (root, { shard, failures = {}, attempts }) => {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'failures'), { recursive: true });
  copyFileSync(RUNNER, join(root, 'scripts/maestro-run-shard.sh'));
  writeFileSync(join(root, 'scripts/maestro-seed-accounts.sh'), FAKE_SEED);
  writeFileSync(join(bin, 'maestro'), FAKE_MAESTRO);
  chmodSync(join(bin, 'maestro'), 0o755);
  for (const [flow, count] of Object.entries(failures)) {
    writeFileSync(join(root, 'failures', flow), 'x\n'.repeat(count));
  }

  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_ROOT: root };
  delete env.MAESTRO_FLOW_ATTEMPTS;
  if (attempts) env.MAESTRO_FLOW_ATTEMPTS = String(attempts);

  const result = spawnSync('bash', [join(root, 'scripts/maestro-run-shard.sh'), shard], {
    env,
    encoding: 'utf8',
  });
  const callsFile = join(root, 'calls');
  if (!existsSync(callsFile)) throw new Error(`aucun parcours joué : ${result.stderr}`);
  return readFileSync(callsFile, 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const [flow, resumes] = line.split(' ');
      return { flow, resumes: resumes === 'true' };
    });
};

const inTemporaryRoot = (action) => {
  const root = mkdtempSync(join(tmpdir(), 'maestro-session-'));
  try {
    return action(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

export const runFakeShards = ({ shards, shard, ...options }) =>
  inTemporaryRoot((root) => {
    mkdirSync(join(root, '.maestro'));
    writeFileSync(
      join(root, '.maestro/shards.json'),
      JSON.stringify({
        shards: Object.entries(shards).map(([name, flows]) => ({
          name,
          flows: Object.keys(flows),
        })),
      }),
    );
    for (const [flow, body] of Object.values(shards).flatMap(Object.entries)) {
      writeFileSync(join(root, '.maestro', flow), body);
    }
    return runIn(root, { shard, ...options });
  });

export const runRealShard = (shard) =>
  inTemporaryRoot((root) => {
    cpSync(MAESTRO_DIR, join(root, '.maestro'), {
      recursive: true,
      filter: (source) => basename(source) !== 'logs',
    });
    return runIn(root, { shard });
  });
