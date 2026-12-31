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
import { UserMessage } from '@/features/chat/ui/UserMessage';
import type { components } from '@/shared/api/generated/openapi';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

import { FeedbackSection } from './bubbleSections';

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

const DeeperContext = ({
  text,
  isUnfolded,
  onUnfold,
  onLinkPress,
}: {
  text: string;
  isUnfolded: boolean;
  onUnfold: () => void;
  onLinkPress?: (url: string) => boolean;
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  if (isUnfolded) return <MarkdownBubble text={text} onLinkPress={onLinkPress} />;
  return (
    <Pressable
      onPress={onUnfold}
      accessibilityRole="button"
      accessibilityLabel={t('messageActions.learn_more')}
      style={styles.learnMore}
    >
      <Text style={[styles.learnMoreText, { color: theme.primary }]}>
        {t('messageActions.learn_more')}
      </Text>
    </Pressable>
  );
};

const AnswerBody = ({
  message: { id, text, metadata },
  isArriving = false,
  isUnfolded = false,
  isReadAloud = false,
  onRevealed,
  onUnfold,
  onLinkPress,
  onOpenImage,
}: ChatMessageBubbleProps & { onOpenImage: (image: FullscreenImage) => void }) => {
  const { images, deeperContext, sources } = metadata ?? {};
  const image = images?.[0];
  return (
    <>
      {image ? (
        <AnswerImage
          key={image.url}
          image={image}
          onPress={() => {
            onOpenImage(image);
          }}
        />
      ) : null}
      {text.trim() ? (
        <AnswerText
          messageId={id}
          text={text}
          isArriving={isArriving}
          isReadAloud={isReadAloud}
          onRevealed={onRevealed}
          onLinkPress={onLinkPress}
        />
      ) : null}
      {deeperContext ? (
        <DeeperContext
          text={deeperContext}
          isUnfolded={isUnfolded}
          onUnfold={() => onUnfold?.(id)}
          onLinkPress={onLinkPress}
        />
      ) : null}
      {sources ? <SourceCitation sources={sources} onLinkPress={onLinkPress} /> : null}
    </>
  );
};

const withMessage = (message: ChatUiMessage, action?: (message: ChatUiMessage) => unknown) =>
  action &&
  (() => {
    void action(message);
  });

const AnswerActions = ({
  message,
  speech = 'idle',
  onToggleSpeech,
  onCopy,
  onShare,
  openMenu,
}: ChatMessageBubbleProps & { openMenu?: () => void }) => {
  const hasText = message.text.trim() !== '';
  const isSpeakable = !message.cached && (hasText || Boolean(message.metadata?.imageDescription));
  return (
    <AssistantMetaActions
      speech={speech}
      onToggleSpeech={isSpeakable ? withMessage(message, onToggleSpeech) : undefined}
      onCopy={hasText ? withMessage(message, onCopy) : undefined}
      onShare={hasText ? withMessage(message, onShare) : undefined}
      onOpenMenu={openMenu}
    />
  );
};

const AssistantAnswer = (props: ChatMessageBubbleProps) => {
  const { message, onOpenMenu, onLinkPress } = props;
  const [fullscreen, setFullscreen] = useState<FullscreenView | null>(null);

  const { id, metadata, cached } = message;
  const { detectedArtwork: artwork, compareResults } = metadata ?? {};
  const matches = compareResults?.matches;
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
        <AnswerBody
          {...props}
          onOpenImage={(image) => {
            setFullscreen({ images: [image], index: 0 });
          }}
        />
      </Pressable>

      {artwork?.title ? (
        <ArtworkCard
          title={artwork.title}
          artist={artwork.artist}
          museum={artwork.museum}
          room={artwork.room}
          confidence={artwork.confidence}
          artworkId={artwork.artworkId}
          onPress={withMessage(message, props.onArtworkPress)}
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

      <AnswerActions {...props} openMenu={openMenu} />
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

const SHOWN_FIELDS = ['id', 'text', 'createdAt', 'metadata', 'sendFailed', 'cached'] as const;
const SHOWN_PROPS = [
  'locale',
  'isArriving',
  'isUnfolded',
  'speech',
  'isReadAloud',
  'onOpenMenu',
  'onToggleSpeech',
] as const;

const looksSame = (prev: ChatMessageBubbleProps, next: ChatMessageBubbleProps): boolean =>
  SHOWN_FIELDS.every((field) => prev.message[field] === next.message[field]) &&
  prev.message.image?.url === next.message.image?.url &&
  SHOWN_PROPS.every((prop) => prev[prop] === next[prop]);

export const ChatMessageBubble = memo(
  (props: ChatMessageBubbleProps) =>
    props.message.role === 'assistant' ? (
      <AssistantAnswer key={props.message.id} {...props} />
    ) : (
      <UserMessage key={props.message.id} {...props} />
    ),
  looksSame,
);
ChatMessageBubble.displayName = 'ChatMessageBubble';

const styles = StyleSheet.create({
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
