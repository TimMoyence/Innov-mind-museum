import { StyleSheet, View } from 'react-native';

import { SkeletonChatBubble } from '@/shared/ui/SkeletonChatBubble';
import { semantic } from '@/shared/ui/tokens';

import { ChatMessageList, type ChatMessageListProps } from './ChatMessageList';

interface ChatSessionSurfaceProps extends ChatMessageListProps {
  isLoading: boolean;
}

export const ChatSessionSurface = ({ isLoading, ...list }: ChatSessionSurfaceProps) => (
  <View style={styles.surface}>
    {isLoading && list.messages.length === 0 ? (
      <>
        <SkeletonChatBubble alignSelf="flex-start" />
        <SkeletonChatBubble alignSelf="flex-end" />
        <SkeletonChatBubble alignSelf="flex-start" />
      </>
    ) : (
      <ChatMessageList {...list} />
    )}
  </View>
);

const styles = StyleSheet.create({
  surface: {
    flex: 1,
    paddingVertical: semantic.form.gap,
  },
});
