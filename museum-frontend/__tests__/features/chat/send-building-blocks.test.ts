import { isAnswerPlaceholder } from '@/features/chat/application/chatSessionLogic.pure';
import {
  countSuccessfulSend,
  requestOf,
  toAnswer,
} from '@/features/chat/application/sendStrategies/sendStrategy.shared';
import type { SendMessageContext } from '@/features/chat/application/sendStrategies/sendStrategy.types';
import { messageContextOf } from '@/features/chat/infrastructure/chatApi/_internals';
import { museumQueryStatus } from '@/features/museum/application/museumQuery';
import { incrementCompletedSessions } from '@/shared/infrastructure/inAppReview';

import { makeChatUiMessage, makePostMessageResponse } from '../../helpers/factories';

jest.mock('@/shared/infrastructure/inAppReview', () => ({ incrementCompletedSessions: jest.fn() }));

const makeContext = (overrides: Partial<SendMessageContext> = {}) =>
  ({
    sessionId: 's1',
    museumMode: true,
    guideLevel: 'expert',
    locale: 'fr',
    locationString: 'lat:1,lng:2',
    audioDescriptionMode: false,
    contentPreferences: [],
    successfulSendsRef: { current: 0 },
    ...overrides,
  }) as SendMessageContext;

describe('sending a message', () => {
  it('leaves out the settings that are off', () => {
    expect(requestOf(makeContext())).toEqual({
      idempotencyKey: expect.any(String),
      sessionId: 's1',
      museumMode: true,
      guideLevel: 'expert',
      locale: 'fr',
      location: 'lat:1,lng:2',
    });
    expect(
      requestOf(makeContext({ audioDescriptionMode: true, contentPreferences: ['history'] })),
    ).toMatchObject({ audioDescriptionMode: true, contentPreferences: ['history'] });
  });

  it('keeps only the visit context in what the server reads', () => {
    const params = { locale: 'fr', sessionId: 's1', text: 'Bonjour' };
    expect(messageContextOf(params)).toEqual({ locale: 'fr' });
  });

  it('turns the reply into the shown answer', () => {
    const response = makePostMessageResponse();
    expect(toAnswer(response)).toEqual({ ...response.message, metadata: response.metadata });
  });

  it('asks for a review at the third success only', () => {
    const context = makeContext();
    for (let sent = 0; sent < 5; sent += 1) countSuccessfulSend(context);
    expect(incrementCompletedSessions).toHaveBeenCalledTimes(1);
  });

  it('recognises the waiting bubble', () => {
    expect(isAnswerPlaceholder(makeChatUiMessage({ id: '12-streaming' }))).toBe(true);
    expect(isAnswerPlaceholder(makeChatUiMessage({ id: 'm1' }))).toBe(false);
  });
});

describe('museumQueryStatus', () => {
  const settled = { isError: false, isPending: false, isFetching: false };

  it.each([
    ['idle', false, { ...settled, isPending: true }],
    ['error', true, { ...settled, isError: true, isFetching: true }],
    ['loading', true, { ...settled, isPending: true }],
    ['loading', true, { ...settled, isFetching: true }],
    ['ready', true, settled],
  ])('is %s', (status, isEnabled, query) => {
    expect(museumQueryStatus(isEnabled, query)).toBe(status);
  });
});
