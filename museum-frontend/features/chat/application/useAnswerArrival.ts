import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import {
  isRenderableAssistantContent,
  toSpokenText,
  type ChatUiMessage,
} from './chatSessionLogic.pure';

interface AnswerArrivalParams {
  messages: readonly ChatUiMessage[];
  isSending: boolean;
  canAnimate: boolean;
}

export const useAnswerArrival = ({ messages, isSending, canAnimate }: AnswerArrivalParams) => {
  const [knownIds, setKnownIds] = useState(() => new Set(messages.map(({ id }) => id)));
  const [wasSending, setWasSending] = useState(isSending);
  const [arrived, setArrived] = useState<ChatUiMessage | null>(null);
  const [revealedId, setRevealedId] = useState<string | null>(null);

  const unseen = messages.filter(({ id }) => !knownIds.has(id));
  if (unseen.length > 0) {
    setKnownIds(new Set([...knownIds, ...unseen.map(({ id }) => id)]));
    const answer = unseen.find(
      ({ role, text, metadata, cached }) =>
        role === 'assistant' &&
        isRenderableAssistantContent(text, metadata) &&
        (isSending || wasSending || cached),
    );
    if (answer) {
      setArrived(answer);
      if (!canAnimate) setRevealedId(answer.id);
    }
  }
  if (wasSending !== isSending) setWasSending(isSending);

  useEffect(() => {
    if (arrived?.text && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(toSpokenText(arrived.text));
    }
  }, [arrived]);

  const arrivedId = arrived?.id ?? null;
  return {
    arrivedId,
    revealingId: arrivedId === revealedId ? null : arrivedId,
    markRevealed: setRevealedId,
  };
};
