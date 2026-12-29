import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import { GlassCard } from '@/shared/ui/GlassCard';
import { SkeletonChatBubble } from '@/shared/ui/SkeletonChatBubble';

import { ChatMessageList, type ChatMessageListProps } from './ChatMessageList';

interface ChatSessionSurfaceProps extends ChatMessageListProps {
  isLoading: boolean;
  surfaceStyle: StyleProp<ViewStyle>;
  skeletonStyle: StyleProp<ViewStyle>;
}

export const ChatSessionSurface = ({
  isLoading,
  surfaceStyle,
  skeletonStyle,
  ...list
}: ChatSessionSurfaceProps) => (
  <GlassCard style={surfaceStyle} intensity={42}>
    {isLoading && list.messages.length === 0 ? (
      <View style={skeletonStyle}>
        <SkeletonChatBubble alignSelf="flex-start" />
        <SkeletonChatBubble alignSelf="flex-end" />
        <SkeletonChatBubble alignSelf="flex-start" />
      </View>
    ) : (
      <ChatMessageList {...list} />
    )}
  </GlassCard>
);
