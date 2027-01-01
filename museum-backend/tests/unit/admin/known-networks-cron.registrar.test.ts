import { refreshGithubNetworks } from '@modules/admin/jobs/github-networks.job';
import { startKnownNetworksCron } from '@modules/admin/jobs/known-networks-cron.registrar';
import { registerScheduledJob } from '@shared/queue/scheduled-jobs';

import type { DataSource } from 'typeorm';

const start = jest.fn(async () => await Promise.resolve(true));
const purgeUnused = jest.fn(async () => await Promise.resolve(3));
const hasGithub = jest.fn(async () => await Promise.resolve(false));

jest.mock('@shared/queue/scheduled-jobs', () => ({
  registerScheduledJob: jest.fn(() => ({ start, close: jest.fn() })),
}));
jest.mock('@modules/admin/jobs/github-networks.job', () => ({ refreshGithubNetworks: jest.fn() }));
jest.mock('@modules/admin/adapters/secondary/pg/known-network.repository.pg', () => ({
  KnownNetworkRepositoryPg: jest.fn(() => ({
    purgeUnused: () => purgeUnused(),
    hasGithub: () => hasGithub(),
  })),
}));

const dataSource = {} as DataSource;
const boot = async () =>
  await startKnownNetworksCron(dataSource, {
    connection: { host: 'localhost' },
    cronPattern: '0 3 * * *',
  });
const settle = async () => {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
};

describe('la tâche quotidienne des réseaux connus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(refreshGithubNetworks).mockResolvedValue({ rowsAffected: 7475 });
  });

  it('purge les réseaux inutilisés puis rafraîchit la liste GitHub', async () => {
    hasGithub.mockResolvedValueOnce(true);
    await boot();

    const [job] = jest.mocked(registerScheduledJob).mock.calls[0];
    expect(job).toMatchObject({ name: 'known-networks', cronPattern: '0 3 * * *' });
    await expect(job.handler()).resolves.toEqual({ rowsAffected: 7475, details: { purged: 3 } });
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('une panne de GitHub la nuit laisse la purge faite et signale l’échec', async () => {
    hasGithub.mockResolvedValueOnce(true);
    await boot();
    jest.mocked(refreshGithubNetworks).mockRejectedValueOnce(new Error('down'));

    const [job] = jest.mocked(registerScheduledJob).mock.calls[0];
    await expect(job.handler()).rejects.toThrow('down');
    expect(purgeUnused).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['vide se remplit', false, 1],
    ['déjà remplie ne se recharge pas', true, 0],
  ])('au démarrage, une liste %s', async (_, filled, refreshes) => {
    hasGithub.mockResolvedValueOnce(filled);
    await boot();
    await settle();

    expect(refreshGithubNetworks).toHaveBeenCalledTimes(refreshes);
  });

  it('une panne de GitHub au démarrage ne bloque pas le serveur', async () => {
    jest.mocked(refreshGithubNetworks).mockRejectedValueOnce(new Error('down'));

    await expect(boot()).resolves.toBeDefined();
    await settle();
  });
});
