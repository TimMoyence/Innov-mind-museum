import { createHash } from 'node:crypto';

import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { nonEmpty } from '@shared/utils/defaults';

import type {
  LlmCacheKeyInput,
  LlmCacheLookupResult,
  LlmCacheService,
  LlmContextClass,
} from './llm-cache.types';
import type { CacheService } from '@shared/cache/cache.port';

const KEY_VERSION = 'v6';
const KEY_PREFIX = 'llm';

const DAY_S = 24 * 60 * 60;
const TTL_GENERIC_S = 7 * DAY_S;
const TTL_MUSEUM_MODE_S = DAY_S;
const TTL_PERSONALIZED_S = 60 * 60;

export const isSharedAnswer = (key: string): boolean =>
  key.startsWith(`${KEY_PREFIX}:${KEY_VERSION}:shared:`);

const secondsUntil = (time: number): number => Math.floor((time - Date.now()) / 1000);

export class LlmCacheServiceImpl implements LlmCacheService {
  constructor(private readonly cache: CacheService) {}

  classify(input: LlmCacheKeyInput): LlmContextClass {
    if (input.sharedOn) return 'shared';
    if (input.userPreferencesHash) {
      return 'personalized';
    }
    if (input.museumContext?.museumId !== undefined && input.museumContext.museumId !== null) {
      return 'museum-mode';
    }
    return 'generic';
  }

  computeKey(input: LlmCacheKeyInput): string {
    return this.buildKey(input, this.classify(input));
  }

  async lookup<T>(input: LlmCacheKeyInput): Promise<LlmCacheLookupResult<T>> {
    const contextClass = this.classify(input);
    const key = this.buildKey(input, contextClass);
    let value: T | null;
    try {
      value = await this.cache.get<T>(key);
    } catch (err) {
      logger.warn('llm_cache_lookup_failed', {
        layer: 'l1',
        contextClass,
        error: errorMessage(err),
      });
      return { hit: false, value: null, contextClass };
    }
    return { hit: value !== null, value, contextClass };
  }

  async store(input: LlmCacheKeyInput, value: unknown, validUntil?: Date): Promise<void> {
    const contextClass = this.classify(input);
    const key = this.buildKey(input, contextClass);
    const ttl = Math.min(
      this.ttlFor(contextClass, input),
      validUntil ? secondsUntil(validUntil.getTime()) : Infinity,
    );
    if (ttl <= 0) return;
    try {
      await this.cache.set(key, value, ttl);
    } catch (err) {
      logger.warn('llm_cache_store_failed', {
        layer: 'l1',
        contextClass,
        error: errorMessage(err),
      });
    }
  }

  async invalidateMuseum(museumId: number): Promise<void> {
    const contextClasses: LlmContextClass[] = ['museum-mode', 'personalized', 'shared'];
    for (const ctxClass of contextClasses) {
      const prefix = `${KEY_PREFIX}:${KEY_VERSION}:${ctxClass}:${String(museumId)}:`;
      try {
        await this.cache.delByPrefix(prefix);
        logger.info('llm_cache_invalidate_museum', { museumId, prefix, contextClass: ctxClass });
      } catch (err) {
        logger.warn('llm_cache_invalidate_museum_failed', {
          museumId,
          prefix,
          error: errorMessage(err),
        });
      }
    }
  }

  private ttlFor(contextClass: LlmContextClass, { sharedOn }: LlmCacheKeyInput): number {
    if (sharedOn) return secondsUntil(Date.parse(sharedOn)) + DAY_S;
    if (contextClass === 'generic') return TTL_GENERIC_S;
    if (contextClass === 'museum-mode') return TTL_MUSEUM_MODE_S;
    return TTL_PERSONALIZED_S;
  }

  private buildKey(input: LlmCacheKeyInput, contextClass: LlmContextClass): string {
    const ownerSeg = input.sharedOn ?? String(input.userId);
    const museumIdSeg = input.museumContext?.museumId ?? 'none';
    const hash = sha256OfCanonicalInput(input);
    return `${KEY_PREFIX}:${KEY_VERSION}:${contextClass}:${String(museumIdSeg)}:${ownerSeg}:${hash}`;
  }
}

function sha256OfCanonicalInput(input: LlmCacheKeyInput): string {
  const canonical: Record<string, unknown> = {
    model: input.model,
    systemSection: input.systemSection,
    locale: input.locale,
    museumName: input.museumContext?.museumName ?? null,
    userPreferencesHash: input.userPreferencesHash ?? null,
    prompt: input.prompt,
    receivedHash: input.receivedHash,
    imageContentHash: input.imageContentHash,
    audioDescriptionMode: input.audioDescriptionMode ? true : undefined,
    voiceMode: input.voiceMode ? true : undefined,
    currentArtworkKey: nonEmpty(input.currentArtworkKey),
    lowDataMode: input.lowDataMode ? true : undefined,
    museumMode: input.museumMode ? true : undefined,
    guideLevel: input.guideLevel,
    contentPreferences: input.contentPreferences?.length
      ? [...input.contentPreferences].sort((a, b) => a.localeCompare(b)).join(' ')
      : undefined,
  };
  const sortedJson = JSON.stringify(
    canonical,
    Object.keys(canonical).sort((a, b) => a.localeCompare(b)),
  );
  return createHash('sha256').update(sortedJson).digest('hex').slice(0, 32);
}
