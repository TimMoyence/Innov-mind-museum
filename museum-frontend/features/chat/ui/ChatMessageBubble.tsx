import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { AnswerImage } from '@/features/chat/ui/AnswerImage';
import { AnswerText } from '@/features/chat/ui/AnswerText';
import { ArtworkCard } from '@/features/chat/ui/ArtworkCard';
import { AssistantMetaActions, type SpeechState } from '@/features/chat/ui/AssistantMetaActions';
import { compareMatchCredit } from '@/features/chat/ui/ImageCompareCard';
import { ImageCompareCarousel } from '@/features/chat/ui/ImageCompareCarousel';
import { ImageFullscreenModal } from '@/features/chat/ui/ImageFullscreenModal';
import type { FullscreenImage } from '@/features/chat/ui/ImageFullscreenModal';
import { MarkdownBubble } from '@/features/chat/ui/MarkdownBubble';
import { SourceCitation } from '@/features/chat/ui/SourceCitation';
import type { components } from '@/shared/api/generated/openapi';
import { forceOpaque } from '@/shared/ui/colorUtils';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

import { FeedbackSection, ImageSection } from './bubbleSections';

interface ChatMessageBubbleProps {
  message: ChatUiMessage;
  locale: string;
  isArriving?: boolean;
  isUnfolded?: boolean;
  speech?: SpeechState;
  isReadAloud?: boolean;
  onImageError: (messageId: string) => void;
  onRevealed?: (messageId: string) => void;
  onUnfold?: (messageId: string) => void;
  onToggleSpeech?: (message: ChatUiMessage) => Promise<unknown>;
  onCopy?: (message: ChatUiMessage) => Promise<void>;
  onShare?: (message: ChatUiMessage) => Promise<void>;
  onOpenMenu?: (messageId: string) => void;
  onLinkPress?: (url: string) => boolean;
  onRetry?: (message: ChatUiMessage) => void;
  onArtworkPress?: (message: ChatUiMessage) => void;
}

type CompareMatch = components['schemas']['CompareMatch'];

interface FullscreenView {
  images: readonly FullscreenImage[];
  index: number;
}

const compareMatchImage = (match: CompareMatch): FullscreenImage => ({
  url: match.imageUrl,
  caption: compareMatchCredit(match),
  attribution: match.attribution,
});

const UserMessage = ({
  message,
  locale,
  onImageError,
  onRetry,
}: Pick<ChatMessageBubbleProps, 'message' | 'locale' | 'onImageError' | 'onRetry'>) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);

  return (
    <View>
      <View
        testID="chat-bubble-user"
        style={[
          styles.userBubble,
          { backgroundColor: forceOpaque(theme.userBubble), borderColor: theme.userBubbleBorder },
        ]}
        accessibilityRole="text"
        accessibilityLabel={t('a11y.chat.user_message')}
      >
        <Text style={[styles.userText, { color: theme.primaryContrast }]}>{message.text}</Text>
        {message.image?.url ? (
          <Pressable
            onPress={() => {
              setIsPhotoOpen(true);
            }}
            accessibilityRole="imagebutton"
          >
            <ImageSection
              messageId={message.id}
              url={message.image.url}
              expiresAt={message.image.expiresAt}
              onImageError={onImageError}
            />
          </Pressable>
        ) : null}
        <Text style={[styles.timestamp, { color: theme.primaryContrast }]}>
          {new Date(message.createdAt).toLocaleTimeString(locale || undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
      <FeedbackSection message={message} onRetry={onRetry} />
      {message.image?.url && isPhotoOpen ? (
        <ImageFullscreenModal
          images={[{ url: message.image.url, cacheKey: message.id, caption: '' }]}
          initialIndex={0}
          visible
          onClose={() => {
            setIsPhotoOpen(false);
          }}
        />
      ) : null}
    </View>
  );
};

const AssistantAnswer = ({
  message,
  isArriving = false,
  isUnfolded = false,
  speech = 'idle',
  isReadAloud = false,
  onRevealed,
  onUnfold,
  onToggleSpeech,
  onCopy,
  onShare,
  onOpenMenu,
  onLinkPress,
  onArtworkPress,
}: ChatMessageBubbleProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [fullscreen, setFullscreen] = useState<FullscreenView | null>(null);

  const { id, text, metadata, cached = false } = message;
  const image = metadata?.images?.[0];
  const artwork = metadata?.detectedArtwork;
  const matches = metadata?.compareResults?.matches;
  const hasText = text.trim() !== '';
  const openMenu =
    onOpenMenu && !cached
      ? () => {
          onOpenMenu(id);
        }
      : undefined;

  return (
    <View>
      <Pressable
        testID="chat-bubble-assistant"
        style={styles.answer}
        onLongPress={
          openMenu
            ? () => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                openMenu();
              }
            : undefined
        }
        accessible={false}
      >
        {image ? (
          <AnswerImage
            key={image.url}
            image={image}
            onPress={() => {
              setFullscreen({ images: [image], index: 0 });
            }}
          />
        ) : null}
        {hasText ? (
          <AnswerText
            messageId={id}
            text={text}
            isArriving={isArriving}
            isReadAloud={isReadAloud}
            onRevealed={onRevealed}
            onLinkPress={onLinkPress}
          />
        ) : null}
        {metadata?.deeperContext && isUnfolded ? (
          <MarkdownBubble text={metadata.deeperContext} onLinkPress={onLinkPress} />
        ) : null}
        {metadata?.deeperContext && !isUnfolded ? (
          <Pressable
            onPress={() => {
              onUnfold?.(id);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('messageActions.learn_more')}
            style={styles.learnMore}
          >
            <Text style={[styles.learnMoreText, { color: theme.primary }]}>
              {t('messageActions.learn_more')}
            </Text>
          </Pressable>
        ) : null}
        {metadata?.sources ? (
          <SourceCitation sources={metadata.sources} onLinkPress={onLinkPress} />
        ) : null}
      </Pressable>

      {artwork?.title ? (
        <ArtworkCard
          title={artwork.title}
          artist={artwork.artist}
          museum={artwork.museum}
          room={artwork.room}
          confidence={artwork.confidence}
          artworkId={artwork.artworkId}
          onPress={
            onArtworkPress
              ? () => {
                  onArtworkPress(message);
                }
              : undefined
          }
        />
      ) : null}

      {matches ? (
        <ImageCompareCarousel
          matches={matches}
          onMatchPress={(qid) => {
            const index = matches.findIndex((match) => match.qid === qid);
            if (index >= 0) setFullscreen({ images: matches.map(compareMatchImage), index });
          }}
        />
      ) : null}

      <AssistantMetaActions
        speech={speech}
        onToggleSpeech={
          onToggleSpeech && !cached && (hasText || metadata?.imageDescription)
            ? () => {
                void onToggleSpeech(message);
              }
            : undefined
        }
        onCopy={
          onCopy && hasText
            ? () => {
                void onCopy(message);
              }
            : undefined
        }
        onShare={
          onShare && hasText
            ? () => {
                void onShare(message);
              }
            : undefined
        }
        onOpenMenu={openMenu}
      />
      <FeedbackSection message={message} />

      {fullscreen ? (
        <ImageFullscreenModal
          images={fullscreen.images}
          initialIndex={fullscreen.index}
          visible
          onLinkPress={onLinkPress}
          onClose={() => {
            setFullscreen(null);
          }}
        />
      ) : null}
    </View>
  );
};

export const ChatMessageBubble = memo(
  (props: ChatMessageBubbleProps) =>
    props.message.role === 'assistant' ? (
      <AssistantAnswer key={props.message.id} {...props} />
    ) : (
      <UserMessage key={props.message.id} {...props} />
    ),
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.text === next.message.text &&
    prev.message.createdAt === next.message.createdAt &&
    prev.message.metadata === next.message.metadata &&
    prev.message.image?.url === next.message.image?.url &&
    prev.message.sendFailed === next.message.sendFailed &&
    prev.message.cached === next.message.cached &&
    prev.locale === next.locale &&
    prev.isArriving === next.isArriving &&
    prev.isUnfolded === next.isUnfolded &&
    prev.speech === next.speech &&
    prev.isReadAloud === next.isReadAloud &&
    prev.onOpenMenu === next.onOpenMenu &&
    prev.onToggleSpeech === next.onToggleSpeech,
);
ChatMessageBubble.displayName = 'ChatMessageBubble';

const styles = StyleSheet.create({
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    gap: semantic.chat.gap,
    padding: semantic.chat.bubblePadding,
    borderRadius: semantic.chat.bubbleRadius,
    borderWidth: semantic.input.borderWidth,
  },
  userText: {
    fontSize: fontSize.base,
  },
  timestamp: {
    alignSelf: 'flex-end',
    fontSize: semantic.chat.timestampSize,
    opacity: 0.8,
  },
  answer: {
    gap: semantic.chat.bubblePadding,
  },
  learnMore: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 44,
  },
  learnMoreText: {
    fontSize: fontSize.base,
    fontWeight: '600',
  },
});
