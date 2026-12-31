import { useCallback, useEffect, useRef, useState } from 'react';

import { runWithRetry, isRetryableError } from '@/shared/lib/retry';
import { useSession } from '@/features/auth/application/session';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import type { GuideLevel } from '@/features/settings/runtimeSettings.pure';
import { guestRefusalOf } from '@/shared/lib/errors';
import { createAppError } from '@/shared/types/AppError';
import { chatApi } from '../infrastructure/chatApi';
import type { QueuedMessage } from './offlineQueue';
import {
  buildOptimisticMessage,
  keepUnsent,
  mapApiMessageToUiMessage,
  type ChatUiMessage,
} from './chatSessionLogic.pure';
import { keepRefusedQuestion } from './refusedQuestions';

export type OfflineSyncRetryRunner = <T>(op: () => Promise<T>) => Promise<T>;

const SESSION_ENDED = createAppError({
  kind: 'Unauthorized',
  code: 'SESSION_ENDED',
  message: 'The session ended before the message was sent',
});

const queueFlush = { last: Promise.resolve(), requested: 0, answered: 0 };

const toRefusedMessage = (
  { id, text, imageUri, createdAt }: QueuedMessage,
  imageFallbackLabel?: string,
): ChatUiMessage => ({
  ...buildOptimisticMessage({
    id,
    text,
    imageUri,
    imageFallbackLabel,
  }),
  createdAt: new Date(createdAt).toISOString(),
});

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
  dequeue: (options?: { keepsPhoto: boolean }) => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatUiMessage[]>>;
  retry?: OfflineSyncRetryRunner;
  isRetryable?: (error: unknown) => boolean;
  imageFallbackLabel?: string;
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
  retry = runWithRetry,
  isRetryable = isRetryableError,
  imageFallbackLabel,
}: UseOfflineSyncParams) => {
  const isClaimPending = useSession((session) => session.isClaimPending);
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
    if (!isConnected || isClaimPending || !peek()) return;

    queueFlush.requested += 1;
    const turn = queueFlush.requested;
    const answeredBefore = queueFlush.answered;
    const isSameSession = watchSession();
    const isMyTurn = () => isSameSession() && turn === queueFlush.requested;
    const settleHead = (id: string, keepsPhoto = false) => {
      queueFlush.answered += 1;
      if (peek()?.id === id) dequeue({ keepsPhoto });
    };

    const giveUpOn = (item: QueuedMessage, error: unknown) => {
      const isRefusedByTrial = guestRefusalOf(error) !== null;
      settleHead(item.id, isRefusedByTrial);
      if (isRefusedByTrial) {
        keepRefusedQuestion(item.sessionId, toRefusedMessage(item, imageFallbackLabel));
      }
      setMessages((prev) =>
        prev.map((message) =>
          message.id === item.id ? { ...message, sendFailed: true } : message,
        ),
      );
    };

    const flush = async () => {
      let next = peek();
      while (next && isMyTurn()) {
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
          giveUpOn(currentItem, err);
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
    isClaimPending,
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
    imageFallbackLabel,
  ]);

  return deliveredId;
};
