import { validate as isUuid } from 'uuid';

import type { CacheService } from '@shared/cache/cache.port';

export const forgetSessionPages = async (
  cache: CacheService | undefined,
  sessionId: string,
  ownerId: number | undefined,
): Promise<void> => {
  if (!cache || !isUuid(sessionId)) return;
  await cache.delByPrefix(`session:${sessionId}:`);
  if (ownerId) await cache.delByPrefix(`sessions:user:${String(ownerId)}:`);
};
