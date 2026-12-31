import { toPositiveInt } from '@src/config/env-helpers';

import { generateCode, InMemorySocialOtcStore, type InMemoryOptions } from './social-otc-store';

import type { NonceStore } from '@modules/auth/domain/ports/nonce-store.port';
import type Redis from 'ioredis';

const KEY_PREFIX = 'oidc:nonce:';

const resolveTtlSeconds = (override?: number): number =>
  override !== undefined && override > 0
    ? override
    : toPositiveInt(process.env.SOCIAL_NONCE_TTL_SECONDS, 300);

export class InMemoryNonceStore implements NonceStore {
  private readonly codes: InMemorySocialOtcStore<true>;

  constructor(options: InMemoryOptions = {}) {
    this.codes = new InMemorySocialOtcStore({
      ...options,
      ttlSeconds: resolveTtlSeconds(options.ttlSeconds),
    });
  }

  async issue(): Promise<string> {
    return await this.codes.issue(true);
  }

  async consume(nonce: string): Promise<boolean> {
    return (await this.codes.consume(nonce)) !== null;
  }
}

export class RedisNonceStore implements NonceStore {
  private readonly redis: Redis;
  private readonly ttlSeconds: number;
  private readonly fallback: InMemoryNonceStore;

  constructor(redis: Redis, options: { ttlSeconds?: number } = {}) {
    this.redis = redis;
    this.ttlSeconds = resolveTtlSeconds(options.ttlSeconds);
    this.fallback = new InMemoryNonceStore({ ttlSeconds: this.ttlSeconds });
  }

  async issue(): Promise<string> {
    const nonce = generateCode();
    const key = `${KEY_PREFIX}${nonce}`;
    try {
      await this.redis.set(key, '1', 'EX', this.ttlSeconds, 'NX');
      return nonce;
    } catch {
      return await this.fallback.issue();
    }
  }

  async consume(nonce: string): Promise<boolean> {
    const key = `${KEY_PREFIX}${nonce}`;
    try {
      const value = await this.redis.getdel(key);
      if (value !== null) return true;
      return await this.fallback.consume(nonce);
    } catch {
      return await this.fallback.consume(nonce);
    }
  }
}

class DelegatingNonceStore implements NonceStore {
  private inner: NonceStore = new InMemoryNonceStore();
  setDelegate(store: NonceStore): void {
    this.inner = store;
  }
  issue(): Promise<string> {
    return this.inner.issue();
  }
  consume(nonce: string): Promise<boolean> {
    return this.inner.consume(nonce);
  }
}

const delegatingNonceStore = new DelegatingNonceStore();

export const socialNonceStore: NonceStore = delegatingNonceStore;

export const setSocialNonceStore = (store: NonceStore): void => {
  delegatingNonceStore.setDelegate(store);
};
