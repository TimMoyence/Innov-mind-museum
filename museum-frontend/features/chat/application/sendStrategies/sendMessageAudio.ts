import {
  appendMessage,
  buildOptimisticMessage,
  bumpSuccessfulSend,
  dateQuestion,
  isRenderableAssistantContent,
  type ChatUiMessage,
  type ChatUiMessageMetadata,
  type VoiceClip,
} from '../chatSessionLogic.pure';
import { incrementCompletedSessions } from '@/shared/infrastructure/inAppReview';
import { handleSendError, logEmptyAssistantResponse } from './sendStrategy.shared';
import type { SendMessageContext, SendResult } from './sendStrategy.types';
import type { ContentPreference } from '@/shared/types/content-preference';
import type { GuideLevel } from '@/features/settings/runtimeSettings';

export const sendMessageAudio = async (
  voice: VoiceClip,
  context: SendMessageContext,
): Promise<SendResult> => {
  const optimisticMessage: ChatUiMessage = {
    ...buildOptimisticMessage({
      hasAudio: true,
      audioFallbackLabel: context.audioFallbackLabel,
    }),
    voice,
  };

  context.setMessages((prev) => appendMessage(prev, optimisticMessage));
  context.setError(null);

  try {
    const response = await context.chatApi.postAudioMessage({
      sessionId: context.sessionId,
      ...voice,
      museumMode: context.museumMode,
      guideLevel: context.guideLevel as GuideLevel,
      locale: context.locale,
      location: context.locationString,
      audioDescriptionMode: context.audioDescriptionMode ? true : undefined,
      voiceMode: true,
      contentPreferences:
        context.contentPreferences.length > 0
          ? ([...context.contentPreferences] as ContentPreference[])
          : undefined,
    });

    const assistantMetadata = response.metadata as ChatUiMessageMetadata;
    const assistantMessage: ChatUiMessage = {
      id: response.message.id,
      role: response.message.role,
      text: response.message.text,
      createdAt: response.message.createdAt,
      metadata: assistantMetadata,
      suggestions: response.message.suggestions ?? undefined,
      transcription:
        'transcription' in response && response.transcription
          ? { text: (response.transcription as { text: string }).text }
          : null,
    };

    const transcriptionText = assistantMessage.transcription?.text;
    if (transcriptionText) {
      context.setMessages((prev) =>
        prev.map((message) =>
          message.id === optimisticMessage.id ? { ...message, text: transcriptionText } : message,
        ),
      );
    }

    if (isRenderableAssistantContent(assistantMessage.text, assistantMetadata)) {
      context.setMessages((prev) =>
        appendMessage(
          dateQuestion(prev, optimisticMessage.id, assistantMessage.createdAt),
          assistantMessage,
        ),
      );
    } else {
      logEmptyAssistantResponse('audio');
    }

    if (bumpSuccessfulSend(context.successfulSendsRef)) {
      void incrementCompletedSessions();
    }
    return true;
  } catch (error) {
    handleSendError(error, optimisticMessage.id, context);
    return false;
  }
};
