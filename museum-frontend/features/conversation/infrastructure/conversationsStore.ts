import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import type { DashboardSessionCard } from '@/features/chat';
import { onAccountChange } from '@/features/settings/infrastructure/accountPreference';
import { storage } from '@/shared/infrastructure/storage';

type SortMode = 'recent' | 'messages';

const LEGACY_SAVED_SESSIONS_KEY = 'dashboard.savedSessions';

interface ConversationsState {
  items: DashboardSessionCard[];
  removedIds: string[];
  savedSessionIds: string[];
  sortMode: SortMode;

  setItems: (items: DashboardSessionCard[]) => void;
  removeItems: (sessionIds: string[]) => void;
  toggleSaved: (sessionId: string) => boolean;
  setSortMode: (mode: SortMode) => void;
  migrateLegacySavedSessions: () => Promise<void>;
}

export const useConversationsStore = create<ConversationsState>()(
  persist(
    (set, get) => ({
      items: [],
      removedIds: [],
      savedSessionIds: [],
      sortMode: 'recent',

      setItems: (items) =>
        set(({ removedIds }) => ({ items: items.filter(({ id }) => !removedIds.includes(id)) })),

      removeItems: (sessionIds) =>
        set((state) => ({
          items: state.items.filter((item) => !sessionIds.includes(item.id)),
          removedIds: [...state.removedIds, ...sessionIds],
          savedSessionIds: state.savedSessionIds.filter((id) => !sessionIds.includes(id)),
        })),

      toggleSaved: (sessionId) => {
        const current = get().savedSessionIds;
        const exists = current.includes(sessionId);
        const next = exists ? current.filter((id) => id !== sessionId) : [...current, sessionId];
        set({ savedSessionIds: next });
        return !exists;
      },

      setSortMode: (mode) => set({ sortMode: mode }),

      migrateLegacySavedSessions: async () => {
        if (get().savedSessionIds.length > 0) return;
        try {
          const raw = await storage.getItem(LEGACY_SAVED_SESSIONS_KEY);
          if (!raw) return;
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const ids = parsed.filter((id): id is string => typeof id === 'string');
            if (ids.length > 0) {
              set({ savedSessionIds: ids });
              await storage.removeItem(LEGACY_SAVED_SESSIONS_KEY);
            }
          }
        } catch {}
      },
    }),
    {
      name: 'musaium.conversations',
      storage: createJSONStorage(() => storage),
      version: 1,
      partialize: (state) => ({
        savedSessionIds: state.savedSessionIds,
        sortMode: state.sortMode,
      }),
    },
  ),
);

onAccountChange((isSameVisitor) => {
  if (!isSameVisitor) useConversationsStore.setState({ items: [], removedIds: [] });
});
