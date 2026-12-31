import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { storage } from '@/shared/infrastructure/storage';

interface OpeningQuestion {
  draft: string;
  waiting: { sessionId: string; text: string } | null;
}

const NOTHING: OpeningQuestion = { draft: '', waiting: null };

export const useOpeningQuestionStore = create<OpeningQuestion>()(
  persist(() => NOTHING, {
    name: 'musaium.homeDraft',
    storage: createJSONStorage(() => storage),
    partialize: ({ draft }) => ({ draft }),
    merge: (kept, current) => ({
      ...current,
      draft: current.draft || ((kept as Partial<OpeningQuestion> | undefined)?.draft ?? ''),
    }),
  }),
);

export const useHomeDraft = (): string => useOpeningQuestionStore(({ draft }) => draft);

export const changeHomeDraft = (draft: string): void => {
  useOpeningQuestionStore.setState({ draft });
};

export const keepInHomeDraft = (question: string): void => {
  useOpeningQuestionStore.setState(({ draft }) => ({ draft: draft.trim() ? draft : question }));
};

export const dropFromHomeDraft = (question: string): void => {
  useOpeningQuestionStore.setState(({ draft }) => ({
    draft: draft.trim() === question ? '' : draft,
  }));
};

export const useWaitingQuestion = (sessionId: string): string =>
  useOpeningQuestionStore(({ waiting }) => (waiting?.sessionId === sessionId ? waiting.text : ''));

export const openWithQuestion = (sessionId: string, text: string): void => {
  dropFromHomeDraft(text);
  useOpeningQuestionStore.setState({ waiting: { sessionId, text } });
};

export const takeWaitingQuestion = (sessionId: string): string | null => {
  const { waiting } = useOpeningQuestionStore.getState();
  if (waiting?.sessionId !== sessionId) return null;
  useOpeningQuestionStore.setState({ waiting: null });
  return waiting.text;
};

export const bringUnsentQuestionHome = (): void => {
  const { waiting } = useOpeningQuestionStore.getState();
  if (!waiting) return;
  keepInHomeDraft(waiting.text);
  useOpeningQuestionStore.setState({ waiting: null });
};

export const forgetOpeningQuestion = (): void => {
  useOpeningQuestionStore.setState(NOTHING);
};
