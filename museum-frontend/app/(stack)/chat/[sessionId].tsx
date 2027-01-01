import { useCallback, useMemo } from 'react';
import { Keyboard, Pressable, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useChatSession } from '@/features/chat/application/useChatSession';
import {
  buildVisitSummary,
  findLastAssistantMessage,
} from '@/features/chat/application/chatSessionLogic.pure';
import { useImagePicker } from '@/features/chat/application/useImagePicker';
import { useCompareImagePicker } from '@/features/chat/application/useCompareImagePicker';
import { useMessageRetry } from '@/features/chat/application/useMessageRetry';
import { useCompareTrigger } from '@/features/chat/application/useCompareTrigger';
import { useAiConsent } from '@/features/chat/application/useAiConsent';
import { useVoiceMessage } from '@/features/chat/application/useVoiceMessage';
import { useMuseumPrefetch } from '@/features/museum/application/useMuseumPrefetch';
import { useChatSessionActions } from '@/features/chat/application/useChatSessionActions';
import { useChatSessionInputHandlers } from '@/features/chat/application/useChatSessionInputHandlers';
import { useChatSessionIntents } from '@/features/chat/application/useChatSessionIntents';
import { useChatSheets } from '@/features/chat/application/useChatSheets';
import { ChatHeader } from '@/features/chat/ui/ChatHeader';
import { ChatSessionSurface } from '@/features/chat/ui/ChatSessionSurface';
import { Composer } from '@/features/chat/ui/Composer';
import { VoiceCaptureModal } from '@/features/chat/ui/VoiceCaptureModal';
import { LowDataBadge } from '@/features/chat/ui/LowDataBadge';
import { BottomSheetRouter, useBottomSheetRouter } from '@/features/chat/ui/bottom-sheet-router';
import type { MusaiumDeeplink } from '@/features/chat/application/sanitizeCartelCode';
import { setSessionContext } from '@/features/chat/infrastructure/chatApi/metadata';
import { WalkSuggestionChips } from '@/features/chat/ui/WalkSuggestionChips';
import { ErrorState } from '@/shared/ui/ErrorState';
import { KeyboardPage } from '@/shared/ui/KeyboardPage';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';
import { styles } from './_styles/chatSession';

interface ChatNoticesProps {
  isWalkMode: boolean;
  compare: Pick<ReturnType<typeof useCompareTrigger>, 'isPending' | 'error'>;
  error: string | null;
  onDismissError: () => void;
}

const ChatNotices = ({ isWalkMode, compare, error, onDismissError }: ChatNoticesProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <>
      {isWalkMode ? (
        <Text
          testID="walk-mode-banner"
          style={[styles.walkBanner, { color: theme.primary }]}
          accessibilityRole="header"
        >
          {t('chat.walk.headerLabel')}
        </Text>
      ) : null}
      {compare.isPending ? (
        <Text
          testID="compare-status"
          style={[styles.recordingStatus, { color: theme.primary }]}
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
        >
          {t('chat.compare.title')}
        </Text>
      ) : null}
      {error ? <ErrorState title={error} onDismiss={onDismissError} testID="error-notice" /> : null}
      {compare.error ? <ErrorState title={compare.error} testID="compare-error-notice" /> : null}
    </>
  );
};

export default function ChatSessionScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    sessionId: string;
    intent?: string;
  }>();
  const sessionId = params.sessionId;
  const insets = useSafeAreaInsets();

  const bottomSheetRouter = useBottomSheetRouter();
  const openSheet = bottomSheetRouter.open;
  const closeSheet = bottomSheetRouter.close;
  const consent = useAiConsent();
  const isAiBlocked = !consent.consentResolved || consent.showAiConsent;

  const {
    messages,
    isEmpty,
    isLoading,
    hasLoaded,
    isSending,
    hasQueuedMessage,
    hasLocation,
    deliveredId,
    error,
    clearError,
    dailyLimitReached,
    clearDailyLimit,
    sendMessage,
    retryMessage,
    dropRefusedMessage,
    refreshMessageImageUrl,
    locale,
    sessionTitle,
    museumName,
    isWalkMode,
    lastAssistantPending,
    reload,
  } = useChatSession(sessionId);

  useMuseumPrefetch(museumName, locale);

  const voice = useVoiceMessage({ sessionId, locale, isAiBlocked, openSheet, sendMessage });

  const {
    selectedImage,
    isPhotoPending,
    setSelectedImage,
    onPickImage,
    onTakePicture,
    clearSelectedImage,
  } = useImagePicker();

  const { pickForCompare } = useCompareImagePicker();
  const compareLocale = locale === 'fr' ? 'fr' : 'en';
  const compare = useCompareTrigger({ sessionId, locale: compareLocale, reload });

  const onCompareImage = useCallback(() => {
    void (async () => {
      const image = await pickForCompare();
      if (image) compare.trigger(image);
    })();
  }, [pickForCompare, compare]);

  const onRetry = useMessageRetry({ dropRefusedMessage, retryMessage, compare });

  const lastAssistantMessage = useMemo(() => findLastAssistantMessage(messages), [messages]);

  const lastWalkSuggestions = useMemo(() => {
    if (!isWalkMode) return [];
    return lastAssistantMessage?.suggestions ?? [];
  }, [isWalkMode, lastAssistantMessage]);

  const visitSummary = useMemo(
    () => buildVisitSummary(messages, sessionTitle),
    [messages, sessionTitle],
  );

  const areFollowUpsBlocked = isSending || isAiBlocked || hasQueuedMessage;

  const inputHandlers = useChatSessionInputHandlers({
    sessionId,
    isEmpty,
    isAiBlocked,
    selectedImage,
    setSelectedImage,
    sendMessage,
  });

  const openBrowser = useCallback(
    (url: string) => {
      openSheet('browser', { url });
    },
    [openSheet],
  );

  const setBrowserUrlBridge = useCallback(
    (url: string | null) => {
      if (url) openBrowser(url);
      else closeSheet();
    },
    [openBrowser, closeSheet],
  );

  const sessionActions = useChatSessionActions({
    refreshMessageImageUrl,
    setBrowserUrl: setBrowserUrlBridge,
  });

  const openMenu = useChatSheets({
    router: bottomSheetRouter,
    consent,
    dailyLimitReached,
    clearDailyLimit,
    summary: isEmpty ? undefined : visitSummary,
  });

  const { sendOrKeep } = inputHandlers;
  const handleCartelScanned = useCallback(
    (payload: string | MusaiumDeeplink) => {
      if (typeof payload === 'string') {
        void sendOrKeep(t('chat.cartelScanner.lookup_template', { code: payload }));
        return;
      }
      void setSessionContext({
        sessionId,
        currentArtworkId: payload.artworkId,
        currentRoom: payload.roomId,
      }).catch(() => undefined);
      void sendOrKeep(t('chat.cartelScanner.detected_artwork.title'));
    },
    [sendOrKeep, t, sessionId],
  );

  const onOpenCartelScanner = useCallback(() => {
    openSheet('cartel-scanner', { onScanned: handleCartelScanned });
  }, [openSheet, handleCartelScanned]);

  const onOpenAttachments = useCallback(() => {
    openSheet('attachment-picker', {
      onPickImage: () => void onPickImage(),
      onTakePicture: () => void onTakePicture(),
      onOpenScanner: onOpenCartelScanner,
      onCompareImage,
    });
  }, [openSheet, onPickImage, onTakePicture, onOpenCartelScanner, onCompareImage]);

  useChatSessionIntents({
    intent: params.intent,
    isBusy: isAiBlocked || bottomSheetRouter.activeRoute !== null,
    error,
    tools: {
      camera: () => void onTakePicture(),
      audio: voice.requestVoice,
      attach: onOpenAttachments,
    },
  });

  return (
    <LiquidScreen
      contentStyle={[styles.screen, { paddingTop: insets.top + semantic.card.gapSmall }]}
    >
      <KeyboardPage>
        <Pressable onPress={Keyboard.dismiss} accessible={false}>
          <ChatHeader
            sessionTitle={sessionTitle}
            isClosing={inputHandlers.isClosing}
            onClose={() => {
              void inputHandlers.onClose();
            }}
            onOpenMenu={openMenu}
          />
        </Pressable>

        <LowDataBadge />

        <ChatNotices
          isWalkMode={isWalkMode}
          compare={compare}
          error={error}
          onDismissError={clearError}
        />

        <ChatSessionSurface
          isLoading={isLoading}
          messages={messages}
          isSending={isSending}
          locale={locale}
          isWalkMode={isWalkMode}
          isFollowUpDisabled={areFollowUpsBlocked}
          hasLoaded={hasLoaded}
          hasLocation={hasLocation}
          isListening={voice.isListening}
          deliveredId={deliveredId}
          onRecommendationPress={inputHandlers.sendFollowUp}
          onCamera={() => void onTakePicture()}
          onImageError={sessionActions.onMessageImageError}
          onReport={sessionActions.onReportMessage}
          onLinkPress={sessionActions.onMessageLinkPress}
          onRetry={onRetry}
          isAssistantPending={lastAssistantPending}
        />

        <WalkSuggestionChips
          suggestions={lastWalkSuggestions}
          onSelect={inputHandlers.sendFollowUp}
          disabled={areFollowUpsBlocked}
        />

        <Pressable onPress={Keyboard.dismiss} accessible={false}>
          <Composer
            text={inputHandlers.text}
            onChangeText={inputHandlers.setText}
            onSend={() => void inputHandlers.onSend()}
            isSending={isSending}
            disabled={isAiBlocked}
            isMicDisabled={consent.showAiConsent}
            imageUri={selectedImage}
            isPhotoPending={isPhotoPending}
            onClearImage={clearSelectedImage}
            onSpeak={voice.requestVoice}
            onOpenAttachments={onOpenAttachments}
          />
        </Pressable>
      </KeyboardPage>

      <BottomSheetRouter />

      {voice.phase === 'idle' ? null : (
        <VoiceCaptureModal
          phase={voice.phase}
          isSendDisabled={isSending}
          readStatus={voice.readStatus}
          onSend={() => void voice.sendVoice()}
          onCancel={voice.cancelVoice}
        />
      )}
    </LiquidScreen>
  );
}
