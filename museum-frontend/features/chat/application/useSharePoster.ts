import { useCallback, useState, type RefObject } from 'react';
import { Alert, PixelRatio, Platform, type View } from 'react-native';
import { shareAsync } from 'expo-sharing';
import { useTranslation } from 'react-i18next';
import { captureRef } from 'react-native-view-shot';

import { reportError } from '@/shared/observability/errorReporting';

export const POSTER_PIXELS = { width: 1080, height: 1350 };

const captureSize = () => {
  const density = Platform.OS === 'ios' ? PixelRatio.get() : 1;
  return { width: POSTER_PIXELS.width / density, height: POSTER_PIXELS.height / density };
};

export const useSharePoster = (poster: RefObject<View | null>) => {
  const { t } = useTranslation();
  const [isSharing, setIsSharing] = useState(false);

  const share = useCallback(async () => {
    setIsSharing(true);
    try {
      const path = await captureRef(poster, { format: 'png', ...captureSize() });
      const uri = path.startsWith('file://') ? path : `file://${path}`;
      await shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch (error) {
      reportError(error, { context: 'visit_poster_share' });
      Alert.alert(t('common.error'), t('error.unknown'));
    } finally {
      setIsSharing(false);
    }
  }, [poster, t]);

  return { share, isSharing };
};
