import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { onAccountChange } from '@/features/settings/infrastructure/accountPreference';
import { storage } from '@/shared/infrastructure/storage';

import { sortByTime, type ChatUiMessage } from './chatSessionLogic.pure';
import { cleanupOfflineImages } from './offlineImageStorage';

interface RefusedQuestion {
  sessionId: string;
  message: ChatUiMessage;
}

interface RefusedQuestions {
  questions: RefusedQuestion[];
}

export const useRefusedQuestionsStore = create<RefusedQuestions>()(
  persist((): RefusedQuestions => ({ questions: [] }), {
    name: 'musaium.refusedQuestions',
    storage: createJSONStorage(() => storage),
  }),
);

export const keepRefusedQuestion = (sessionId: string, message: ChatUiMessage): void => {
  const kept = { sessionId, message: { ...message, sendFailed: true } };
  useRefusedQuestionsStore.setState(({ questions }) => ({
    questions: [...questions.filter(({ message: { id } }) => id !== message.id), kept],
  }));
};

export const isRefusedQuestion = (id: string): boolean =>
  useRefusedQuestionsStore.getState().questions.some(({ message }) => message.id === id);

const forget = (isForgotten: (question: RefusedQuestion) => boolean): void => {
  const { questions } = useRefusedQuestionsStore.getState();
  const forgotten = questions.filter(isForgotten);
  if (forgotten.length === 0) return;
  useRefusedQuestionsStore.setState({ questions: questions.filter((q) => !isForgotten(q)) });
  void cleanupOfflineImages(forgotten.flatMap(({ message }) => message.image?.url ?? []));
};

export const dropRefusedQuestion = (id: string): void => {
  forget(({ message }) => message.id === id);
};

export const dropRefusedQuestionsOf = (sessionId: string): void => {
  forget((question) => question.sessionId === sessionId);
};

export const withRefusedQuestions = (
  sessionId: string,
  messages: ChatUiMessage[],
): ChatUiMessage[] => {
  const kept = useRefusedQuestionsStore
    .getState()
    .questions.filter((question) => question.sessionId === sessionId)
    .map(({ message }) => message);
  if (kept.length === 0) return messages;
  const ids = new Set(kept.map(({ id }) => id));
  return sortByTime([...messages.filter(({ id }) => !ids.has(id)), ...kept]);
};

onAccountChange((isSameVisitor) => {
  if (!isSameVisitor) forget(() => true);
});
