import { memo, useEffect, useState } from 'react';
import { Animated } from 'react-native';

import { MarkdownBubble } from '@/features/chat/ui/MarkdownBubble';

const REVEAL_MS = 700;

interface AnswerTextProps {
  messageId: string;
  text: string;
  isArriving: boolean;
  onRevealed?: (messageId: string) => void;
  onLinkPress?: (url: string) => boolean;
}

export const AnswerText = memo(function AnswerText({
  messageId,
  text,
  isArriving,
  onRevealed,
  onLinkPress,
}: AnswerTextProps) {
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isArriving) return;
    const reveal = Animated.timing(opacity, {
      toValue: 1,
      duration: REVEAL_MS,
      useNativeDriver: true,
    });
    reveal.start(() => {
      onRevealed?.(messageId);
    });
    return () => {
      reveal.stop();
    };
  }, [isArriving, messageId, onRevealed, opacity]);

  return (
    <Animated.View
      testID="answer-text"
      accessibilityLiveRegion="polite"
      style={isArriving ? { opacity } : null}
    >
      <MarkdownBubble text={text} onLinkPress={onLinkPress} />
    </Animated.View>
  );
});
