import type { watchTrial } from '@/features/auth/application/session';
import { guestRefusalOf } from '@/shared/lib/errors';
import type { ChatUiMessage } from '../chatSessionLogic.pure';
import { keepInHomeDraft, useOpeningQuestionStore } from '../openingQuestion';
import { isRefusedQuestion, keepRefusedQuestion } from '../refusedQuestions';

export const keepUnanswered = (
  error: unknown,
  sessionId: string,
  question: ChatUiMessage,
  visit: ReturnType<ReturnType<typeof watchTrial>>,
): void => {
  const isTrialEnded = visit === 'trial ended';
  if (!isTrialEnded && (visit === 'visitor left' || !guestRefusalOf(error))) return;
  if (isRefusedQuestion(question.id)) return;

  const text = question.hasFallbackText ? '' : question.text;
  if (text) keepInHomeDraft(text);
  if (isTrialEnded) return;

  const isInDraft = text !== '' && useOpeningQuestionStore.getState().draft.trim() === text;
  if (question.image || question.voice || !isInDraft) keepRefusedQuestion(sessionId, question);
};
