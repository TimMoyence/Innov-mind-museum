import { Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useAudioRecorder } from '@/features/chat/application/useAudioRecorder';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('expo-audio', () => ({
  useAudioRecorder: () => ({}),
  RecordingPresets: { HIGH_QUALITY: {} },
  AudioModule: {},
  setAudioModeAsync: jest.fn(),
}));

class BrowserRecorder {
  static latest: BrowserRecorder;
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() {
    BrowserRecorder.latest = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voice']) });
    this.onstop?.();
  }
}

const closeTrack = jest.fn();

describe('CHAT-VOIX-2', () => {
  it('CHAT-VOIX-2 · garde le vocal quand le navigateur l’a arrêté lui-même', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    Object.defineProperty(globalThis, 'MediaRecorder', {
      value: BrowserRecorder,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: closeTrack }] }),
        },
      },
      configurable: true,
    });
    const { result } = renderHook(() => useAudioRecorder());
    await act(() => result.current.startRecording());
    expect(result.current.phase).toBe('recording');

    await act(async () => {
      BrowserRecorder.latest.stop();
      await Promise.resolve();
    });
    expect(result.current.phase).toBe('stopped');
    let clip: unknown = 'still waiting';
    await act(async () => {
      void result.current.finishRecording().then((finished) => {
        clip = finished;
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(clip).toEqual({ audioBlob: expect.any(Blob) as Blob });
    expect(result.current.phase).toBe('idle');
    expect(closeTrack).toHaveBeenCalledTimes(1);
  });
});
