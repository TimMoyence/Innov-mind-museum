import type * as ReactTypes from 'react';
import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Modal, type AppStateStatus } from 'react-native';

import { act, fireEvent, render, screen } from './render-chat-screen';
import { speakAppLanguage } from './real-i18n';
import { makeAppError, makePostMessageResponse } from '@/__tests__/helpers/factories';

export const mockServer = {
  createSession: jest.fn(),
  postMessage: jest.fn(),
  getSession: jest.fn(),
  postAudioMessage: jest.fn(),
  sendMessageSmart: jest.fn(),
  synthesizeSpeech: jest.fn(),
  deleteSessionIfEmpty: jest.fn(),
  compare: jest.fn(),
};
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    createSession: (...args: unknown[]) => mockServer.createSession(...args),
    getSession: (...args: unknown[]) => mockServer.getSession(...args),
    postMessage: (...args: unknown[]) => mockServer.postMessage(...args),
    postAudioMessage: (...args: unknown[]) => mockServer.postAudioMessage(...args),
    sendMessageSmart: (...args: unknown[]) => mockServer.sendMessageSmart(...args),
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

const mockNetwork = { isOnline: true };
export const setNetwork = (isOnline: boolean): void => {
  mockNetwork.isOnline = isOnline;
};
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => ({
  useConnectivity: () => mockNetwork,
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

jest.mock('@/shared/ui/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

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

const mockSecureStore = { voiceIntroAccepted: true };
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(mockSecureStore.voiceIntroAccepted ? 'true' : null),
  setItemAsync: () => Promise.resolve(),
}));

const mockVoices = { started: [] as string[], playing: [] as string[], isUnreadable: false };
const mockStartVoice = (voice: string) => {
  mockVoices.started.push(voice);
  mockVoices.playing.push(voice);
};
const mockStopVoice = (isStopped: (voice: string) => boolean) => {
  mockVoices.playing = mockVoices.playing.filter((voice) => !isStopped(voice));
};
export const speaker = {
  playing: () => mockVoices.playing,
  started: () => mockVoices.started,
  breakFiles: () => {
    mockVoices.isUnreadable = true;
  },
};
jest.mock('expo-speech', () => ({
  speak: (text: string) => {
    mockStartVoice(`phone: ${text}`);
  },
  stop: () => {
    mockStopVoice((voice) => voice.startsWith('phone: '));
    return Promise.resolve();
  },
}));

jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: null }));

const mockPhone = {
  openGallery: jest.fn(),
  openCamera: jest.fn(),
  cameraAccess: 'granted',
};
export const phone = mockPhone;
jest.mock('expo-image-picker', () => ({
  PermissionStatus: { GRANTED: 'granted' },
  requestMediaLibraryPermissionsAsync: () => Promise.resolve({ status: 'granted' }),
  requestCameraPermissionsAsync: () => Promise.resolve({ status: mockPhone.cameraAccess }),
  launchImageLibraryAsync: () => mockPhone.openGallery(),
  launchCameraAsync: () => mockPhone.openCamera(),
}));

jest.mock('@/features/chat/application/imageUploadOptimization', () => ({
  optimizeImageAdaptive: (uri: string) => Promise.resolve({ uploadUri: uri }),
}));

jest.mock('expo-camera', () => ({
  PermissionStatus: { UNDETERMINED: 'undetermined', GRANTED: 'granted' },
  CameraView: () => null,
  useCameraPermissions: () => [{ status: 'granted', granted: true }, jest.fn()],
}));

const mockMicrophone = {
  isAllowed: true,
  file: 0,
  startedAt: null as number | null,
  sessionAllowsRecording: false,
  stopped: Promise.resolve(),
};
export const microphone = {
  holdStop: () => {
    let release: () => void = () => undefined;
    mockMicrophone.stopped = new Promise((resolve) => {
      release = resolve;
    });
    return async () => {
      release();
      await wait();
    };
  },
  isOpen: () => mockMicrophone.startedAt !== null || mockMicrophone.sessionAllowsRecording,
  recordingsStarted: jest.fn(),
};
const mockRecordingsStarted = microphone.recordingsStarted;
const mockRecorder = {
  get uri() {
    return `file:///voice-${String(mockMicrophone.file)}.m4a`;
  },
  prepareToRecordAsync: (options?: unknown) => {
    if (options || mockMicrophone.file === 0) mockMicrophone.file += 1;
    return Promise.resolve();
  },
  record: () => {
    mockMicrophone.startedAt = Date.now();
    mockRecordingsStarted();
  },
  stop: () => {
    mockMicrophone.startedAt = null;
    return mockMicrophone.stopped;
  },
  getStatus: () => ({
    isRecording: mockMicrophone.startedAt !== null,
    durationMillis: mockMicrophone.startedAt === null ? 0 : Date.now() - mockMicrophone.startedAt,
    metering: -20,
  }),
};
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } },
  useAudioRecorder: () => mockRecorder,
  createAudioPlayer: ({ uri }: { uri: string }) => {
    const voice = atob(uri.split(',')[1] ?? '');
    return {
      isLoaded: !mockVoices.isUnreadable,
      play: () => {
        if (mockVoices.isUnreadable) return;
        mockStartVoice(voice);
      },
      remove: () => {
        mockStopVoice((other) => other === voice);
      },
      addListener: jest.fn(),
    };
  },
  setAudioModeAsync: ({ allowsRecording = false }: { allowsRecording?: boolean }) => {
    mockMicrophone.sessionAllowsRecording = allowsRecording;
    if (!allowsRecording) mockMicrophone.startedAt = null;
    return Promise.resolve();
  },
  AudioModule: {
    requestRecordingPermissionsAsync: () => Promise.resolve({ granted: mockMicrophone.isAllowed }),
  },
}));

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';
import { OfflineQueueProvider } from '@/features/chat/application/useOfflineQueue';
import type { ApiMessage } from '@/features/chat/application/chatSessionLogic.pure';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';
import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { useAudioDescriptionStore } from '@/features/settings/infrastructure/audioDescriptionStore';
import { resetBootstrapProfileGuard } from '@/shared/infrastructure/bootstrapProfile';

type ConsentState = 'given' | 'never' | 'unread';

export interface ComposerScreenSetup {
  consent?: ConsentState;
  isVoiceIntroAccepted?: boolean;
  isMicrophoneAllowed?: boolean;
  isOnline?: boolean;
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

export const wait = (milliseconds = 1_000): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(milliseconds);
  });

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
  Object.assign(mockVoices, { started: [], playing: [], isUnreadable: false });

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
  mockServer.sendMessageSmart.mockResolvedValue(makePostMessageResponse());
  mockServer.postAudioMessage.mockResolvedValue(makePostMessageResponse());
  mockServer.synthesizeSpeech.mockImplementation((messageId: string) =>
    Promise.resolve(speechOf(messageId)),
  );
  mockServer.deleteSessionIfEmpty.mockResolvedValue(undefined);
  mockAccount.save.mockResolvedValue({});
  mockPhone.cameraAccess = 'granted';
  mockPhone.openGallery.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///galerie.jpg' }],
  });
  mockPhone.openCamera.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///photo.jpg' }],
  });

  mockNetwork.isOnline = setup.isOnline ?? true;
  mockSecureStore.voiceIntroAccepted = setup.isVoiceIntroAccepted ?? true;
  Object.assign(mockMicrophone, {
    isAllowed: setup.isMicrophoneAllowed ?? true,
    file: 0,
    startedAt: null,
    sessionAllowsRecording: false,
    stopped: Promise.resolve(),
  });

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
    } as ReturnType<typeof AppState.addEventListener>;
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
      mockNetwork.isOnline = isOnline;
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
