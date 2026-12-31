import { renderHook, act } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useConversationsActions } from '@/features/conversation/application/useConversationsActions';
import {
  keepRefusedQuestion,
  useRefusedQuestionsStore,
} from '@/features/chat/application/refusedQuestions';
import {
  makeAppError,
  makeChatUiMessage,
  makeDashboardSessionCard,
} from '@/__tests__/helpers/factories';
import { nonNull } from '@/__tests__/helpers/nonNull';
import type { DashboardSessionCard } from '@/features/chat/domain/dashboard-session';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params) return `${key}:${JSON.stringify(params)}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

const mockArchiveSession = jest
  .fn<Promise<{ deleted: boolean }>, [string]>()
  .mockResolvedValue({ deleted: true });

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    archiveSession: (...args: unknown[]) => mockArchiveSession(args[0] as string),
  },
}));

const mockStoreState = {
  items: [] as DashboardSessionCard[],
  savedSessionIds: [] as string[],
  sortMode: 'recent' as 'recent' | 'messages',
};

const mockRemoveItems = jest.fn<undefined, [string[]]>((ids) => {
  mockStoreState.items = mockStoreState.items.filter((item) => !ids.includes(item.id));
  mockStoreState.savedSessionIds = mockStoreState.savedSessionIds.filter((id) => !ids.includes(id));
});

const mockToggleSaved = jest.fn<boolean, [string]>((sessionId) => {
  const exists = mockStoreState.savedSessionIds.includes(sessionId);
  if (exists) {
    mockStoreState.savedSessionIds = mockStoreState.savedSessionIds.filter(
      (id) => id !== sessionId,
    );
  } else {
    mockStoreState.savedSessionIds = [...mockStoreState.savedSessionIds, sessionId];
  }
  return !exists;
});

const mockSetSortMode = jest.fn<undefined, [string]>((mode) => {
  mockStoreState.sortMode = mode as 'recent' | 'messages';
});

jest.mock('@/features/conversation/infrastructure/conversationsStore', () => ({
  useConversationsStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      items: mockStoreState.items,
      removeItems: mockRemoveItems,
      savedSessionIds: mockStoreState.savedSessionIds,
      toggleSaved: mockToggleSaved,
      sortMode: mockStoreState.sortMode,
      setSortMode: mockSetSortMode,
    }),
}));

const mockAlertAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

describe('useConversationsActions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoreState.items = [
      makeDashboardSessionCard({ id: 'session-1' }),
      makeDashboardSessionCard({ id: 'session-2' }),
    ];
    mockStoreState.savedSessionIds = ['session-1'];
    mockStoreState.sortMode = 'recent';
  });

  it.each([
    ['deleted', () => Promise.resolve({ deleted: true }), []],
    ['already gone', () => Promise.reject(makeAppError({ kind: 'NotFound', status: 404 })), []],
    ['still there', () => Promise.reject(makeAppError({ kind: 'Network' })), ['session-1']],
  ])('a conversation %s and its refused questions', async (_state, answer, left) => {
    useRefusedQuestionsStore.setState({ questions: [] });
    keepRefusedQuestion('session-1', makeChatUiMessage({ id: 'refused' }));
    mockArchiveSession.mockImplementationOnce(answer);
    const { result } = renderHook(() => useConversationsActions());
    act(() => {
      result.current.confirmDelete(['session-1']);
    });
    const buttons = nonNull(mockAlertAlert.mock.calls[0])[2];
    await act(async () => {
      buttons?.find(({ style }) => style === 'destructive')?.onPress?.();
    });

    const { questions } = useRefusedQuestionsStore.getState();
    expect(questions.map(({ sessionId }) => sessionId)).toEqual(left);
  });

  it('toggleSortMode shows an alert with sort options', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.toggleSortMode();
    });

    expect(mockAlertAlert).toHaveBeenCalledWith(
      'conversations.sort_title',
      undefined,
      expect.arrayContaining([
        expect.objectContaining({ text: 'conversations.sort_option_recent' }),
        expect.objectContaining({ text: 'conversations.sort_option_messages' }),
        expect.objectContaining({ text: 'common.cancel', style: 'cancel' }),
      ]),
    );
  });

  it('toggleSortMode "most messages" option sets sort to messages', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.toggleSortMode();
    });

    const buttons = nonNull(mockAlertAlert.mock.calls[0])[2] as {
      text: string;
      onPress?: () => void;
    }[];
    const messagesOption = buttons.find((b) => b.text === 'conversations.sort_option_messages');

    act(() => {
      messagesOption?.onPress?.();
    });

    expect(mockSetSortMode).toHaveBeenCalledWith('messages');
    expect(result.current.menuStatus).toBe('conversations.sorted_by_messages');
  });

  it('toggleSortMode "most recent" option sets sort to recent', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.toggleSortMode();
    });

    const buttons = nonNull(mockAlertAlert.mock.calls[0])[2] as {
      text: string;
      onPress?: () => void;
    }[];
    const recentOption = buttons.find((b) => b.text === 'conversations.sort_option_recent');

    act(() => {
      recentOption?.onPress?.();
    });

    expect(mockSetSortMode).toHaveBeenCalledWith('recent');
    expect(result.current.menuStatus).toBe('conversations.sorted_by_recency');
  });

  it('toggleSavedFilter toggles the saved-only filter', () => {
    const { result } = renderHook(() => useConversationsActions());

    expect(result.current.isSavedOnly).toBe(false);

    act(() => {
      result.current.toggleSavedFilter();
    });

    expect(result.current.isSavedOnly).toBe(true);
    expect(result.current.menuStatus).toBe('conversations.showing_saved_only');

    act(() => {
      result.current.toggleSavedFilter();
    });

    expect(result.current.isSavedOnly).toBe(false);
    expect(result.current.menuStatus).toBe('conversations.showing_all');
  });

  it('toggleSavedSession delegates to store and sets status', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.toggleSavedSession('session-2');
    });

    expect(mockToggleSaved).toHaveBeenCalledWith('session-2');
    expect(result.current.menuStatus).toBe('conversations.session_saved');
  });

  it('toggleSavedSession reports unsaved when toggling off', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.toggleSavedSession('session-1');
    });

    expect(result.current.menuStatus).toBe('conversations.session_unsaved');
  });

  it('confirmDelete shows an Alert with cancel and destructive actions', () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.confirmDelete(['session-1']);
    });

    expect(mockAlertAlert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = mockAlertAlert.mock.calls[0] as [
      string,
      undefined,
      { text: string; style?: string; onPress?: () => void }[],
    ];
    expect(title).toBe('conversations.delete_confirm');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]?.text).toBe('common.cancel');
    expect(buttons[1]?.text).toBe('common.delete');
    expect(buttons[1]?.style).toBe('destructive');
  });

  it('confirmDelete onPress calls deleteSession API and removes from store', async () => {
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.confirmDelete(['session-1']);
    });

    const buttons = nonNull(mockAlertAlert.mock.calls[0])[2] as {
      text: string;
      onPress?: () => void;
    }[];
    const deleteButton = buttons.find((b) => b.text === 'common.delete');

    await act(async () => {
      deleteButton?.onPress?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockArchiveSession).toHaveBeenCalledWith('session-1');
    expect(mockRemoveItems).toHaveBeenCalledWith(['session-1']);
  });

  it('confirmDelete shows alert with count and bulk deletes', async () => {
    const { result } = renderHook(() => useConversationsActions());

    const selectedIds = new Set(['session-1', 'session-2']);

    act(() => {
      result.current.confirmDelete([...selectedIds]);
    });

    expect(mockAlertAlert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = mockAlertAlert.mock.calls[0] as [
      string,
      string,
      { text: string; onPress?: () => void }[],
    ];
    expect(title).toBe('conversations.delete_confirm');
    expect(body).toContain('conversations.selected_count');

    const deleteButton = buttons.find((b) => b.text === 'common.delete');

    await act(async () => {
      deleteButton?.onPress?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockArchiveSession).toHaveBeenCalledTimes(2);
    expect(mockRemoveItems).toHaveBeenCalledWith(['session-1', 'session-2']);
  });

  it('removes nothing and says so when the server refuses', async () => {
    mockArchiveSession.mockRejectedValue(new Error('Server error'));
    const { result } = renderHook(() => useConversationsActions());

    act(() => {
      result.current.confirmDelete(['session-1']);
    });

    const buttons = nonNull(mockAlertAlert.mock.calls[0])[2] as {
      text: string;
      onPress?: () => void;
    }[];
    const deleteButton = buttons.find((b) => b.text === 'common.delete');

    await act(async () => {
      deleteButton?.onPress?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockRemoveItems).toHaveBeenCalledWith([]);
    expect(result.current.menuStatus).toBe('conversations.delete_failed');
  });
});
