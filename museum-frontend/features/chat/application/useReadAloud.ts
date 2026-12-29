import { useCallback, useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { toSpokenText, type ChatUiMessage } from './chatSessionLogic.pure';
import { useTextToSpeech } from './useTextToSpeech';

interface ReadAloudParams {
  arrived: ChatUiMessage | null;
  locale: string;
  isListening: boolean;
}

export const useReadAloud = ({ arrived, locale, isListening }: ReadAloudParams) => {
  const { enabled: isReadAloud } = useAudioDescriptionMode();
  const speech = useTextToSpeech();
  const { togglePlayback, stopPlayback } = speech;

  const toggleSpeech = useCallback(
    async ({ id, text, metadata }: ChatUiMessage): Promise<boolean> => {
      if (isListening) return false;
      if (text.trim()) return togglePlayback(id);
      const description = metadata?.imageDescription;
      if (!description) return false;
      return togglePlayback(id, { text: description, language: locale });
    },
    [togglePlayback, locale, isListening],
  );

  useEffect(() => {
    if (!isReadAloud || isListening) stopPlayback();
  }, [isReadAloud, isListening, stopPlayback]);

  const deliver = useEffectEvent(async (answer: ChatUiMessage) => {
    if (isListening) return;
    if (isReadAloud && !answer.cached && (await toggleSpeech(answer))) return;
    if (answer.text && (isReadAloud || Platform.OS === 'ios')) {
      AccessibilityInfo.announceForAccessibility(toSpokenText(answer.text));
    }
  });

  useEffect(() => {
    if (arrived) void deliver(arrived);
  }, [arrived]);

  return { ...speech, isReadAloud, toggleSpeech };
};
