import { daysAgo, deleteInChunks } from '@shared/db/delete-in-chunks';

import type { DataSource } from 'typeorm';

export interface PruneResult {
  rowsAffected: number;
  details: Record<string, unknown>;
}

export interface PruneSupportTicketsConfig {
  daysClosed: number;
  batchLimit: number;
}

export async function pruneSupportTickets(
  dataSource: DataSource,
  cfg: PruneSupportTicketsConfig,
): Promise<PruneResult> {
  const cutoffDate = daysAgo(cfg.daysClosed).toISOString();
  const rowsAffected = await deleteInChunks(dataSource, {
    table: 'support_tickets',
    where: `"status" IN ('closed', 'resolved') AND "updatedAt" < $1`,
    params: [cutoffDate],
    batchLimit: cfg.batchLimit,
    logEvent: 'prune_support_tickets_chunk',
  });

  return { rowsAffected, details: { cutoffDate, daysClosed: cfg.daysClosed } };
}
