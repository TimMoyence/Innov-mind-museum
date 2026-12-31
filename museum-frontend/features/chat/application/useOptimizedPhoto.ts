import { useCallback } from 'react';
import type { ImagePickerOptions, ImagePickerResult } from 'expo-image-picker';

import { optimizeImageAdaptive } from './imageUploadOptimization';
import { decideCompression, resolveCompressionMode } from './compressionDecision.pure';
import { useDataMode } from './DataModeProvider';

export type OpenPicker = (options: ImagePickerOptions) => Promise<ImagePickerResult>;

export const useOptimizedPhoto = () => {
  const { resolved, preference, metered } = useDataMode();

  return useCallback(
    async (open: OpenPicker): Promise<string | null> => {
      const result = await open({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      }).catch(() => null);
      const uri = result?.assets?.[0]?.uri;
      if (!uri) return null;

      const mode = resolveCompressionMode({ resolved, preference, metered });
      return optimizeImageAdaptive(uri, decideCompression(mode, true)).then(
        ({ uploadUri }) => uploadUri,
        () => uri,
      );
    },
    [resolved, preference, metered],
  );
};
