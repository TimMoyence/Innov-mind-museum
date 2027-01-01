import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';

import type { CacheService } from '@shared/cache/cache.port';

export interface IIdempotencyStore {
  read<T>(key: string): Promise<T | null>;
  write(key: string, value: unknown): Promise<void>;
  forget(prefix: string): Promise<void>;
}

export const repliesPrefix = (userId: number | undefined): string =>
  `idem:${userId === undefined ? 'anon' : String(userId)}:`;

let nowProvider: () => Date = () => new Date();

const RESULT_PREFIX = 'idempotency:result:';

const resultKey = (key: string): string => `${RESULT_PREFIX}${key}`;

const ttlMs = (): number => env.idempotencyTtlMs;
const ttlSec = (): number => Math.max(1, Math.floor(ttlMs() / 1000));

class InProcessIdempotencyStore implements IIdempotencyStore {
  private readonly results = new Map<string, { value: unknown; expiresAt: number }>();

  read<T>(key: string): Promise<T | null> {
    const existing = this.results.get(key);
    if (existing && nowProvider().getTime() <= existing.expiresAt) {
      return Promise.resolve(existing.value as T);
    }
    this.results.delete(key);
    return Promise.resolve(null);
  }

  write(key: string, value: unknown): Promise<void> {
    this.results.set(key, { value, expiresAt: nowProvider().getTime() + ttlMs() });
    return Promise.resolve();
  }

  forget(prefix: string): Promise<void> {
    for (const key of this.results.keys()) {
      if (key.startsWith(prefix)) this.results.delete(key);
    }
    return Promise.resolve();
  }
}

class RedisIdempotencyStore implements IIdempotencyStore {
  constructor(private readonly cache: CacheService) {}

  private onFallback(op: string, error: unknown): void {
    logger.warn('idempotency_redis_fail_open', {
      op,
      error: errorMessage(error),
    });
  }

  async read<T>(key: string): Promise<T | null> {
    try {
      return await this.cache.get<T>(resultKey(key));
    } catch (error) {
      this.onFallback('get', error);
      return null;
    }
  }

  async write(key: string, value: unknown): Promise<void> {
    try {
      await this.cache.set(resultKey(key), value, ttlSec());
    } catch (error) {
      this.onFallback('set', error);
    }
  }

  async forget(prefix: string): Promise<void> {
    await this.cache.delByPrefix(resultKey(prefix));
  }
}

let store: IIdempotencyStore | null = null;

export function configureIdempotency(deps: { cache?: CacheService }): void {
  store = deps.cache ? new RedisIdempotencyStore(deps.cache) : new InProcessIdempotencyStore();
}

function ensureStore(): IIdempotencyStore {
  store ??= new InProcessIdempotencyStore();
  return store;
}

const running = new Map<string, Promise<unknown>>();

export const forgetReplies = async (userId: number): Promise<void> => {
  const prefix = repliesPrefix(userId);
  for (const key of running.keys()) {
    if (key.startsWith(prefix)) running.delete(key);
  }
  await ensureStore().forget(prefix);
};

const isPresent = (value: unknown): boolean => value !== null && value !== undefined;

export const remember = async <T>(
  key: string,
  producer: () => Promise<T>,
  isWorthKeeping: (value: T) => boolean = isPresent,
): Promise<T> => {
  const already = running.get(key);
  if (already) return (await already) as T;

  const answer = async (isStillWanted: () => boolean): Promise<T> => {
    const stored = await ensureStore().read<T>(key);
    if (stored !== null) return stored;
    const value = await producer();
    if (isWorthKeeping(value) && isStillWanted()) await ensureStore().write(key, value);
    return value;
  };
  const work: Promise<T> = answer(() => running.get(key) === work);
  running.set(key, work);
  try {
    return await work;
  } finally {
    if (running.get(key) === work) running.delete(key);
  }
};

export const __setNowForTest = (date: Date | undefined): void => {
  nowProvider = date ? () => date : () => new Date();
};

export const __setIdempotencyStoreForTest = (next: IIdempotencyStore | null): void => {
  store = next;
};
