import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const OWNER_LABEL = 'museum-ia-owner';

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const listOwnedContainers = async (): Promise<{ id: string; owner: number }[]> => {
  try {
    const { stdout } = await run('docker', [
      'ps',
      '-a',
      '--filter',
      `label=${OWNER_LABEL}`,
      '--format',
      `{{.ID}} {{.Label "${OWNER_LABEL}"}}`,
    ]);
    return stdout
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => line.split(' '))
      .map(([id, owner]) => ({ id, owner: Number(owner) }));
  } catch {
    return [];
  }
};

export default async function globalTeardown(): Promise<void> {
  const containers = await listOwnedContainers();
  const ids = containers
    .filter(({ owner }) => owner === process.pid || !isAlive(owner))
    .map(({ id }) => id);
  if (ids.length > 0) {
    await run('docker', ['rm', '-f', '-v', ...ids]).catch(() => undefined);
  }

  if (process.env.JEST_TEARDOWN_VERBOSE === '1') {
    process.stdout.write(
      `[jest-global-teardown] reaped ${String(ids.length)} leaked test container(s)\n`,
    );
  }
}
