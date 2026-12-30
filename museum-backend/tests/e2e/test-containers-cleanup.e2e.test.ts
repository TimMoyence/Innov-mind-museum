import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import jestConfig from '../../jest.config';

import { startPostgresTestContainer } from 'tests/helpers/e2e/postgres-testcontainer';
import { startRedisTestContainer } from 'tests/helpers/e2e/redis-testcontainer';

const shouldRunE2E = process.env.RUN_E2E === 'true';
const describeE2E = shouldRunE2E ? describe : describe.skip;

const run = promisify(execFile);
const TEARDOWN = String(jestConfig.globalTeardown).replace('<rootDir>', join(__dirname, '../..'));
const DOCKER_WITHOUT_VOLUMES = join(__dirname, '../helpers/e2e/bin');

const docker = async (...args: string[]): Promise<string> =>
  (await run('docker', args)).stdout.trim();

const isRunning = async (name: string): Promise<boolean> =>
  (await docker('ps', '-q', '--filter', `name=${name}`)) !== '';

describeE2E('test containers cleanup e2e', () => {
  const { PATH } = process.env;
  const abandoned = `museum-ia-e2e-abandoned-${randomUUID().slice(0, 8)}`;
  let volumeCalls: string;
  let started: { containerName: string; stop: () => Promise<void> }[] = [];

  beforeAll(async () => {
    volumeCalls = await mkdtemp(join(tmpdir(), 'volume-calls-'));
    process.env.VOLUME_CALLS_DIR = volumeCalls;
    process.env.PATH = `${DOCKER_WITHOUT_VOLUMES}:${PATH ?? ''}`;
  });

  afterAll(async () => {
    await Promise.all(started.map(({ stop }) => stop()));
    await docker('rm', '-f', abandoned).catch(() => undefined);
    await rm(volumeCalls, { recursive: true, force: true });
    delete process.env.VOLUME_CALLS_DIR;
    process.env.PATH = PATH;
  });

  const finishJestIn = (code: string) =>
    run(process.execPath, ['-r', 'ts-node/register/transpile-only', '-e', code], {
      env: process.env,
    });

  it('CHARGE-SESSION-4 · la fin d’un Jest laisse les conteneurs des autres et les volumes', async () => {
    started = await Promise.all([startPostgresTestContainer(), startRedisTestContainer()]);
    const { stdout: finishedProcess } = await finishJestIn('console.log(process.pid)');
    await docker(
      'run',
      '-d',
      '--rm',
      '--name',
      abandoned,
      '--label',
      `museum-ia-owner=${finishedProcess.trim()}`,
      'redis:7-alpine',
    );

    await finishJestIn(
      `const teardown = require(${JSON.stringify(TEARDOWN)}); (teardown.default ?? teardown)()`,
    );
    for (const { containerName } of started) {
      expect({ containerName, running: await isRunning(containerName) }).toEqual({
        containerName,
        running: true,
      });
    }
    expect(await isRunning(abandoned)).toBe(false);
    expect((await run('ls', [volumeCalls])).stdout).toBe('');

    const { default: finishThisJest } = (await import(TEARDOWN)) as {
      default: () => Promise<void>;
    };
    await finishThisJest();
    for (const { containerName } of started) {
      expect(await isRunning(containerName)).toBe(false);
    }
  });
});
