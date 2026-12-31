import { registerScheduledJob, type ScheduledJobHandle } from '@shared/queue/scheduled-jobs';

import { runAuditIpAnonymizer } from './audit-ip-anonymizer.job';

import type { ConnectionOptions } from 'bullmq';
import type { DataSource } from 'typeorm';

export const registerAuditCron = (
  dataSource: DataSource,
  connection: ConnectionOptions,
): ScheduledJobHandle =>
  registerScheduledJob({
    name: 'audit-cron',
    schedulerId: 'audit-ip-anonymize',
    cronPattern: '0 3 * * *',
    connection,
    handler: async () => ({ rowsAffected: (await runAuditIpAnonymizer(dataSource)).anonymized }),
  });
