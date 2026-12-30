import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { ImageFullscreenModal } from '@/features/chat/ui/ImageFullscreenModal';
import { forceOpaque } from '@/shared/ui/colorUtils';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

import { FeedbackSection, ImageSection } from './bubbleSections';

interface UserMessageProps {
  message: ChatUiMessage;
  locale: string;
  onImageError: (messageId: string) => void;
  onRetry?: (message: ChatUiMessage) => void;
}

export const UserMessage = ({ message, locale, onImageError, onRetry }: UserMessageProps) => {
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
});
