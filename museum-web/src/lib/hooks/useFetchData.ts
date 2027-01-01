import { useCallback, useEffect, useRef, useState } from 'react';

import { apiGet, errorMessage } from '@/lib/api';

export interface UseFetchDataOptions<T> {
  deps?: readonly (string | number | boolean | null | undefined)[];

  errorFallback: string;

  refusals?: Parameters<typeof errorMessage>[2];

  parseData?: (response: unknown) => T | { data: T; totalPages?: number; total?: number };
}

export interface UseFetchDataPagination {
  totalPages: number;
  total: number;
}

export interface UseFetchDataResult<T> {
  data: T | undefined;
  loading: boolean;
  error: string | null;
  pagination?: UseFetchDataPagination;
  refetch: () => Promise<void>;
}

interface PaginatedWrapper<T> {
  data: T;
  totalPages?: number;
  total?: number;
}

function isPaginatedWrapper(value: unknown): value is PaginatedWrapper<unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (!('data' in v)) return false;
  return 'totalPages' in v || 'total' in v;
}

interface ParsedResponse<T> {
  data: T;
  pagination: UseFetchDataPagination | undefined;
}

function parseResponse<T>(raw: unknown, options?: UseFetchDataOptions<T>): ParsedResponse<T> {
  const candidate: unknown = options?.parseData ? options.parseData(raw) : raw;
  if (isPaginatedWrapper(candidate)) {
    const wrapper = candidate;
    return {
      data: wrapper.data as T,
      pagination: {
        totalPages: typeof wrapper.totalPages === 'number' ? wrapper.totalPages : 0,
        total: typeof wrapper.total === 'number' ? wrapper.total : 0,
      },
    };
  }
  return { data: candidate as T, pagination: undefined };
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err !== null && typeof err === 'object' && 'name' in err) {
    return (err as { name: unknown }).name === 'AbortError';
  }
  return false;
}

export function useFetchData<T>(
  url: string | null,
  options: UseFetchDataOptions<T>,
): UseFetchDataResult<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(url !== null);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<UseFetchDataPagination | undefined>(undefined);

  const controllerRef = useRef<AbortController | null>(null);

  const optionsRef = useRef<UseFetchDataOptions<T>>(options);
  optionsRef.current = options;

  const urlRef = useRef(url);
  urlRef.current = url;

  const depsKey = JSON.stringify(options.deps ?? []);

  const refetch = useCallback((): Promise<void> => {
    const currentUrl = urlRef.current;
    if (currentUrl === null) return Promise.resolve();

    controllerRef.current?.abort();

    const controller = new AbortController();
    controllerRef.current = controller;
    const signal = controller.signal;

    setLoading(true);
    setError(null);

    const settle = apiGet<unknown>(currentUrl, { signal }).then(
      (raw) => {
        if (signal.aborted) return;
        const parsed = parseResponse<T>(raw, optionsRef.current);
        setData(parsed.data);
        setPagination(parsed.pagination);
        setError(null);
        setLoading(false);
      },
      (err: unknown) => {
        if (signal.aborted || isAbortError(err)) return;
        setError(errorMessage(err, optionsRef.current.errorFallback, optionsRef.current.refusals));
        setLoading(false);
      },
    );

    void settle;
    return Promise.resolve();
  }, []);

  useEffect(() => {
    if (url === null) {
      setLoading(false);
      return undefined;
    }

    void refetch();

    return () => {
      controllerRef.current?.abort();
    };
  }, [refetch, url, depsKey]);

  return { data, loading, error, pagination, refetch };
}

export function useExistingPage(
  page: number,
  setPage: (page: number) => void,
  { loading, pagination }: Pick<UseFetchDataResult<unknown>, 'loading' | 'pagination'>,
): void {
  const lastPage = Math.max(1, pagination?.totalPages ?? 1);
  if (!loading && page > lastPage) setPage(lastPage);
}
