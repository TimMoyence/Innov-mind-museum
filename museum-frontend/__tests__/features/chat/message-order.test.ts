import { makeChatUiMessage } from '@/__tests__/helpers/factories';
import { appendMessage, dateQuestion } from '@/features/chat/application/chatSessionLogic.pure';

const at = (second: number) => `2026-12-30T10:00:0${String(second)}.000Z`;
const dates = (messages: { id: string; createdAt: string }[]) =>
  messages.map(({ id, createdAt }) => [id, createdAt]);

describe('appendMessage', () => {
  const last = makeChatUiMessage({ id: 'last', createdAt: at(5) });

  it('adds the first message as it is', () => {
    expect(dates(appendMessage([], last))).toEqual([['last', at(5)]]);
  });

  it('never dates a new message before the last one', () => {
    const late = makeChatUiMessage({ id: 'late', createdAt: at(2) });
    expect(dates(appendMessage([last], late))).toEqual([
      ['last', at(5)],
      ['late', at(5)],
    ]);
  });

  it('keeps the date of a message sent after the last one', () => {
    const next = makeChatUiMessage({ id: 'next', createdAt: at(8) });
    expect(dates(appendMessage([last], next))).toEqual([
      ['last', at(5)],
      ['next', at(8)],
    ]);
  });
});

describe('dateQuestion', () => {
  const messages = [
    makeChatUiMessage({ id: 'other', createdAt: at(9) }),
    makeChatUiMessage({ id: 'question', createdAt: at(8) }),
  ];

  it('brings the question back to the time of its answer', () => {
    expect(dates(dateQuestion(messages, 'question', at(3)))).toEqual([
      ['other', at(9)],
      ['question', at(3)],
    ]);
  });

  it('leaves a question already older than its answer', () => {
    expect(dates(dateQuestion(messages, 'question', at(9)))).toEqual(dates(messages));
  });
});
