import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '@/shared/ui/GlassCard';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, radius, surfaceColors } from '@/shared/ui/tokens';

interface ChatInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  isSending: boolean;
  disabled?: boolean;
  imageUri?: string | null;
  onClearImage?: () => void;
}

export const ChatInput = ({
  value,
  onChangeText,
  onSend,
  isSending,
  disabled = false,
  imageUri,
  onClearImage,
}: ChatInputProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const sendBlocked = isSending || disabled;

  return (
    <GlassCard style={styles.inputRow} intensity={56}>
      {imageUri ? (
        <View style={styles.thumbWrap}>
          <Image
            source={{ uri: imageUri }}
            style={[styles.thumb, { borderColor: theme.inputBorder }]}
            contentFit="cover"
            cachePolicy="memory"
          />
          <Pressable
            style={[styles.thumbDismiss, { backgroundColor: theme.error }]}
            onPress={onClearImage}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('chat.remove_image')}
          >
            <Ionicons name="close" size={12} color={surfaceColors.default} />
          </Pressable>
        </View>
      ) : null}
      <TextInput
        style={[
          styles.input,
          {
            borderColor: theme.inputBorder,
            backgroundColor: theme.inputBackground,
            color: theme.textPrimary,
          },
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={t('chatInput.placeholder')}
        placeholderTextColor={theme.textSecondary}
        multiline
        editable={!disabled}
        testID="chat-input"
        accessibilityLabel={t('a11y.chat.message_input')}
      />
      <Pressable
        style={[styles.sendButton, { backgroundColor: theme.primary }]}
        onPress={() => {
          if (sendBlocked) return;
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onSend();
        }}
        accessibilityState={{ disabled: sendBlocked }}
        testID="send-button"
        accessibilityRole="button"
        accessibilityLabel={t('a11y.chat.send')}
        accessibilityHint={t('a11y.chat.send_hint')}
      >
        {isSending ? (
          <ActivityIndicator color={theme.primaryContrast} />
        ) : (
          <Ionicons name="send" size={20} color={theme.primaryContrast} />
        )}
      </Pressable>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: semantic.chat.gap,
    marginTop: semantic.screen.gapSmall,
    padding: space['2'],
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: semantic.input.radius,
    borderWidth: semantic.input.borderWidth,
    paddingHorizontal: semantic.input.paddingCompact,
    paddingVertical: space['2.5'],
    writingDirection: 'auto',
  },
  sendButton: {
    borderRadius: radius.full,
    width: semantic.media.sendButtonSize,
    height: semantic.media.sendButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbWrap: {
    position: 'relative',
  },
  thumb: {
    width: semantic.chat.thumbnailSize,
    height: semantic.chat.thumbnailSize,
    borderRadius: radius.DEFAULT,
    borderWidth: semantic.input.borderWidth,
  },
  thumbDismiss: {
    position: 'absolute',
    top: -6,
    end: -6,
    width: space['5'],
    height: space['5'],
    borderRadius: radius.DEFAULT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
