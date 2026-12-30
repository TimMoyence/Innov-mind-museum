import { useState } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { ChatUiMessage } from '@/features/chat/application/chatSessionLogic.pure';
import { useOfflineSync } from '@/features/chat/application/useOfflineSync';
import {
  makeApiMessage,
  makeAppError,
  makeChatUiMessage,
  makeGetSessionResponse,
  makeQueuedMessage,
} from '@/__tests__/helpers/factories';

const mockPostMessage = jest.fn();
const mockGetSession = jest.fn();

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    postMessage: (params: unknown) => mockPostMessage(params) as unknown,
    getSession: () => mockGetSession() as unknown,
  },
}));

const SESSION_ID = 'offline-session-refused';
const REFUSED = 'too long for the server';
const ACCEPTED = 'who built it?';

const refusal = makeAppError({ kind: 'Validation', status: 400 });
const outage = makeAppError({ kind: 'Network', status: 0 });

const retryOnce = <T>(op: () => Promise<T>): Promise<T> => op();

const queuedMessage = (text: string, sessionId = SESSION_ID) =>
  makeQueuedMessage({ sessionId, text });

const shownMessage = ({ id, text }: { id: string; text?: string }, minute: number) =>
  makeChatUiMessage({
    id,
    text,
    createdAt: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString(),
  });

const reconnect = (
  queue: ReturnType<typeof queuedMessage>[],
  shown = queue.map((message, index) => shownMessage(message, index)),
) => {
  const peek = () => queue[0];
  const isQueued = (id: string) => queue.some((message) => message.id === id);
  const dequeue = () => {
    queue.shift();
  };
  const { result, rerender, unmount } = renderHook(
    ({ location }: { location: string }) => {
      const [messages, setMessages] = useState<ChatUiMessage[]>(shown);
      useOfflineSync({
        sessionId: SESSION_ID,
        isConnected: true,
        isSending: false,
        museumMode: true,
        location,
        guideLevel: 'beginner',
        locale: 'en-US',
        peek,
        isQueued,
        dequeue,
        setMessages,
        retry: retryOnce,
      });
      return messages;
    },
    { initialProps: { location: 'lat:48.8,lng:2.3' } },
  );
  return { result, rerender, unmount };
};

const reconnectWith = (texts: string[]) => {
  const queue = texts.map((text) => queuedMessage(text));
  return { ...reconnect(queue), queue };
};

const serverHas = (text: string) => {
  mockGetSession.mockResolvedValue(
    makeGetSessionResponse({
      messages: [makeApiMessage({ id: 'server-1', text, createdAt: '2026-01-01T11:00:00.000Z' })],
    }),
  );
};

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const bubbles = (messages: ChatUiMessage[]) =>
  messages.map(({ text, sendFailed }) => ({ text, failed: sendFailed === true }));

describe('CHAT-REFUS-1 · a queued message the server refuses stays visible', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPostMessage.mockImplementation(({ text }: { text: string }) =>
      text === REFUSED ? Promise.reject(refusal) : Promise.resolve({}),
    );
    mockGetSession.mockResolvedValue(makeGetSessionResponse({ messages: [] }));
  });

  it('refused alone: still shown, marked as failed', async () => {
    const { result } = reconnectWith([REFUSED]);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(bubbles(result.current)).toEqual([{ text: REFUSED, failed: true }]);
  });

  it('refused then accepted: the accepted one comes once, from the server', async () => {
    serverHas(ACCEPTED);
    const { result } = reconnectWith([REFUSED, ACCEPTED]);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(bubbles(result.current)).toEqual([
      { text: REFUSED, failed: true },
      { text: ACCEPTED, failed: false },
    ]);
    expect(result.current[1]?.id).toBe('server-1');
  });

  it('refused, and the conversation cannot be read again: still marked as failed', async () => {
    mockGetSession.mockRejectedValue(outage);
    const { result } = reconnectWith([REFUSED]);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(bubbles(result.current)).toEqual([{ text: REFUSED, failed: true }]);
  });

  it('a network outage: the message stays queued and is not marked', async () => {
    mockPostMessage.mockRejectedValue(outage);
    const { result, queue } = reconnectWith([ACCEPTED]);

    await waitFor(() => {
      expect(mockPostMessage).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(queue).toHaveLength(1);
    expect(bubbles(result.current)).toEqual([{ text: ACCEPTED, failed: false }]);
  });

  it('accepted then outage: the waiting message stays shown, unmarked', async () => {
    serverHas(ACCEPTED);
    mockPostMessage.mockResolvedValueOnce({}).mockRejectedValueOnce(outage);
    const { result, queue } = reconnectWith([ACCEPTED, 'when?']);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(queue.map(({ text }) => text)).toEqual(['when?']);
    expect(bubbles(result.current)).toEqual([
      { text: ACCEPTED, failed: false },
      { text: 'when?', failed: false },
    ]);
  });

  it('an earlier failed message survives a later flush', async () => {
    serverHas(ACCEPTED);
    const accepted = queuedMessage(ACCEPTED);
    const failed = { ...shownMessage({ id: 'failed-1', text: REFUSED }, 0), sendFailed: true };
    const { result } = reconnect([accepted], [failed, shownMessage(accepted, 1)]);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(bubbles(result.current)).toEqual([
      { text: REFUSED, failed: true },
      { text: ACCEPTED, failed: false },
    ]);
  });

  it('a refusal from another conversation is not shown here', async () => {
    serverHas(ACCEPTED);
    const { result } = reconnect([queuedMessage(REFUSED, 'another-conversation')], []);

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    await settle();

    expect(bubbles(result.current)).toEqual([{ text: ACCEPTED, failed: false }]);
  });

  it('the position changes during a send, then an outage: the unsent message stays queued', async () => {
    mockPostMessage.mockImplementation(({ text }: { text: string }) =>
      text === ACCEPTED ? Promise.resolve({}) : Promise.reject(outage),
    );
    const queue = [queuedMessage(ACCEPTED), queuedMessage('when?')];
    const { rerender } = reconnect(queue);

    rerender({ location: 'lat:48.9,lng:2.4' });
    await settle();

    expect(queue.map(({ text }) => text)).toEqual(['when?']);
  });

  it('accepted but not read back, then a second one accepted: each is shown once', async () => {
    mockGetSession.mockRejectedValueOnce(outage);
    const queue = [queuedMessage(ACCEPTED)];
    const { result, rerender } = reconnect(queue);
    await settle();
    expect(mockGetSession).toHaveBeenCalledTimes(1);

    serverHas(ACCEPTED);
    queue.push(queuedMessage('when?'));
    rerender({ location: 'lat:48.9,lng:2.4' });
    await settle();

    expect(mockGetSession).toHaveBeenCalledTimes(2);
    expect(bubbles(result.current)).toEqual([{ text: ACCEPTED, failed: false }]);
  });

  it('an outage on another conversation: only the messages waiting here stay shown', async () => {
    serverHas(ACCEPTED);
    mockPostMessage.mockResolvedValueOnce({}).mockRejectedValueOnce(outage);
    const first = queuedMessage(ACCEPTED);
    const elsewhere = queuedMessage('elsewhere', 'another-conversation');
    const waiting = queuedMessage('when?');
    const { result } = reconnect(
      [first, elsewhere, waiting],
      [shownMessage(first, 0), shownMessage(waiting, 1)],
    );
    await settle();

    expect(mockGetSession).toHaveBeenCalledTimes(1);
    expect(bubbles(result.current)).toEqual([
      { text: ACCEPTED, failed: false },
      { text: 'when?', failed: false },
    ]);
  });

  it('a question already answered online is shown once after a flush', async () => {
    serverHas(ACCEPTED);
    const { result } = reconnect(
      [queuedMessage('when?')],
      [shownMessage({ id: '1767261600000-user', text: ACCEPTED }, 0)],
    );
    await settle();

    expect(mockGetSession).toHaveBeenCalledTimes(1);
    expect(bubbles(result.current)).toEqual([{ text: ACCEPTED, failed: false }]);
  });

  it('the position changes during a send: the message is posted once', async () => {
    let answer: () => void = () => undefined;
    mockPostMessage.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          answer = resolve;
        }),
    );
    const queue = [queuedMessage(ACCEPTED)];
    const { rerender } = reconnect(queue);
    await settle();

    rerender({ location: 'lat:48.9,lng:2.4' });
    await settle();
    answer();
    await settle();

    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(queue).toEqual([]);
  });

  it('leaving the chat during a send: the rest of the queue is still sent', async () => {
    let answer: () => void = () => undefined;
    mockPostMessage.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          answer = resolve;
        }),
    );
    const queue = [queuedMessage(ACCEPTED), queuedMessage('when?')];
    const { unmount } = reconnect(queue);
    await settle();

    unmount();
    answer();
    await settle();

    expect(mockPostMessage).toHaveBeenCalledTimes(2);
    expect(queue).toEqual([]);
  });
});
