import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../../../scripts/nightly-status.mjs');
const RUN_ID = 4242;

const FAKE_GH = `#!${process.execPath}
const [, command] = process.argv.slice(2);
if (process.env.GH_DOWN) process.exit(1);
process.stdout.write(command === 'list' ? process.env.GH_RUNS : process.env.GH_JOBS);
`;

interface Night {
  jobs: Record<string, string>;
  workflow?: '--mobile' | '--web';
  running?: boolean;
  down?: boolean;
}

let bin: string;

beforeAll(() => {
  bin = mkdtempSync(join(tmpdir(), 'nightly-status-'));
  writeFileSync(join(bin, 'gh'), FAKE_GH);
  chmodSync(join(bin, 'gh'), 0o755);
});

afterAll(() => {
  rmSync(bin, { recursive: true, force: true });
});

const nightStatus = ({ jobs, workflow = '--mobile', running = false, down = false }: Night) => {
  const conclusion = Object.values(jobs).includes('failure') ? 'failure' : 'success';
  const run = {
    databaseId: RUN_ID,
    event: 'schedule',
    headBranch: 'main',
    status: running ? 'in_progress' : 'completed',
    conclusion: running ? '' : conclusion,
    createdAt: '2026-12-29T10:59:41Z',
    url: `https://github.com/x/y/actions/runs/${String(RUN_ID)}`,
  };
  const played = spawnSync(process.execPath, [SCRIPT, workflow], {
    encoding: 'utf8',
    env: {
      PATH: [bin, process.env.PATH].join(delimiter),
      GH_RUNS: JSON.stringify([run]),
      GH_JOBS: JSON.stringify({
        jobs: Object.entries(jobs).map(([name, conclusion]) => ({ name, conclusion })),
      }),
      ...(down ? { GH_DOWN: '1' } : {}),
    },
  });
  return { output: played.stdout, exit: played.status };
};

describe('NUIT-AUDIT-2', () => {
  it('NUIT-AUDIT-2 · un audit rouge ne passe pas pour un échec Maestro', () => {
    const { output, exit } = nightStatus({
      jobs: { quality: 'success', 'maestro-summary': 'success', 'dependency-audit': 'failure' },
    });

    expect(output).toContain('dependency-audit');
    expect(output).not.toContain('Full Maestro is RED');
    expect(exit).toBe(1);
  });

  it('NUIT-AUDIT-2 · un audit web rouge ne passe pas pour un échec Playwright', () => {
    const { output, exit } = nightStatus({
      workflow: '--web',
      jobs: { 'playwright-nightly': 'success', 'dependency-audit': 'failure' },
    });

    expect(output).toContain('dependency-audit');
    expect(output).not.toContain('Full Web Playwright is RED');
    expect(exit).toBe(1);
  });

  it.each<{ named: string[]; scans: Night['jobs'] }>([
    { named: ['image'], scans: { image: 'failure' } },
    {
      named: ['dependency-audit', 'image'],
      scans: { 'dependency-audit': 'failure', image: 'failure' },
    },
  ])(
    'NUIT-AUDIT-2 · une image web vulnérable ne passe pas pour un échec Playwright : $named',
    ({ named, scans }) => {
      const { output, exit } = nightStatus({
        workflow: '--web',
        jobs: { quality: 'success', 'playwright-nightly': 'success', ...scans },
      });

      for (const job of named) expect(output).toContain(job);
      expect(output).not.toContain('Full Web Playwright is RED');
      expect(exit).toBe(1);
    },
  );

  it('NUIT-AUDIT-2 · une image vulnérable ne cache pas un échec Playwright', () => {
    const { output, exit } = nightStatus({
      workflow: '--web',
      jobs: { 'playwright-nightly': 'failure', image: 'failure' },
    });

    expect(output).toContain('Full Web Playwright is RED');
    expect(exit).toBe(1);
  });

  it.each([
    ['maestro-shard (chat)', { 'maestro-shard (chat)': 'failure' }],
    ['maestro-ios-nightly', { 'maestro-ios-nightly': 'failure', 'maestro-summary': 'success' }],
    ['quality, tests sautés', { quality: 'failure', 'maestro-shard': 'skipped' }],
    [
      'audit et test ensemble',
      { 'dependency-audit': 'failure', 'maestro-shard (auth)': 'failure' },
    ],
  ])('NUIT-AUDIT-2 · %s en échec reste un échec Maestro', (_label, jobs) => {
    const { output, exit } = nightStatus({ jobs });

    expect(output).toContain('Full Maestro is RED');
    expect(exit).toBe(1);
  });

  it('NUIT-AUDIT-2 · une nuit verte, en cours ou illisible ne rougit pas', () => {
    expect(nightStatus({ jobs: { quality: 'success', 'build-x': 'skipped' } }).exit).toBe(0);
    expect(nightStatus({ jobs: {}, running: true }).exit).toBe(0);
    expect(nightStatus({ jobs: {}, down: true }).exit).toBe(0);
  });
});
