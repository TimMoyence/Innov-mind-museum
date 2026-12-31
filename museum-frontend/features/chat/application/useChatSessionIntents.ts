import { useEffect, useRef } from 'react';
import * as Haptics from 'expo-haptics';

export type ChatTool = 'camera' | 'audio' | 'attach';

interface ChatSessionIntentsParams {
  intent: string | undefined;
  isBusy: boolean;
  error: string | null;
  tools: Record<ChatTool, () => void>;
}

const isTool = (intent: string | undefined): intent is ChatTool =>
  intent === 'camera' || intent === 'audio' || intent === 'attach';

export const useChatSessionIntents = ({
  intent,
  isBusy,
  error,
  tools,
}: ChatSessionIntentsParams): void => {
  const isDoneRef = useRef(false);

  useEffect(() => {
    if (error) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }, [error]);

  useEffect(() => {
    if (isBusy || isDoneRef.current || !isTool(intent)) return;
    isDoneRef.current = true;
    tools[intent]();
  }, [intent, isBusy, tools]);
};
