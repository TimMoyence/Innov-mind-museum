import { registerScheduledJob, type ScheduledJobHandle } from '@shared/queue/scheduled-jobs';

import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type { ConnectionOptions } from 'bullmq';

export const registerWebPageRetentionCron = (
  pages: WebPageRepoPort,
  cfg: { connection: ConnectionOptions; cronPattern: string },
): ScheduledJobHandle =>
  registerScheduledJob({
    name: 'retention-prune-web-pages',
    cronPattern: cfg.cronPattern,
    connection: cfg.connection,
    handler: async () => ({ rowsAffected: await pages.prune(new Date()) }),
  });
