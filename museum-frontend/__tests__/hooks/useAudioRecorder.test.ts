import type * as ReactTypes from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useAudioRecorder } from '@/features/chat/application/useAudioRecorder';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockAskPermission = jest.fn();
const mockSetAudioMode = jest.fn();
const mockRecorder = {
  prepareToRecordAsync: jest.fn(),
  record: jest.fn(),
  stop: jest.fn(),
  getStatus: jest.fn(),
  uri: null as string | null,
};
const mockRelease = jest.fn();
jest.mock('expo-audio', () => ({
  useAudioRecorder: () => {
    const { useEffect } = jest.requireActual<typeof ReactTypes>('react');
    useEffect(
      () => () => {
        mockRelease();
      },
      [],
    );
    return mockRecorder;
  },
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } },
  AudioModule: { requestRecordingPermissionsAsync: () => mockAskPermission() as unknown },
  setAudioModeAsync: (mode: unknown) => mockSetAudioMode(mode) as unknown,
}));

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
let changeAppState: (state: 'background' | 'active') => void = () => undefined;

const openRecorder = () => renderHook(() => useAudioRecorder());
type Recorder = ReturnType<typeof openRecorder>['result'];

const start = (recorder: Recorder) => act(() => recorder.current.startRecording());
const finish = async (recorder: Recorder) => {
  let clip: unknown;
  await act(async () => {
    clip = await recorder.current.finishRecording();
  });
  return clip;
};
const lastAudioMode = () => mockSetAudioMode.mock.lastCall?.[0] as { allowsRecording: boolean };

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  mockAskPermission.mockResolvedValue({ granted: true });
  mockSetAudioMode.mockResolvedValue(undefined);
  mockRecorder.prepareToRecordAsync.mockResolvedValue(undefined);
  mockRecorder.stop.mockResolvedValue(undefined);
  mockRecorder.getStatus.mockReturnValue({ durationMillis: 2_000, metering: -30 });
  mockRecorder.uri = 'file:///voice.m4a';
});

describe('useAudioRecorder on a phone', () => {
  it('records, reports duration and level, then returns the file', async () => {
    const { result } = openRecorder();
    expect(result.current.readStatus()).toEqual({ durationMs: 0, level: 0 });

    await start(result);
    expect(result.current.phase).toBe('recording');
    expect(result.current.readStatus()).toEqual({ durationMs: 2_000, level: 0.5 });

    expect(await finish(result)).toEqual({ audioUri: 'file:///voice.m4a' });
    expect(result.current.phase).toBe('idle');
    expect(lastAudioMode().allowsRecording).toBe(false);
  });

  it('prepares every recording with its own options, so that each gets its own file', async () => {
    const { result } = openRecorder();
    await start(result);
    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledWith({
      extension: '.m4a',
      isMeteringEnabled: true,
    });
  });

  it('explains a refused permission and records nothing', async () => {
    mockAskPermission.mockResolvedValue({ granted: false });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('idle');
    expect(alert).toHaveBeenCalledWith('audio.permission_title', 'audio.permission_body');
    expect(mockRecorder.record).not.toHaveBeenCalled();
  });

  it('gives the microphone back when the recording cannot start', async () => {
    mockRecorder.prepareToRecordAsync.mockRejectedValue(new Error('busy'));
    mockRecorder.stop.mockImplementation(() => {
      throw new Error('released');
    });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('idle');
    expect(alert).toHaveBeenCalledWith('audio.error_title', 'audio.error_body');
    expect(lastAudioMode().allowsRecording).toBe(false);
  });

  it.each([
    ['the file is missing', () => (mockRecorder.uri = null)],
    ['the stop fails', () => mockRecorder.stop.mockRejectedValue(new Error('stop'))],
  ])('says so when %s, and gives the microphone back', async (_case, breakRecorder) => {
    breakRecorder();
    const { result } = openRecorder();
    await start(result);
    expect(await finish(result)).toBeNull();
    expect(alert).toHaveBeenCalledWith('audio.error_title', 'audio.error_body');
    expect(lastAudioMode().allowsRecording).toBe(false);
  });

  it('starts only once for two quick requests', async () => {
    const { result } = openRecorder();
    await act(async () => {
      await Promise.all([result.current.startRecording(), result.current.startRecording()]);
    });
    expect(mockRecorder.record).toHaveBeenCalledTimes(1);
  });

  it('stops in the background and keeps the recording and its duration', async () => {
    const { result } = openRecorder();
    await start(result);
    await act(async () => {
      changeAppState('background');
      await Promise.resolve();
    });
    mockRecorder.getStatus.mockReturnValue({ durationMillis: 0 });
    expect(result.current.phase).toBe('stopped');
    expect(result.current.readStatus().durationMs).toBe(2_000);
    expect(await finish(result)).toEqual({ audioUri: 'file:///voice.m4a' });
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
  });

  it('stops at once when the app left while the recording was being prepared', async () => {
    mockRecorder.prepareToRecordAsync.mockImplementation(() => {
      changeAppState('background');
      return Promise.resolve();
    });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('stopped');
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps recording when only the permission window hid the app', async () => {
    mockAskPermission.mockImplementation(() => {
      changeAppState('background');
      return Promise.resolve({ granted: true });
    });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('recording');
  });

  it('cancels, then records again once the first one has stopped', async () => {
    const { result } = openRecorder();
    await start(result);
    act(() => {
      result.current.cancelRecording();
    });
    expect(result.current.phase).toBe('idle');
    await start(result);
    expect(mockRecorder.record).toHaveBeenCalledTimes(2);
    expect(mockRecorder.stop.mock.invocationCallOrder[0]).toBeLessThan(
      mockRecorder.record.mock.invocationCallOrder[1] ?? 0,
    );
  });

  it('gives the microphone back when the screen goes away, before the recorder is released', async () => {
    mockRelease.mockImplementationOnce(() => {
      const useAfterRelease = () => {
        throw new Error('released');
      };
      mockRecorder.getStatus.mockImplementation(useAfterRelease);
      mockRecorder.stop.mockImplementation(useAfterRelease);
    });
    const { result, unmount } = openRecorder();
    await start(result);
    unmount();
    await act(() => Promise.resolve());
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
    expect(lastAudioMode().allowsRecording).toBe(false);
  });

  it('records again after a start that failed once prepared', async () => {
    let isPrepared = false;
    mockRecorder.prepareToRecordAsync.mockImplementation(() => {
      if (isPrepared) return Promise.reject(new Error('already prepared'));
      isPrepared = true;
      return Promise.resolve();
    });
    mockRecorder.stop.mockImplementation(() => {
      isPrepared = false;
      return Promise.reject(new Error('never started'));
    });
    mockRecorder.record.mockImplementationOnce(() => {
      throw new Error('microphone taken');
    });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('idle');
    await start(result);
    expect(result.current.phase).toBe('recording');
  });

  it('lets answers play in silent mode and in the background, from the start', () => {
    openRecorder();
    expect(mockSetAudioMode).toHaveBeenCalledTimes(1);
    expect(mockSetAudioMode).toHaveBeenCalledWith({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    });
  });
});

describe('useAudioRecorder on the web', () => {
  const stopTrack = jest.fn();
  let recorded: Blob[] = [];

  class FakeMediaRecorder {
    mimeType = 'audio/webm';
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    start = jest.fn();
    stop() {
      recorded.forEach((data) => this.ondataavailable?.({ data }));
      this.onstop?.();
    }
  }

  const browser = globalThis as unknown as { navigator?: unknown; MediaRecorder?: unknown };
  const before = { navigator: browser.navigator, MediaRecorder: browser.MediaRecorder };
  const setBrowser = (value: typeof before) => {
    Object.entries(value).forEach(([name, content]) => {
      Object.defineProperty(globalThis, name, {
        value: content,
        configurable: true,
        writable: true,
      });
    });
  };

  beforeEach(() => {
    Platform.OS = 'web';
    recorded = [new Blob(['voice'])];
    setBrowser({
      navigator: {
        mediaDevices: {
          getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: stopTrack }] }),
        },
      },
      MediaRecorder: FakeMediaRecorder,
    });
  });

  afterAll(() => {
    setBrowser(before);
  });

  it('leaves the audio mode to the browser', () => {
    openRecorder();
    expect(mockSetAudioMode).not.toHaveBeenCalled();
  });

  it('records a blob and closes the microphone', async () => {
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('recording');
    expect(await finish(result)).toEqual({ audioBlob: expect.any(Blob) as Blob });
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('gives the microphone back when the recording cannot start', async () => {
    setBrowser({
      navigator: browser.navigator,
      MediaRecorder: jest.fn(() => {
        throw new Error('unsupported');
      }),
    });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('idle');
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('says so when nothing was recorded', async () => {
    recorded = [];
    const { result } = openRecorder();
    await start(result);
    expect(await finish(result)).toBeNull();
    expect(alert).toHaveBeenCalledWith('audio.error_title', 'audio.error_body');
  });

  it('explains that the browser cannot record', async () => {
    setBrowser({ navigator: {}, MediaRecorder: undefined });
    const { result } = openRecorder();
    await start(result);
    expect(result.current.phase).toBe('idle');
    expect(alert).toHaveBeenCalledWith('audio.unavailable_title', 'audio.unavailable_body');
  });
});
