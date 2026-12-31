import type { UseQueryResult } from '@tanstack/react-query';

export type MuseumQueryStatus = 'idle' | 'loading' | 'ready' | 'error';

export const MUSEUM_GC_TIME_MS = 30 * 60_000;

export const museumQueryStatus = (
  isEnabled: boolean,
  query: Pick<UseQueryResult, 'isError' | 'isPending' | 'isFetching'>,
): MuseumQueryStatus => {
  if (!isEnabled) return 'idle';
  if (query.isError) return 'error';
  return query.isPending || query.isFetching ? 'loading' : 'ready';
};
