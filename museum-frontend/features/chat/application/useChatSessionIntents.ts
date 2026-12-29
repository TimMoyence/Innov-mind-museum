import { useEffect, useMemo, useRef } from 'react';
import * as Haptics from 'expo-haptics';

interface ChatSessionIntentsParams {
  intent: string | undefined;
  error: string | null;
  onTakePicture: () => Promise<void> | void;
  requestVoice: () => void;
}

interface ChatSessionIntents {
  initialIntent: 'camera' | 'audio' | null;
  isWalkMode: boolean;
}

export const useChatSessionIntents = (params: ChatSessionIntentsParams): ChatSessionIntents => {
  const initialIntent = useMemo<'camera' | 'audio' | null>(() => {
    if (params.intent === 'camera' || params.intent === 'audio') return params.intent;
    return null;
  }, [params.intent]);
  const isWalkMode = params.intent === 'walk';

  const intentHandledRef = useRef(false);

  useEffect(() => {
    if (params.error) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }, [params.error]);

  useEffect(() => {
    if (intentHandledRef.current || !initialIntent) return;
    intentHandledRef.current = true;
    if (initialIntent === 'camera') {
      void params.onTakePicture();
      return;
    }
    params.requestVoice();
  }, [initialIntent, params]);

  return { initialIntent, isWalkMode };
};
