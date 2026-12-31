import {
  eraseExpiredGuests,
  type GuestRetentionDeps,
} from '@modules/auth/jobs/guest-retention.job';
import { registerScheduledJob, type ScheduledJobHandle } from '@shared/queue/scheduled-jobs';

import type { ConnectionOptions } from 'bullmq';
import type { DataSource } from 'typeorm';

export function registerGuestRetentionCron(
  dataSource: DataSource,
  cfg: GuestRetentionDeps & { connection: ConnectionOptions; cronPattern: string },
): ScheduledJobHandle {
  return registerScheduledJob({
    name: 'retention-erase-guests',
    cronPattern: cfg.cronPattern,
    connection: cfg.connection,
    handler: async () => await eraseExpiredGuests(dataSource, cfg),
  });
}
