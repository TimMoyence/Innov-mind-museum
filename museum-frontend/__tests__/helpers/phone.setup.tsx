import { act } from '@testing-library/react-native';

export const wait = (milliseconds = 1_000): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(milliseconds);
  });

const mockNetwork = { isOnline: true, listeners: new Set<() => void>() };
export const setNetwork = (isOnline: boolean): void => {
  act(() => {
    mockNetwork.isOnline = isOnline;
    mockNetwork.listeners.forEach((listener) => {
      listener();
    });
  });
};
jest.mock('@/shared/infrastructure/connectivity/useConnectivity', () => {
  const { useSyncExternalStore } = require('react');
  const subscribe = (listener: () => void) => {
    mockNetwork.listeners.add(listener);
    return () => mockNetwork.listeners.delete(listener);
  };
  return {
    useConnectivity: () => ({
      isOnline: useSyncExternalStore(subscribe, () => mockNetwork.isOnline),
    }),
  };
});

jest.mock('@/shared/ui/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const mockSecureStore = {
  voiceIntroAccepted: true,
  items: null as Map<string, string> | null,
};
jest.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) =>
    Promise.resolve(
      mockSecureStore.items
        ? (mockSecureStore.items.get(key) ?? null)
        : mockSecureStore.voiceIntroAccepted
          ? 'true'
          : null,
    ),
  setItemAsync: (key: string, value: string) => {
    mockSecureStore.items?.set(key, value);
    return Promise.resolve();
  },
  deleteItemAsync: (key: string) => {
    mockSecureStore.items?.delete(key);
    return Promise.resolve();
  },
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

export interface PhoneSetup {
  isVoiceIntroAccepted?: boolean;
  isMicrophoneAllowed?: boolean;
  isOnline?: boolean;
  secureItems?: Map<string, string>;
}

export const resetPhone = (setup: PhoneSetup): void => {
  Object.assign(mockVoices, { started: [], playing: [], isUnreadable: false });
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
  mockSecureStore.items = setup.secureItems ?? null;
};
