import {
  appendMessage,
  buildOptimisticMessage,
  dateQuestion,
  isRenderableAssistantContent,
  type ChatUiMessage,
} from '../chatSessionLogic.pure';
import { logPhaseTelemetry } from './phase-telemetry';
import {
  countSuccessfulSend,
  handleSendError,
  logEmptyAssistantResponse,
  requestOf,
  toAnswer,
} from './sendStrategy.shared';
import type { SendMessageContext, SendResult } from './sendStrategy.types';

interface StreamingAttempt {
  text?: string;
  imageUri?: string;
  isFirstTurn: boolean;
}

const rememberAnswer = (
  { text, imageUri, isFirstTurn }: StreamingAttempt,
  { text: answer, metadata }: ChatUiMessage,
  { museumName, locale, guideLevel, cacheStore }: SendMessageContext,
): void => {
  if (!museumName || !text || imageUri || !isFirstTurn) return;
  cacheStore({
    question: text,
    answer,
    metadata: metadata as Record<string, unknown> | undefined,
    museumId: museumName,
    locale,
    guideLevel,
    cachedAt: Date.now(),
    source: 'previous-call',
  });
};

export const sendMessageStreaming = async (
  attempt: StreamingAttempt,
  context: SendMessageContext,
): Promise<SendResult> => {
  const { text, imageUri } = attempt;
  const question = buildOptimisticMessage({
    text,
    imageUri,
    imageFallbackLabel: context.imageFallbackLabel,
  });
  const placeholder: ChatUiMessage = {
    id: `${String(Date.now())}-streaming`,
    role: 'assistant',
    text: '',
    createdAt: new Date().toISOString(),
    metadata: null,
  };

  context.setMessages((prev) => appendMessage(appendMessage(prev, question), placeholder));
  context.setError(null);

  try {
    const isArt = text && context.classifyText(text, context.locale) === 'art';
    const response = await context.chatApi.postMessage({
      ...requestOf(context),
      text,
      imageUri,
      preClassified: isArt ? 'art' : undefined,
      lowDataMode: context.isLowData,
    });
    const answer = toAnswer(response);
    logPhaseTelemetry(answer.metadata, { sessionId: context.sessionId, messageId: answer.id });

    if (isRenderableAssistantContent(answer.text, answer.metadata)) {
      context.setMessages((prev) =>
        dateQuestion(prev, question.id, answer.createdAt).map((message) =>
          message.id === placeholder.id ? answer : message,
        ),
      );
      rememberAnswer(attempt, answer, context);
    } else {
      logEmptyAssistantResponse('streaming');
      context.setMessages((prev) => prev.filter(({ id }) => id !== placeholder.id));
    }

    countSuccessfulSend(context);
    return true;
  } catch (error) {
    handleSendError(error, question.id, context);
    return false;
  }
};
