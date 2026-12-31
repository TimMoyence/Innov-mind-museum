import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';

import { s3ConfigFromEnv } from '../adapters/secondary/storage/s3-config';
import { registerDailyPurgeCron, type DailyPurgeCronHandle } from './daily-purge-cron';
import { runS3OrphanPurge } from './s3-orphan-purge.job';

import type { S3ImageStorageConfig } from '../adapters/secondary/storage/s3-operations';
import type { S3OrphanPurgeResult } from './s3-orphan-purge.job';
import type { ConnectionOptions } from 'bullmq';
import type { DataSource } from 'typeorm';

export const S3_ORPHAN_PURGE_QUEUE_NAME = 's3-orphan-purge-scheduler';

export const S3_ORPHAN_PURGE_SCHEDULER_ID = 's3-orphan-purge-daily';

export const DEFAULT_S3_ORPHAN_PURGE_CRON = '30 4 * * *';

export type S3OrphanPurgeRunner = (
  dataSource: DataSource,
  opts: { s3Config: S3ImageStorageConfig; retentionDays: number },
) => Promise<S3OrphanPurgeResult>;

export interface S3OrphanPurgeCronConfig {
  connection: ConnectionOptions;
  retentionDays?: number;
  cron?: string;
  s3Config?: S3ImageStorageConfig;
  runner?: S3OrphanPurgeRunner;
}

export type S3OrphanPurgeCronHandle = DailyPurgeCronHandle;

function createS3OrphanPurgeTick(
  dataSource: DataSource,
  config: S3OrphanPurgeCronConfig,
): () => Promise<unknown> {
  const runner = config.runner ?? runS3OrphanPurge;
  const s3Config = config.s3Config ?? (env.storage.driver === 's3' ? s3ConfigFromEnv() : null);
  const retentionDays = config.retentionDays ?? env.s3OrphanPurgeRetentionDays;

  return async () => {
    if (!s3Config) {
      logger.warn('s3_orphan_purge_s3_misconfigured', {
        message: 'S3 storage off or incomplete, orphan sweep skipped',
      });
      return;
    }
    await runner(dataSource, { s3Config, retentionDays });
  };
}

export function registerS3OrphanPurgeCron(
  dataSource: DataSource,
  config: S3OrphanPurgeCronConfig,
): Promise<S3OrphanPurgeCronHandle> {
  return registerDailyPurgeCron({
    queueName: S3_ORPHAN_PURGE_QUEUE_NAME,
    schedulerId: S3_ORPHAN_PURGE_SCHEDULER_ID,
    cron: config.cron ?? DEFAULT_S3_ORPHAN_PURGE_CRON,
    connection: config.connection,
    createTick: () => createS3OrphanPurgeTick(dataSource, config),
  });
}
