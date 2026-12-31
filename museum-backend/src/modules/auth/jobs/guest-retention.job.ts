import { LessThanOrEqual, type DataSource } from 'typeorm';

import { GuestRepositoryPg } from '@modules/auth/adapters/secondary/pg/guest.repository.pg';
import { lastExpiredOpening } from '@modules/auth/domain/guest/guest-trial';
import { User } from '@modules/auth/domain/user/user.entity';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type { FileEraser } from '@modules/auth/domain/guest/guest.repository.interface';
import type { CacheService } from '@shared/cache/cache.port';

export interface GuestRetentionDeps {
  mediaPurger: FileEraser;
  cache: CacheService;
}

export async function eraseExpiredGuests(
  dataSource: DataSource,
  { mediaPurger, cache }: GuestRetentionDeps,
  now = new Date(),
): Promise<{ rowsAffected: number }> {
  const guests = new GuestRepositoryPg(dataSource);
  const expired = await dataSource.getRepository(User).find({
    select: { id: true },
    where: { guestSince: LessThanOrEqual(lastExpiredOpening(now)) },
  });
  let rowsAffected = 0;
  for (const { id } of expired) {
    try {
      const erased = await guests.erase(id, mediaPurger);
      if (!erased) continue;
      for (const key of erased.cachedAnswers) await cache.del(key);
      rowsAffected += 1;
    } catch (error) {
      logger.error('guest_erasure_failed', { guestId: id, error: errorMessage(error) });
    }
  }
  return { rowsAffected };
}
