import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { watchTrial } from '@/features/auth/application/session';
import { useCompareImage } from '@/features/chat/application/useCompareImage';
import { getErrorMessage, guestRefusalOf } from '@/shared/lib/errors';

import { buildOptimisticMessage } from './chatSessionLogic.pure';
import { keepRefusedQuestion } from './refusedQuestions';

interface RnImage {
  uri: string;
  name: string;
  type: string;
}

export interface UseCompareTriggerParams {
  readonly sessionId: string;
  readonly locale?: 'fr' | 'en';
  readonly reload: () => Promise<void> | void;
}

export interface UseCompareTriggerResult {
  readonly trigger: (image: RnImage, onSent?: () => void) => void;
  readonly isPending: boolean;
  readonly error: string | null;
}

export const useCompareTrigger = ({
  sessionId,
  locale,
  reload,
}: UseCompareTriggerParams): UseCompareTriggerResult => {
  const { t } = useTranslation();
  const mutation = useCompareImage();
  const [error, setError] = useState<string | null>(null);

  const sessionIdRef = useRef(sessionId);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  const trigger = useCallback(
    (image: RnImage, onSent?: () => void) => {
      setError(null);
      const readVisit = watchTrial();
      const triggeredFor = sessionId;

      const keepIfRefused = (err: unknown) => {
        if (!guestRefusalOf(err) || onSent || readVisit() !== 'same visitor') return;
        const photo = buildOptimisticMessage({
          imageUri: image.uri,
          imageFallbackLabel: t('chat.optimistic.image_placeholder'),
        });
        keepRefusedQuestion(triggeredFor, { ...photo, isComparison: true });
      };

      mutation
        .mutateAsync(
          { image, sessionId, locale },
          {
            onSuccess: () => {
              if (sessionIdRef.current === triggeredFor) void reload();
            },
            onError: (err: Error) => {
              if (guestRefusalOf(err) || sessionIdRef.current !== triggeredFor) return;
              setError(getErrorMessage(err));
            },
          },
        )
        .then(() => onSent?.(), keepIfRefused);
    },
    [mutation, sessionId, locale, reload, t],
  );

  return {
    trigger,
    isPending: mutation.isPending,
    error,
  };
};
