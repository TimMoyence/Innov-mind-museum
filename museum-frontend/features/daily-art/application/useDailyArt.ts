import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { storage } from '@/shared/infrastructure/storage';
import { fetchDailyArt, type DailyArtwork } from '../infrastructure/dailyArtApi';

export const DISMISSED_KEY = 'musaium.dailyArt.dismissed';

const todayKey = (): string => new Date().toISOString().slice(0, 10);

const findArtwork = async (locale: string): Promise<DailyArtwork | null> => {
  try {
    if ((await storage.getItem(DISMISSED_KEY)) === todayKey()) return null;
    return await fetchDailyArt(locale);
  } catch {
    return null;
  }
};

export const useDailyArt = () => {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  const [artwork, setArtwork] = useState<DailyArtwork | null>(null);

  useEffect(() => {
    let isGone = false;
    void findArtwork(locale).then((found) => {
      if (!isGone) setArtwork(found);
    });
    return () => {
      isGone = true;
    };
  }, [locale]);

  const dismiss = useCallback(async () => {
    setArtwork(null);
    await storage.setItem(DISMISSED_KEY, todayKey());
  }, []);

  return { artwork, dismiss };
};
