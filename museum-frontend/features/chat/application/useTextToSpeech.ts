import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as Speech from 'expo-speech';

import { chatApi } from '@/features/chat/infrastructure/chatApi';
import { getCurrentDataMode } from '@/shared/infrastructure/dataMode/currentDataMode';
import { reportError } from '@/shared/observability/errorReporting';

interface PhoneSpeech {
  text: string;
  language: string;
}

interface UseTextToSpeech {
  isPlaying: boolean;
  isLoading: boolean;
  activeMessageId: string | null;
  failedMessageId: string | null;
  skippedLowDataMessageId: string | null;
  togglePlayback: (messageId: string, phoneSpeech?: PhoneSpeech) => Promise<boolean>;
  stopPlayback: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

const TTS_CACHE_DIR_NAME = 'tts';
const LOAD_TIMEOUT_MS = 3_000;

const playOnPhone = async (player: AudioPlayer, onEnd: () => void): Promise<boolean> => {
  const isLoaded = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      resolve(false);
    }, LOAD_TIMEOUT_MS);
    const start = () => {
      clearTimeout(timer);
      resolve(true);
    };
    if (player.isLoaded) start();
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.isLoaded) start();
      if (status.didJustFinish) onEnd();
    });
  });
  player.play();
  return isLoaded;
};

const forgetFile = (uri: string): void => {
  if (uri.startsWith('data:')) return;
  FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
};

function getTtsCacheDir(): string | null {
  if (Platform.OS === 'web') return null;
  const base = FileSystem.cacheDirectory;
  if (!base) return null;
  return `${base}${TTS_CACHE_DIR_NAME}/`;
}

async function getCachedTtsUri(messageId: string): Promise<string | null> {
  const dir = getTtsCacheDir();
  if (!dir) return null;
  const filePath = `${dir}${messageId}.mp3`;
  try {
    const info = await FileSystem.getInfoAsync(filePath);
    return info.exists ? filePath : null;
  } catch {
    return null;
  }
}

async function writeTtsCache(messageId: string, base64: string): Promise<string | null> {
  const dir = getTtsCacheDir();
  if (!dir) return null;
  try {
    const dirInfo = await FileSystem.getInfoAsync(dir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    const filePath = `${dir}${messageId}.mp3`;
    await FileSystem.writeAsStringAsync(filePath, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return filePath;
  } catch {
    return null;
  }
}

const LOW_DATA = Symbol('low-data');

const findSpeech = async (
  messageId: string,
  isReplaced: () => boolean,
): Promise<string | typeof LOW_DATA | null> => {
  const cached = await getCachedTtsUri(messageId);
  if (cached || isReplaced()) return cached;
  if (getCurrentDataMode() === 'low') return LOW_DATA;
  const audioBuffer = await chatApi.synthesizeSpeech(messageId);
  if (!audioBuffer || isReplaced()) return null;
  const base64 = arrayBufferToBase64(audioBuffer);
  return (await writeTtsCache(messageId, base64)) ?? `data:audio/mpeg;base64,${base64}`;
};

export function useTextToSpeech(): UseTextToSpeech {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [failedMessageId, setFailedMessageId] = useState<string | null>(null);
  const [skippedLowDataMessageId, setSkippedLowDataMessageId] = useState<string | null>(null);

  const requestRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  const stopVoiceRef = useRef<(() => void) | null>(null);

  const stopPlayback = useCallback(() => {
    requestRef.current += 1;
    activeIdRef.current = null;
    try {
      stopVoiceRef.current?.();
    } catch {}
    stopVoiceRef.current = null;
    setIsPlaying(false);
    setIsLoading(false);
    setActiveMessageId(null);
  }, []);

  const togglePlayback = useCallback(
    async (messageId: string, phoneSpeech?: PhoneSpeech): Promise<boolean> => {
      const isActive = activeIdRef.current === messageId;
      stopPlayback();
      if (isActive) return true;

      setFailedMessageId(null);
      setSkippedLowDataMessageId(null);
      activeIdRef.current = messageId;
      setActiveMessageId(messageId);

      const request = requestRef.current;
      const isReplaced = () => request !== requestRef.current;
      const finish = () => {
        if (!isReplaced()) stopPlayback();
      };
      let hasFailed = false;
      const fail = () => {
        if (hasFailed) return false;
        if (isReplaced()) return true;
        hasFailed = true;
        stopPlayback();
        setFailedMessageId(messageId);
        return false;
      };

      try {
        if (phoneSpeech) {
          stopVoiceRef.current = () => {
            Speech.stop().catch((error: unknown) => {
              reportError(error, { component: 'useTextToSpeech', action: 'stop' });
            });
          };
          setIsPlaying(true);
          Speech.speak(phoneSpeech.text, {
            language: phoneSpeech.language,
            onDone: finish,
            onError: () => {
              fail();
            },
          });
          return true;
        }

        setIsLoading(true);
        const uri = await findSpeech(messageId, isReplaced);
        if (isReplaced()) return true;
        if (typeof uri !== 'string') {
          stopPlayback();
          if (uri) setSkippedLowDataMessageId(messageId);
          return false;
        }

        if (Platform.OS === 'web') {
          setIsLoading(false);
          setIsPlaying(true);
          const audioElement = new window.Audio(uri);
          stopVoiceRef.current = () => {
            audioElement.pause();
          };
          audioElement.onended = finish;
          audioElement.onerror = fail;
          await audioElement.play();
          return true;
        }
        const player = createAudioPlayer({ uri });
        stopVoiceRef.current = () => {
          player.remove();
        };
        const isLoaded = await playOnPhone(player, finish);
        if (isReplaced()) return true;
        if (!isLoaded) {
          forgetFile(uri);
          return fail();
        }
        setIsLoading(false);
        setIsPlaying(true);
        return true;
      } catch {
        return fail();
      }
    },
    [stopPlayback],
  );

  useEffect(() => stopPlayback, [stopPlayback]);

  return {
    isPlaying,
    isLoading,
    activeMessageId,
    failedMessageId,
    skippedLowDataMessageId,
    togglePlayback,
    stopPlayback,
  };
}
