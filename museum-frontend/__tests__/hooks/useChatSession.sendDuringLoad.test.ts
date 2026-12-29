import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useChatSession } from '@/features/chat/application/useChatSession';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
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
const mockSendMessageSmart = jest.fn();
const mockPostAudioMessage = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    getSession: () => mockGetSession() as unknown,
    postMessage: jest.fn(),
    postAudioMessage: (params: unknown) => mockPostAudioMessage(params) as unknown,
    sendMessageSmart: (params: unknown) => mockSendMessageSmart(params) as unknown,
  },
}));

jest.mock('@/features/settings/application/useRuntimeSettings', () => ({
  useRuntimeSettings: () => ({ locale: 'fr-FR', museumMode: true, guideLevel: 'beginner' }),
}));

let mockOnline = true;
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => ({
  useConnectivity: () => ({ isOnline: mockOnline }),
}));

jest.mock('@/features/chat/application/DataModeProvider', () => ({
  useDataMode: () => ({ isLowData: false }),
}));

const BEFORE = 'Le pont date de 1822.';
const QUESTION = 'Pourquoi 17 arches ?';
const ANSWER = 'Une arche par lettre.';

const serverSession = (...texts: string[]) => ({
  session: { title: 'Bordeaux', museumName: null, museumMode: true },
  messages: texts.map((text, index) =>
    makeApiMessage({
      id: `server-${String(index)}`,
      role: text === QUESTION ? 'user' : 'assistant',
      text,
      createdAt: new Date(Date.now() + 60_000 + index).toISOString(),
    }),
  ),
});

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

const openSession = (sessionId: string) =>
  renderHook(() => useChatSession(sessionId), { wrapper: OfflineQueueProvider }).result;

const askWhileLoading = async (sessionId: string) => {
  const load = deferred();
  const send = deferred();
  mockGetSession.mockReturnValueOnce(load.promise);
  mockSendMessageSmart.mockReturnValue(send.promise);
  const session = openSession(sessionId);
  act(() => {
    void session.current.sendMessage({ text: QUESTION });
  });
  await settle();
  load.resolve(serverSession(BEFORE));
  await settle();
  return { session, send };
};

type Session = ReturnType<typeof openSession>;

const textsOf = (session: Session) => session.current.messages.map(({ text }) => text);

describe('a question sent before the conversation has finished loading', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
  });

  it('stays on screen and receives its answer', async () => {
    const { session, send } = await askWhileLoading('answered');
    expect(textsOf(session)).toContain(QUESTION);

    mockGetSession.mockResolvedValue(serverSession(BEFORE, QUESTION, ANSWER));
    send.resolve(
      makePostMessageResponse({
        message: {
          id: 'server-2',
          role: 'assistant',
          text: ANSWER,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    await settle();

    expect(textsOf(session)).toEqual([BEFORE, QUESTION, ANSWER]);
    expect(session.current.isLoading).toBe(false);
  });

  it('refused: shown once as failed, with the history and the error', async () => {
    const { session, send } = await askWhileLoading('refused');

    mockGetSession.mockResolvedValue(serverSession(BEFORE, QUESTION));
    send.reject(makeAppError({ kind: 'Validation', status: 400 }));
    await settle();

    expect(textsOf(session).toSorted()).toEqual([BEFORE, QUESTION]);
    expect(session.current.messages.find(({ text }) => text === QUESTION)?.sendFailed).toBe(true);
    expect(session.current.error).not.toBeNull();
  });
});

describe('a question waiting in the offline queue', () => {
  it('is known as waiting and survives a reload, even dated before the last answer', async () => {
    mockOnline = false;
    mockGetSession.mockResolvedValue(serverSession(BEFORE));
    const session = openSession('queued');
    await waitFor(() => {
      expect(session.current.isLoading).toBe(false);
    });
    expect(session.current.hasQueuedMessage).toBe(false);

    await act(async () => {
      await session.current.sendMessage({ text: QUESTION });
    });
    expect(textsOf(session)).toEqual([QUESTION, BEFORE]);
    expect(session.current.hasQueuedMessage).toBe(true);

    await act(async () => {
      await session.current.reload();
    });
    expect(textsOf(session)).toEqual([QUESTION, BEFORE]);
    expect(session.current.hasQueuedMessage).toBe(true);
  });
});

describe('a question whose sending failed', () => {
  const failOnce = async (sessionId: string) => {
    mockOnline = true;
    mockGetSession.mockResolvedValue(serverSession(BEFORE));
    mockSendMessageSmart.mockRejectedValue(makeAppError({ kind: 'Validation', status: 400 }));
    const view = renderHook(() => useChatSession(sessionId), { wrapper: OfflineQueueProvider });
    await settle();
    await act(async () => {
      await view.result.current.sendMessage({ text: QUESTION });
    });
    return view;
  };

  it('stays with its retry during the visit, then the server decides at the next one', async () => {
    const visit = await failOnce('visit');
    await act(async () => {
      await visit.result.current.reload();
    });
    expect(textsOf(visit.result)).toContain(QUESTION);
    visit.unmount();

    const reopened = openSession('visit');
    await settle();
    expect(textsOf(reopened)).toEqual([BEFORE]);
  });

  it('reopened without network: still there', async () => {
    const visit = await failOnce('no-network');
    visit.unmount();
    mockGetSession.mockRejectedValue(makeAppError({ kind: 'Network', status: 0 }));

    const reopened = openSession('no-network');
    await settle();
    expect(textsOf(reopened)).toContain(QUESTION);
  });
});

describe('a load overtaken by a question', () => {
  it('never puts its old messages back when the next load fails', async () => {
    const overtaken = deferred();
    const reload = deferred();
    mockGetSession.mockReturnValueOnce(overtaken.promise).mockReturnValueOnce(reload.promise);
    const send = deferred();
    mockSendMessageSmart.mockReturnValue(send.promise);
    const session = openSession('overtaken');
    act(() => {
      void session.current.sendMessage({ text: QUESTION });
    });
    await settle();
    send.resolve(
      makePostMessageResponse({
        message: {
          id: 'server-2',
          role: 'assistant',
          text: ANSWER,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    await settle();
    overtaken.resolve(serverSession(BEFORE));
    await settle();
    reload.reject(makeAppError({ kind: 'Network', status: 0 }));
    await settle();

    expect(textsOf(session)).toEqual(expect.arrayContaining([QUESTION, ANSWER]));
    expect(session.current.error).not.toBeNull();
  });
});

describe('a photo sent without text', () => {
  it('is sent again without the label shown in its place', async () => {
    mockGetSession.mockResolvedValue(serverSession(BEFORE));
    mockSendMessageSmart.mockRejectedValue(makeAppError({ kind: 'Validation', status: 400 }));
    const session = openSession('photo');
    await settle();
    await act(async () => {
      await session.current.sendMessage({ imageUri: 'file:///photo.jpg' });
    });
    const failed = session.current.messages.find(({ sendFailed }) => sendFailed);
    if (!failed) throw new Error('no failed photo');
    act(() => {
      session.current.retryMessage(failed);
    });
    await settle();

    expect(mockSendMessageSmart).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: undefined, imageUri: 'file:///photo.jpg' }),
    );
  });
});

describe('a voice message whose sending failed', () => {
  it('sends the same recording again', async () => {
    mockGetSession.mockResolvedValue(serverSession(BEFORE));
    mockPostAudioMessage.mockRejectedValue(makeAppError({ kind: 'Validation', status: 400 }));
    const session = openSession('voice');
    await settle();
    await act(async () => {
      await session.current.sendMessage({ audioUri: 'file:///voice.m4a' });
    });
    const failed = session.current.messages.find(({ sendFailed }) => sendFailed);
    if (!failed) throw new Error('no failed voice message');
    act(() => {
      session.current.retryMessage(failed);
    });
    await settle();

    expect(mockPostAudioMessage).toHaveBeenCalledTimes(2);
    expect(mockPostAudioMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ audioUri: 'file:///voice.m4a' }),
    );
    expect(session.current.messages.filter(({ sendFailed }) => sendFailed)).toHaveLength(1);
  });
});
