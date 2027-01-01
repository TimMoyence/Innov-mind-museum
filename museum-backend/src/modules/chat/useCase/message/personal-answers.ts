import { buildLlmCacheInput } from '@modules/chat/useCase/message/llm-cache-input.helper';
import { keepUnlessErased } from '@shared/cache/keep-unless-erased';
import { logger } from '@shared/logger/logger';

import type { PostMessageInput } from '@modules/chat/domain/chat.types';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { LlmCacheKeyInput, LlmCacheService } from '@modules/chat/useCase/llm/llm-cache.types';
import type { PrepareReady } from '@modules/chat/useCase/orchestration/prepare-message.pipeline';
import type { CacheService } from '@shared/cache/cache.port';

export interface PersonalQuestion {
  input: LlmCacheKeyInput;
  cacheKey: string;
  trace: Record<string, unknown>;
}

export class PersonalAnswers {
  constructor(
    private readonly llmCache?: LlmCacheService,
    private readonly cache?: CacheService,
  ) {}

  questionOf(
    prep: PrepareReady,
    sanitizedText: string,
    { input, audit }: { input: PostMessageInput; audit: { requestId?: string } },
  ): PersonalQuestion | null {
    if (!this.llmCache || prep.sharedQuestion) return null;
    const hasImage = Boolean(input.image ?? prep.orchestratorImage);
    if (hasImage && !prep.imageContentHash) return null;
    const key = buildLlmCacheInput(prep, sanitizedText, input);
    if (!key) return null;
    return {
      input: key,
      cacheKey: this.llmCache.computeKey(key),
      trace: {
        userId: prep.ownerId ?? 'anon',
        sessionId: prep.session.id,
        requestId: audit.requestId,
        hasImage,
      },
    };
  }

  async find({ input, trace }: PersonalQuestion): Promise<OrchestratorOutput | null> {
    const found = await this.llmCache?.lookup<OrchestratorOutput>(input);
    if (!found?.hit || !found.value) return null;
    logger.info('llm_cache_hit', { contextClass: found.contextClass, ...trace });
    return found.value;
  }

  async keep(
    { input, cacheKey, trace }: PersonalQuestion,
    output: OrchestratorOutput,
    isStillThere: () => Promise<boolean>,
  ): Promise<void> {
    const llmCache = this.llmCache;
    if (!llmCache || output.degraded) return;
    await keepUnlessErased(
      this.cache,
      cacheKey,
      async () => {
        await llmCache.store(input, output);
      },
      isStillThere,
    );
    logger.info('llm_cache_miss', { contextClass: llmCache.classify(input), ...trace });
  }
}
