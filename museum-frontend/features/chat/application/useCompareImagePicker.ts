import { useCallback } from 'react';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { normalizeImageMimeTypeFromExtension } from '@/features/chat/infrastructure/chatApi/_internals';
import { useOptimizedPhoto } from './useOptimizedPhoto';

export interface CompareImageFile {
  uri: string;
  name: string;
  type: string;
}

const describeImage = (uri: string): { name: string; type: string } => {
  const lastSegment = uri.split('/').pop() ?? 'photo.jpg';
  const beforeQuery = lastSegment.split('?')[0];
  const name = beforeQuery && beforeQuery.length > 0 ? beforeQuery : 'photo.jpg';
  const extension = name.includes('.') ? name.split('.').pop() : undefined;
  return { name, type: normalizeImageMimeTypeFromExtension(extension) };
};

export const useCompareImagePicker = () => {
  const photoFrom = useOptimizedPhoto();

  const pickForCompare = useCallback(async (): Promise<CompareImageFile | null> => {
    const uri = await photoFrom(launchImageLibraryAsync);
    return uri ? { uri, ...describeImage(uri) } : null;
  }, [photoFrom]);

  return { pickForCompare };
};
