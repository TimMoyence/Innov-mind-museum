import { useCallback, useEffect, useRef } from 'react';

import { runWithRetry, isRetryableError, DEFAULT_BACKOFF_MS } from '@/shared/lib/retry';
import type { GuideLevel } from '@/features/settings/runtimeSettings.pure';
import { chatApi } from '../infrastructure/chatApi';
import { sortByTime, mapApiMessageToUiMessage, type ChatUiMessage } from './chatSessionLogic.pure';

export type OfflineSyncRetryRunner = <T>(op: () => Promise<T>) => Promise<T>;

const DEFAULT_RETRY: OfflineSyncRetryRunner = (op) =>
  runWithRetry(op, { backoff: DEFAULT_BACKOFF_MS, shouldRetry: isRetryableError });

const queueFlush = { last: Promise.resolve(), requested: 0, answered: 0 };

interface UseOfflineSyncParams {
  sessionId: string;
  isConnected: boolean;
  isSending: boolean;
  museumMode: boolean;
  location?: string;
  guideLevel: GuideLevel;
  locale: string;
  peek: () => { id: string; sessionId: string; text?: string; imageUri?: string } | undefined;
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

  const refresh = useCallback(async () => {
    isStaleRef.current = true;
    if (isSendingRef.current) return;
    lastRefreshRef.current += 1;
    const current = lastRefreshRef.current;
    try {
      const response = await chatApi.getSession(sessionId);
      if (current !== lastRefreshRef.current) return;
      setMessages((prev) =>
        sortByTime([
          ...response.messages.map(mapApiMessageToUiMessage),
          ...prev.filter((message) => message.sendFailed === true || isQueued(message.id)),
        ]),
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
    const settleHead = (id: string) => {
      queueFlush.answered += 1;
      if (peek()?.id === id) dequeue();
    };

    const flush = async () => {
      let next = peek();
      while (next && turn === queueFlush.requested) {
        const currentItem = next;
        try {
          await retry(() =>
            chatApi.postMessage({
              sessionId: currentItem.sessionId,
              text: currentItem.text,
              imageUri: currentItem.imageUri,
              museumMode,
              location,
              guideLevel,
              locale,
              idempotencyKey: currentItem.id,
            }),
          );
          settleHead(currentItem.id);
        } catch (err) {
          if (isRetryable(err)) {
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

      if (queueFlush.answered !== answeredBefore) void refresh();
    };

    queueFlush.last = queueFlush.last.then(flush, flush);
  }, [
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
};
