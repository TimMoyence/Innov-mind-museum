import { daysAgo, deleteInChunks } from '@shared/db/delete-in-chunks';

import type { DataSource } from 'typeorm';

export interface PruneArtKeywordsResult {
  rowsAffected: number;
  details: Record<string, unknown>;
}

export interface PruneStaleArtKeywordsConfig {
  days: number;
  hitThreshold: number;
  batchLimit: number;
}

export async function pruneStaleArtKeywords(
  dataSource: DataSource,
  cfg: PruneStaleArtKeywordsConfig,
): Promise<PruneArtKeywordsResult> {
  const cutoffDate = daysAgo(cfg.days).toISOString();
  const rowsAffected = await deleteInChunks(dataSource, {
    table: 'art_keywords',
    where: '"hitCount" <= $1 AND "updatedAt" < $2',
    params: [cfg.hitThreshold, cutoffDate],
    batchLimit: cfg.batchLimit,
    logEvent: 'prune_art_keywords_chunk',
  });

  return {
    rowsAffected,
    details: { cutoffDate, days: cfg.days, hitThreshold: cfg.hitThreshold },
  };
}
