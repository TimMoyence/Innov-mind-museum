import type { EffectCallback, ReactNode } from 'react';
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { resetPhone, setNetwork, wait } from './phone.setup';
import { act, fireEvent, render, screen, within } from './render-chat-screen';
import { nonNull } from './nonNull';
import { speakAppLanguage } from './real-i18n';
import { createGuestServer, makeSessionOf } from './guest-server';

jest.mock('@react-navigation/native', () => {
  const navigation = { setOptions: jest.fn(), addListener: () => jest.fn() };
  return { useNavigation: () => navigation };
});
jest.mock('@/features/chat/application/DataModeProvider', () => ({
  useDataMode: () => ({ isLowData: false, resolved: 'normal', preference: 'auto', metered: false }),
}));
jest.mock('@/features/museum/application/useMuseumPrefetch', () => ({
  useMuseumPrefetch: jest.fn(),
}));
jest.mock('@/features/museum/application/useLocation', () => ({
  useLocation: () => ({
    latitude: null,
    longitude: null,
    status: 'denied',
    precision: null,
    error: null,
  }),
}));
jest.mock('@/shared/infrastructure/inAppReview', () => ({
  incrementCompletedSessions: jest.fn(),
}));
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  getClient: jest.fn(),
  setUser: jest.fn(),
}));

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';
import SettingsScreen from '@/app/(stack)/settings';
import CarnetScreen from '@/app/(tabs)/conversations';
import HomeScreen from '@/app/(tabs)/home';
import IndexScreen from '@/app/index';
import { AuthProvider, useAuth } from '@/features/auth/application/AuthContext';
import { closeGuestDoor } from '@/features/auth/application/guestDoor';
import { GuestDoorHost } from '@/features/auth/ui/GuestDoorHost';
import { useProtectedRoute } from '@/features/auth/useProtectedRoute';
import {
  forgetOpeningQuestion,
  useOpeningQuestionStore,
} from '@/features/chat/application/openingQuestion';
import { useRefusedQuestionsStore } from '@/features/chat/application/refusedQuestions';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { PaywallProvider, usePaywall } from '@/features/paywall/application/PaywallProvider';
import { useSession } from '@/features/auth/application/session';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { resetBootstrapProfileGuard } from '@/shared/infrastructure/bootstrapProfile';
import { httpClient } from '@/shared/infrastructure/httpClient';

const IsFocused = createContext(true);
const Address = createContext('');

let pages: string[] = [];
const listeners = new Set<() => void>();
const show = (next: string[]) => {
  pages = next;
  listeners.forEach((listener) => {
    listener();
  });
};
const usePages = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pages,
  );

const router = {
  push: (path: string) => {
    show([...pages, path]);
  },
  navigate: (path: string) => {
    show([...pages, path]);
  },
  replace: (path: string) => {
    show([...pages.slice(0, -1), path]);
  },
  back: () => {
    show(pages.slice(0, -1));
  },
  canGoBack: () => pages.length > 1,
  dismissTo: (path: string) => {
    const rank = pages.lastIndexOf(path);
    show(rank < 0 ? [...pages.slice(0, -1), path] : pages.slice(0, rank + 1));
  },
};

const Redirect = ({ href }: { href: string }) => {
  useEffect(() => {
    router.replace(href);
  }, [href]);
  return null;
};

const readAddress = (address: string): Record<string, string> => {
  const [path = '', query = ''] = address.split('?');
  return {
    sessionId: path.split('/').at(-1) ?? '',
    ...Object.fromEntries(new URLSearchParams(query)),
  };
};

const SCREENS: Record<string, () => ReactNode> = {
  '/': IndexScreen,
  '/(tabs)/home': HomeScreen,
  '/(tabs)/conversations': CarnetScreen,
  '/(stack)/settings': SettingsScreen,
};

const Page = ({ address }: { address: string }) => {
  const Screen = address.includes('/chat/') ? ChatSessionScreen : SCREENS[address];
  return Screen ? <Screen /> : <Text>{address}</Text>;
};

const useWhileFocused = (effect: EffectCallback) => {
  const isFocused = useContext(IsFocused);
  useEffect(() => (isFocused ? effect() : undefined), [effect, isFocused]);
};

let account: ReturnType<typeof useAuth>;
let isPremiumOfferOpen = false;
const Witness = () => {
  const auth = useAuth();
  const { isOpen } = usePaywall();
  useEffect(() => {
    account = auth;
    isPremiumOfferOpen = isOpen;
  });
  return null;
};

const Guard = ({ children }: { children: ReactNode }) => {
  useProtectedRoute();
  return children;
};

const App = () => {
  const opened = usePages();
  return (
    <PaywallProvider>
      <AuthProvider>
        <OfflineQueueProvider>
          <Witness />
          <Guard>
            {opened.map((address, rank) => (
              <IsFocused.Provider
                key={`${String(rank)}${address}`}
                value={rank === opened.length - 1}
              >
                <Address.Provider value={address}>
                  <View testID={`page-${String(rank)}`}>
                    <Page address={address} />
                  </View>
                </Address.Provider>
              </IsFocused.Provider>
            ))}
            <GuestDoorHost />
          </Guard>
        </OfflineQueueProvider>
      </AuthProvider>
    </PaywallProvider>
  );
};

const forgetMemory = () => {
  closeGuestDoor();
  useSession.setState({ kind: 'unknown', isClaimPending: false });
  forgetOpeningQuestion();
  resetBootstrapProfileGuard();
  useChatSessionStore.setState({ sessions: {} });
  useConversationsStore.setState({ items: [], removedIds: [], savedSessionIds: [] });
};

const startApp = async (address: string) => {
  pages = [address];
  const view = render(<App />);
  await wait();
  return view;
};

export const openApp = async (address = '/') => {
  jest.useFakeTimers();
  speakAppLanguage('fr');
  await AsyncStorage.clear();
  const secureItems = new Map([['musaium.voice.disclosure_acknowledged.conversation-1', 'true']]);
  resetPhone({ secureItems });
  useUserProfileStore.setState({ hasSeenOnboarding: false });
  forgetMemory();
  const server = createGuestServer();
  httpClient.defaults.adapter = server.adapter as never;

  Object.assign(jest.requireMock<object>('expo-router'), {
    router,
    Redirect,
    useRouter: () => router,
    useSegments: () => usePages().at(-1)?.split('?')[0]?.split('/').filter(Boolean) ?? [],
    useLocalSearchParams: () => readAddress(useContext(Address)),
  });
  jest.requireMock<Record<string, unknown>>('@react-navigation/native').useFocusEffect =
    useWhileFocused;

  let view = await startApp(address);
  return {
    server,
    setOnline: async (isOnline: boolean) => {
      server.setOnline(isOnline);
      setNetwork(isOnline);
      await wait();
    },
    goTo: async (path: string) => {
      act(() => {
        router.push(path);
      });
      await wait();
    },
    goBack: async () => {
      act(() => {
        router.back();
      });
      await wait();
    },
    signIn: async (id = 8) => {
      await act(async () => {
        const entered = account.loginWithSession(makeSessionOf(id));
        await jest.advanceTimersByTimeAsync(1_000);
        await entered;
      });
      await wait();
    },
    signOut: async () => {
      await act(async () => {
        const left = account.logout();
        await jest.advanceTimersByTimeAsync(1_000);
        await left;
      });
      await wait();
    },
    restart: async (nextAddress = '/') => {
      await wait();
      view.unmount();
      const kept = await AsyncStorage.multiGet([...(await AsyncStorage.getAllKeys())]);
      forgetMemory();
      await AsyncStorage.multiSet(kept as [string, string][]);
      await useOpeningQuestionStore.persist.rehydrate();
      await useRefusedQuestionsStore.persist.rehydrate();
      view = await startApp(nextAddress);
    },
  };
};

export const pagesOpen = (): readonly string[] => pages;
export const isLocked = (): boolean => account.isBiometricLocked;
export const pageShown = (): string => pages.at(-1) ?? '';
export const inPage = () =>
  within(screen.getByTestId(`page-${String(pages.length - 1)}`, { includeHiddenElements: true }));
export const barText = (): string =>
  inPage().getByTestId('chat-input', { includeHiddenElements: true }).props.value as string;
export const isPremiumOffered = (): boolean => isPremiumOfferOpen;
export const linesOf = (text: string | RegExp): number =>
  screen.queryAllByText(text, { includeHiddenElements: true }).length;

export const touch = async (text: string): Promise<void> => {
  const shown = screen.getAllByText(text, { includeHiddenElements: true });
  fireEvent.press(nonNull(shown.at(-1)));
  await wait();
};

export const pressButton = async (testID: string): Promise<void> => {
  fireEvent.press(inPage().getByTestId(testID, { includeHiddenElements: true }));
  await wait();
};

export const closeWindow = async (): Promise<void> => {
  fireEvent.press(screen.getByTestId('guest-door-close', { includeHiddenElements: true }));
  await wait();
};

export const askHere = async (question: string): Promise<void> => {
  fireEvent.changeText(
    inPage().getByTestId('chat-input', { includeHiddenElements: true }),
    question,
  );
  await pressButton('send-button');
};

export const AGE = "J'ai 15 ans ou plus";
export const ACCEPT = 'Accepter tout';
export const HAVE_ACCOUNT = "J'ai déjà un compte";
export const CREATE_ACCOUNT = 'Créer un compte';
export const LIMIT_TITLE = 'Créez votre compte pour continuer.';
export const FULL_TITLE = "L'essai est complet pour aujourd'hui.";

export const enterTrial = async (): Promise<void> => {
  await touch(AGE);
  await touch(ACCEPT);
};

export const askThree = async (): Promise<void> => {
  await askHere('Question 1');
  await enterTrial();
  await askHere('Question 2');
  await askHere('Question 3');
};

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});
