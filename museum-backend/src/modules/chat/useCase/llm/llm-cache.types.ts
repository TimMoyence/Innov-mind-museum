export type LlmContextClass = 'generic' | 'museum-mode' | 'personalized' | 'shared';

export interface LlmCacheKeyInput {
  model: string;
  userId: number | 'anon';
  sharedOn?: string;
  systemSection: string;
  locale: string;
  museumContext?: { museumId?: number | null; museumName?: string | null };
  userPreferencesHash?: string;
  prompt: string;
  receivedHash?: string;
  imageContentHash?: string;
  readonly voiceMode?: boolean;
  readonly audioDescriptionMode?: boolean;
  readonly currentArtworkKey?: string;
  readonly lowDataMode?: boolean;
  readonly museumMode?: boolean;
  readonly guideLevel?: string;
  readonly contentPreferences?: readonly string[];
}

export interface LlmCacheLookupResult<T> {
  hit: boolean;
  value: T | null;
  contextClass: LlmContextClass;
}

export interface LlmCacheService {
  classify(input: LlmCacheKeyInput): LlmContextClass;
  computeKey(input: LlmCacheKeyInput): string;
  lookup<T>(input: LlmCacheKeyInput): Promise<LlmCacheLookupResult<T>>;
  store(input: LlmCacheKeyInput, value: unknown, validUntil?: Date): Promise<void>;
  invalidateMuseum(museumId: number): Promise<void>;
}
