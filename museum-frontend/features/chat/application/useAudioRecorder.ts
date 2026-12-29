import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  useAudioRecorder as useExpoRecorder,
  RecordingPresets,
  AudioModule,
  setAudioModeAsync,
} from 'expo-audio';
import type { AudioRecorder } from 'expo-audio';
import type { VoiceClip } from './chatSessionLogic.pure';
import { isMaestroAudioFixtureEnabled, resolveMaestroAudioFixtureUri } from './maestroAudioFixture';

export interface VoiceStatus {
  durationMs: number;
  level: number;
}

interface Capture {
  readStatus: () => VoiceStatus;
  stop: () => Promise<VoiceClip>;
  clip?: Promise<VoiceClip>;
  isTaken?: boolean;
}

export type VoicePhase = 'idle' | 'recording' | 'stopped' | 'leaving';

type Refusal = 'unavailable' | 'permission';

const SILENCE_DB = -60;
const MAX_DURATION_MS = 120_000;
const NO_STATUS: VoiceStatus = { durationMs: 0, level: 0 };

const wallClock = (): (() => VoiceStatus) => {
  const startedAt = Date.now();
  return () => ({ durationMs: Date.now() - startedAt, level: 0.5 });
};

const allowRecording = (allowsRecording: boolean): Promise<void> =>
  setAudioModeAsync({
    allowsRecording,
    playsInSilentMode: true,
    shouldPlayInBackground: true,
  });

const captureFixture = (): Capture => ({
  readStatus: wallClock(),
  stop: async () => ({ audioUri: await resolveMaestroAudioFixtureUri() }),
});

const captureOnWeb = async (onStopped: () => void): Promise<Capture | Refusal> => {
  if (
    typeof navigator === 'undefined' ||
    !(navigator.mediaDevices as MediaDevices | undefined)?.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    return 'unavailable';
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const closeMicrophone = () => {
    stream.getTracks().forEach((track) => {
      track.stop();
    });
  };
  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder;
  let stopped: Promise<void>;
  try {
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) chunks.push(data);
    };
    stopped = new Promise((resolve) => {
      recorder.onstop = () => {
        resolve();
      };
    });
    recorder.start();
  } catch (error) {
    closeMicrophone();
    throw error;
  }
  void stopped.then(onStopped);
  return {
    readStatus: wallClock(),
    stop: async () => {
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      closeMicrophone();
      const audioBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (audioBlob.size === 0) throw new Error('Empty recording');
      return { audioBlob };
    },
  };
};

const captureOnPhone = async (
  recorder: AudioRecorder,
  onPermission: () => void,
): Promise<Capture | Refusal> => {
  const { granted } = await AudioModule.requestRecordingPermissionsAsync();
  if (!granted) return 'permission';
  onPermission();
  try {
    await allowRecording(true);
    await recorder.prepareToRecordAsync({
      ...RecordingPresets.HIGH_QUALITY,
      isMeteringEnabled: true,
    });
    recorder.record();
  } catch (error) {
    try {
      await recorder.stop();
    } catch {
    } finally {
      await allowRecording(false);
    }
    throw error;
  }
  return {
    readStatus: () => {
      const { durationMillis, metering = SILENCE_DB } = recorder.getStatus();
      return {
        durationMs: durationMillis,
        level: Math.min(1, Math.max(0, 1 - metering / SILENCE_DB)),
      };
    },
    stop: async () => {
      try {
        await recorder.stop();
      } finally {
        await allowRecording(false);
      }
      if (!recorder.uri) throw new Error('Recording without a file');
      return { audioUri: recorder.uri };
    },
  };
};

export const useAudioRecorder = () => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const captureRef = useRef<Capture | null>(null);
  const isStartingRef = useRef(false);
  const hasLeftAppRef = useRef(false);
  const releasedRef = useRef<Promise<unknown>>(Promise.resolve());
  const limitRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stopCapture = useCallback((): Promise<VoiceClip> | null => {
    const capture = captureRef.current;
    if (!capture) return null;
    if (!capture.clip) {
      clearTimeout(limitRef.current);
      const status = capture.readStatus();
      capture.readStatus = () => status;
      capture.clip = capture.stop();
      releasedRef.current = capture.clip.catch(() => undefined);
    }
    return capture.clip;
  }, []);

  const holdCapture = useCallback(() => {
    if (stopCapture() && !captureRef.current?.isTaken) setPhase('stopped');
  }, [stopCapture]);

  useEffect(() => {
    if (Platform.OS !== 'web') releasedRef.current = allowRecording(false).catch(() => undefined);
    const leaveApp = () => {
      hasLeftAppRef.current = true;
      holdCapture();
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') leaveApp();
    });
    return () => {
      subscription.remove();
      leaveApp();
    };
  }, [holdCapture]);

  const nativeRecorder = useExpoRecorder(RecordingPresets.HIGH_QUALITY);

  const startRecording = useCallback(async () => {
    if (isStartingRef.current || captureRef.current) return;
    isStartingRef.current = true;
    const forgetAbsence = () => {
      hasLeftAppRef.current = false;
    };
    try {
      await releasedRef.current;
      forgetAbsence();
      const capture = isMaestroAudioFixtureEnabled()
        ? captureFixture()
        : await (Platform.OS === 'web'
            ? captureOnWeb(holdCapture)
            : captureOnPhone(nativeRecorder, forgetAbsence));
      if (typeof capture === 'string') {
        Alert.alert(t(`audio.${capture}_title`), t(`audio.${capture}_body`));
        return;
      }
      captureRef.current = capture;
      setPhase('recording');
      if (hasLeftAppRef.current) holdCapture();
      else limitRef.current = setTimeout(holdCapture, MAX_DURATION_MS);
    } catch {
      Alert.alert(t('audio.error_title'), t('audio.error_body'));
    } finally {
      isStartingRef.current = false;
    }
  }, [nativeRecorder, holdCapture, t]);

  const finishRecording = useCallback(async (): Promise<VoiceClip | null> => {
    const capture = captureRef.current;
    if (!capture || capture.isTaken) return null;
    capture.isTaken = true;
    setPhase('leaving');
    try {
      return await stopCapture();
    } catch {
      Alert.alert(t('audio.error_title'), t('audio.error_body'));
      return null;
    } finally {
      captureRef.current = null;
      setPhase('idle');
    }
  }, [stopCapture, t]);

  const cancelRecording = useCallback(() => {
    if (captureRef.current?.isTaken) return;
    void stopCapture()?.catch(() => undefined);
    captureRef.current = null;
    setPhase('idle');
  }, [stopCapture]);

  const readStatus = useCallback(() => captureRef.current?.readStatus() ?? NO_STATUS, []);

  return { phase, readStatus, startRecording, finishRecording, cancelRecording };
};
