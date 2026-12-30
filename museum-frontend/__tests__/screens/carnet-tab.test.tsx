import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import '../helpers/test-utils';
import { androidKeyboardRooms } from '../helpers/keyboard';
import { speakAppLanguage } from '../helpers/real-i18n';
import { makeCreateSessionResponse, makeListSessionsResponse } from '../helpers/factories';

const mockListSessions = jest.fn();
const mockCreateSession = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    listSessions: (...args: unknown[]) => mockListSessions(...args),
    createSession: (...args: unknown[]) => mockCreateSession(...args),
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
  return { __esModule: true, default: View };
});

import CarnetScreen from '@/app/(tabs)/conversations';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import { useStartConversation } from '@/features/chat/application/useStartConversation';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';
import { storage } from '@/shared/infrastructure/storage';

const { router } = jest.requireMock<{ router: Record<'push' | 'navigate' | 'replace', jest.Mock> }>(
  'expo-router',
);
router.navigate = jest.fn();

type Session = ReturnType<typeof makeListSessionsResponse>['sessions'][number];

let nextId = 0;
const visit = (overrides: Partial<Session> = {}): Session => {
  const [session] = makeListSessionsResponse().sessions;
  if (!session) throw new Error('la fabrique ne rend aucune conversation');
  nextId += 1;
  return {
    ...session,
    id: `visit-${String(nextId)}`,
    title: `Visite ${String(nextId)}`,
    museumName: null,
    messageCount: 2,
    updatedAt: '2025-12-12T10:00:00.000Z',
    preview: undefined,
    ...overrides,
  };
};
const visits = (count: number, overrides: Partial<Session> = {}) =>
  Array.from({ length: count }, () => visit(overrides));

let stored: Session[] = [];
const serve = ({ limit, cursor }: { limit: number; cursor?: string }) => {
  const from = Number(cursor ?? 0);
  const to = from + Math.min(limit, 20);
  const hasMore = to < stored.length;
  return Promise.resolve({
    sessions: stored.slice(from, to),
    page: { nextCursor: hasMore ? String(to) : null, hasMore, limit },
  });
};
const cutNetwork = () => mockListSessions.mockRejectedValue(new Error('Network Error'));
const restoreNetwork = () => mockListSessions.mockImplementation(serve);

const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  });
const openCarnet = async (sessions: Session[] = stored) => {
  stored = sessions;
  render(
    <OfflineQueueProvider>
      <CarnetScreen />
    </OfflineQueueProvider>,
  );
  await settle();
};
const comeBack = async () => {
  act(() => {
    mockFocus.effect();
  });
  await settle();
};
const search = async (text: string) => {
  fireEvent.changeText(screen.getByLabelText('Rechercher des conversations'), text);
  await settle();
};
const choose = async (option: string) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  fireEvent.press(screen.getByTestId('conversations-sort'));
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  act(() => buttons.find(({ text }) => text === option)?.onPress?.());
  await settle();
};
const START = 'Démarrer une conversation';

beforeEach(async () => {
  jest.clearAllMocks();
  restoreNetwork();
  await storage.removeItem('musaium.offline.queue');
  useConversationsStore.setState({ items: [], savedSessionIds: [], sortMode: 'recent' });
  speakAppLanguage('fr');
});

describe('CLA-1 · onglet Carnet, clavier ouvert', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('CLA-1 · la liste se réduit puis reprend sa hauteur', async () => {
    expect(await androidKeyboardRooms(() => openCarnet([visit()]))).toEqual({
      covered: 292,
      closed: 0,
      alreadyResized: 0,
    });
  });
});

describe('APP-CARNET-1 · une seule liste, chaque ligne ouvre sa conversation', () => {
  it('lists every conversation with messages under one title, and opens the one touched', async () => {
    await openCarnet([visit({ title: 'La Joconde' }), visit(), visit()]);

    expect(screen.getAllByRole('header', { name: 'Carnet' })).toHaveLength(1);
    expect(screen.getAllByTestId('carnet-row')).toHaveLength(3);
    fireEvent.press(screen.getByText('La Joconde'));
    expect(router.push).toHaveBeenCalledWith(`/(stack)/chat/${stored[0]?.id ?? ''}`);
  });

  it('gives the museum once, the date with its year and the number of messages', async () => {
    await openCarnet([
      visit({ title: 'La Joconde', museumName: 'Louvre', messageCount: 4 }),
      visit({ title: 'Orsay', museumName: 'Orsay' }),
    ]);

    expect(screen.getByText('Louvre')).toBeTruthy();
    expect(screen.getAllByText('Orsay')).toHaveLength(1);
    expect(screen.getAllByText('12 déc. 2025')).toHaveLength(2);
    expect(screen.getByText('Messages : 4')).toBeTruthy();
  });

  it('titles a visit by its artwork, then its words, and never by a technical mark', async () => {
    const preview = (text: string) => ({
      text,
      createdAt: '2025-12-12T10:00:00.000Z',
      role: 'user' as const,
    });
    await openCarnet([
      visit({ title: null, lastArtworkTitle: 'Olympia', preview: preview('Qui est-ce ?') }),
      visit({ title: null, preview: preview('Où est la sortie ?') }),
      visit({ title: null, preview: preview('[Image message]') }),
    ]);

    expect(screen.getByText('Olympia')).toBeTruthy();
    expect(screen.getByText('Où est la sortie ?')).toBeTruthy();
    expect(screen.getByText('Visite sans titre')).toBeTruthy();
    expect(screen.queryByText(/Image message|Maintenez/)).toBeNull();
  });

  it('leaves out a conversation without message, unless one waits on the phone', async () => {
    const waiting = visit({ title: 'En attente', messageCount: 0 });
    await storage.setItem(
      'musaium.offline.queue',
      JSON.stringify([
        { id: 'q1', sessionId: waiting.id, text: 'Bonjour', createdAt: Date.now(), retryCount: 0 },
      ]),
    );
    await openCarnet([visit({ title: 'Vide', messageCount: 0 }), waiting]);

    expect(screen.getByText('En attente')).toBeTruthy();
    expect(screen.queryByText('Vide')).toBeNull();
  });

  it('keeps a line for a question asked offline in a conversation the server never listed', async () => {
    const created = makeCreateSessionResponse();
    mockCreateSession.mockResolvedValueOnce(created);
    const { result } = renderHook(() => useStartConversation());
    await act(() => result.current.startConversation());
    await storage.setItem(
      'musaium.offline.queue',
      JSON.stringify([
        {
          id: 'q1',
          sessionId: created.session.id,
          text: 'Bonjour',
          createdAt: Date.now(),
          retryCount: 0,
        },
      ]),
    );
    cutNetwork();
    await openCarnet([]);

    expect(screen.getAllByTestId('carnet-row')).toHaveLength(1);
  });

  it('searches every conversation, past the first page', async () => {
    await openCarnet([...visits(29), visit({ title: 'Nuit au Louvre' }), ...visits(5)]);
    await search('louvre');

    expect(screen.getAllByTestId('carnet-row')).toHaveLength(1);
    expect(screen.getByText('Nuit au Louvre')).toBeTruthy();
  });

  it('shows the first conversation with messages even behind a page of empty ones', async () => {
    await openCarnet([...visits(20, { messageCount: 0 }), visit({ title: 'Enfin' })]);

    expect(screen.getByText('Enfin')).toBeTruthy();
    expect(screen.queryByText('Nouvelle conversation')).toBeNull();
  });
});

describe('APP-CARNET-2 · tri, favoris et choix multiple restent là', () => {
  it('marks a favourite for the eye and for a screen reader, and filters on all of them', async () => {
    const favourite = visit({ title: 'Préférée' });
    await openCarnet([...visits(29), favourite, ...visits(5)]);
    await search('Préférée');
    fireEvent(screen.getByText('Préférée'), 'longPress');
    await search('');
    fireEvent.press(screen.getByTestId('conversations-saved'));
    await settle();

    expect(screen.getAllByTestId('carnet-row')).toHaveLength(1);
    expect(screen.getByLabelText(/Préférée.*Enregistrée/)).toBeTruthy();
    expect(screen.getByTestId('carnet-saved-mark', { includeHiddenElements: true })).toBeTruthy();
  });

  it('puts the longest conversation first, wherever it was', async () => {
    await openCarnet([...visits(25), visit({ title: 'La plus longue', messageCount: 60 })]);
    await choose('Plus de messages');

    expect(screen.getAllByTestId('carnet-row')[0]).toHaveAccessibleName(/La plus longue/);
  });

  it('checks a line in edit mode without opening its conversation', async () => {
    await openCarnet([visit({ title: 'La Joconde' }), visit()]);
    fireEvent.press(screen.getByText('Modifier'));
    fireEvent.press(screen.getByText('La Joconde'));

    expect(screen.getByRole('checkbox', { name: /La Joconde/ })).toBeChecked();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('APP-CARNET-3 · vide, il ramène à Musaium', () => {
  it('leads to the Musaium tab without creating a conversation', async () => {
    await openCarnet([]);
    expect(screen.getByText('Aucune visite')).toBeTruthy();
    fireEvent.press(screen.getByText(START));

    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/home');
    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  it('tells how to keep a favourite, and that a search found nothing, without that button', async () => {
    await openCarnet([visit()]);
    await search('introuvable');
    expect(screen.getByText('Aucune conversation')).toBeTruthy();
    expect(screen.queryByText(START)).toBeNull();

    await search('');
    fireEvent.press(screen.getByTestId('conversations-saved'));
    await settle();
    expect(screen.getByText(/Appuyez longuement sur une session/)).toBeTruthy();
    expect(screen.queryByText(START)).toBeNull();
  });

  it('does not offer it while loading', async () => {
    mockListSessions.mockReturnValue(new Promise(() => undefined));
    await openCarnet([]);
    expect(screen.queryByText(START)).toBeNull();
  });

  it('does not say it is empty while a return is still reading', async () => {
    await openCarnet([]);
    mockListSessions.mockReturnValue(new Promise(() => undefined));
    await comeBack();

    expect(screen.queryByText('Aucune visite')).toBeNull();
    expect(screen.queryByText(START)).toBeNull();
  });
});

describe('APP-CARNET-4 · à jour au retour, une erreur n’est pas un vide', () => {
  it('shows a new conversation first on return, without blanking the screen', async () => {
    await openCarnet([visit({ title: 'Ancienne' })]);
    stored = [visit({ title: 'Nouvelle' }), ...stored];
    act(() => {
      mockFocus.effect();
    });
    expect(screen.getByText('Ancienne')).toBeTruthy();
    await settle();

    expect(screen.getAllByTestId('carnet-row')[0]).toHaveAccessibleName(/Nouvelle/);
  });

  it('says it could not load, and loads on retry', async () => {
    cutNetwork();
    await openCarnet(visits(3));
    expect(screen.getByTestId('error-notice')).toBeTruthy();
    expect(screen.queryByText('Aucune visite')).toBeNull();

    restoreNetwork();
    fireEvent.press(screen.getByTestId('error-notice-retry'));
    await settle();
    expect(screen.getAllByTestId('carnet-row')).toHaveLength(3);
    expect(screen.queryByTestId('error-notice')).toBeNull();
  });

  it('keeps the loaded lines when a refresh fails', async () => {
    await openCarnet(visits(3));
    cutNetwork();
    await comeBack();

    expect(screen.getAllByTestId('carnet-row')).toHaveLength(3);
    expect(screen.getByTestId('error-notice')).toBeTruthy();
  });

  it('shows once a conversation received on two pages', async () => {
    const twice = visit({ title: 'Deux fois' });
    await openCarnet([twice, ...visits(19), twice]);
    await search('Deux fois');

    expect(screen.getAllByTestId('carnet-row')).toHaveLength(1);
  });

  it('never shows the lines of the former account', async () => {
    await openCarnet([visit({ title: 'Secret de A' })]);
    screen.unmount();
    act(forgetAcceptedPreferences);
    cutNetwork();
    await openCarnet([]);

    await waitFor(() => {
      expect(screen.getByTestId('error-notice')).toBeTruthy();
    });
    expect(screen.queryByText('Secret de A')).toBeNull();
  });
});
