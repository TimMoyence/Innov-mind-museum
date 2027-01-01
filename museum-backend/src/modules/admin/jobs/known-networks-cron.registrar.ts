import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { knownTestAccounts } from '@modules/admin/useCase/audience/knownTestAccounts';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { registerScheduledJob, type ScheduledJobHandle } from '@shared/queue/scheduled-jobs';

import { refreshGithubNetworks } from './github-networks.job';

import type { ConnectionOptions } from 'bullmq';
import type { DataSource } from 'typeorm';

const fillGithubNetworks = async (
  dataSource: DataSource,
  networks: KnownNetworkRepositoryPg,
): Promise<void> => {
  try {
    if (!(await networks.hasGithub())) await refreshGithubNetworks(dataSource);
  } catch (error) {
    logger.warn('github_networks_boot_skipped', { error: errorMessage(error) });
  }
};

export async function startKnownNetworksCron(
  dataSource: DataSource,
  cfg: { connection: ConnectionOptions; cronPattern: string },
): Promise<ScheduledJobHandle> {
  const networks = new KnownNetworkRepositoryPg(dataSource);
  const handle = registerScheduledJob({
    name: 'known-networks',
    cronPattern: cfg.cronPattern,
    connection: cfg.connection,
    handler: async () => {
      const purged = await networks.purgeUnused(knownTestAccounts);
      const { rowsAffected } = await refreshGithubNetworks(dataSource);
      return { rowsAffected, details: { purged } };
    },
  });
  await handle.start();
  void fillGithubNetworks(dataSource, networks);
  return handle;
}
