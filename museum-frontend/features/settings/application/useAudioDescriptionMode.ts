import { useCallback } from 'react';

import {
  isReadingAloud,
  useAudioDescriptionStore,
} from '@/features/settings/infrastructure/audioDescriptionStore';

export function useAudioDescriptionMode() {
  const hydrated = useAudioDescriptionStore((s) => s._hydrated);
  const enabled = useAudioDescriptionStore(isReadingAloud) && hydrated;
  const isLoading = !hydrated;

  const toggle = useCallback(
    (): Promise<Error | null> => useAudioDescriptionStore.getState().toggle(),
    [],
  );

  return { enabled, isLoading, toggle };
}
