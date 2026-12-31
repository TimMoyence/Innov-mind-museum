import {
  isCreateSessionResponseDTO,
  isPostMessageResponseDTO,
  isGetSessionResponseDTO,
  isDeleteSessionResponseDTO,
  isReportMessageResponseDTO,
  isListSessionsResponseDTO,
} from '@/features/chat/domain/contracts';

const now = '2026-03-15T12:00:00Z';

describe('isCreateSessionResponseDTO', () => {
  const validPayload = {
    session: { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: now },
  };

  it('accepts a valid payload', () => {
    expect(isCreateSessionResponseDTO(validPayload)).toBe(true);
  });

  it('accepts with optional fields', () => {
    expect(
      isCreateSessionResponseDTO({
        session: {
          id: 'sess-2',
          museumMode: false,
          createdAt: now,
          updatedAt: now,
          locale: 'fr-FR',
          title: 'Test',
        },
      }),
    ).toBe(true);
  });

  it('rejects when session is missing', () => {
    expect(isCreateSessionResponseDTO({})).toBe(false);
  });

  it('rejects when session.id is not a string', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { id: 123, museumMode: true, createdAt: now, updatedAt: now },
      }),
    ).toBe(false);
  });

  it('rejects when session.museumMode is not a boolean', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { id: 'sess-1', museumMode: 'true', createdAt: now, updatedAt: now },
      }),
    ).toBe(false);
  });

  it('rejects when createdAt is missing', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { id: 'sess-1', museumMode: true, updatedAt: now },
      }),
    ).toBe(false);
  });

  it('rejects null', () => {
    expect(isCreateSessionResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isCreateSessionResponseDTO(undefined)).toBe(false);
  });

  it('rejects an array', () => {
    expect(isCreateSessionResponseDTO([])).toBe(false);
  });
});

describe('isPostMessageResponseDTO', () => {
  const validPayload = {
    sessionId: 'sess-1',
    message: { id: 'msg-1', role: 'assistant', text: 'Hello', createdAt: now },
    metadata: {},
  };

  it('accepts a valid payload', () => {
    expect(isPostMessageResponseDTO(validPayload)).toBe(true);
  });

  it('accepts with transcription', () => {
    expect(
      isPostMessageResponseDTO({
        ...validPayload,
        transcription: { text: 'spoken text', model: 'whisper-1', provider: 'openai' },
      }),
    ).toBe(true);
  });

  it('rejects when sessionId is not a string', () => {
    expect(isPostMessageResponseDTO({ ...validPayload, sessionId: 123 })).toBe(false);
  });

  it('rejects when message is missing', () => {
    expect(isPostMessageResponseDTO({ sessionId: 'sess-1', metadata: {} })).toBe(false);
  });

  it('rejects when metadata is missing', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: { id: 'msg-1', role: 'assistant', text: 'hi', createdAt: now },
      }),
    ).toBe(false);
  });

  it('rejects when message.role is not assistant', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: { id: 'msg-1', role: 'user', text: 'hi', createdAt: now },
        metadata: {},
      }),
    ).toBe(false);
  });

  it('rejects when message.text is not a string', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: { id: 'msg-1', role: 'assistant', text: 42, createdAt: now },
        metadata: {},
      }),
    ).toBe(false);
  });

  it('rejects invalid transcription (wrong provider)', () => {
    expect(
      isPostMessageResponseDTO({
        ...validPayload,
        transcription: { text: 'spoken', model: 'whisper-1', provider: 'google' },
      }),
    ).toBe(false);
  });

  it('rejects invalid transcription (missing text)', () => {
    expect(
      isPostMessageResponseDTO({
        ...validPayload,
        transcription: { model: 'whisper-1', provider: 'openai' },
      }),
    ).toBe(false);
  });

  it('rejects null', () => {
    expect(isPostMessageResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isPostMessageResponseDTO(undefined)).toBe(false);
  });
});

describe('isGetSessionResponseDTO', () => {
  const validPayload = {
    session: { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: now },
    messages: [{ id: 'msg-1', role: 'assistant', text: 'hi', createdAt: now }],
    page: { nextCursor: null, hasMore: false, limit: 20 },
  };

  it('accepts a valid payload', () => {
    expect(isGetSessionResponseDTO(validPayload)).toBe(true);
  });

  it('accepts with empty messages array', () => {
    expect(isGetSessionResponseDTO({ ...validPayload, messages: [] })).toBe(true);
  });

  it('accepts with nextCursor as string', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        page: { nextCursor: 'cursor-abc', hasMore: true, limit: 20 },
      }),
    ).toBe(true);
  });

  it('accepts messages with image field', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        messages: [
          {
            id: 'msg-1',
            role: 'user',
            createdAt: now,
            image: { url: 'https://example.com/img.jpg', expiresAt: now },
          },
        ],
      }),
    ).toBe(true);
  });

  it('accepts messages with null image', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        messages: [{ id: 'msg-1', role: 'user', createdAt: now, image: null }],
      }),
    ).toBe(true);
  });

  it('rejects when session is missing required fields', () => {
    expect(
      isGetSessionResponseDTO({
        session: { id: 'sess-1' },
        messages: [],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when messages is not an array', () => {
    expect(
      isGetSessionResponseDTO({
        session: { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: now },
        messages: 'not-array',
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when page.hasMore is not a boolean', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        page: { nextCursor: null, hasMore: 'false', limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when page.limit is not a number', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        page: { nextCursor: null, hasMore: false, limit: '20' },
      }),
    ).toBe(false);
  });

  it('rejects when a message has invalid role', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        messages: [{ id: 'msg-1', role: 'moderator', createdAt: now }],
      }),
    ).toBe(false);
  });

  it('rejects when a message image has wrong shape', () => {
    expect(
      isGetSessionResponseDTO({
        ...validPayload,
        messages: [{ id: 'msg-1', role: 'user', createdAt: now, image: { url: 123 } }],
      }),
    ).toBe(false);
  });

  it('rejects null', () => {
    expect(isGetSessionResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isGetSessionResponseDTO(undefined)).toBe(false);
  });
});

describe('isDeleteSessionResponseDTO', () => {
  it('accepts a valid payload', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: true })).toBe(true);
  });

  it('accepts deleted=false', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: false })).toBe(true);
  });

  it('rejects when sessionId is not a string', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 123, deleted: true })).toBe(false);
  });

  it('rejects when deleted is not a boolean', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: 'true' })).toBe(false);
  });

  it('rejects empty object', () => {
    expect(isDeleteSessionResponseDTO({})).toBe(false);
  });

  it('rejects null', () => {
    expect(isDeleteSessionResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isDeleteSessionResponseDTO(undefined)).toBe(false);
  });
});

describe('isReportMessageResponseDTO', () => {
  it('accepts a valid payload', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: true })).toBe(true);
  });

  it('accepts reported=false', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: false })).toBe(true);
  });

  it('rejects when messageId is not a string', () => {
    expect(isReportMessageResponseDTO({ messageId: 42, reported: true })).toBe(false);
  });

  it('rejects when reported is not a boolean', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: 1 })).toBe(false);
  });

  it('rejects empty object', () => {
    expect(isReportMessageResponseDTO({})).toBe(false);
  });

  it('rejects null', () => {
    expect(isReportMessageResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isReportMessageResponseDTO(undefined)).toBe(false);
  });
});

describe('isListSessionsResponseDTO', () => {
  const validSession = {
    id: 'sess-1',
    museumMode: true,
    createdAt: now,
    updatedAt: now,
    messageCount: 5,
  };

  const validPayload = {
    sessions: [validSession],
    page: { nextCursor: null, hasMore: false, limit: 20 },
  };

  it('accepts a valid payload', () => {
    expect(isListSessionsResponseDTO(validPayload)).toBe(true);
  });

  it('accepts empty sessions array', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(true);
  });

  it('accepts sessions with preview', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          {
            ...validSession,
            preview: { text: 'Hello', createdAt: now, role: 'assistant' },
          },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(true);
  });

  it('accepts sessions without preview', () => {
    expect(isListSessionsResponseDTO(validPayload)).toBe(true);
  });

  it('accepts with nextCursor as string', () => {
    expect(
      isListSessionsResponseDTO({
        ...validPayload,
        page: { nextCursor: 'next-page', hasMore: true, limit: 20 },
      }),
    ).toBe(true);
  });

  it('rejects when sessions is not an array', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: 'not-array',
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when page is missing', () => {
    expect(isListSessionsResponseDTO({ sessions: [] })).toBe(false);
  });

  it('rejects when page.hasMore is not a boolean', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [],
        page: { nextCursor: null, hasMore: 'false', limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when page.limit is not a number', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [],
        page: { nextCursor: null, hasMore: false, limit: '20' },
      }),
    ).toBe(false);
  });

  it('rejects when session is missing messageCount', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [{ id: 'sess-1', museumMode: true, createdAt: now, updatedAt: now }],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when session.id is not a string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [{ id: 123, museumMode: true, createdAt: now, updatedAt: now, messageCount: 1 }],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when preview has wrong role', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          {
            ...validSession,
            preview: { text: 'Hi', createdAt: now, role: 'moderator' },
          },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when preview.text is not a string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          {
            ...validSession,
            preview: { text: 42, createdAt: now, role: 'user' },
          },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects null', () => {
    expect(isListSessionsResponseDTO(null)).toBe(false);
  });

  it('rejects undefined', () => {
    expect(isListSessionsResponseDTO(undefined)).toBe(false);
  });

  it('rejects when session.museumMode is not a boolean', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          { id: 'sess-1', museumMode: 'yes', createdAt: now, updatedAt: now, messageCount: 1 },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when session.createdAt is not a string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          { id: 'sess-1', museumMode: true, createdAt: 12345, updatedAt: now, messageCount: 1 },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when session.updatedAt is not a string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: null, messageCount: 1 },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when preview is not a record', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          {
            ...validSession,
            preview: 'not-an-object',
          },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when preview.createdAt is not a string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [
          {
            ...validSession,
            preview: { text: 'hello', createdAt: 12345, role: 'user' },
          },
        ],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when page.nextCursor is neither null nor string', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: [],
        page: { nextCursor: 42, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when session item is not a record', () => {
    expect(
      isListSessionsResponseDTO({
        sessions: ['not-a-record'],
        page: { nextCursor: null, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });
});

describe('isCreateSessionResponseDTO — additional negatives', () => {
  it('rejects when session is null', () => {
    expect(isCreateSessionResponseDTO({ session: null })).toBe(false);
  });

  it('rejects when session.id is missing', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { museumMode: true, createdAt: now, updatedAt: now },
      }),
    ).toBe(false);
  });

  it('rejects when updatedAt is not a string', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: 123 },
      }),
    ).toBe(false);
  });

  it('rejects when createdAt is a number', () => {
    expect(
      isCreateSessionResponseDTO({
        session: { id: 'sess-1', museumMode: true, createdAt: 12345, updatedAt: now },
      }),
    ).toBe(false);
  });

  it('rejects when session is an array', () => {
    expect(isCreateSessionResponseDTO({ session: [] })).toBe(false);
  });

  it('rejects a primitive string', () => {
    expect(isCreateSessionResponseDTO('string')).toBe(false);
  });

  it('rejects a number', () => {
    expect(isCreateSessionResponseDTO(42)).toBe(false);
  });
});

describe('isPostMessageResponseDTO — additional negatives', () => {
  const validMsg = { id: 'msg-1', role: 'assistant', text: 'hi', createdAt: now };

  it('rejects when transcription.model is not a string', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: validMsg,
        metadata: {},
        transcription: { text: 'spoken', model: 123, provider: 'openai' },
      }),
    ).toBe(false);
  });

  it('rejects when transcription is not a record', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: validMsg,
        metadata: {},
        transcription: 'invalid',
      }),
    ).toBe(false);
  });

  it('rejects when message.id is not a string', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: { id: 42, role: 'assistant', text: 'hi', createdAt: now },
        metadata: {},
      }),
    ).toBe(false);
  });

  it('rejects when message.createdAt is not a string', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: { id: 'msg-1', role: 'assistant', text: 'hi', createdAt: 12345 },
        metadata: {},
      }),
    ).toBe(false);
  });

  it('rejects when message is not a record', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: 'not-obj',
        metadata: {},
      }),
    ).toBe(false);
  });

  it('rejects when metadata is not a record', () => {
    expect(
      isPostMessageResponseDTO({
        sessionId: 'sess-1',
        message: validMsg,
        metadata: 'not-obj',
      }),
    ).toBe(false);
  });
});

describe('isGetSessionResponseDTO — additional negatives', () => {
  const validSession = { id: 'sess-1', museumMode: true, createdAt: now, updatedAt: now };
  const validPage = { nextCursor: null, hasMore: false, limit: 20 };

  it('rejects when page.nextCursor is a number (not null or string)', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [],
        page: { nextCursor: 42, hasMore: false, limit: 20 },
      }),
    ).toBe(false);
  });

  it('rejects when message.id is not a string', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [{ id: 42, role: 'user', createdAt: now }],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when message.createdAt is not a string', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [{ id: 'msg-1', role: 'user', createdAt: 12345 }],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when message item is not a record', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: ['not-a-record'],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when message image is missing expiresAt', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [{ id: 'msg-1', role: 'user', createdAt: now, image: { url: 'http://x' } }],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when message image is missing url', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [{ id: 'msg-1', role: 'user', createdAt: now, image: { expiresAt: now } }],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when message image is not a record', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [{ id: 'msg-1', role: 'user', createdAt: now, image: 'not-obj' }],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when session.museumMode is not a boolean', () => {
    expect(
      isGetSessionResponseDTO({
        session: { ...validSession, museumMode: 'true' },
        messages: [],
        page: validPage,
      }),
    ).toBe(false);
  });

  it('rejects when page is not a record', () => {
    expect(
      isGetSessionResponseDTO({
        session: validSession,
        messages: [],
        page: 'not-obj',
      }),
    ).toBe(false);
  });

  it('rejects when session is not a record', () => {
    expect(
      isGetSessionResponseDTO({
        session: 'not-obj',
        messages: [],
        page: validPage,
      }),
    ).toBe(false);
  });
});

describe('isDeleteSessionResponseDTO — additional negatives', () => {
  it('rejects when deleted is 1 (number, not boolean)', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: 1 })).toBe(false);
  });

  it('rejects when deleted is "true" (string, not boolean)', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: 'true' })).toBe(false);
  });

  it('rejects when sessionId is missing', () => {
    expect(isDeleteSessionResponseDTO({ deleted: true })).toBe(false);
  });

  it('rejects when deleted is null', () => {
    expect(isDeleteSessionResponseDTO({ sessionId: 'sess-1', deleted: null })).toBe(false);
  });

  it('rejects an array', () => {
    expect(isDeleteSessionResponseDTO([])).toBe(false);
  });

  it('rejects a primitive', () => {
    expect(isDeleteSessionResponseDTO(42)).toBe(false);
  });
});

describe('isReportMessageResponseDTO — additional negatives', () => {
  it('rejects when reported is 1 (number, not boolean)', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: 1 })).toBe(false);
  });

  it('rejects when reported is "true" (string, not boolean)', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: 'true' })).toBe(false);
  });

  it('rejects when messageId is missing', () => {
    expect(isReportMessageResponseDTO({ reported: true })).toBe(false);
  });

  it('rejects when reported is null', () => {
    expect(isReportMessageResponseDTO({ messageId: 'msg-1', reported: null })).toBe(false);
  });

  it('rejects an array', () => {
    expect(isReportMessageResponseDTO([])).toBe(false);
  });

  it('rejects a primitive', () => {
    expect(isReportMessageResponseDTO('string')).toBe(false);
  });
});
