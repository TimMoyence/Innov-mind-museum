import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { isSignedOut } from '@/features/auth/application/session';
import { dismissBanner, isBannerDismissed } from '@/features/chat/application/bannerDismissal';
import type { SessionListItemDTO } from '@/features/chat/domain/contracts';
import { chatApi } from '@/features/chat/infrastructure/chatApi';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { migrateStorageKey } from '@/shared/infrastructure/migrateStorageKey';

export const RESUMPTION_BANNER_DISMISS_STORAGE_KEY =
  'musaium.settings.resumptionBannerDismissedUntil';

const LEGACY_RESUMPTION_KEY = 'settings.resumption_banner_dismissed_until';

export const RESUMPTION_BANNER_DISMISS_DURATION_MS = 24 * 60 * 60 * 1000;

export const RESUMPTION_BANNER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const RESUMPTION_FETCH_LIMIT = 10;

export type ResumableSession = Pick<
  SessionListItemDTO,
  'id' | 'museumName' | 'lastArtworkTitle' | 'updatedAt'
>;

const findResumableSession = async (): Promise<ResumableSession | null> => {
  if (isSignedOut()) return null;
  try {
    await migrateStorageKey(RESUMPTION_BANNER_DISMISS_STORAGE_KEY, LEGACY_RESUMPTION_KEY);
    if (await isBannerDismissed(RESUMPTION_BANNER_DISMISS_STORAGE_KEY)) return null;

    const { sessions } = await chatApi.listSessions({ limit: RESUMPTION_FETCH_LIMIT });
    const oldest = Date.now() - RESUMPTION_BANNER_WINDOW_MS;
    return (
      sessions.find(
        ({ messageCount, updatedAt }) => messageCount > 0 && Date.parse(updatedAt) > oldest,
      ) ?? null
    );
  } catch {
    return null;
  }
};

export function useResumableSession(): {
  session: ResumableSession | null | undefined;
  isLoading: boolean;
  dismiss: () => Promise<void>;
} {
  const [session, setSession] = useState<ResumableSession | null>();
  const [isLoading, setIsLoading] = useState(true);
  const readingRef = useRef<symbol | null>(null);
  const isRemoved = useConversationsStore(
    ({ removedIds }) => !!session && removedIds.includes(session.id),
  );

  useFocusEffect(
    useCallback(() => {
      const reading = Symbol('reading');
      readingRef.current = reading;
      void findResumableSession().then((found) => {
        if (readingRef.current !== reading) return;
        setSession(found);
        setIsLoading(false);
      });
      return () => {
        readingRef.current = null;
        setIsLoading(true);
      };
    }, []),
  );

  const dismiss = useCallback(async (): Promise<void> => {
    readingRef.current = null;
    setSession(null);
    setIsLoading(false);
    await dismissBanner(
      RESUMPTION_BANNER_DISMISS_STORAGE_KEY,
      RESUMPTION_BANNER_DISMISS_DURATION_MS,
    );
  }, []);

  return { session: isRemoved ? null : session, isLoading, dismiss };
}
