import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import i18n from 'i18next';

import { isSignedOut } from '@/features/auth/application/session';
import { chatApi, mapSessionsToDashboardCards, type DashboardSessionCard } from '@/features/chat';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import { getErrorMessage } from '@/shared/lib/errors';

const PAGE_SIZE = 50;

export function useConversationsData() {
  const setItems = useConversationsStore((s) => s.setItems);
  const migrateLegacy = useConversationsStore((s) => s.migrateLegacySavedSessions);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readingRef = useRef<symbol | null>(null);

  useEffect(() => {
    void migrateLegacy();
  }, [migrateLegacy]);

  const load = useCallback(async () => {
    if (isSignedOut()) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    const reading = Symbol('reading');
    readingRef.current = reading;
    setIsLoading(true);
    const isSameSession = watchSession();
    const isCurrent = () => readingRef.current === reading && isSameSession();
    const former = useConversationsStore.getState().items;
    const fresh = new Map<string, DashboardSessionCard>();

    try {
      let cursor: string | null = null;
      do {
        const { sessions, page } = await chatApi.listSessions({
          limit: PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
        });
        if (!isCurrent()) return;
        for (const card of mapSessionsToDashboardCards(sessions, i18n.language)) {
          fresh.set(card.id, card);
        }
        cursor = page.hasMore ? page.nextCursor : null;
        const awaited = cursor ? former.filter(({ id }) => !fresh.has(id)) : [];
        setItems([...fresh.values(), ...awaited]);
      } while (cursor);
      setError(null);
    } catch (loadError) {
      if (!isCurrent()) return;
      setError(getErrorMessage(loadError));
    }
    setIsLoading(false);
    setIsRefreshing(false);
  }, [setItems]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        readingRef.current = null;
      };
    }, [load]),
  );

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    void load();
  }, [load]);

  return { isLoading, isRefreshing, error, refresh };
}
