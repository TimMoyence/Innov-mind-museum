import { createHash } from 'node:crypto';

import { env } from '@src/config/env';

import type { PostMessageInput } from '@modules/chat/domain/chat.types';
import type { LlmCacheKeyInput } from '@modules/chat/useCase/llm/llm-cache.types';
import type { PrepareReady } from '@modules/chat/useCase/orchestration/prepare-message.pipeline';

function hashString16(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function currentArtworkKey({ session, imageContentHash, lookedAt }: PrepareReady): string {
  const seen = imageContentHash === undefined && lookedAt ? Object.values(lookedAt) : [];
  return [session.currentArtworkId, ...seen].filter(Boolean).join(' ');
}

function receivedHash({ knowledge }: PrepareReady): string {
  const { localKnowledgeBlock, routerFacts, givenPages } = knowledge;
  const urls = givenPages.map(({ source }) => source.url);
  return hashString16(JSON.stringify([localKnowledgeBlock, routerFacts, urls]));
}

export function buildLlmCacheInput(
  prep: PrepareReady,
  sanitizedText: string,
  input: PostMessageInput,
): LlmCacheKeyInput | null {
  if (!sanitizedText) return null;
  const {
    voiceMode,
    audioDescriptionMode,
    lowDataMode,
    guideLevel,
    contentPreferences,
    museumMode = prep.session.museumMode,
  } = input.context ?? {};
  return {
    model: env.llm.model,
    userId: prep.ownerId ?? 'anon',
    systemSection: prep.session.intent === 'walk' ? 'chat-walk' : 'chat-default',
    locale: prep.requestedLocale ?? 'en',
    museumContext: {
      museumId: prep.session.museumId ?? null,
      museumName: prep.session.museumName ?? null,
    },
    userPreferencesHash: prep.userMemoryBlock ? hashString16(prep.userMemoryBlock) : undefined,
    prompt: sanitizedText,
    receivedHash: receivedHash(prep),
    imageContentHash: prep.imageContentHash,
    voiceMode,
    audioDescriptionMode,
    lowDataMode,
    museumMode,
    guideLevel,
    contentPreferences,
    currentArtworkKey: currentArtworkKey(prep),
  };
}
