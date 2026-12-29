import { renderHook, act, waitFor } from '@testing-library/react-native';

import { useChatLocalCacheStore } from '@/features/chat/application/chatLocalCache';
import { useChatSession } from '@/features/chat/application/useChatSession';
import { makeCachedAnswer, makePostMessageResponse } from '@/__tests__/helpers/factories';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/shared/infrastructure/inAppReview', () => ({
  incrementCompletedSessions: jest.fn(),
}));

const mockGetSession = jest.fn();
const mockSendMessageSmart = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    getSession: () => mockGetSession() as unknown,
    sendMessageSmart: (params: unknown) => mockSendMessageSmart(params) as unknown,
  },
}));

jest.mock('@/features/settings/application/useRuntimeSettings', () => ({
  useRuntimeSettings: () => ({ locale: 'en-US', museumMode: true, guideLevel: 'beginner' }),
}));

let mockOnline = true;
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => ({
  useConnectivity: () => ({ isOnline: mockOnline }),
}));

const mockEnqueue = jest.fn((message: { text?: string }) =>
  Promise.resolve({ ...message, id: 'queued-1' }),
);
const mockIsQueued = () => false;
jest.mock('@/features/chat/application/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    isOffline: !mockOnline,
    enqueue: mockEnqueue,
    dequeue: jest.fn(),
    peek: () => undefined,
    pendingCount: 0,
    isQueued: mockIsQueued,
  }),
}));

let mockIsLowData = false;
jest.mock('@/features/chat/application/DataModeProvider', () => ({
  useDataMode: () => ({ isLowData: mockIsLowData }),
}));

const ANSWER = 'From the Renaissance to the Impressionists.';
const LONG_QUESTION = 'q'.repeat(280);
const CACHEABLE_QUESTION = 'q'.repeat(279);

const openSession = async (sessionId: string, museumName = 'Louvre') => {
  mockGetSession.mockResolvedValue({
    session: { title: 'Museum chat', museumName, museumMode: true },
    messages: [],
  });
  const { result } = renderHook(() => useChatSession(sessionId));
  await waitFor(() => {
    expect(result.current.isLoading).toBe(false);
  });
  return result;
};

const send = async (result: Awaited<ReturnType<typeof openSession>>, text: string) => {
  let sent: boolean | undefined;
  await act(async () => {
    sent = await result.current.sendMessage({ text }).catch(() => undefined);
  });
  return sent;
};

const bubbles = (result: Awaited<ReturnType<typeof openSession>>) =>
  result.current.messages.map(({ role, text, sendFailed }) => ({
    role,
    text,
    failed: sendFailed === true,
  }));

const answered = (question: string) => [
  { role: 'user', text: question, failed: false },
  { role: 'assistant', text: ANSWER, failed: false },
];

describe('CHAT-LONG-1 · a long first message is sent, shown and answered', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    mockIsLowData = false;
    useChatLocalCacheStore.setState({ entries: {} });
    mockSendMessageSmart.mockImplementation(() =>
      Promise.resolve(
        makePostMessageResponse({
          message: {
            id: 'answer-1',
            role: 'assistant',
            text: ANSWER,
            createdAt: new Date(Date.now() + 1000).toISOString(),
          },
        }),
      ),
    );
  });

  it.each([
    ['saving data', true],
    ['in normal mode', false],
  ])('280 characters %s: one call, the answer, no failure', async (_mode, lowData) => {
    mockIsLowData = lowData;
    const result = await openSession('long');

    expect(await send(result, LONG_QUESTION)).toBe(true);

    expect(mockSendMessageSmart).toHaveBeenCalledTimes(1);
    expect(bubbles(result)).toEqual(answered(LONG_QUESTION));
    expect(result.current.error).toBeNull();
  });

  it('280 characters offline: the message is queued and shown', async () => {
    mockIsLowData = true;
    mockOnline = false;
    const result = await openSession('offline');

    expect(await send(result, LONG_QUESTION)).toBe(true);

    expect(mockEnqueue).toHaveBeenCalledWith({ sessionId: 'offline', text: LONG_QUESTION });
    expect(bubbles(result)).toEqual([{ role: 'user', text: LONG_QUESTION, failed: false }]);
  });

  it('a museum with a 240-character name: a short question is answered too', async () => {
    mockIsLowData = true;
    const result = await openSession('long-name', 'm'.repeat(240));

    expect(await send(result, 'Who built it?')).toBe(true);

    expect(bubbles(result)).toEqual(answered('Who built it?'));
    expect(result.current.error).toBeNull();
  });

  it('279 characters: asked again, the answer comes from the cache', async () => {
    mockIsLowData = true;
    await send(await openSession('first'), CACHEABLE_QUESTION);
    const again = await openSession('second');

    expect(await send(again, CACHEABLE_QUESTION)).toBe(true);

    expect(mockSendMessageSmart).toHaveBeenCalledTimes(1);
    expect(bubbles(again)).toEqual(answered(CACHEABLE_QUESTION));
  });

  it('a question without a key does not keep the others out of the cache', () => {
    const answers = ['Who built it?', LONG_QUESTION, 'When?'].map((question) =>
      makeCachedAnswer({ question }),
    );

    useChatLocalCacheStore.getState().bulkStore(answers);

    const kept = Object.values(useChatLocalCacheStore.getState().entries);
    expect(kept.map(({ question }) => question)).toEqual(['Who built it?', 'When?']);
  });

  it.each([
    [223, ANSWER],
    [224, undefined],
  ])('a museum name of %i characters: the cache gives back %s', (length, expected) => {
    const entry = makeCachedAnswer({ answer: ANSWER, museumId: 'm'.repeat(length) });
    const { store, lookup } = useChatLocalCacheStore.getState();

    store(entry);

    expect(lookup({ ...entry, text: entry.question })?.answer).toBe(expected);
  });
});
