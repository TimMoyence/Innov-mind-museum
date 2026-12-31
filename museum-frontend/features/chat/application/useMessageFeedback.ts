import { useCallback, useState } from 'react';

import { chatApi } from '@/features/chat/infrastructure/chatApi';

export type MessageFeedback = 'positive' | 'negative';

export const useMessageFeedback = () => {
  const [feedbackById, setFeedbackById] = useState<ReadonlyMap<string, MessageFeedback>>(
    () => new Map(),
  );

  const sendFeedback = useCallback(async (messageId: string, value: MessageFeedback) => {
    const { status } = await chatApi.setMessageFeedback(messageId, value);
    setFeedbackById((previous) => {
      const next = new Map(previous);
      if (status === 'removed') next.delete(messageId);
      else next.set(messageId, value);
      return next;
    });
  }, []);

  return { feedbackById, sendFeedback };
};
