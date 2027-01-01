import React from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { ChatInput } from '@/features/chat/ui/ChatInput';
import { RoundButton } from '@/shared/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

interface ComposerProps {
  readonly text: string;
  readonly onChangeText: (text: string) => void;
  readonly onSend: () => void;
  readonly isSending: boolean;
  readonly disabled?: boolean;
  readonly isMicDisabled?: boolean;
  readonly imageUri?: string | null;
  readonly isPhotoPending?: boolean;
  readonly onClearImage?: () => void;
  readonly onSpeak: () => void;
  readonly onOpenAttachments: () => void;
}

export const Composer = React.memo(function Composer({
  text,
  onChangeText,
  onSend,
  isSending,
  disabled = false,
  isMicDisabled = disabled,
  imageUri,
  isPhotoPending = false,
  onClearImage,
  onSpeak,
  onOpenAttachments,
}: ComposerProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const isBusy = isSending || isPhotoPending;

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder },
      ]}
    >
      <RoundButton
        testID="composer-attach-button"
        icon="add"
        label={t('chat.composer.a11y.open_attachments')}
        hint={t('chat.composer.a11y.open_attachments_hint')}
        onPress={onOpenAttachments}
        isDisabled={isPhotoPending || disabled}
      />
      <ChatInput
        value={text}
        onChangeText={onChangeText}
        disabled={disabled}
        imageUri={imageUri}
        isPhotoPending={isPhotoPending}
        onClearImage={onClearImage}
      />
      {text.trim() || imageUri ? (
        <RoundButton
          testID="send-button"
          icon="arrow-up"
          label={t('a11y.chat.send')}
          hint={t('a11y.chat.send_hint')}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onSend();
          }}
          isDisabled={isBusy || disabled}
          isMain
        />
      ) : (
        <RoundButton
          testID="composer-mic-button"
          icon="mic"
          label={t('chat.composer.a11y.mic')}
          onPress={onSpeak}
          isDisabled={isBusy || isMicDisabled}
          isMain
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space['1.5'],
    marginTop: semantic.screen.gapSmall,
    padding: space['1.5'],
    borderRadius: 30,
    borderWidth: semantic.input.borderWidth,
  },
});
