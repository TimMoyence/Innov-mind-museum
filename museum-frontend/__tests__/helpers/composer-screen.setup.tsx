import type * as ReactTypes from 'react';
import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Modal, type AppStateStatus } from 'react-native';

import { resetPhone, setNetwork, wait, type PhoneSetup } from './phone.setup';
import { act, fireEvent, render, screen } from './render-chat-screen';
import { speakAppLanguage } from './real-i18n';
import { makeAppError, makePostMessageResponse } from '@/__tests__/helpers/factories';

export { microphone, phone, setNetwork, speaker, wait } from './phone.setup';

export const mockServer = {
  createSession: jest.fn(),
  postMessage: jest.fn(),
  getSession: jest.fn(),
  postAudioMessage: jest.fn(),
  sendLive: jest.fn(),
  synthesizeSpeech: jest.fn(),
  deleteSessionIfEmpty: jest.fn(),
  compare: jest.fn(),
};
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    createSession: (...args: unknown[]) => mockServer.createSession(...args),
    getSession: (...args: unknown[]) => mockServer.getSession(...args),
    postMessage: (params: { idempotencyKey?: string }) =>
      (params.idempotencyKey?.startsWith('offline-')
        ? mockServer.postMessage
        : mockServer.sendLive)(params),
    postAudioMessage: (...args: unknown[]) => mockServer.postAudioMessage(...args),
    synthesizeSpeech: (...args: unknown[]) => mockServer.synthesizeSpeech(...args),
    deleteSessionIfEmpty: (...args: unknown[]) => mockServer.deleteSessionIfEmpty(...args),
  },
}));

export const mockAccount = { read: jest.fn(), save: jest.fn() };
jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: { me: () => mockAccount.read() },
}));
jest.mock('@/shared/api/openapiClient', () => ({
  openApiRequest: ({ json }: { json: unknown }) => mockAccount.save(json),
}));
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  setUser: jest.fn(),
}));

jest.mock('@/features/chat/application/useCompareTrigger', () => ({
  useCompareTrigger: () => ({
    trigger: (image: { uri: string }) => mockServer.compare(image.uri),
    isPending: false,
    error: null,
  }),
}));

jest.mock('@/shared/infrastructure/inAppReview', () => ({
  incrementCompletedSessions: jest.fn(),
}));

const mockNavigation = {
  setOptions: jest.fn(),
  addListener: () => jest.fn(),
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: (effect: ReactTypes.EffectCallback) => {
    const ReactRuntime = require('react') as typeof ReactTypes;
    ReactRuntime.useEffect(() => effect(), [effect]);
  },
}));

jest.mock('@/features/chat/application/DataModeProvider', () => ({
  useDataMode: () => ({ isLowData: false, resolved: 'normal', preference: 'auto', metered: false }),
}));

jest.mock('@/features/settings/application/useRuntimeSettings', () => ({
  useRuntimeSettings: () => ({ locale: 'fr-FR', museumMode: true, guideLevel: 'beginner' }),
}));

jest.mock('@/features/museum/application/useMuseumPrefetch', () => ({
  useMuseumPrefetch: jest.fn(),
}));

const mockConsent = { read: jest.fn() };
jest.mock('@/features/chat/infrastructure/consentStorageService', () => ({
  consentStorageService: {
    readAccepted: () => mockConsent.read(),
    setAccepted: () => {
      mockConsent.read.mockResolvedValue('true');
      return Promise.resolve();
    },
  },
  clearConsentAcceptedFlag: jest.fn(),
}));

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import type { ApiMessage } from '@/features/chat/application/chatSessionLogic.pure';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';
import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { useAudioDescriptionStore } from '@/features/settings/infrastructure/audioDescriptionStore';
import { resetBootstrapProfileGuard } from '@/shared/infrastructure/bootstrapProfile';

type ConsentState = 'given' | 'never' | 'unread';

export interface ComposerScreenSetup extends PhoneSetup {
  consent?: ConsentState;
  intent?: 'audio' | 'walk';
  savedIntent?: 'default' | 'walk';
  isSessionSlow?: boolean;
  messages?: ApiMessage[];
  isReadAloud?: boolean;
  sottoVoce?: 'true' | 'false';
}

const SOTTO_VOCE = 'settings.sotto_voce_mode';

export const readSottoVoce = (): Promise<string | null> => AsyncStorage.getItem(SOTTO_VOCE);

const startApp = async ({ isReadAloud = false, sottoVoce }: ComposerScreenSetup): Promise<void> => {
  useAudioDescriptionStore.setState(useAudioDescriptionStore.getInitialState());
  await AsyncStorage.clear();
  await AsyncStorage.setItem(
    'musaium.audioDescription',
    JSON.stringify({ state: { enabled: isReadAloud }, version: 1 }),
  );
  if (sottoVoce) await AsyncStorage.setItem(SOTTO_VOCE, sottoVoce);
  resetBootstrapProfileGuard();
  await useAudioDescriptionStore.persist.rehydrate();
};

export const speechOf = (messageId: string): ArrayBuffer =>
  new TextEncoder().encode(messageId).buffer;

let isSettingOn = false;
export const settingIsOn = (): boolean => isSettingOn;
const AudioDescriptionSetting = () => {
  const { enabled } = useAudioDescriptionMode();
  useEffect(() => {
    isSettingOn = enabled;
  }, [enabled]);
  return null;
};

let appStateListeners: ((state: AppStateStatus) => void)[] = [];

export const prepareComposerScreen = async (setup: ComposerScreenSetup) => {
  jest.useFakeTimers();
  speakAppLanguage('fr');
  useChatSessionStore.setState({ sessions: {} });
  await startApp(setup);

  let finishLoading: () => void = () => undefined;
  const loaded = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  if (!setup.isSessionSlow) finishLoading();
  mockServer.getSession.mockImplementation(async () => {
    await loaded;
    return {
      session: { title: 'Bordeaux', museumName: null, museumMode: true, intent: setup.savedIntent },
      messages: setup.messages ?? [],
    };
  });
  mockServer.sendLive.mockResolvedValue(makePostMessageResponse());
  mockServer.postAudioMessage.mockResolvedValue(makePostMessageResponse());
  mockServer.synthesizeSpeech.mockImplementation((messageId: string) =>
    Promise.resolve(speechOf(messageId)),
  );
  mockServer.deleteSessionIfEmpty.mockResolvedValue(undefined);
  mockAccount.save.mockResolvedValue({});

  resetPhone(setup);

  const consent = setup.consent ?? 'given';
  const pendingReads: ((value: string | null) => void)[] = [];
  mockConsent.read.mockImplementation(() =>
    consent === 'unread'
      ? new Promise((resolve) => pendingReads.push(resolve))
      : Promise.resolve(consent === 'given' ? 'true' : null),
  );

  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    appStateListeners.push(listener);
    return {
      remove: () => {
        appStateListeners = appStateListeners.filter((other) => other !== listener);
      },
    };
  });

  return {
    finishLoading: async () => {
      finishLoading();
      await wait();
    },
    readConsent: async (value: 'true' | null) => {
      pendingReads.forEach((resolve) => {
        resolve(value);
      });
      await wait();
    },
  };
};

export const openComposerScreen = async (setup: ComposerScreenSetup = {}) => {
  const answers = await prepareComposerScreen(setup);
  const expoRouter = jest.requireMock<Record<string, unknown>>('expo-router');
  expoRouter.useLocalSearchParams = () => ({ sessionId: 'session-1', intent: setup.intent });

  const app = (
    <OfflineQueueProvider>
      <AudioDescriptionSetting />
      <ChatSessionScreen />
    </OfflineQueueProvider>
  );
  const view = render(app);
  await wait();

  return {
    leave: () => {
      view.unmount();
    },
    reopen: async () => {
      render(app);
      await wait();
    },
    ...answers,
    setOnline: async (isOnline: boolean) => {
      setNetwork(isOnline);
      view.rerender(
        <OfflineQueueProvider>
          <AudioDescriptionSetting />
          <ChatSessionScreen />
        </OfflineQueueProvider>,
      );
      await wait();
    },
  };
};

export const lockPhone = async (): Promise<void> => {
  act(() => {
    appStateListeners.forEach((listener) => {
      listener('background');
    });
  });
  await wait(0);
};

export const pressAndroidBack = async (): Promise<void> => {
  const opened = screen.UNSAFE_getAllByType(Modal).filter(({ props }) => props.visible !== false);
  act(() => {
    opened.at(-1)?.props.onRequestClose();
  });
  await wait(0);
};

export const MIC = 'composer-mic-button';
export const SEND = 'send-button';
export const ATTACH = 'composer-attach-button';
export const FIELD = 'chat-input';
export const VOICE_SEND = 'voice-capture-send';
export const VOICE_CANCEL = 'voice-capture-cancel';

const find = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });

export const press = async (testID: string): Promise<void> => {
  fireEvent.press(find(testID));
  await wait(0);
};

export const type = (text: string): void => {
  fireEvent.changeText(find(FIELD), text);
};

export const isEnabled = (testID: string): boolean =>
  find(testID).props.accessibilityState?.disabled !== true;

export const offlineError = () => makeAppError({ kind: 'Network' });

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});
