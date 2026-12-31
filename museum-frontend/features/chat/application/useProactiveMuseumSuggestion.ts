import { useCallback, useEffect, useState } from 'react';

import { dismissBanner, isBannerDismissed } from '@/features/chat/application/bannerDismissal';
import type { useLocation } from '@/features/museum/application/useLocation';
import { museumApi } from '@/features/museum/infrastructure/museumApi';

export const PROACTIVE_MUSEUM_BANNER_DISMISS_STORAGE_KEY =
  'settings.proactive_museum_banner_dismissed_until';

export const PROACTIVE_MUSEUM_BANNER_DISMISS_DURATION_MS = 4 * 60 * 60 * 1000;

export const PROACTIVE_MUSEUM_MIN_CONFIDENCE = 0.5;

export interface ProactiveMuseum {
  readonly id: number;
  readonly name: string;
  readonly confidence: number;
  readonly coordinates: { lat: number; lng: number };
}

const findNearbyMuseum = async (lat: number, lng: number): Promise<ProactiveMuseum | null> => {
  try {
    if (await isBannerDismissed(PROACTIVE_MUSEUM_BANNER_DISMISS_STORAGE_KEY)) return null;
    const { museumId, name, confidence } = await museumApi.detectMuseum({ lat, lng });
    if (!museumId || museumId < 0 || !name || confidence <= PROACTIVE_MUSEUM_MIN_CONFIDENCE) {
      return null;
    }
    return { id: museumId, name, confidence, coordinates: { lat, lng } };
  } catch {
    return null;
  }
};

export function useProactiveMuseumSuggestion({
  latitude,
  longitude,
  status,
  precision,
  error,
}: ReturnType<typeof useLocation>): {
  museum: ProactiveMuseum | null;
  isLoading: boolean;
  dismiss: () => Promise<void>;
} {
  const [found, setFound] = useState<ProactiveMuseum | null>();
  const isPositionSettled = status === 'denied' || precision === 'fresh' || error !== null;
  const canDetect =
    isPositionSettled && status === 'granted' && latitude !== null && longitude !== null;

  useEffect(() => {
    if (!canDetect) return;
    let isGone = false;
    void findNearbyMuseum(latitude, longitude).then((museum) => {
      if (!isGone) setFound(museum);
    });
    return () => {
      isGone = true;
    };
  }, [canDetect, latitude, longitude]);

  const dismiss = useCallback(async (): Promise<void> => {
    setFound(null);
    await dismissBanner(
      PROACTIVE_MUSEUM_BANNER_DISMISS_STORAGE_KEY,
      PROACTIVE_MUSEUM_BANNER_DISMISS_DURATION_MS,
    );
  }, []);

  return {
    museum: found ?? null,
    isLoading: !isPositionSettled || (canDetect && found === undefined),
    dismiss,
  };
}
