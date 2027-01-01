import { validate as isUuid } from 'uuid';

import { memoryPromptKey } from '@modules/chat/useCase/memory/user-memory.service';
import { forgetReplies } from '@modules/chat/useCase/message/idempotency.store';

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

export const speechPrefix = (messageId: string): string => `tts:v2:${messageId}:`;

export const forgetVisit = async (
  cache: CacheService | undefined,
  visitorId: number,
  {
    conversations,
    cachedAnswers,
    answers,
  }: { conversations: string[]; cachedAnswers: string[]; answers: string[] },
): Promise<void> => {
  await forgetReplies(visitorId);
  if (!cache) return;
  for (const id of conversations) await forgetSessionPages(cache, id, visitorId);
  for (const key of cachedAnswers) await cache.del(key);
  for (const id of answers) await cache.delByPrefix(speechPrefix(id));
  await cache.del(memoryPromptKey(visitorId));
};
