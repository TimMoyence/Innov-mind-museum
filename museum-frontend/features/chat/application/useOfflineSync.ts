import { useCallback, useEffect, useRef, useState } from 'react';

import { runWithRetry, isRetryableError, DEFAULT_BACKOFF_MS } from '@/shared/lib/retry';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import type { GuideLevel } from '@/features/settings/runtimeSettings.pure';
import { createAppError } from '@/shared/types/AppError';
import { chatApi } from '../infrastructure/chatApi';
import type { QueuedMessage } from './offlineQueue';
import { keepUnsent, mapApiMessageToUiMessage, type ChatUiMessage } from './chatSessionLogic.pure';

export type OfflineSyncRetryRunner = <T>(op: () => Promise<T>) => Promise<T>;

const DEFAULT_RETRY: OfflineSyncRetryRunner = (op) =>
  runWithRetry(op, { backoff: DEFAULT_BACKOFF_MS, shouldRetry: isRetryableError });

const SESSION_ENDED = createAppError({
  kind: 'Unauthorized',
  code: 'SESSION_ENDED',
  message: 'The session ended before the message was sent',
});

const queueFlush = { last: Promise.resolve(), requested: 0, answered: 0 };

interface UseOfflineSyncParams {
  sessionId: string;
  isConnected: boolean;
  isSending: boolean;
  museumMode: boolean;
  location?: string;
  guideLevel: GuideLevel;
  locale: string;
  peek: () => QueuedMessage | undefined;
  isQueued: (id: string) => boolean;
  dequeue: () => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatUiMessage[]>>;
  retry?: OfflineSyncRetryRunner;
  isRetryable?: (error: unknown) => boolean;
}

export const useOfflineSync = ({
  sessionId,
  isConnected,
  isSending,
  museumMode,
  location,
  guideLevel,
  locale,
  peek,
  isQueued,
  dequeue,
  setMessages,
  retry = DEFAULT_RETRY,
  isRetryable = isRetryableError,
}: UseOfflineSyncParams) => {
  const isSendingRef = useRef(isSending);
  const isStaleRef = useRef(false);
  const lastRefreshRef = useRef(0);
  const [openedAt] = useState(() => Date.now());
  const [deliveredId, setDeliveredId] = useState<string>();

  const refresh = useCallback(async () => {
    isStaleRef.current = true;
    if (isSendingRef.current) return;
    lastRefreshRef.current += 1;
    const current = lastRefreshRef.current;
    try {
      const response = await chatApi.getSession(sessionId);
      if (current !== lastRefreshRef.current) return;
      setMessages((prev) =>
        keepUnsent(response.messages.map(mapApiMessageToUiMessage), prev, isQueued),
      );
    } catch {}
    if (current === lastRefreshRef.current) isStaleRef.current = false;
  }, [sessionId, isQueued, setMessages]);

  useEffect(() => {
    isSendingRef.current = isSending;
    if (isSending) lastRefreshRef.current += 1;
    else if (isStaleRef.current) void refresh();
  }, [isSending, refresh]);

  useEffect(() => {
    if (!isConnected || !peek()) return;

    queueFlush.requested += 1;
    const turn = queueFlush.requested;
    const answeredBefore = queueFlush.answered;
    const isSameSession = watchSession();
    const settleHead = (id: string) => {
      queueFlush.answered += 1;
      if (peek()?.id === id) dequeue();
    };

    const flush = async () => {
      let next = peek();
      while (next && isSameSession() && turn === queueFlush.requested) {
        const currentItem = next;
        try {
          const answer = await retry(() => {
            if (!isSameSession()) throw SESSION_ENDED;
            return chatApi.postMessage({
              sessionId: currentItem.sessionId,
              text: currentItem.text,
              imageUri: currentItem.imageUri,
              museumMode,
              location,
              guideLevel,
              locale,
              idempotencyKey: currentItem.id,
            });
          });
          settleHead(currentItem.id);
          if (currentItem.sessionId === sessionId && currentItem.createdAt >= openedAt) {
            setDeliveredId(answer.message.id);
          }
        } catch (err) {
          if (!isSameSession() || isRetryable(err)) {
            break;
          }
          settleHead(currentItem.id);
          setMessages((prev) =>
            prev.map((message) =>
              message.id === currentItem.id ? { ...message, sendFailed: true } : message,
            ),
          );
        }
        next = peek();
      }

      if (isSameSession() && queueFlush.answered !== answeredBefore) void refresh();
    };

    queueFlush.last = queueFlush.last.then(flush, flush);
  }, [
    sessionId,
    openedAt,
    isConnected,
    dequeue,
    peek,
    museumMode,
    location,
    guideLevel,
    locale,
    setMessages,
    refresh,
    retry,
    isRetryable,
  ]);

  return deliveredId;
};
