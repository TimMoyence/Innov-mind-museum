import type { CacheService } from './cache.port';

export const keepUnlessErased = async (
  cache: CacheService | undefined,
  key: string,
  write: () => Promise<unknown>,
  isStillThere: () => Promise<boolean>,
): Promise<boolean> => {
  await write();
  if (await isStillThere().catch(() => false)) return true;
  await cache?.del(key);
  return false;
};
