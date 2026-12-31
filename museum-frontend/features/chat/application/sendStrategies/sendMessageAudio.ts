import {
  appendMessage,
  buildOptimisticMessage,
  dateQuestion,
  isRenderableAssistantContent,
  type ChatUiMessage,
  type VoiceClip,
} from '../chatSessionLogic.pure';
import { keepUnanswered } from './keepUnanswered';
import {
  countSuccessfulSend,
  handleSendError,
  logEmptyAssistantResponse,
  requestOf,
  toAnswer,
} from './sendStrategy.shared';
import type { SendMessageContext, SendResult } from './sendStrategy.types';

export const sendMessageAudio = async (
  { id, ...voice }: VoiceClip & { id?: string },
  context: SendMessageContext,
): Promise<SendResult> => {
  const readVisit = context.watchTrial();
  const optimisticMessage: ChatUiMessage = {
    ...buildOptimisticMessage({
      id,
      hasAudio: true,
      audioFallbackLabel: context.audioFallbackLabel,
    }),
    voice,
  };

  context.setMessages((prev) => appendMessage(prev, optimisticMessage));
  context.setError(null);

  try {
    const response = await context.chatApi.postAudioMessage({
      ...requestOf(context),
      ...voice,
      voiceMode: true,
    });

    const assistantMessage: ChatUiMessage = {
      ...toAnswer(response),
      transcription: response.transcription ? { text: response.transcription.text } : null,
    };

    const transcriptionText = assistantMessage.transcription?.text;
    if (transcriptionText) {
      context.setMessages((prev) =>
        prev.map((message) =>
          message.id === optimisticMessage.id ? { ...message, text: transcriptionText } : message,
        ),
      );
    }

    if (isRenderableAssistantContent(assistantMessage.text, assistantMessage.metadata)) {
      context.setMessages((prev) =>
        appendMessage(
          dateQuestion(prev, optimisticMessage.id, assistantMessage.createdAt),
          assistantMessage,
        ),
      );
    } else {
      logEmptyAssistantResponse('audio');
    }

    countSuccessfulSend(context);
    return true;
  } catch (error) {
    keepUnanswered(error, context.sessionId, optimisticMessage, readVisit());
    handleSendError(error, optimisticMessage, context);
    return false;
  }
};
