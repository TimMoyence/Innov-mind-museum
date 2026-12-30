import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import '../helpers/test-utils';
import { speakAppLanguage } from '../helpers/real-i18n';
import { makeAppError, makeListSessionsResponse } from '../helpers/factories';

const mockListSessions = jest.fn();
const mockArchiveSession = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    listSessions: () => mockListSessions(),
    archiveSession: (id: string) => mockArchiveSession(id),
  },
}));

const mockFocus: { effect: () => undefined | (() => void) } = { effect: () => undefined };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    mockFocus.effect = effect;
    useEffect(effect, [effect]);
  },
}));

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({
      children,
      renderRightActions,
    }: {
      children: React.ReactNode;
      renderRightActions: (progress: unknown, translation: unknown) => React.ReactNode;
    }) => (
      <View>
        {children}
        {renderRightActions({ value: 0 }, { value: 0 })}
      </View>
    ),
  };
});

import CarnetScreen from '@/app/(tabs)/conversations';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { SUPPORTED_LOCALES } from '@/shared/config/supportedLocales';
import i18n from '@/shared/i18n/i18n';

const FAILURE = /Suppression impossible/;

const [template] = makeListSessionsResponse().sessions;
if (!template) throw new Error('la fabrique ne rend aucune conversation');
type Session = typeof template;

let stored: Session[] = [];
const list = () => ({
  sessions: [...stored],
  page: { nextCursor: null, hasMore: false, limit: 50 },
});
const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  });
const comeBack = async () => {
  act(() => {
    mockFocus.effect();
  });
  await settle();
};
const titles = () =>
  screen.queryAllByTestId('carnet-row').map((row) => row.props.accessibilityLabel);

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const answer = async (label: string) => {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  act(() => buttons.find(({ text }) => text === label)?.onPress?.());
  await settle();
};
const check = (...names: string[]) => {
  fireEvent.press(screen.getByText('Modifier'));
  for (const name of names) fireEvent.press(screen.getByText(name));
  fireEvent.press(screen.getByText(/^Supprimer \(/));
};
const swipe = (row: number) => {
  const button = screen.getAllByRole('button', { name: 'Supprimer' })[row];
  if (!button) throw new Error('aucune ligne à glisser');
  fireEvent.press(button);
};

beforeEach(async () => {
  jest.clearAllMocks();
  speakAppLanguage('fr');
  useConversationsStore.setState({
    ...useConversationsStore.getInitialState(),
    savedSessionIds: [],
  });
  stored = ['Olympia', 'Le Baiser', 'La Joconde'].map((title) => ({
    ...template,
    id: title,
    title,
    messageCount: 2,
  }));
  mockListSessions.mockImplementation(() => Promise.resolve(list()));
  mockArchiveSession.mockImplementation((id: string) => {
    stored = stored.filter((session) => session.id !== id);
    return Promise.resolve({ sessionId: id, deleted: true });
  });
  render(
    <OfflineQueueProvider>
      <CarnetScreen />
    </OfflineQueueProvider>,
  );
  await settle();
});

describe('APP-CARNET-7 · la fenêtre dit ce que devient la conversation', () => {
  it.each(SUPPORTED_LOCALES)('names how long the messages are kept in %s', (locale) => {
    expect(i18n.getFixedT(locale)('conversations.selected_count', { count: 1 })).toMatch(/1.*180/);
  });

  it.each([
    [1, ['Olympia']],
    [2, ['Olympia', 'Le Baiser']],
  ] as const)('reads as well for %i checked', (count, checked) => {
    check(...checked);

    expect(alert.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      'Supprimer du carnet ?',
      `Conversations retirées de votre carnet : ${String(count)}. Les messages et photos associés restent conservés 180 jours après le dernier échange.`,
    ]);
  });
});

describe('APP-CARNET-5 · une suppression tient après actualisation', () => {
  it('removes the checked lines for good', async () => {
    check('Olympia', 'Le Baiser');
    await answer('Supprimer');
    expect(titles()).toEqual([expect.stringContaining('La Joconde')]);

    await comeBack();
    expect(titles()).toEqual([expect.stringContaining('La Joconde')]);
  });

  it('removes the swiped line, and changes nothing when cancelled', async () => {
    swipe(0);
    await answer('Annuler');
    expect(titles()).toHaveLength(3);
    expect(mockArchiveSession).not.toHaveBeenCalled();

    swipe(0);
    await answer('Supprimer');
    expect(titles()).toHaveLength(2);
  });

  it('keeps the line the server refused, and says so', async () => {
    mockArchiveSession.mockImplementationOnce(() => Promise.reject(new Error('Network Error')));
    check('Olympia', 'Le Baiser', 'La Joconde');
    await answer('Supprimer');

    expect(titles()).toEqual([expect.stringContaining('Olympia')]);
    expect(screen.getByText(FAILURE)).toBeTruthy();
  });

  it('keeps every line while offline', async () => {
    mockArchiveSession.mockRejectedValue(new Error('Network Error'));
    swipe(1);
    await answer('Supprimer');

    expect(titles()).toHaveLength(3);
    expect(screen.getByText(FAILURE)).toBeTruthy();
  });

  it('forgets the copy kept on the phone, only when the server accepted', async () => {
    const { setSession } = useChatSessionStore.getState();
    act(() => {
      stored.forEach(({ id }) => {
        setSession(id, [], id, null);
      });
    });
    mockArchiveSession.mockImplementationOnce(() => Promise.reject(new Error('Network Error')));
    check('Olympia', 'Le Baiser');
    await answer('Supprimer');

    expect(Object.keys(useChatSessionStore.getState().sessions).sort()).toEqual([
      'La Joconde',
      'Olympia',
    ]);
  });

  it('lets go of a line already removed on another device, without an error', async () => {
    mockArchiveSession.mockRejectedValueOnce(makeAppError({ kind: 'NotFound' }));
    swipe(0);
    await answer('Supprimer');

    expect(titles()).toHaveLength(2);
    expect(screen.queryByText(FAILURE)).toBeNull();
  });

  it('keeps the line when the server answers that nothing was removed', async () => {
    mockArchiveSession.mockResolvedValueOnce({ sessionId: 'Olympia', deleted: false });
    swipe(0);
    await answer('Supprimer');

    expect(titles()).toHaveLength(3);
    expect(screen.getByText(FAILURE)).toBeTruthy();
  });

  it('does not bring back a line removed while the list was being read', async () => {
    let finish: (value: ReturnType<typeof list>) => void = () => undefined;
    const former = list();
    mockListSessions.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await comeBack();
    swipe(0);
    await answer('Supprimer');
    act(() => {
      finish(former);
    });
    await settle();

    expect(titles()).toHaveLength(2);
  });

  it('says that the conversation leaves the notebook, never that its data is erased', () => {
    swipe(0);
    const [title, message] = alert.mock.calls.at(-1) ?? [];

    expect(message).toMatch(/carnet/);
    expect(`${String(title)} ${String(message)}`).not.toMatch(/définitivement|effacé/);
  });
});
