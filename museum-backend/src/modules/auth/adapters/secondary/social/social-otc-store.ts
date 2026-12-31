import crypto from 'node:crypto';

import { toPositiveInt } from '@src/config/env-helpers';

import type { SocialOtcStore } from '@modules/auth/domain/ports/social-otc-store.port';

const OTC_BYTES = 16;

export const generateCode = (): string => crypto.randomBytes(OTC_BYTES).toString('base64url');

export interface InMemoryOptions {
  ttlSeconds?: number;
  now?: () => number;
}

interface InMemoryEntry<TPayload> {
  payload: TPayload;
  expiresAt: number;
}

export class InMemorySocialOtcStore<TPayload> implements SocialOtcStore<TPayload> {
  private readonly entries = new Map<string, InMemoryEntry<TPayload>>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: InMemoryOptions = {}) {
    const ttlSeconds = options.ttlSeconds ?? toPositiveInt(process.env.SOCIAL_OTC_TTL_SECONDS, 60);
    this.ttlMs = ttlSeconds * 1000;
    this.now = options.now ?? Date.now;
  }

  issue(payload: TPayload): Promise<string> {
    const code = generateCode();
    this.entries.set(code, { payload, expiresAt: this.now() + this.ttlMs });
    return Promise.resolve(code);
  }

  consume(code: string): Promise<TPayload | null> {
    const entry = this.entries.get(code);
    if (entry === undefined) return Promise.resolve(null);
    this.entries.delete(code);
    if (entry.expiresAt <= this.now()) return Promise.resolve(null);
    return Promise.resolve(entry.payload);
  }
}
