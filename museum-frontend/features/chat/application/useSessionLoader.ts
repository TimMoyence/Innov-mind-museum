import { useCallback, useEffect, useRef, useState } from 'react';
import * as Sentry from '@sentry/react-native';

import { getErrorMessage, isNotFound } from '@/shared/lib/errors';
import { chatApi } from '../infrastructure/chatApi';
import { useChatSessionStore } from '../infrastructure/chatSessionStore';
import {
  isRenderableAssistantContent,
  keepUnsent,
  mapApiMessageToUiMessage,
  sortByTime,
  type ChatUiMessage,
} from './chatSessionLogic.pure';
import { withRefusedQuestions } from './refusedQuestions';

interface CancellationTick {
  cancelled: boolean;
}

const toLoadedSession = ({
  session,
  messages,
}: Awaited<ReturnType<typeof chatApi.getSession>>) => ({
  title: session.title ?? null,
  museum: session.museumName ?? null,
  isWalk: session.intent === 'walk',
  sorted: sortByTime(
    messages
      .map(mapApiMessageToUiMessage)
      .filter((m) => m.role !== 'assistant' || isRenderableAssistantContent(m.text, m.metadata)),
  ),
});

interface SessionLoaderParams {
  sessionId: string;
  isSending: boolean;
  isSendingRef: React.RefObject<boolean>;
  isQueued: (id: string) => boolean;
  setMessages: React.Dispatch<React.SetStateAction<ChatUiMessage[]>>;
}

export const useSessionLoader = ({
  sessionId,
  isSending,
  isSendingRef,
  isQueued,
  setMessages,
}: SessionLoaderParams) => {
  const storeSetSession = useChatSessionStore((s) => s.setSession);

  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState<string | null>(null);
  const [museumName, setMuseumName] = useState<string | null>(null);
  const [isWalkMode, setIsWalkMode] = useState(false);
  const [sessionMuseumMode, setSessionMuseumMode] = useState<boolean | null>(null);

  const loadTickRef = useRef<CancellationTick | null>(null);

  const isDeferredRef = useRef(false);
  const [failedBefore] = useState(
    () =>
      new Set(
        useChatSessionStore
          .getState()
          .sessions[sessionId]?.messages.filter(({ sendFailed }) => sendFailed)
          .map(({ id }) => id),
      ),
  );

  const load = useCallback(async () => {
    if (loadTickRef.current) {
      loadTickRef.current.cancelled = true;
    }
    const tick: CancellationTick = { cancelled: false };
    loadTickRef.current = tick;

    setIsLoading(true);

    const forgetSession = () => {
      useChatSessionStore.getState().clearSession(sessionId);
      setMessages([]);
      setSessionTitle(null);
      setMuseumName(null);
    };
    const showKeptMessages = () => {
      const cached = useChatSessionStore.getState().sessions[sessionId];
      if (!cached) return;
      setMessages(withRefusedQuestions(sessionId, cached.messages));
      setSessionTitle(cached.title);
      setMuseumName(cached.museumName);
      setIsWalkMode(cached.isWalkMode ?? false);
    };

    try {
      const response = await chatApi.getSession(sessionId);
      if (loadTickRef.current !== tick) return;
      if (isSendingRef.current) {
        isDeferredRef.current = true;
        return;
      }
      const { title, museum, isWalk, sorted } = toLoadedSession(response);
      storeSetSession(sessionId, sorted, title, museum, isWalk);
      if (tick.cancelled) return;
      setHasLoaded(true);
      setSessionTitle(title);
      setMuseumName(museum);
      setIsWalkMode(isWalk);
      setSessionMuseumMode(response.session.museumMode);
      setMessages((prev) =>
        keepUnsent(
          sorted,
          withRefusedQuestions(
            sessionId,
            prev.filter(({ id }) => !failedBefore.has(id)),
          ),
          isQueued,
        ),
      );
    } catch (loadError) {
      Sentry.captureException(loadError, { tags: { flow: 'chat.loadSession' } });
      if (tick.cancelled) return;
      setError(getErrorMessage(loadError));
      if (isNotFound(loadError)) forgetSession();
      else showKeptMessages();
    } finally {
      if (!tick.cancelled) {
        loadTickRef.current = null;
        setIsLoading(false);
      }
    }
  }, [sessionId, storeSetSession, setMessages, isSendingRef, isQueued, failedBefore]);

  const loadSession = useCallback(async () => {
    setError(null);
    if (isSendingRef.current) {
      isDeferredRef.current = true;
      return;
    }
    await load();
  }, [load, isSendingRef]);

  useEffect(() => {
    if (isSending) {
      if (!loadTickRef.current) return;
      loadTickRef.current.cancelled = true;
      loadTickRef.current = null;
      isDeferredRef.current = true;
    } else if (isDeferredRef.current) {
      isDeferredRef.current = false;
      void load();
    }
  }, [isSending, load]);

  useEffect(() => {
    void load();
    return () => {
      if (loadTickRef.current) {
        loadTickRef.current.cancelled = true;
      }
    };
  }, [load]);

  return {
    isLoading,
    hasLoaded,
    error,
    setError,
    sessionTitle,
    museumName,
    isWalkMode,
    sessionMuseumMode,
    loadSession,
  };
};
