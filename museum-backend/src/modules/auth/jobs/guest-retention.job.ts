import { IsNull, LessThanOrEqual, Not, type DataSource } from 'typeorm';

import { deleteUserRows } from '@modules/auth/adapters/secondary/pg/user.repository.pg';
import { lastExpiredOpening } from '@modules/auth/domain/guest/guest-trial';
import { User } from '@modules/auth/domain/user/user.entity';
import { findStoredRefsByUserId } from '@modules/chat/adapters/secondary/persistence/chat-repository-audio';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type { ChatMediaPurger } from '@modules/chat/jobs/chat-media-purger';
import type { CacheService } from '@shared/cache/cache.port';

export interface GuestRetentionDeps {
  mediaPurger: ChatMediaPurger;
  cache: CacheService;
}

const isOurFile = (ref: string): boolean => !/^https?:/i.test(ref);

const eraseGuest = async (
  dataSource: DataSource,
  { mediaPurger, cache }: GuestRetentionDeps,
  guestId: number,
): Promise<boolean> => {
  const cachedAnswers = await dataSource.transaction(async (manager) => {
    const guest = await manager.findOne(User, {
      where: { id: guestId, guestSince: Not(IsNull()) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!guest) return null;
    const messages = manager.getRepository(ChatMessage);
    const files = [
      ...(await findStoredRefsByUserId(messages, guestId, 'imageRef')),
      ...(await findStoredRefsByUserId(messages, guestId, 'audioUrl')),
    ].filter(isOurFile);
    const cacheKeys = await findStoredRefsByUserId(messages, guestId, 'cacheKey');
    if (files.length > 0) {
      const { failed, skipped } = await mediaPurger.deleteRefs(files);
      if (failed.length + skipped.length > 0) {
        throw new Error(`${String(failed.length + skipped.length)} files not deleted`);
      }
    }
    await deleteUserRows(manager, guestId);
    return cacheKeys;
  });
  if (!cachedAnswers) return false;
  for (const key of cachedAnswers) await cache.del(key);
  return true;
};

export async function eraseExpiredGuests(
  dataSource: DataSource,
  deps: GuestRetentionDeps,
  now = new Date(),
): Promise<{ rowsAffected: number }> {
  const expired = await dataSource.getRepository(User).find({
    select: { id: true },
    where: { guestSince: LessThanOrEqual(lastExpiredOpening(now)) },
  });
  let rowsAffected = 0;
  for (const { id } of expired) {
    try {
      if (await eraseGuest(dataSource, deps, id)) rowsAffected += 1;
    } catch (error) {
      logger.error('guest_erasure_failed', { guestId: id, error: errorMessage(error) });
    }
  }
  return { rowsAffected };
}
