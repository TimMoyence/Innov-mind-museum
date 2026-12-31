import { useAppQuery } from '@/shared/data/useAppQuery';

import { museumApi } from '../infrastructure/museumApi';
import { type MuseumBranding, parseMuseumBranding } from '../domain/museum-branding';
import { MUSEUM_GC_TIME_MS, museumQueryStatus, type MuseumQueryStatus } from './museumQuery';

export interface UseMuseumBrandingResult {
  branding: MuseumBranding;
  status: MuseumQueryStatus;
}

const STALE_TIME_MS = Infinity;

export const useMuseumBranding = (museumId: number | null): UseMuseumBrandingResult => {
  const enabled = museumId !== null && museumId > 0;
  const effectiveMuseumId = museumId ?? 0;

  const query = useAppQuery<MuseumBranding>({
    queryKey: ['museum-branding', effectiveMuseumId] as const,
    queryFn: async () => {
      const museum = await museumApi.getMuseum(String(effectiveMuseumId));
      return parseMuseumBranding(museum.config);
    },
    enabled,
    staleTime: STALE_TIME_MS,
    gcTime: MUSEUM_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  return {
    branding: query.data ?? {},
    status: museumQueryStatus(enabled, query),
  };
};
