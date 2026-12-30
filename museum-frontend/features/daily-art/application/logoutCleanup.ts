import { storage } from '@/shared/infrastructure/storage';

import { DISMISSED_KEY } from './useDailyArt';

const FORMER_SAVED_ARTWORKS_KEY = 'musaium.dailyArt.savedArtworks';

export const clearDailyArtStorage = async (): Promise<void> => {
  await Promise.allSettled(
    [DISMISSED_KEY, FORMER_SAVED_ARTWORKS_KEY].map((key) => storage.removeItem(key)),
  );
};
