import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData } from '@tanstack/react-query';

import { useAppQuery } from '@/shared/data/useAppQuery';
import type { AppError } from '@/shared/types/AppError';

import type { MuseumDirectoryEntry, MuseumSearchEntry } from '../infrastructure/museumApi';
import { museumApi } from '../infrastructure/museumApi';

export type { MuseumCategory } from '../infrastructure/museumApi';

export interface MuseumWithDistance
  extends MuseumDirectoryEntry, Pick<MuseumSearchEntry, 'imageUrl' | 'website' | 'phone'> {
  distanceMeters: number | null;
  source: 'local' | 'osm';
}

export type MapBoundingBox = [number, number, number, number];

interface UseMuseumDirectoryResult {
  museums: MuseumWithDistance[];
  isLoading: boolean;
  loadError: AppError | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  refresh: () => void;
  retry: () => void;
  searchInBounds: (bbox: MapBoundingBox) => void;
}

const RADIUS_METERS = 5_000;
const STALE_TIME_MS = 5 * 60_000;
const GC_TIME_MS = 30 * 60_000;
const SEARCH_DEBOUNCE_MS = 500;
const MIN_SEARCH_CHARS = 2;
const COORD_KEY_PRECISION = 100;

const roundCoord = (value: number): number =>
  Math.round(value * COORD_KEY_PRECISION) / COORD_KEY_PRECISION;

const fromSearch = (
  entry: MuseumSearchEntry,
  index: number,
): Omit<MuseumWithDistance, 'distanceMeters'> => ({
  id: entry.id ?? -(index + 1),
  name: entry.name,
  slug: '',
  address: entry.address ?? null,
  description: entry.description ?? null,
  latitude: entry.latitude,
  longitude: entry.longitude,
  source: entry.source,
  museumType: entry.museumType,
  imageUrl: entry.imageUrl,
  website: entry.website,
  phone: entry.phone,
});

type SearchParams = Parameters<typeof museumApi.searchMuseums>[0];

const searchMuseums = async (
  params: SearchParams,
  signal: AbortSignal,
): Promise<MuseumWithDistance[]> => {
  const { museums } = await museumApi.searchMuseums(params, { signal });
  const isFromVisitor = params.lat !== undefined;
  return museums.map((entry, index) => ({
    ...fromSearch(entry, index),
    distanceMeters: isFromVisitor ? Math.round(entry.distance) : null,
  }));
};

const listDirectory = async (signal: AbortSignal): Promise<MuseumWithDistance[]> => {
  const entries = await museumApi.listMuseumDirectory({ signal });
  return entries.map((museum) => ({ ...museum, distanceMeters: null, source: 'local' }));
};

const byDistanceThenName = (a: MuseumWithDistance, b: MuseumWithDistance): number =>
  a.distanceMeters === b.distanceMeters
    ? a.name.localeCompare(b.name)
    : (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);

const toRequest = (
  bbox: MapBoundingBox | null,
  words: string,
  around: { lat: number; lng: number; radius: number } | null,
): { queryKey: (string | number)[]; asked: SearchParams | null } => {
  const place = around ? [roundCoord(around.lat), roundCoord(around.lng)] : [];
  if (bbox) return { queryKey: ['museums', 'area', ...bbox], asked: { bbox } };
  if (words) {
    return { queryKey: ['museums', 'search', words, ...place], asked: { q: words, ...around } };
  }
  return { queryKey: ['museums', around ? 'near' : 'directory', ...place], asked: null };
};

export const useMuseumDirectory = (
  userLatitude: number | null,
  userLongitude: number | null,
): UseMuseumDirectoryResult => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedWords, setDebouncedWords] = useState('');
  const [bbox, setBbox] = useState<MapBoundingBox | null>(null);

  const typed = searchQuery.trim();
  const isSearchable = typed.length >= MIN_SEARCH_CHARS;
  useEffect(() => {
    if (!isSearchable) return undefined;
    const timer = setTimeout(() => {
      setDebouncedWords(typed);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isSearchable, typed]);
  const words = isSearchable ? debouncedWords : '';

  const around =
    userLatitude !== null && userLongitude !== null
      ? { lat: userLatitude, lng: userLongitude, radius: RADIUS_METERS }
      : null;
  const { queryKey, asked } = toRequest(bbox, words, around);

  const query = useAppQuery<MuseumWithDistance[]>({
    queryKey,
    queryFn: ({ signal }) => {
      if (asked) return searchMuseums(asked, signal);
      if (around) return searchMuseums(around, signal).catch(() => listDirectory(signal));
      return listDirectory(signal);
    },
    staleTime: STALE_TIME_MS,
    gcTime: GC_TIME_MS,
    refetchOnWindowFocus: false,
    networkMode: 'always',
    refetchOnReconnect: true,
    placeholderData: keepPreviousData,
  });

  const { data } = query;
  const museums = useMemo(() => {
    const wanted = typed.toLowerCase();
    return (data ?? [])
      .filter(({ name, address }) => `${name}\n${address ?? ''}`.toLowerCase().includes(wanted))
      .sort(byDistanceThenName);
  }, [data, typed]);

  const isAboutToSearch = isSearchable && typed !== words && museums.length === 0;
  const retry = () => {
    void query.refetch();
  };

  return {
    museums,
    isLoading: query.isPending || isAboutToSearch || (asked !== null && query.isPlaceholderData),
    loadError: data ? null : query.error,
    searchQuery,
    setSearchQuery: (next) => {
      setBbox(null);
      setSearchQuery(next);
    },
    refresh: () => {
      if (bbox) setBbox(null);
      else retry();
    },
    retry,
    searchInBounds: (area) => {
      setSearchQuery('');
      setBbox(area);
    },
  };
};
