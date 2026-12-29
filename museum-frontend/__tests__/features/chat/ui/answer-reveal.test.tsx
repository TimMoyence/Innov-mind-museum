import '../../../helpers/test-utils';
import { AccessibilityInfo, FlatList, Platform, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { act, fireEvent, render, screen } from '../../../helpers/render-chat-screen';

import { makeAssistantMessage, makeChatUiMessage } from '../../../helpers/factories';
import type { ChatUiMessage } from '@/features/chat/application/useChatSession';
import { ChatSessionSurface } from '@/features/chat/ui/ChatSessionSurface';

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: { setMessageFeedback: jest.fn() },
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

jest.mock('@/features/chat/application/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    isPlaying: false,
    isLoading: false,
    activeMessageId: null,
    failedMessageId: null,
    skippedLowDataMessageId: null,
    togglePlayback: jest.fn(),
    stopPlayback: jest.fn(),
  }),
}));

const TEXT = 'Le pont date de 1822.';
const question = makeChatUiMessage({ id: 'q', text: 'Quel âge a ce pont ?' });
const pending = makeAssistantMessage({ id: 'pending', text: '', metadata: null });
const answer = makeAssistantMessage(
  { id: 'a', text: TEXT },
  { detectedArtwork: undefined, recommendations: [] },
);

const surface = (messages: ChatUiMessage[], isSending: boolean) => (
  <ChatSessionSurface
    isLoading={false}
    messages={messages}
    isSending={isSending}
    isStreaming={messages.at(-1)?.id === 'pending'}
    locale="fr-FR"
    onRecommendationPress={jest.fn()}
    onCamera={jest.fn()}
    onImageError={jest.fn()}
    onReport={jest.fn()}
    onLinkPress={jest.fn(() => false)}
    isAssistantPending={false}
    currentPhase={null}
    surfaceStyle={undefined}
    skeletonStyle={undefined}
  />
);

const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

const receiveAnswer = async () => {
  const view = render(surface([question], false));
  await wait(1_000);
  view.rerender(surface([question, pending], true));
  await wait(500);
  view.rerender(surface([question, answer], true));
  return view;
};

const opacity = (): unknown => {
  const { opacity: value } =
    StyleSheet.flatten(screen.getByTestId('answer-text').props.style) ?? {};
  return value ?? 1;
};

const usePreference = (preference: 'isReduceMotionEnabled' | 'isScreenReaderEnabled') =>
  jest.spyOn(AccessibilityInfo, preference).mockResolvedValue(true);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('CHAT-REP-2 · la nouvelle réponse se dévoile, jamais l’ancienne', () => {
  it('CHAT-REP-2 · texte complet dès l’arrivée, dévoilé par l’opacité', async () => {
    await receiveAnswer();

    expect(screen.getByText(TEXT)).toBeTruthy();
    expect(opacity()).toBe(0);
    await wait(2_000);
    expect(opacity()).toBe(1);
  });

  it('CHAT-REP-2 · la liste se place au début de la réponse', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    const toEnd = jest.spyOn(FlatList.prototype, 'scrollToEnd').mockImplementation(() => {});
    await receiveAnswer();
    toEnd.mockClear();
    await wait(1_000);

    expect(toIndex).toHaveBeenLastCalledWith(
      expect.objectContaining({ index: 1, viewPosition: 0 }),
    );
    expect(toEnd).not.toHaveBeenCalled();
  });

  it('CHAT-REP-2 · copier pendant le dévoilement copie tout le texte', async () => {
    await receiveAnswer();

    fireEvent.press(screen.getByLabelText('messageMenu.copy'));
    await wait(0);

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(TEXT);
  });

  it.each(['isReduceMotionEnabled', 'isScreenReaderEnabled'] as const)(
    'CHAT-REP-2 · %s : la réponse s’affiche d’un coup',
    async (preference) => {
      usePreference(preference);
      await receiveAnswer();

      expect(screen.getByText(TEXT)).toBeTruthy();
      expect(opacity()).toBe(1);
    },
  );

  it('CHAT-REP-2 · conversation rouverte ou resynchronisée : rien ne s’anime', async () => {
    const view = render(surface([question, answer], false));
    expect(opacity()).toBe(1);

    const other = makeAssistantMessage(
      { id: 'b', text: 'Il fut élargi en 1954.' },
      { detectedArtwork: undefined, recommendations: [] },
    );
    view.rerender(surface([question, other], false));
    expect(opacity()).toBe(1);
  });

  it('CHAT-REP-2 · sortie puis revenue à l’écran : jamais réanimée', async () => {
    const view = await receiveAnswer();
    await wait(2_000);

    view.rerender(surface([question], true));
    view.rerender(surface([question, answer], true));

    expect(opacity()).toBe(1);
  });

  it.each([
    ['isReduceMotionEnabled', 'reduceMotionChanged'],
    ['isScreenReaderEnabled', 'screenReaderChanged'],
  ] as const)(
    'CHAT-REP-2 · %s coupé après l’arrivée : la réponse déjà lue ne se réanime pas',
    async (preference, event) => {
      const listeners = new Map<string, (value: boolean) => void>();
      const listen = jest.spyOn(AccessibilityInfo, 'addEventListener') as unknown as jest.Mock;
      listen.mockImplementation((name: string, listener: (value: boolean) => void) => {
        listeners.set(name, listener);
        return { remove: jest.fn() };
      });
      usePreference(preference);
      await receiveAnswer();
      await wait(2_000);

      act(() => {
        listeners.get(event)?.(false);
      });

      expect(opacity()).toBe(1);
    },
  );

  it.each([
    ['ios', [[TEXT]]],
    ['android', []],
  ] as const)(
    'CHAT-REP-2 · %s : le texte complet est annoncé une seule fois',
    async (os, announced) => {
      jest.replaceProperty(Platform, 'OS', os);
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined);
      usePreference('isScreenReaderEnabled');
      await receiveAnswer();
      await wait(2_000);

      expect(announce.mock.calls).toEqual(announced);
      expect(screen.getByTestId('answer-text').props.accessibilityLiveRegion).toBe('polite');
    },
  );

  it('CHAT-REP-2 · conversation rouverte : rien n’est annoncé', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    render(surface([question, answer], false));
    await wait(2_000);

    expect(announce).not.toHaveBeenCalled();
  });
});
