import type { EffectCallback } from 'react';
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';

import {
  mockServer,
  prepareComposerScreen,
  setNetwork,
  wait,
  type ComposerScreenSetup,
} from './composer-screen.setup';
import { act, fireEvent, render, screen, within } from './render-chat-screen';
import { makeCreateSessionResponse } from './factories';

type Position = Pick<ReturnType<typeof useLocation>, 'latitude' | 'longitude' | 'status'> & {
  precision: 'fresh' | 'cached' | null;
  error: string | null;
};

export const NO_POSITION: Position = {
  latitude: null,
  longitude: null,
  status: 'denied',
  precision: null,
  error: null,
};
export const SEARCHING: Position = { ...NO_POSITION, status: 'granted' };
export const SILENT: Position = { ...SEARCHING, error: 'timeout' };
export const BORDEAUX: Position = {
  latitude: 44.84,
  longitude: -0.57,
  status: 'granted',
  precision: 'fresh',
  error: null,
};

jest.mock('@/features/museum/application/useLocation', () => {
  const { create } = require('zustand');
  return { useLocation: create(() => ({})) };
});

export const mockSuggestions = {
  listSessions: jest.fn(),
  detectMuseum: jest.fn(),
  dailyArt: jest.fn(),
};
jest.mock('@/features/museum/infrastructure/museumApi', () => ({
  museumApi: { detectMuseum: (...args: unknown[]) => mockSuggestions.detectMuseum(...args) },
}));
jest.mock('@/features/daily-art/infrastructure/dailyArtApi', () => ({
  fetchDailyArt: (...args: unknown[]) => mockSuggestions.dailyArt(...args),
}));

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';
import HomeScreen from '@/app/(tabs)/home';
import { AuthProvider, useAuth } from '@/features/auth/application/AuthContext';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import type { useLocation } from '@/features/museum/application/useLocation';
import { locationCache } from '@/features/museum/infrastructure/locationCache';
import * as httpClient from '@/shared/infrastructure/httpClient';

const IsFocused = createContext(true);
const Address = createContext('');

let pages: string[] = [];
let redraw: () => void = () => undefined;
const show = (next: string[]) => {
  pages = next;
  redraw();
};
const open = (path: string) => {
  show([...pages, path]);
};
const close = () => {
  show(pages.slice(0, -1));
};
const usePages = () =>
  useSyncExternalStore(
    (listener) => {
      redraw = listener;
      return () => undefined;
    },
    () => pages,
  );

const readAddress = (address: string): Record<string, string> => {
  const [path = '', query = ''] = address.split('?');
  return {
    sessionId: path.split('/').at(-1) ?? '',
    ...Object.fromEntries(new URLSearchParams(query)),
  };
};

const setPosition = async (position: Position) => {
  const { latitude, longitude } = position;
  if (latitude === null || longitude === null) await locationCache.clear();
  else await locationCache.save({ latitude, longitude });
  jest
    .requireMock<{
      useLocation: { setState: (state: Position) => void };
    }>('@/features/museum/application/useLocation')
    .useLocation.setState(position);
};

const useAddress = () => readAddress(useContext(Address));

const useWhileFocused = (effect: EffectCallback) => {
  const isFocused = useContext(IsFocused);
  useEffect(() => (isFocused ? effect() : undefined), [effect, isFocused]);
};

let signOut: () => Promise<void> = () => Promise.resolve();
const Account = () => {
  const { logout } = useAuth();
  useEffect(() => {
    signOut = logout;
  });
  return null;
};

const App = () => {
  const opened = usePages();
  return (
    <AuthProvider>
      <Account />
      <OfflineQueueProvider>
        <IsFocused.Provider value={opened.length === 0}>
          <View testID="home">
            <HomeScreen />
          </View>
        </IsFocused.Provider>
        {opened.map((address, rank) => (
          <IsFocused.Provider key={`${String(rank)}${address}`} value={rank === opened.length - 1}>
            <Address.Provider value={address}>
              {address.includes('/chat/') ? (
                <View testID="chat">
                  <ChatSessionScreen />
                </View>
              ) : (
                <Text>{address}</Text>
              )}
            </Address.Provider>
          </IsFocused.Provider>
        ))}
      </OfflineQueueProvider>
    </AuthProvider>
  );
};

interface HomeSetup extends ComposerScreenSetup {
  position?: Position;
}

export const openHome = async ({ position = NO_POSITION, ...setup }: HomeSetup = {}) => {
  await prepareComposerScreen(setup);
  await setPosition(position);
  pages = [];

  let created = 0;
  mockServer.createSession.mockImplementation(() => {
    created += 1;
    const response = makeCreateSessionResponse();
    return Promise.resolve({
      session: { ...response.session, id: `session-${String(created)}` },
    });
  });

  const { chatApi } = jest.requireMock<{ chatApi: Record<string, unknown> }>(
    '@/features/chat/infrastructure/chatApi',
  );
  chatApi.listSessions = mockSuggestions.listSessions;

  const expoRouter = jest.requireMock<
    Record<string, unknown> & { router: Record<string, jest.Mock> }
  >('expo-router');
  expoRouter.router.push?.mockImplementation((path: string) => {
    open(path);
  });
  expoRouter.router.back?.mockImplementation(() => {
    close();
  });
  expoRouter.useLocalSearchParams = useAddress;
  jest.requireMock<Record<string, unknown>>('@react-navigation/native').useFocusEffect =
    useWhileFocused;

  let expire: (() => void) | null = null;
  jest.spyOn(httpClient, 'setUnauthorizedHandler').mockImplementation((handler) => {
    expire = handler;
  });

  render(<App />);
  await wait();
  const bar = inHome().queryByTestId('chat-input');
  if (bar) fireEvent.changeText(bar, '');
  return {
    follow: async (path: string) => {
      act(() => {
        open(path);
      });
      await wait();
    },
    goBack: async () => {
      act(() => {
        close();
      });
      await wait();
    },
    signOut: async () => {
      await act(async () => {
        const left = signOut();
        await jest.advanceTimersByTimeAsync(1_000);
        await left;
      });
    },
    expireSession: async () => {
      act(() => {
        expire?.();
      });
      await wait();
    },
    setOnline: async (isOnline: boolean) => {
      act(() => {
        setNetwork(isOnline);
        show([...pages]);
      });
      await wait();
    },
    moveTo: async (next: Position) => {
      await act(() => setPosition(next));
      await wait();
    },
  };
};

export const inHome = () => within(screen.getByTestId('home', { includeHiddenElements: true }));
export const inChat = () => within(screen.getByTestId('chat', { includeHiddenElements: true }));
export const isChatOpen = (): boolean => screen.queryByTestId('chat') !== null;

type Area = ReturnType<typeof within>;

export const touchIn = async (area: Area, label: string): Promise<void> => {
  fireEvent.press(area.getByText(label, { includeHiddenElements: true }));
  await wait();
};

export const pressIn = async (area: Area, testID: string): Promise<void> => {
  fireEvent.press(area.getByTestId(testID, { includeHiddenElements: true }));
  await wait();
};

export const typeAtHome = (text: string): void => {
  fireEvent.changeText(inHome().getByTestId('chat-input'), text);
};

export const barOf = (area: Area): string =>
  area.getByTestId('chat-input', { includeHiddenElements: true }).props.value as string;

export const sentTexts = (): unknown[] =>
  mockServer.sendMessageSmart.mock.calls.map(([message]) => (message as { text?: string }).text);

beforeEach(() => {
  mockSuggestions.listSessions.mockResolvedValue({ sessions: [] });
  mockSuggestions.detectMuseum.mockResolvedValue({
    museumId: null,
    name: null,
    distance: null,
    confidence: 0,
  });
  mockSuggestions.dailyArt.mockRejectedValue(new Error('none'));
});
