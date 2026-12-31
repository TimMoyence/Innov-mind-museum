import { renderHook } from '@testing-library/react-native';

import {
  bringUnsentQuestionHome,
  changeHomeDraft,
  forgetOpeningQuestion,
  keepInHomeDraft,
  openWithQuestion,
  takeWaitingQuestion,
  useHomeDraft,
  useWaitingQuestion,
} from '@/features/chat/application/openingQuestion';

const draft = () => renderHook(() => useHomeDraft()).result.current;
const waitingIn = (id: string) => renderHook(() => useWaitingQuestion(id)).result.current;

describe('opening question', () => {
  beforeEach(() => {
    forgetOpeningQuestion();
  });

  it('waits for its own conversation and is taken once', () => {
    openWithQuestion('a', 'Qui ?');

    expect(waitingIn('b')).toBe('');
    expect(takeWaitingQuestion('b')).toBeNull();
    expect(waitingIn('a')).toBe('Qui ?');
    expect(takeWaitingQuestion('a')).toBe('Qui ?');
    expect(takeWaitingQuestion('a')).toBeNull();
  });

  it('empties the home bar of the question that leaves, never of another draft', () => {
    changeHomeDraft(' Qui ? ');
    openWithQuestion('a', 'Qui ?');
    expect(draft()).toBe('');

    changeHomeDraft('Autre chose');
    openWithQuestion('b', 'Qui ?');
    expect(draft()).toBe('Autre chose');
  });

  it('brings an unsent question home without erasing a draft', () => {
    openWithQuestion('a', 'Qui ?');
    bringUnsentQuestionHome();
    expect(draft()).toBe('Qui ?');
    expect(waitingIn('a')).toBe('');

    keepInHomeDraft('Quoi ?');
    expect(draft()).toBe('Qui ?');
  });

  it('forgets everything', () => {
    changeHomeDraft('Brouillon');
    openWithQuestion('a', 'Qui ?');
    forgetOpeningQuestion();

    expect(draft()).toBe('');
    expect(waitingIn('a')).toBe('');
  });
});
