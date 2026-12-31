import {
  isCreateSessionResponseDTO,
  isGetSessionResponseDTO,
  isListSessionsResponseDTO,
  isPostMessageResponseDTO,
} from '@/features/chat/domain/contracts';

test('chat contract validators accept valid payloads', () => {
  const now = new Date().toISOString();

  expect(
    isCreateSessionResponseDTO({
      session: {
        id: 'session-1',
        museumMode: true,
        createdAt: now,
        updatedAt: now,
      },
    }),
  ).toBe(true);

  expect(
    isPostMessageResponseDTO({
      sessionId: 'session-1',
      message: {
        id: 'msg-1',
        role: 'assistant',
        text: 'hello',
        createdAt: now,
      },
      metadata: {},
    }),
  ).toBe(true);

  expect(
    isGetSessionResponseDTO({
      session: {
        id: 'session-1',
        museumMode: true,
        createdAt: now,
        updatedAt: now,
      },
      messages: [
        {
          id: 'msg-1',
          role: 'assistant',
          text: 'hello',
          createdAt: now,
        },
      ],
      page: {
        nextCursor: null,
        hasMore: false,
        limit: 20,
      },
    }),
  ).toBe(true);

  expect(
    isListSessionsResponseDTO({
      sessions: [
        {
          id: 'session-1',
          museumMode: true,
          createdAt: now,
          updatedAt: now,
          messageCount: 2,
          preview: {
            text: 'hello',
            createdAt: now,
            role: 'assistant',
          },
        },
      ],
      page: {
        nextCursor: null,
        hasMore: false,
        limit: 20,
      },
    }),
  ).toBe(true);
});

test('chat contract validators reject invalid payloads', () => {
  expect(isCreateSessionResponseDTO({})).toBe(false);
  expect(isPostMessageResponseDTO({ metadata: {} })).toBe(false);
  expect(isGetSessionResponseDTO({ session: {}, messages: [], page: {} })).toBe(false);
  expect(isListSessionsResponseDTO({ sessions: [], page: {} })).toBe(false);
});
