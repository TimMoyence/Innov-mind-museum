import { setTimeout as sleep } from 'node:timers/promises';

import { logger } from '@shared/logger/logger';

import type { DataSource } from 'typeorm';

const CHUNK_THROTTLE_MS = 50;

interface ChunkedDelete {
  table: 'art_keywords' | 'reviews' | 'support_tickets';
  where: string;
  params: unknown[];
  batchLimit: number;
  logEvent: string;
}

export const daysAgo = (days: number): Date => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export async function deleteInChunks(
  dataSource: DataSource,
  { table, where, params, batchLimit, logEvent }: ChunkedDelete,
): Promise<number> {
  const sql = `DELETE FROM "${table}"
       WHERE id IN (
         SELECT id FROM "${table}"
         WHERE ${where}
         ORDER BY "updatedAt" ASC
         LIMIT $${String(params.length + 1)}
       )
       RETURNING id`;
  let total = 0;
  for (;;) {
    const result = await dataSource.query<[unknown[], number] | undefined>(sql, [
      ...params,
      batchLimit,
    ]);
    const deleted = Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
    if (deleted <= 0) return total;
    total += deleted;
    logger.info(logEvent, { deleted, totalSoFar: total });
    await sleep(CHUNK_THROTTLE_MS);
  }
}
