import { useState } from 'react';

import {
  findLastAssistantMessage,
  isRenderableAssistantContent,
  type ChatUiMessage,
} from './chatSessionLogic.pure';

interface AnswerArrivalParams {
  messages: readonly ChatUiMessage[];
  isSending: boolean;
  deliveredId?: string;
  canAnimate: boolean;
}

export const useAnswerArrival = ({
  messages,
  isSending,
  deliveredId,
  canAnimate,
}: AnswerArrivalParams) => {
  const [knownIds, setKnownIds] = useState(() => new Set(messages.map(({ id }) => id)));
  const [wasSending, setWasSending] = useState(isSending);
  const [arrived, setArrived] = useState<ChatUiMessage | null>(null);
  const [revealedId, setRevealedId] = useState<string | null>(null);

  const unseen = messages.filter(({ id }) => !knownIds.has(id));
  if (unseen.length > 0) {
    setKnownIds(new Set([...knownIds, ...unseen.map(({ id }) => id)]));
    const lastAnswerId = findLastAssistantMessage(messages)?.id;
    const answer = unseen.find(
      ({ id, role, text, metadata, cached }) =>
        role === 'assistant' &&
        isRenderableAssistantContent(text, metadata) &&
        (isSending || wasSending || (id === deliveredId && id === lastAnswerId) || cached),
    );
    if (answer) {
      setArrived(answer);
      if (!canAnimate) setRevealedId(answer.id);
    }
  }
  if (wasSending !== isSending) setWasSending(isSending);

  const arrivedId = arrived?.id ?? null;
  return {
    arrived,
    arrivedId,
    revealingId: arrivedId === revealedId ? null : arrivedId,
    markRevealed: setRevealedId,
  };
};
