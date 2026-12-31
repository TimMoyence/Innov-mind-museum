import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { storage } from '@/shared/infrastructure/storage';

import { computeLocalCacheKey } from './computeLocalCacheKey';

export const MAX_LOCAL_ENTRIES = 200;

export const LOCAL_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedAnswer {
  question: string;
  answer: string;
  metadata?: Record<string, unknown>;
  museumId: string;
  locale: string;
  guideLevel?: string;
  cachedAt: number;
  source: 'prefetch' | 'previous-call';
}

export interface LookupInput {
  text: string;
  museumId: string;
  locale: string;
  guideLevel?: string;
  audioDescriptionMode?: boolean;
}

interface ChatLocalCacheStore {
  entries: Record<string, CachedAnswer>;
  lookup: (input: LookupInput) => CachedAnswer | null;
  store: (entry: CachedAnswer) => void;
  bulkStore: (entries: CachedAnswer[]) => void;
  clearAll: () => Promise<void>;
}

function evictOldest(entries: Record<string, CachedAnswer>): Record<string, CachedAnswer> {
  const keys = Object.keys(entries);
  if (keys.length <= MAX_LOCAL_ENTRIES) return entries;

  const sorted = keys
    .flatMap((k) => {
      const entry = entries[k];
      return entry ? [{ key: k, cachedAt: entry.cachedAt }] : [];
    })
    .sort((a, b) => b.cachedAt - a.cachedAt);

  const kept = sorted.slice(0, MAX_LOCAL_ENTRIES);
  const result: Record<string, CachedAnswer> = {};
  for (const { key } of kept) {
    const entry = entries[key];
    if (entry) result[key] = entry;
  }
  return result;
}

function sharedKey(input: LookupInput): string | null {
  try {
    return computeLocalCacheKey({
      ...input,
      hasHistory: false,
      hasAttachment: false,
      hasGeo: false,
    });
  } catch {
    return null;
  }
}

export const useChatLocalCacheStore = create<ChatLocalCacheStore>()(
  persist(
    (set, get) => ({
      entries: {},

      lookup: (input: LookupInput): CachedAnswer | null => {
        const key = sharedKey(input);
        if (key === null) return null;
        const entry = get().entries[key];
        if (!entry) return null;

        if (Date.now() - entry.cachedAt > LOCAL_CACHE_TTL_MS) {
          set((state) => {
            const { [key]: _, ...rest } = state.entries;
            return { entries: rest };
          });
          return null;
        }

        return entry;
      },

      store: (entry: CachedAnswer): void => {
        get().bulkStore([entry]);
      },

      bulkStore: (newEntries: CachedAnswer[]): void => {
        if (newEntries.length === 0) return;
        set((state) => {
          const merged = { ...state.entries };
          for (const entry of newEntries) {
            const key = sharedKey({ ...entry, text: entry.question });
            if (key !== null) merged[key] = entry;
          }
          return { entries: evictOldest(merged) };
        });
      },

      clearAll: async (): Promise<void> => {
        set({ entries: {} });
        try {
          useChatLocalCacheStore.persist.clearStorage();
        } catch {}
        return Promise.resolve();
      },
    }),
    {
      name: 'musaium.chatLocalCache',
      storage: createJSONStorage(() => storage),
      version: 1,
      partialize: (state) => ({ entries: state.entries }),
    },
  ),
);
