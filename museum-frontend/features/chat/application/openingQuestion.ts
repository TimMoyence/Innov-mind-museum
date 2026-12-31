import { create } from 'zustand';

interface OpeningQuestion {
  draft: string;
  waiting: { sessionId: string; text: string } | null;
}

const NOTHING: OpeningQuestion = { draft: '', waiting: null };

const useStore = create<OpeningQuestion>()(() => NOTHING);

export const useHomeDraft = (): string => useStore(({ draft }) => draft);

export const changeHomeDraft = (draft: string): void => {
  useStore.setState({ draft });
};

export const keepInHomeDraft = (question: string): void => {
  useStore.setState(({ draft }) => ({ draft: draft.trim() ? draft : question }));
};

export const useWaitingQuestion = (sessionId: string): string =>
  useStore(({ waiting }) => (waiting?.sessionId === sessionId ? waiting.text : ''));

export const openWithQuestion = (sessionId: string, text: string): void => {
  useStore.setState(({ draft }) => ({
    waiting: { sessionId, text },
    draft: draft.trim() === text ? '' : draft,
  }));
};

export const takeWaitingQuestion = (sessionId: string): string | null => {
  const { waiting } = useStore.getState();
  if (waiting?.sessionId !== sessionId) return null;
  useStore.setState({ waiting: null });
  return waiting.text;
};

export const bringUnsentQuestionHome = (): void => {
  const { waiting } = useStore.getState();
  if (!waiting) return;
  keepInHomeDraft(waiting.text);
  useStore.setState({ waiting: null });
};

export const forgetOpeningQuestion = (): void => {
  useStore.setState(NOTHING);
};
