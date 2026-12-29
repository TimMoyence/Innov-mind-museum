import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';

import {
  findLastAssistantMessage,
  isRenderableAssistantContent,
} from '@/features/chat/application/chatSessionLogic.pure';
import type { ChatPipelinePhase } from '@/features/chat/application/phases';
import { useAnswerArrival } from '@/features/chat/application/useAnswerArrival';
import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { useMessageActions } from '@/features/chat/application/useMessageActions';
import { useMessageFeedback } from '@/features/chat/application/useMessageFeedback';
import { useReadAloud } from '@/features/chat/application/useReadAloud';
import type { SpeechState } from '@/features/chat/ui/AssistantMetaActions';
import { useBottomSheetRouter } from '@/features/chat/ui/bottom-sheet-router';
import { ChatMessageBubble } from '@/features/chat/ui/ChatMessageBubble';
import { RecommendationChips } from '@/features/chat/ui/RecommendationChips';
import { StatusIndicator } from '@/features/chat/ui/StatusIndicator';
import { TypingPlaceholder } from '@/features/chat/ui/TypingPlaceholder';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useKeyboardVisible } from '@/shared/ui/hooks/useKeyboardVisible';
import { useReducedMotion } from '@/shared/ui/hooks/useReducedMotion';
import { useScreenReader } from '@/shared/ui/hooks/useScreenReader';
import { semantic, space } from '@/shared/ui/tokens';

export interface ChatMessageListProps {
  messages: ChatUiMessage[];
  isSending: boolean;
  isStreaming?: boolean;
  isWalkMode?: boolean;
  isFollowUpDisabled?: boolean;
  isListening?: boolean;
  deliveredId?: string;
  locale: string;
  onRecommendationPress: (text: string) => void;
  onCamera: () => void;
  onImageError: (messageId: string) => void;
  onReport: (messageId: string) => void;
  onLinkPress?: (url: string) => boolean;
  onRetry?: (message: ChatUiMessage) => void;
  isAssistantPending?: boolean;
  currentPhase?: ChatPipelinePhase | null;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

const SCROLL_DELAY_MS = 100;

const openArtwork = (message: ChatUiMessage) => {
  const detected = message.metadata?.detectedArtwork;
  if (!detected?.artworkId) return;
  router.push({
    pathname: '/museum-detail',
    params: { name: detected.museum ?? '', artworkId: detected.artworkId },
  });
};

const isPendingAnswer = ({ role, text, metadata }: ChatUiMessage): boolean =>
  role === 'assistant' && !isRenderableAssistantContent(text, metadata);

export const ChatMessageList = ({
  messages,
  isSending,
  isStreaming = false,
  isWalkMode = false,
  isFollowUpDisabled = false,
  isListening = false,
  deliveredId,
  locale,
  onRecommendationPress,
  onCamera,
  onImageError,
  onReport,
  onLinkPress,
  onRetry,
  isAssistantPending = false,
  currentPhase = null,
  onScroll,
}: ChatMessageListProps) => {
  const { t } = useTranslation();
  const keyboardVisible = useKeyboardVisible();
  const reduceMotion = useReducedMotion();
  const hasScreenReader = useScreenReader();
  const canAnimate = !reduceMotion && !hasScreenReader;
  const listRef = useRef<FlashListRef<ChatUiMessage>>(null);
  const { copyText, shareText } = useMessageActions();
  const { feedbackById, sendFeedback } = useMessageFeedback();
  const { open: openSheet } = useBottomSheetRouter();
  const { arrived, arrivedId, revealingId, markRevealed } = useAnswerArrival({
    messages,
    isSending,
    deliveredId,
    canAnimate,
  });
  const tts = useReadAloud({ arrived, locale, isListening });
  const [unfoldedIds, setUnfoldedIds] = useState<ReadonlySet<string>>(() => new Set());

  const lastAssistantId = useMemo(() => findLastAssistantMessage(messages)?.id, [messages]);
  const lastIndex = messages.length - 1;
  const lastId = messages[lastIndex]?.id;
  const isAnswerArrival = lastId !== undefined && lastId === arrivedId;

  useEffect(() => {
    if (lastIndex < 0) return;
    const timer = setTimeout(() => {
      if (isAnswerArrival) {
        void listRef.current?.scrollToIndex({ index: lastIndex, viewPosition: 0, animated: true });
      } else {
        listRef.current?.scrollToEnd({ animated: true });
      }
    }, SCROLL_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [lastId, lastIndex, isAnswerArrival]);

  const unfold = useCallback((messageId: string) => {
    setUnfoldedIds((previous) => new Set([...previous, messageId]));
  }, []);

  const openMenu = useCallback(
    (messageId: string) => {
      openSheet('context-menu', {
        feedback: feedbackById.get(messageId) ?? null,
        onFeedback: (value) => {
          sendFeedback(messageId, value).catch(() => undefined);
        },
        onReport: () => {
          onReport(messageId);
        },
      });
    },
    [openSheet, feedbackById, sendFeedback, onReport],
  );

  const speechOf = (messageId: string): SpeechState => {
    if (tts.skippedLowDataMessageId === messageId) return 'low-data';
    if (tts.failedMessageId === messageId) return 'failed';
    if (tts.activeMessageId !== messageId) return 'idle';
    if (tts.isLoading) return 'loading';
    return tts.isPlaying ? 'playing' : 'idle';
  };

  const renderItem = ({ item }: { item: ChatUiMessage }) => {
    if (isPendingAnswer(item)) return null;
    const followUps =
      item.id === lastAssistantId && !isWalkMode ? (item.metadata?.recommendations ?? []) : [];

    return (
      <View style={styles.message}>
        <ChatMessageBubble
          message={item}
          locale={locale}
          isArriving={item.id === revealingId && canAnimate}
          isUnfolded={unfoldedIds.has(item.id)}
          speech={speechOf(item.id)}
          onImageError={onImageError}
          onRevealed={markRevealed}
          onUnfold={unfold}
          isReadAloud={tts.isReadAloud}
          onToggleSpeech={tts.toggleSpeech}
          onCopy={copyText}
          onShare={shareText}
          onOpenMenu={openMenu}
          onLinkPress={onLinkPress}
          onRetry={onRetry}
          onArtworkPress={openArtwork}
        />
        <RecommendationChips
          recommendations={followUps}
          onPress={onRecommendationPress}
          disabled={isFollowUpDisabled}
        />
      </View>
    );
  };

  const showStatusIndicator = isSending && !isStreaming && currentPhase !== null;

  return (
    <FlashList
      testID="message-list"
      ref={listRef}
      data={messages}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      getItemType={getMessageType}
      contentContainerStyle={styles.listContent}
      onScroll={onScroll}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={t('a11y.chat.messages_list')}
      accessibilityRole="list"
      ListEmptyComponent={
        <EmptyState
          variant="chat"
          title={t('empty.chat.title')}
          description={t('empty.chat.description')}
          primaryAction={{
            label: t('empty.chat.actionLabel'),
            onPress: onCamera,
            iconName: 'camera-outline',
          }}
          footnote={t('ai_disclosure.chat_footer')}
          compact={keyboardVisible}
          testID="chat-empty-state"
        />
      }
      ListFooterComponent={
        <>
          <TypingPlaceholder visible={isAssistantPending} testID="chat-assistant-pending" />
          {showStatusIndicator ? <StatusIndicator phase={currentPhase} /> : null}
        </>
      }
      ItemSeparatorComponent={ItemSeparator}
    />
  );
};

const getMessageType = (item: ChatUiMessage): string => item.role;

const ItemSeparator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: semantic.screen.padding,
  },
  message: {
    gap: space['2'],
  },
  separator: {
    height: space['5'],
  },
});
