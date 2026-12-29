import { act, renderHook } from '@testing-library/react-native';

import { useAnswerArrival } from '@/features/chat/application/useAnswerArrival';
import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { makeAssistantMessage, makeChatUiMessage } from '@/__tests__/helpers/factories';

const question = makeChatUiMessage({ id: 'q' });
const answerOf = (id: string, overrides: Partial<ChatUiMessage> = {}) =>
  makeAssistantMessage({ id, text: 'Le pont date de 1822.', ...overrides });

const conversation = (messages: ChatUiMessage[], isSending = false) =>
  renderHook(
    (props: { messages: ChatUiMessage[]; isSending: boolean; deliveredId?: string }) =>
      useAnswerArrival({ ...props, canAnimate: true }),
    { initialProps: { messages, isSending } },
  );

describe('useAnswerArrival', () => {
  it('reveals the answer received while sending, once', () => {
    const { result, rerender } = conversation([question], true);
    rerender({ messages: [question, answerOf('a')], isSending: true });
    expect(result.current.revealingId).toBe('a');

    act(() => {
      result.current.markRevealed('a');
    });
    expect(result.current).toMatchObject({ arrivedId: 'a', revealingId: null });
  });

  it('reveals an answer that lands with the end of the sending', () => {
    const { result, rerender } = conversation([question], true);
    rerender({ messages: [question, answerOf('a')], isSending: false });
    expect(result.current.revealingId).toBe('a');
  });

  it('reveals an answer served by the phone cache', () => {
    const { result, rerender } = conversation([question]);
    rerender({ messages: [question, answerOf('a', { cached: true })], isSending: false });
    expect(result.current.revealingId).toBe('a');
  });

  it('ignores the end of an older reveal', () => {
    const { result, rerender } = conversation([question], true);
    rerender({ messages: [question, answerOf('a')], isSending: true });
    rerender({ messages: [question, answerOf('a'), answerOf('b')], isSending: true });

    act(() => {
      result.current.markRevealed('a');
    });

    expect(result.current.revealingId).toBe('b');
  });

  it.each([
    ['an answer already there', [question, answerOf('a')]],
    ['an answer still empty', [question, answerOf('a', { text: '', metadata: null })]],
    ['a question', [question, makeChatUiMessage({ id: 'q2' })]],
  ])('reveals nothing for %s', (name, messages) => {
    const isThere = name === 'an answer already there';
    const { result, rerender } = conversation(isThere ? messages : [question], !isThere);
    rerender({ messages, isSending: !isThere });
    expect(result.current.revealingId).toBeNull();
  });

  it('reveals the answer to a question that waited for the network, not its neighbours', () => {
    const { result, rerender } = conversation([question]);
    rerender({
      messages: [question, answerOf('a'), answerOf('b')],
      isSending: false,
      deliveredId: 'b',
    });
    expect(result.current.arrivedId).toBe('b');
  });

  it('leaves a late answer aside once a newer one is there', () => {
    const { result, rerender } = conversation([question, answerOf('c')]);
    rerender({
      messages: [question, answerOf('a'), answerOf('c')],
      isSending: false,
      deliveredId: 'a',
    });
    expect(result.current.arrivedId).toBeNull();
  });

  it('reveals a waiting answer above a question still unsent', () => {
    const { result, rerender } = conversation([question]);
    rerender({
      messages: [question, answerOf('a'), makeChatUiMessage({ id: 'q2', sendFailed: true })],
      isSending: false,
      deliveredId: 'a',
    });
    expect(result.current.arrivedId).toBe('a');
  });

  it('reveals nothing when the history is synchronised', () => {
    const { result, rerender } = conversation([question]);
    rerender({ messages: [question, answerOf('a')], isSending: false });
    expect(result.current.arrivedId).toBeNull();
  });
});
