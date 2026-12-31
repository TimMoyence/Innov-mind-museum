import {
  onAccountChange,
  watchSession,
} from '@/features/settings/infrastructure/accountPreference';
import { storage } from '@/shared/infrastructure/storage';

const STORAGE_KEY = 'museum.lastKnownPosition.v1';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedPosition {
  latitude: number;
  longitude: number;
  storedAt: number;
}

let known: CachedPosition | null = null;

export const locationCache = {
  known: () => known,

  async save(coords: { latitude: number; longitude: number }): Promise<void> {
    known = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      storedAt: Date.now(),
    };
    try {
      await storage.setJSON(STORAGE_KEY, known);
    } catch {}
  },

  async load(): Promise<CachedPosition | null> {
    const isSameSession = watchSession();
    let raw: CachedPosition | null;
    try {
      raw = await storage.getJSON<CachedPosition>(STORAGE_KEY);
    } catch {
      return null;
    }
    if (!raw || !isSameSession()) return null;
    if (
      typeof raw.latitude !== 'number' ||
      typeof raw.longitude !== 'number' ||
      typeof raw.storedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - raw.storedAt > TTL_MS) return null;
    known = raw;
    return raw;
  },

  async clear(): Promise<void> {
    known = null;
    try {
      await storage.removeItem(STORAGE_KEY);
    } catch {}
  },
};

onAccountChange(() => {
  void locationCache.clear();
});
