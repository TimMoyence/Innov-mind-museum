import { useCallback, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as ImagePickerLib from 'expo-image-picker';

import { useOptimizedPhoto, type OpenPicker } from './useOptimizedPhoto';

export const useImagePicker = () => {
  const { t } = useTranslation();
  const photoFrom = useOptimizedPhoto();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isPhotoPending, setIsPhotoPending] = useState(false);
  const isPickingRef = useRef(false);

  const selectFrom = useCallback(
    async (open: OpenPicker) => {
      if (isPickingRef.current) return;
      isPickingRef.current = true;
      setIsPhotoPending(true);
      const uri = await photoFrom(open);
      isPickingRef.current = false;
      setIsPhotoPending(false);
      if (uri) setSelectedImage(uri);
    },
    [photoFrom],
  );

  const onPickImage = useCallback(
    () => selectFrom(ImagePickerLib.launchImageLibraryAsync),
    [selectFrom],
  );

  const onTakePicture = useCallback(async () => {
    const { status }: { status: string } = await ImagePickerLib.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('permissions.cameraTitle'), t('permissions.cameraMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.settings'), onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    await selectFrom(ImagePickerLib.launchCameraAsync);
  }, [selectFrom, t]);

  const clearSelectedImage = useCallback(() => {
    setSelectedImage(null);
  }, []);

  return {
    selectedImage,
    isPhotoPending,
    setSelectedImage,
    onPickImage,
    onTakePicture,
    clearSelectedImage,
  };
};
