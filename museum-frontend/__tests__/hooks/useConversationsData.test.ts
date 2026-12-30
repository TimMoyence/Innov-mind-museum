import '../helpers/test-utils';
import { act, renderHook } from '@testing-library/react-native';

import { makeListSessionsResponse } from '../helpers/factories';

const mockListSessions = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: { listSessions: (...args: unknown[]) => mockListSessions(...args) },
}));

import { useConversationsData } from '@/features/conversation/application/useConversationsData';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';

type Answer = ReturnType<typeof makeListSessionsResponse>;
let answers: ((answer: Answer) => void)[] = [];
const reply = async (index: number, answer: Answer) => {
  await act(async () => {
    answers[index]?.(answer);
    await Promise.resolve();
  });
};
const shown = () => useConversationsStore.getState().items.map(({ id }) => id);
const idsOf = ({ sessions }: Answer) => sessions.map(({ id }) => id);

describe('useConversationsData', () => {
  beforeEach(() => {
    answers = [];
    mockListSessions.mockReset();
    useConversationsStore.setState({ items: [] });
    mockListSessions.mockImplementation(
      () => new Promise<Answer>((resolve) => answers.push(resolve)),
    );
  });

  it('keeps the latest list when an older reading answers last', async () => {
    const { result } = renderHook(() => useConversationsData());
    act(() => {
      result.current.refresh();
    });
    const latest = makeListSessionsResponse();
    await reply(1, latest);
    await reply(0, makeListSessionsResponse());

    expect(shown()).toEqual(idsOf(latest));
    expect(result.current).toMatchObject({ isLoading: false, isRefreshing: false, error: null });
  });

  it('drops a list that arrives after the account changed', async () => {
    renderHook(() => useConversationsData());
    act(forgetAcceptedPreferences);
    await reply(0, makeListSessionsResponse());

    expect(shown()).toEqual([]);
  });

  it('shows a page before the next one arrives, and forgets what the server no longer lists', async () => {
    const former = makeListSessionsResponse();
    const { result } = renderHook(() => useConversationsData());
    await reply(0, former);
    act(() => {
      result.current.refresh();
    });
    const first = makeListSessionsResponse({ page: { nextCursor: 'b', hasMore: true, limit: 50 } });
    await reply(1, first);
    expect(shown()).toEqual([...idsOf(first), ...idsOf(former)]);

    const second = makeListSessionsResponse();
    await reply(2, second);
    expect(shown()).toEqual([...idsOf(first), ...idsOf(second)]);
    expect(mockListSessions).toHaveBeenLastCalledWith({ limit: 50, cursor: 'b' });
  });

  it('stops reading once the tab is left', async () => {
    const { unmount } = renderHook(() => useConversationsData());
    unmount();
    await reply(
      0,
      makeListSessionsResponse({ page: { nextCursor: 'b', hasMore: true, limit: 50 } }),
    );

    expect(shown()).toEqual([]);
    expect(mockListSessions).toHaveBeenCalledTimes(1);
  });

  it('loses no line when the second page fails', async () => {
    const former = makeListSessionsResponse();
    const { result } = renderHook(() => useConversationsData());
    await reply(0, former);
    act(() => {
      result.current.refresh();
    });
    mockListSessions.mockRejectedValueOnce(new Error('Network Error'));
    const first = makeListSessionsResponse({ page: { nextCursor: 'b', hasMore: true, limit: 50 } });
    await reply(1, first);
    await act(() => Promise.resolve());

    expect(shown()).toEqual([...idsOf(first), ...idsOf(former)]);
    expect(result.current).toMatchObject({ isLoading: false, isRefreshing: false });
    expect(result.current.error).not.toBeNull();
  });
});
