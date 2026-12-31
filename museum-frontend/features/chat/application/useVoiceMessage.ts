import { useCallback, useEffect, useState } from 'react';

import { useVoiceDisclosure } from '@/features/chat/hooks/useVoiceDisclosure';
import type { useBottomSheetRouter } from '@/features/chat/ui/bottom-sheet-router';
import type { SendAttempt } from './chatSessionStrategies.pure';
import { useAudioRecorder } from './useAudioRecorder';

interface VoiceMessageParams {
  sessionId: string;
  locale: string;
  isAiBlocked: boolean;
  openSheet: ReturnType<typeof useBottomSheetRouter>['open'];
  sendMessage: (attempt: SendAttempt) => Promise<boolean>;
}

export const useVoiceMessage = ({
  sessionId,
  locale,
  isAiBlocked,
  openSheet,
  sendMessage,
}: VoiceMessageParams) => {
  const { phase, readStatus, startRecording, finishRecording, cancelRecording } =
    useAudioRecorder();
  const { shouldShowDisclosure, isAcknowledged, acknowledge } = useVoiceDisclosure(sessionId);
  const [isRequested, setIsRequested] = useState(false);

  const requestVoice = useCallback(() => {
    setIsRequested(true);
  }, []);

  const isIntroDue = isRequested && !isAiBlocked && shouldShowDisclosure;
  useEffect(() => {
    if (!isIntroDue) return;
    openSheet('voice-intro', { locale, onAcknowledge: () => void acknowledge() });
  }, [isIntroDue, locale, acknowledge, openSheet]);

  const isReady = isRequested && !isAiBlocked && isAcknowledged;
  useEffect(() => {
    if (!isReady) return;
    void startRecording().finally(() => {
      setIsRequested(false);
    });
  }, [isReady, startRecording]);

  const sendVoice = useCallback(async () => {
    const clip = await finishRecording();
    if (clip) await sendMessage(clip);
  }, [finishRecording, sendMessage]);

  return {
    phase,
    isListening: (isRequested && !isAiBlocked) || phase !== 'idle',
    readStatus,
    requestVoice,
    sendVoice,
    cancelVoice: cancelRecording,
  };
};
