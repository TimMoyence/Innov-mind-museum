import { memo, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';

import type { ChatUiEnrichedImage } from '@/features/chat/application/chatSessionLogic.pure';
import { fadeIn } from '@/shared/ui/fadeIn';
import { useReducedMotion } from '@/shared/ui/hooks/useReducedMotion';
import { useTheme } from '@/shared/ui/ThemeContext';
import { radius } from '@/shared/ui/tokens';

interface AnswerImageProps {
  image: ChatUiEnrichedImage;
  onPress: () => void;
}

export const AnswerImage = memo(function AnswerImage({ image, onPress }: AnswerImageProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [hasFailed, setHasFailed] = useState(false);

  if (hasFailed) return null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="imagebutton"
      accessibilityLabel={image.caption}
      accessibilityHint={t('chat.viewFullscreen')}
      style={[styles.frame, { backgroundColor: theme.surface }]}
    >
      <Animated.View style={[styles.fill, { opacity }]}>
        <Image
          testID="answer-image"
          source={{ uri: image.thumbnailUrl }}
          style={styles.fill}
          contentFit="cover"
          contentPosition="top"
          cachePolicy="memory-disk"
          onLoad={() => {
            fadeIn(opacity, reduceMotion, 300);
          }}
          onError={() => {
            setHasFailed(true);
          }}
        />
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius['4xl'],
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
});
