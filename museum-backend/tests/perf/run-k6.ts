import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { startLoadServer } from 'tests/perf/load-server';

const K6 = process.env.K6_BIN ?? 'k6';
const VIRTUAL_USERS = new Map([
  ['auth-flow', 10],
  ['chat-flow', 5],
  ['concurrent-users', 50],
  ['stress-200vu', 200],
]);

export async function runLoadTest(script: string): Promise<number> {
  const { harness, sessions } = await startLoadServer(VIRTUAL_USERS.get(script) ?? 0);
  try {
    const k6 = spawn(K6, ['run', join(__dirname, 'k6', `${script}.k6.js`)], {
      stdio: 'inherit',
      env: {
        ...process.env,
        BASE_URL: harness.baseUrl,
        ...Object.fromEntries(
          sessions.map((session, index) => [
            `SESSION_${String(index + 1)}`,
            JSON.stringify(session),
          ]),
        ),
      },
    });
    const [code] = (await once(k6, 'exit')) as [number | null];
    return code ?? 1;
  } finally {
    await harness.stop();
  }
}

if (require.main === module) {
  process.on('SIGINT', () => undefined);
  runLoadTest(process.argv[2] ?? '')
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
