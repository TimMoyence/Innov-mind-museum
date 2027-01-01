import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';

import { useAppQuery } from '@/shared/data/useAppQuery';
import { createAppError } from '@/shared/types/AppError';

import {
  museumApi,
  type MuseumEnrichmentResponse,
  type MuseumEnrichmentView,
} from '../infrastructure/museumApi';
import { MUSEUM_GC_TIME_MS, museumQueryStatus, type MuseumQueryStatus } from './museumQuery';

export interface UseMuseumEnrichmentResult {
  data: MuseumEnrichmentView | null;
  status: MuseumQueryStatus;
  refresh: () => void;
}

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 30_000;
const STILL_SEARCHING = 'still_searching';
const NOT_OPEN = Infinity;
const QUERY_NAME = 'museum-sheet';

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const pollUntilReady = async (
  museumId: number,
  locale: string,
  initialJobId: string,
  signal: AbortSignal,
): Promise<MuseumEnrichmentView | null> => {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let jobId = initialJobId;

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    if (signal.aborted) return null;
    const next: MuseumEnrichmentResponse = await museumApi.getEnrichmentStatus(
      museumId,
      locale,
      jobId,
    );
    if (next.status === 'ready') return next.data;
    jobId = next.jobId;
  }
  return null;
};

export const useMuseumEnrichment = (
  museumId: number | null,
  locale: string,
): UseMuseumEnrichmentResult => {
  const enabled = museumId !== null && museumId > 0;
  const effectiveMuseumId = museumId ?? 0;

  const client = useQueryClient();
  const hasLeftRef = useRef(false);
  const [openedAt, setOpenedAt] = useState(NOT_OPEN);

  const query = useAppQuery<MuseumEnrichmentView | null>({
    queryKey: [QUERY_NAME, effectiveMuseumId, locale] as const,
    queryFn: async ({ queryKey, signal }) => {
      const initial = await museumApi.getEnrichment(effectiveMuseumId, locale);
      if (initial.status === 'ready') return initial.data;

      const view = await pollUntilReady(effectiveMuseumId, locale, initial.jobId, signal);
      if (!view && client.getQueryData(queryKey)) {
        throw createAppError({
          kind: 'Timeout',
          code: STILL_SEARCHING,
          message: 'The museum search is still running',
        });
      }
      return view;
    },
    enabled,
    staleTime: 0,
    gcTime: MUSEUM_GC_TIME_MS,
    refetchOnWindowFocus: false,
    networkMode: 'always',
    refetchOnReconnect: true,
    retry: (failures, { kind, code }) =>
      failures < 1 && kind !== 'RateLimited' && code !== STILL_SEARCHING,
  });
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      const open = async () => {
        setOpenedAt(Date.now());
        if (hasLeftRef.current) {
          hasLeftRef.current = false;
          await client.cancelQueries({ queryKey: [QUERY_NAME, effectiveMuseumId, locale] });
        }
        await refetch({ cancelRefetch: false });
      };
      const leave = () => {
        hasLeftRef.current = true;
        setOpenedAt(NOT_OPEN);
      };
      void open();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'background') leave();
        if (state === 'active' && hasLeftRef.current) void open();
      });
      return () => {
        subscription.remove();
        leave();
      };
    }, [client, effectiveMuseumId, enabled, locale, refetch]),
  );

  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const answeredAt = Math.max(query.dataUpdatedAt, query.errorUpdatedAt);
  const isWaiting = query.isFetching || answeredAt < openedAt;

  return {
    data: query.data ?? null,
    status: museumQueryStatus(enabled, {
      isError: query.isError && !isWaiting,
      isPending: query.isPending,
      isFetching: isWaiting,
    }),
    refresh,
  };
};
