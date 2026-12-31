import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { watchTrial } from '@/features/auth/application/session';
import { useRuntimeSettings } from '@/features/settings/application/useRuntimeSettings';
import { useLocation } from '@/features/museum/application/useLocation';
import { useConnectivity } from '@/shared/infrastructure/connectivity/useConnectivity';
import { useArtKeywordsClassifier } from '@/features/art-keywords/application/useArtKeywordsClassifier';
import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { useDataMode } from './DataModeProvider';
import { useChatLocalCacheStore } from './chatLocalCache';
import { isPersistedOfflineImage } from './offlineImageStorage';
import { useOfflineQueue } from './useOfflineQueue';
import { chatApi } from '../infrastructure/chatApi';
import { useChatSessionStore } from '../infrastructure/chatSessionStore';
import {
  appendMessage,
  formatLocation,
  isAnswerPlaceholder,
  type ChatUiMessage,
  type ChatUiMessageMetadata,
} from './chatSessionLogic.pure';
import { pickSendStrategy, type SendAttempt } from './chatSessionStrategies.pure';
import {
  sendMessageAudio,
  sendMessageCache,
  sendMessageOffline,
  sendMessageStreaming,
  type SendMessageContext,
} from './sendStrategies';
import {
  dropRefusedQuestion,
  useRefusedQuestionsStore,
  withRefusedQuestions,
} from './refusedQuestions';
import { useOfflineSync } from './useOfflineSync';
import { useSessionLoader } from './useSessionLoader';

export type { ChatUiMessage, ChatUiMessageMetadata };

export const useChatSession = (sessionId: string) => {
  const { t } = useTranslation();
  const cachedSession = useChatSessionStore((s) => s.sessions[sessionId]);
  const storeUpdateMessages = useChatSessionStore((s) => s.updateMessages);

  const [messages, setMessages] = useState<ChatUiMessage[]>(() => cachedSession?.messages ?? []);
  const [isSending, setIsSending] = useState(false);
  const [dailyLimitReached, setDailyLimitReached] = useState(false);
  const isSendingRef = useRef(false);
  const successfulSendsRef = useRef(0);

  const { locale, museumMode: settingsMuseumMode, guideLevel } = useRuntimeSettings();
  const { latitude, longitude } = useLocation();
  const { isOffline, enqueue, dequeue, peek, isQueued, pendingCount } = useOfflineQueue();
  const { isOnline: isConnected } = useConnectivity();
  const { classifyText } = useArtKeywordsClassifier();
  const { enabled: audioDescriptionMode } = useAudioDescriptionMode();
  const contentPreferences = useUserProfileStore((s) => s.contentPreferences);
  const { isLowData } = useDataMode();
  const cacheLookup = useChatLocalCacheStore((s) => s.lookup);
  const cacheStore = useChatLocalCacheStore((s) => s.store);
  const messagesLengthRef = useRef(0);
  const refusedQuestions = useRefusedQuestionsStore(({ questions }) => questions);

  useEffect(() => {
    setMessages((prev) => withRefusedQuestions(sessionId, prev));
  }, [refusedQuestions, sessionId]);

  const {
    isLoading,
    hasLoaded,
    error,
    setError,
    sessionTitle,
    museumName,
    isWalkMode,
    sessionMuseumMode,
    loadSession,
  } = useSessionLoader({ sessionId, isSending, isSendingRef, isQueued, setMessages });

  const museumMode = sessionMuseumMode ?? settingsMuseumMode;

  const locationString = useMemo(() => formatLocation(latitude, longitude), [latitude, longitude]);
  const imageFallbackLabel = t('chat.optimistic.image_placeholder');
  const audioFallbackLabel = t('chat.optimistic.voice_placeholder');

  const deliveredId = useOfflineSync({
    sessionId,
    isConnected,
    isSending,
    museumMode,
    location: locationString,
    guideLevel,
    locale,
    peek,
    isQueued,
    dequeue,
    setMessages,
    imageFallbackLabel,
  });

  messagesLengthRef.current = messages.length;
  useEffect(() => {
    if (messages.length === 0 || messages.some(isAnswerPlaceholder)) return;
    storeUpdateMessages(sessionId, messages);
  }, [messages, sessionId, storeUpdateMessages]);

  const runWithSending = useCallback(async (fn: () => Promise<boolean>): Promise<boolean> => {
    setIsSending(true);
    isSendingRef.current = true;
    try {
      return await fn();
    } finally {
      setIsSending(false);
      isSendingRef.current = false;
    }
  }, []);

  const sendMessage = useCallback(
    async (params: SendAttempt): Promise<boolean> => {
      if (isSendingRef.current) return false;

      const isFirstTurn = messagesLengthRef.current === 0;

      const strategy = pickSendStrategy(params, {
        isLowData,
        isOffline,
        isConnected,
        museumName,
        isFirstTurn,
      });
      if (!strategy) return false;

      const context: SendMessageContext = {
        sessionId,
        museumMode,
        museumName,
        guideLevel,
        locale,
        locationString,
        audioDescriptionMode,
        contentPreferences,
        isLowData,
        isConnected,
        imageFallbackLabel,
        audioFallbackLabel,
        chatApi,
        cacheLookup,
        cacheStore,
        enqueue,
        classifyText,
        setMessages,
        setError,
        setDailyLimitReached,
        successfulSendsRef,
        watchTrial,
      };

      const trimmedText = params.text?.trim();

      if (strategy === 'cache' && trimmedText) {
        const outcome = await sendMessageCache({ text: trimmedText }, context);
        if (outcome.kind === 'hit' || outcome.kind === 'queued') return true;
        if (outcome.kind === 'failed') return false;
      }

      if (strategy === 'offline') {
        return sendMessageOffline({ text: trimmedText, imageUri: params.imageUri }, context);
      }

      if (strategy === 'audio') {
        return runWithSending(() =>
          sendMessageAudio(
            { id: params.id, audioUri: params.audioUri, audioBlob: params.audioBlob },
            context,
          ),
        );
      }

      return runWithSending(() =>
        sendMessageStreaming(
          { id: params.id, text: trimmedText, imageUri: params.imageUri, isFirstTurn },
          context,
        ),
      );
    },
    [
      locale,
      museumMode,
      museumName,
      guideLevel,
      sessionId,
      isOffline,
      isConnected,
      isLowData,
      locationString,
      audioDescriptionMode,
      contentPreferences,
      imageFallbackLabel,
      audioFallbackLabel,
      enqueue,
      cacheLookup,
      cacheStore,
      classifyText,
      setError,
      runWithSending,
    ],
  );

  const dropRefusedMessage = useCallback(({ id }: ChatUiMessage) => {
    dropRefusedQuestion(id);
    setMessages((prev) => prev.filter((message) => message.id !== id));
  }, []);

  const retryMessage = useCallback(
    (failedMessage: ChatUiMessage) => {
      if (isSendingRef.current) return;
      setMessages((prev) => prev.filter((m) => m.id !== failedMessage.id));
      const imageUri = failedMessage.image?.url;
      void sendMessage({
        id: failedMessage.id,
        text: failedMessage.hasFallbackText ? undefined : failedMessage.text || undefined,
        imageUri,
        ...failedMessage.voice,
      }).then(async (isSent) => {
        if (!isSent) {
          setMessages((prev) =>
            prev.some(({ id }) => id === failedMessage.id)
              ? prev
              : appendMessage(prev, failedMessage),
          );
          return;
        }
        dropRefusedQuestion(failedMessage.id);
        if (isConnected && imageUri && isPersistedOfflineImage(imageUri)) await loadSession();
      });
    },
    [sendMessage, isConnected, loadSession],
  );

  const refreshMessageImageUrl = useCallback(async (messageId: string) => {
    const signed = await chatApi.getMessageImageUrl(messageId);
    setMessages((prev) =>
      prev.map((message) => (message.id === messageId ? { ...message, image: signed } : message)),
    );
    return signed;
  }, []);

  const clearDailyLimit = useCallback(() => {
    setDailyLimitReached(false);
  }, []);

  const isEmpty = messages.length === 0;
  const hasQueuedMessage = messages.some(({ id }) => isQueued(id));

  const last = messages.at(-1);
  const lastAssistantPending =
    isSending && (!last || last.role === 'user' || (last.role === 'assistant' && !last.text));

  return {
    messages,
    isEmpty,
    isLoading,
    hasLoaded,
    isSending,
    hasQueuedMessage,
    hasLocation: locationString !== undefined,
    deliveredId,
    isOffline,
    pendingCount,
    error,
    clearError: () => {
      setError(null);
    },
    dailyLimitReached,
    clearDailyLimit,
    reload: loadSession,
    sendMessage,
    retryMessage,
    dropRefusedMessage,
    refreshMessageImageUrl,
    locale,
    museumMode,
    sessionTitle,
    museumName,
    isWalkMode,
    lastAssistantPending,
  };
};
