import type { watchTrial } from '@/features/auth/application/session';
import { guestRefusalOf } from '@/shared/lib/errors';
import type { ChatUiMessage } from '../chatSessionLogic.pure';
import { keepInHomeDraft, useOpeningQuestionStore } from '../openingQuestion';
import { isRefusedQuestion, keepRefusedQuestion } from '../refusedQuestions';

const isInHomeDraft = (text: string): boolean =>
  text !== '' && useOpeningQuestionStore.getState().draft.trim() === text;

const isTextAlone = ({ image, voice }: ChatUiMessage): boolean => !image && !voice;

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

  if (isTextAlone(question) && isInHomeDraft(text)) return;
  keepRefusedQuestion(sessionId, question);
};
