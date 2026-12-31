import { useCallback } from 'react';

import type { ChatUiMessage } from './chatSessionLogic.pure';
import { toCompareImage } from './useCompareImagePicker';
import type { UseCompareTriggerResult } from './useCompareTrigger';

interface MessageRetryParams {
  dropRefusedMessage: (message: ChatUiMessage) => void;
  retryMessage: (message: ChatUiMessage) => void;
  compare: Pick<UseCompareTriggerResult, 'trigger' | 'isPending'>;
}

export const useMessageRetry = ({
  dropRefusedMessage,
  retryMessage,
  compare: { trigger, isPending },
}: MessageRetryParams) =>
  useCallback(
    (message: ChatUiMessage) => {
      if (!message.isComparison || !message.image) {
        retryMessage(message);
        return;
      }
      if (isPending) return;
      trigger(toCompareImage(message.image.url), () => {
        dropRefusedMessage(message);
      });
    },
    [dropRefusedMessage, retryMessage, trigger, isPending],
  );
