import * as Sentry from '@sentry/react-native';

import type { PostMessageResponseDTO } from '@/features/chat/domain/contracts';
import { incrementCompletedSessions } from '@/shared/infrastructure/inAppReview';
import { generateRequestId } from '@/shared/infrastructure/requestId';
import { getErrorMessage, guestRefusalOf, isDailyLimitError } from '@/shared/lib/errors';
import {
  bumpSuccessfulSend,
  isAnswerPlaceholder,
  type ChatUiMessage,
} from '../chatSessionLogic.pure';
import type { SendMessageContext } from './sendStrategy.types';

export const requestOf = (context: SendMessageContext) => ({
  idempotencyKey: generateRequestId(),
  sessionId: context.sessionId,
  museumMode: context.museumMode,
  guideLevel: context.guideLevel,
  locale: context.locale,
  location: context.locationString,
  audioDescriptionMode: context.audioDescriptionMode || undefined,
  contentPreferences:
    context.contentPreferences.length > 0 ? [...context.contentPreferences] : undefined,
});

export const toAnswer = ({ message, metadata }: PostMessageResponseDTO): ChatUiMessage => ({
  id: message.id,
  role: message.role,
  text: message.text,
  createdAt: message.createdAt,
  metadata,
  suggestions: message.suggestions,
});

export const countSuccessfulSend = ({ successfulSendsRef }: SendMessageContext): void => {
  if (bumpSuccessfulSend(successfulSendsRef)) void incrementCompletedSessions();
};

export const logEmptyAssistantResponse = (strategy: 'streaming' | 'audio' | 'cache'): void => {
  Sentry.captureMessage('chat.emptyAssistantResponse', {
    level: 'warning',
    tags: { flow: 'chat.sendMessage', strategy },
  });
};

export const handleSendError = (
  error: unknown,
  question: ChatUiMessage,
  context: SendMessageContext,
): void => {
  Sentry.captureException(error, { tags: { flow: 'chat.sendMessage' } });

  context.setMessages((prev) =>
    prev
      .filter((message) => !isAnswerPlaceholder(message))
      .map((message) => (message.id === question.id ? { ...message, sendFailed: true } : message)),
  );

  if (isDailyLimitError(error)) {
    context.setDailyLimitReached(true);
    return;
  }

  if (!guestRefusalOf(error)) context.setError(getErrorMessage(error));
};
