import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, radius, fontSize } from '@/shared/ui/tokens';

interface ChatInputProps {
  value: string;
  onChangeText: (text: string) => void;
  disabled?: boolean;
  imageUri?: string | null;
  isPhotoPending?: boolean;
  onClearImage?: () => void;
}

export const ChatInput = ({
  value,
  onChangeText,
  disabled = false,
  imageUri,
  isPhotoPending = false,
  onClearImage,
}: ChatInputProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const emptyHeight = semantic.media.sendButtonSize * Math.max(1, fontScale);

  return (
    <View style={styles.field}>
      {isPhotoPending ? (
        <ActivityIndicator
          testID="composer-photo-pending"
          style={styles.thumbWrap}
          color={theme.primary}
        />
      ) : null}
      {imageUri ? (
        <View style={styles.thumbWrap}>
          <Image
            testID="composer-photo"
            source={{ uri: imageUri }}
            style={styles.thumb}
            contentPosition="top"
            cachePolicy="memory"
          />
          <Pressable
            testID="composer-remove-photo"
            style={[styles.thumbDismiss, { backgroundColor: theme.error }]}
            onPress={onClearImage}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('chat.remove_image')}
          >
            <Ionicons name="close" size={12} color={theme.primaryContrast} />
          </Pressable>
        </View>
      ) : null}
      <TextInput
        style={[styles.input, { color: theme.textPrimary }, value ? null : { height: emptyHeight }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={t('chatInput.placeholder')}
        placeholderTextColor={theme.textSecondary}
        multiline
        editable={!disabled}
        testID="chat-input"
        accessibilityLabel={t('a11y.chat.message_input')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  field: {
    flex: 1,
    gap: space['2'],
  },
  input: {
    minHeight: semantic.media.sendButtonSize,
    maxHeight: 120,
    paddingHorizontal: space['1'],
    paddingVertical: space['2.5'],
    fontSize: fontSize.base,
    writingDirection: 'auto',
  },
  thumbWrap: {
    alignSelf: 'flex-start',
    paddingTop: space['1.5'],
    paddingEnd: space['1.5'],
  },
  thumb: {
    width: semantic.chat.thumbnailSize,
    height: semantic.chat.thumbnailSize,
    borderRadius: radius.DEFAULT,
  },
  thumbDismiss: {
    position: 'absolute',
    top: 0,
    end: 0,
    width: space['5'],
    height: space['5'],
    borderRadius: radius.DEFAULT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
