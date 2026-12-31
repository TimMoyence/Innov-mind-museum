import { appendMessage, buildOptimisticMessage } from '../chatSessionLogic.pure';
import type { SendMessageContext, SendResult } from './sendStrategy.types';

export const sendMessageOffline = async (
  attempt: { text?: string; imageUri?: string },
  context: SendMessageContext,
): Promise<SendResult> => {
  const queued = await context.enqueue({
    sessionId: context.sessionId,
    text: attempt.text,
    imageUri: attempt.imageUri,
  });
  if (!queued) return false;

  const offlineMessage = buildOptimisticMessage({
    text: attempt.text,
    imageUri: queued.imageUri ?? attempt.imageUri,
    id: queued.id,
    imageFallbackLabel: context.imageFallbackLabel,
  });
  context.setMessages((prev) => appendMessage(prev, offlineMessage));
  return true;
};
