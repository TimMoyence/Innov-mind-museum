import type * as ReactTypes from 'react';
import { Text } from 'react-native';
import { act, render, screen } from './render-chat-screen';

import { speakAppLanguage } from './real-i18n';
import type { ChatUiMessage } from '@/features/chat/application/chatSessionLogic.pure';

export const mockAnswerApi = {
  setMessageFeedback: jest.fn(),
  reportMessage: jest.fn(),
  deleteSessionIfEmpty: jest.fn(),
  createSession: jest.fn(),
};
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    setMessageFeedback: (...args: unknown[]) => mockAnswerApi.setMessageFeedback(...args),
    reportMessage: (...args: unknown[]) => mockAnswerApi.reportMessage(...args),
    deleteSessionIfEmpty: (...args: unknown[]) => mockAnswerApi.deleteSessionIfEmpty(...args),
    createSession: (...args: unknown[]) => mockAnswerApi.createSession(...args),
  },
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    setOptions: jest.fn(),
    canGoBack: () => true,
    addListener: jest.fn(() => jest.fn()),
  }),
  useFocusEffect: (effect: ReactTypes.EffectCallback) => {
    const ReactRuntime = require('react') as typeof ReactTypes;
    ReactRuntime.useEffect(() => effect(), [effect]);
  },
}));

const mockSession = { current: {} as Record<string, unknown> };
jest.mock('@/features/chat/application/useChatSession', () => ({
  useChatSession: () => mockSession.current,
}));

const mockConsent = { resolved: true };
jest.mock('@/features/chat/application/useAiConsent', () => ({
  useAiConsent: () => ({
    showAiConsent: false,
    setShowAiConsent: jest.fn(),
    consentResolved: mockConsent.resolved,
    acceptAiConsent: jest.fn(),
    recheckConsent: jest.fn(),
  }),
}));

const mockPicker = { selectedImage: null as string | null, clearSelectedImage: jest.fn() };
jest.mock('@/features/chat/application/useImagePicker', () => ({
  useImagePicker: () => ({
    ...mockPicker,
    onPickImage: jest.fn(),
    onTakePicture: jest.fn(),
  }),
}));

jest.mock('@/features/chat/application/useAudioRecorder', () => ({
  useAudioRecorder: () => ({
    isRecording: false,
    recordedAudioUri: null,
    recordedAudioBlob: null,
    isPlayingAudio: false,
    toggleRecording: jest.fn(),
    playRecordedAudio: jest.fn(),
    clearRecordedAudio: jest.fn(),
  }),
}));

const mockSpeech = { failedMessageId: null as string | null, togglePlayback: jest.fn() };
jest.mock('@/features/chat/application/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    isPlaying: false,
    isLoading: false,
    activeMessageId: null,
    skippedLowDataMessageId: null,
    stopPlayback: jest.fn(),
    ...mockSpeech,
  }),
}));

jest.mock('@/features/chat/application/useAutoTts', () => ({
  useAutoTts: () => ({ stopAutoPlay: jest.fn(), loading: false }),
}));

jest.mock('@/features/chat/hooks/useVoiceDisclosure', () => ({
  useVoiceDisclosure: () => ({
    shouldShowDisclosure: false,
    isAcknowledged: true,
    acknowledge: jest.fn(),
  }),
}));

jest.mock('@/features/settings/application/useAudioDescriptionMode', () => ({
  useAudioDescriptionMode: () => ({ enabled: false, isLoading: false, toggle: jest.fn() }),
}));

jest.mock('@/features/museum/application/useMuseumPrefetch', () => ({
  useMuseumPrefetch: jest.fn(),
}));

jest.mock('@/features/chat/ui/ChatHeader', () => ({ ChatHeader: () => null }));

jest.mock('@/features/chat/ui/Composer', () => {
  const { Text, TextInput, View } = require('react-native');
  return {
    Composer: (props: {
      text: string;
      onChangeText: (value: string) => void;
      imageUri: string | null;
    }) => (
      <View>
        <TextInput testID="composer-text" value={props.text} onChangeText={props.onChangeText} />
        <Text testID="composer-photo">{props.imageUri ?? ''}</Text>
      </View>
    ),
  };
});

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';

export interface AnswerScreenSetup {
  messages: ChatUiMessage[];
  isSending?: boolean;
  isLoading?: boolean;
  hasQueuedMessage?: boolean;
  isWalk?: boolean;
  hasConsent?: boolean;
  selectedImage?: string;
  speechFailedFor?: string;
  sendMessage?: jest.Mock;
}

const applySetup = (setup: AnswerScreenSetup): jest.Mock => {
  const sendMessage = setup.sendMessage ?? jest.fn().mockResolvedValue(true);
  const expoRouter = jest.requireMock<Record<string, unknown>>('expo-router');
  expoRouter.useLocalSearchParams = () => ({
    sessionId: 'session-1',
    ...(setup.isWalk ? { intent: 'walk' } : {}),
  });
  mockConsent.resolved = setup.hasConsent ?? true;
  mockPicker.selectedImage = setup.selectedImage ?? null;
  mockSpeech.failedMessageId = setup.speechFailedFor ?? null;
  mockSession.current = {
    messages: setup.messages,
    isEmpty: setup.messages.length === 0,
    isLoading: setup.isLoading ?? false,
    isSending: setup.isSending ?? false,
    hasQueuedMessage: setup.hasQueuedMessage ?? false,
    isStreaming: false,
    error: null,
    clearError: jest.fn(),
    dailyLimitReached: false,
    clearDailyLimit: jest.fn(),
    sendMessage,
    retryMessage: jest.fn(),
    refreshMessageImageUrl: jest.fn(),
    locale: 'fr-FR',
    sessionTitle: 'Bordeaux',
    museumName: null,
    lastAssistantPending: false,
    reload: jest.fn(),
  };
  return sendMessage;
};

export const settle = (): Promise<void> =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });

export const openAnswerScreen = async (setup: AnswerScreenSetup) => {
  jest.useFakeTimers();
  speakAppLanguage('fr');
  const sendMessage = applySetup(setup);
  const view = render(<ChatSessionScreen />);
  await settle();
  const update = async (next: AnswerScreenSetup): Promise<void> => {
    applySetup({ sendMessage, ...next });
    view.rerender(<ChatSessionScreen />);
    await settle();
  };
  return { sendMessage, clearSelectedImage: mockPicker.clearSelectedImage, update };
};

export const linesOnScreen = (): string[] =>
  screen.UNSAFE_getAllByType(Text).map((node) => [node.props.children].flat().join(''));

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});
