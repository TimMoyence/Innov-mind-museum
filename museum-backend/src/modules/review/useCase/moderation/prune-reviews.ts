import { daysAgo, deleteInChunks } from '@shared/db/delete-in-chunks';

import type { DataSource } from 'typeorm';

export interface PruneReviewsResult {
  rowsAffected: number;
  details: Record<string, unknown>;
}

export interface PruneReviewsConfig {
  rejectedDays: number;
  pendingDays: number;
  batchLimit: number;
}

const pruneStatus = (
  dataSource: DataSource,
  status: 'rejected' | 'pending',
  cutoffDate: string,
  batchLimit: number,
): Promise<number> =>
  deleteInChunks(dataSource, {
    table: 'reviews',
    where: `"status" = '${status}' AND "updatedAt" < $1`,
    params: [cutoffDate],
    batchLimit,
    logEvent: `prune_reviews_${status}_chunk`,
  });

export async function pruneReviews(
  dataSource: DataSource,
  cfg: PruneReviewsConfig,
): Promise<PruneReviewsResult> {
  const rejectedCutoffDate = daysAgo(cfg.rejectedDays).toISOString();
  const pendingCutoffDate = daysAgo(cfg.pendingDays).toISOString();
  const rejected = await pruneStatus(dataSource, 'rejected', rejectedCutoffDate, cfg.batchLimit);
  const pending = await pruneStatus(dataSource, 'pending', pendingCutoffDate, cfg.batchLimit);

  return {
    rowsAffected: rejected + pending,
    details: { rejected, pending, rejectedCutoffDate, pendingCutoffDate },
  };
}
