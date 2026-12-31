import { act, renderHook, waitFor } from '@testing-library/react-native';

import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import { useChatSession } from '@/features/chat/application/useChatSession';
import {
  makeApiMessage,
  makeAppError,
  makePostMessageResponse,
} from '@/__tests__/helpers/factories';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/shared/infrastructure/inAppReview', () => ({
  incrementCompletedSessions: jest.fn(),
}));

const mockGetSession = jest.fn();
const mockPostMessage = jest.fn();
const mockSendLive = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    getSession: () => mockGetSession() as unknown,
    postMessage: (params: { idempotencyKey?: string }) =>
      (params.idempotencyKey?.startsWith('offline-') ? mockPostMessage : mockSendLive)(
        params,
      ) as unknown,
  },
}));

jest.mock('@/features/settings/application/useRuntimeSettings', () => ({
  useRuntimeSettings: () => ({ locale: 'en-US', museumMode: true, guideLevel: 'beginner' }),
}));

let mockOnline = false;
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => ({
  useConnectivity: () => ({ isOnline: mockOnline }),
}));

jest.mock('@/features/chat/application/DataModeProvider', () => ({
  useDataMode: () => ({ isLowData: false }),
}));

const REFUSED = 'refused at first';
const SECOND = 'when?';
const ANSWER = 'In 1889.';
const refusal = makeAppError({ kind: 'Validation', status: 400 });

const deferred = () => {
  let resolve: (value: unknown) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<unknown>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
};

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const serverHas = (...texts: string[]) => {
  mockGetSession.mockResolvedValue({
    session: { title: 'Chat', museumName: 'Louvre', museumMode: true },
    messages: texts.map((text, index) =>
      makeApiMessage({
        id: `server-${String(index)}`,
        role: text === ANSWER ? 'assistant' : 'user',
        text,
        createdAt: new Date(Date.now() + index).toISOString(),
      }),
    ),
  });
};

const retryWhileTheQueueIsSending = async () => {
  const secondPost = deferred();
  const retry = deferred();
  mockPostMessage.mockImplementation(({ text }: { text: string }) =>
    text === REFUSED ? Promise.reject(refusal) : secondPost.promise,
  );
  mockSendLive.mockReturnValue(retry.promise);
  serverHas();

  const { result, rerender } = renderHook(() => useChatSession('retry-session'), {
    wrapper: OfflineQueueProvider,
  });
  await waitFor(() => {
    expect(result.current.isLoading).toBe(false);
  });
  for (const text of [REFUSED, SECOND]) {
    await act(async () => {
      await result.current.sendMessage({ text });
    });
  }

  mockOnline = true;
  rerender({});
  await waitFor(() => {
    expect(result.current.messages.some(({ sendFailed }) => sendFailed)).toBe(true);
  });
  const failed = result.current.messages.find(({ sendFailed }) => sendFailed);
  if (!failed) throw new Error('no failed message');
  act(() => {
    result.current.retryMessage(failed);
  });
  serverHas(SECOND);
  secondPost.resolve({ message: { id: 'answer' } });
  await settle();
  return { result, retry };
};

type Session = Awaited<ReturnType<typeof retryWhileTheQueueIsSending>>['result'];

const count = (result: Session, text: string) =>
  result.current.messages.filter((message) => message.text === text).length;

describe('CHAT-REFUS-2 · a question being sent survives the end of the offline queue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = false;
  });

  it('retried and refused again: shown once, marked as failed', async () => {
    const { result, retry } = await retryWhileTheQueueIsSending();
    expect(count(result, REFUSED)).toBe(1);

    retry.reject(refusal);
    await settle();

    expect(count(result, REFUSED)).toBe(1);
    expect(result.current.messages.find(({ text }) => text === REFUSED)?.sendFailed).toBe(true);
    expect(count(result, SECOND)).toBe(1);
  });

  it('retried and accepted: the question and its answer are shown once each', async () => {
    const { result, retry } = await retryWhileTheQueueIsSending();
    expect(count(result, REFUSED)).toBe(1);

    serverHas(SECOND, REFUSED, ANSWER);
    retry.resolve(
      makePostMessageResponse({
        message: {
          id: 'answer-1',
          role: 'assistant',
          text: ANSWER,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    await settle();

    expect([REFUSED, ANSWER, SECOND].map((text) => count(result, text))).toEqual([1, 1, 1]);
    expect(result.current.messages.some(({ sendFailed }) => sendFailed)).toBe(false);
  });

  it('retried while the offline queue is full: still shown, marked as failed', async () => {
    mockOnline = true;
    mockSendLive.mockRejectedValue(refusal);
    serverHas();
    const { result, rerender } = renderHook(() => useChatSession('full-session'), {
      wrapper: OfflineQueueProvider,
    });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    await act(async () => {
      await result.current.sendMessage({ text: REFUSED });
    });
    mockOnline = false;
    rerender({});
    let isQueued = true;
    while (isQueued) {
      await act(async () => {
        isQueued = await result.current.sendMessage({ text: SECOND });
      });
    }
    const failed = result.current.messages.find(({ sendFailed }) => sendFailed);
    if (!failed) throw new Error('no failed message');
    act(() => {
      result.current.retryMessage(failed);
    });
    await settle();

    expect(count(result, REFUSED)).toBe(1);
    expect(result.current.messages.find(({ text }) => text === REFUSED)?.sendFailed).toBe(true);
  });

  it('a refresh that fails while a question is being sent is played again after it', async () => {
    const failingRefresh = deferred();
    const question = deferred();
    mockPostMessage.mockResolvedValue({ message: { id: 'answer' } });
    mockSendLive.mockReturnValue(question.promise);
    serverHas();
    const { result, rerender } = renderHook(() => useChatSession('refresh-session'), {
      wrapper: OfflineQueueProvider,
    });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    await act(async () => {
      await result.current.sendMessage({ text: SECOND });
    });

    mockGetSession.mockReturnValue(failingRefresh.promise);
    mockOnline = true;
    rerender({});
    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(2);
    });
    act(() => {
      void result.current.sendMessage({ text: REFUSED });
    });
    failingRefresh.reject(makeAppError({ kind: 'Network', status: 0 }));
    await settle();
    serverHas(SECOND, REFUSED, ANSWER);
    question.reject(refusal);
    await settle();

    expect(mockGetSession).toHaveBeenCalledTimes(3);
    expect(count(result, ANSWER)).toBe(1);
  });
});
