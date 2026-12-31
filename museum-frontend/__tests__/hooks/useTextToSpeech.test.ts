import { renderHook, act, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { useTextToSpeech } from '@/features/chat/application/useTextToSpeech';

const mockSynthesizeSpeech = jest.fn<Promise<ArrayBuffer | null>, [string]>();

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    synthesizeSpeech: (...args: unknown[]) => mockSynthesizeSpeech(args[0] as string),
  },
}));

const mockPlayerPlay = jest.fn();
const mockPlayerRemove = jest.fn();
const mockPlayerAddListener = jest.fn();

const mockCreateAudioPlayer = jest.fn().mockReturnValue({
  isLoaded: true,
  play: mockPlayerPlay,
  remove: mockPlayerRemove,
  addListener: mockPlayerAddListener,
});

jest.mock('expo-audio', () => ({
  get createAudioPlayer() {
    return mockCreateAudioPlayer;
  },
}));

const makeFakeAudioBuffer = (): ArrayBuffer => {
  const encoder = new TextEncoder();
  return encoder.encode('fake-mp3-data').buffer;
};

describe('useTextToSpeech', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'ios', writable: true });
    mockCreateAudioPlayer.mockReturnValue({
      isLoaded: true,
      play: mockPlayerPlay,
      remove: mockPlayerRemove,
      addListener: mockPlayerAddListener,
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatformOS, writable: true });
  });

  it('initialises with idle state', () => {
    const { result } = renderHook(() => useTextToSpeech());

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.activeMessageId).toBeNull();
    expect(result.current.failedMessageId).toBeNull();
  });

  it('web: an audio error followed by the refusal of play() is a failure', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', writable: true });
    class BrokenAudio {
      onerror: () => void = () => undefined;
      pause = jest.fn();
      play() {
        this.onerror();
        return Promise.reject(new Error('unreadable'));
      }
    }
    const browser = globalThis as unknown as { Audio?: unknown };
    browser.Audio = BrokenAudio;
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());
    const { result } = renderHook(() => useTextToSpeech());

    let isRead: boolean | undefined;
    await act(async () => {
      isRead = await result.current.togglePlayback('msg-1');
    });
    delete browser.Audio;

    expect(isRead).toBe(false);
    expect(result.current).toMatchObject({ failedMessageId: 'msg-1', activeMessageId: null });
  });

  describe('a file the phone has not loaded yet', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());
      mockCreateAudioPlayer.mockReturnValue({
        isLoaded: false,
        play: mockPlayerPlay,
        remove: mockPlayerRemove,
        addListener: mockPlayerAddListener,
      });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const start = async () => {
      const { result } = renderHook(() => useTextToSpeech());
      const outcome: { isRead?: boolean } = {};
      await act(async () => {
        void result.current.togglePlayback('msg-1').then((isRead) => {
          outcome.isRead = isRead;
        });
        await jest.advanceTimersByTimeAsync(0);
      });
      return { result, outcome };
    };

    it('is a failure when it never loads', async () => {
      const { result, outcome } = await start();
      expect(outcome).toEqual({});
      expect(result.current).toMatchObject({ isLoading: true, isPlaying: false });
      await act(() => jest.advanceTimersByTimeAsync(3_000));
      expect(outcome).toEqual({ isRead: false });
      expect(result.current).toMatchObject({ failedMessageId: 'msg-1', isLoading: false });
      expect(mockPlayerRemove).toHaveBeenCalledTimes(1);
    });

    it('is read once it has loaded', async () => {
      const { result, outcome } = await start();
      const [, onStatus] = mockPlayerAddListener.mock.calls[0] as [
        string,
        (status: { didJustFinish: boolean; isLoaded: boolean }) => void,
      ];
      await act(async () => {
        onStatus({ didJustFinish: false, isLoaded: true });
        await jest.advanceTimersByTimeAsync(5_000);
      });
      expect(outcome).toEqual({ isRead: true });
      expect(result.current).toMatchObject({ isPlaying: true, failedMessageId: null });
    });

    it('is no failure when stopped while loading', async () => {
      const { result, outcome } = await start();
      act(() => {
        result.current.stopPlayback();
      });
      await act(() => jest.advanceTimersByTimeAsync(3_000));
      expect(outcome).toEqual({ isRead: true });
      expect(result.current).toMatchObject({ isPlaying: false, failedMessageId: null });
    });
  });

  it('togglePlayback starts audio for a message', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(mockSynthesizeSpeech).toHaveBeenCalledWith('msg-1');
    expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(1);
    expect(mockPlayerPlay).toHaveBeenCalled();
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.activeMessageId).toBe('msg-1');
  });

  it('togglePlayback on same message stops playback', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.isPlaying).toBe(true);

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.activeMessageId).toBeNull();
  });

  it('stops existing playback before playing a new message', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.activeMessageId).toBe('msg-1');

    await act(async () => {
      await result.current.togglePlayback('msg-2');
    });

    expect(mockPlayerRemove).toHaveBeenCalled();
    expect(result.current.activeMessageId).toBe('msg-2');
    expect(result.current.isPlaying).toBe(true);
  });

  it('handles null audio response (204 / empty)', async () => {
    mockSynthesizeSpeech.mockResolvedValue(null);

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.activeMessageId).toBeNull();
  });

  it('sets failedMessageId on API error', async () => {
    mockSynthesizeSpeech.mockRejectedValue(new Error('501 TTS unavailable'));

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.activeMessageId).toBeNull();
    expect(result.current.failedMessageId).toBe('msg-1');
  });

  it('clears failedMessageId when starting new playback', async () => {
    mockSynthesizeSpeech
      .mockRejectedValueOnce(new Error('501'))
      .mockResolvedValueOnce(makeFakeAudioBuffer());

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });
    expect(result.current.failedMessageId).toBe('msg-1');

    await act(async () => {
      await result.current.togglePlayback('msg-2');
    });
    expect(result.current.failedMessageId).toBeNull();
    expect(result.current.isPlaying).toBe(true);
  });

  it('stopPlayback resets all state', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    expect(result.current.isPlaying).toBe(true);

    act(() => {
      result.current.stopPlayback();
    });

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.activeMessageId).toBeNull();
  });

  it('playToEnd event resets state when playback finishes', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());
    let statusCallback: ((status: { didJustFinish: boolean }) => void) | undefined;
    mockPlayerAddListener.mockImplementation((event: string, cb: () => void) => {
      if (event === 'playbackStatusUpdate') statusCallback = cb;
    });

    const { result } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    act(() => {
      statusCallback?.({ didJustFinish: true });
    });

    await waitFor(() => {
      expect(result.current.isPlaying).toBe(false);
    });
    expect(result.current.activeMessageId).toBeNull();
    expect(mockPlayerRemove).toHaveBeenCalled();
  });

  it('cleanup on unmount calls remove (no error thrown)', async () => {
    mockSynthesizeSpeech.mockResolvedValue(makeFakeAudioBuffer());

    const { result, unmount } = renderHook(() => useTextToSpeech());

    await act(async () => {
      await result.current.togglePlayback('msg-1');
    });

    unmount();

    expect(mockPlayerRemove).toHaveBeenCalled();
  });
});
