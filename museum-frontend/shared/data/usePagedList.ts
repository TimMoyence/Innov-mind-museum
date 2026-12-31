import { useCallback, useEffect, useRef, useState } from 'react';

interface Page<T> {
  data: T[];
  page: number;
  totalPages: number;
}

type Reading = 'first' | 'refresh' | 'next';

const FIRST_PAGE = 1;
const NO_PAGE = 0;

export const usePagedList = <T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  errorMessage: (error: unknown, reading: Reading) => string,
) => {
  const [rows, setRows] = useState<T[]>([]);
  const [nextPage, setNextPage] = useState(FIRST_PAGE);
  const [reading, setReading] = useState<Reading | null>('first');
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState(() => fetchPage);
  const currentRef = useRef<symbol | null>(null);

  if (source !== fetchPage) {
    setSource(() => fetchPage);
    setReading('first');
    setError(null);
  }

  const read = useCallback(
    (kind: Reading, page: number): Promise<void> => {
      const request = Symbol(kind);
      currentRef.current = request;
      const settle = (apply: () => void) => {
        if (currentRef.current !== request) return;
        currentRef.current = null;
        setReading(null);
        apply();
      };
      return fetchPage(page).then(
        (answer) => {
          settle(() => {
            setRows((former) => (page === FIRST_PAGE ? answer.data : [...former, ...answer.data]));
            setNextPage(answer.page < answer.totalPages ? answer.page + 1 : NO_PAGE);
          });
        },
        (failure: unknown) => {
          settle(() => {
            setError(errorMessage(failure, kind));
            if (page > FIRST_PAGE) return;
            setRows([]);
            setNextPage(FIRST_PAGE);
          });
        },
      );
    },
    [fetchPage, errorMessage],
  );

  useEffect(() => {
    void read('first', FIRST_PAGE);
    return () => {
      currentRef.current = null;
    };
  }, [read]);

  const readNow = useCallback(
    (kind: Reading, page: number) => {
      setReading(kind);
      setError(null);
      return read(kind, page);
    },
    [read],
  );

  const refresh = useCallback(() => readNow('refresh', FIRST_PAGE), [readNow]);

  const hasMore = nextPage > FIRST_PAGE;

  const loadMore = useCallback(async () => {
    if (hasMore && !currentRef.current) await readNow('next', nextPage);
  }, [hasMore, nextPage, readNow]);

  const dismissError = useCallback(() => {
    setError(null);
  }, []);

  const retry = () => (hasMore ? loadMore() : readNow('first', FIRST_PAGE));

  return {
    rows,
    reading,
    error,
    isKnown: nextPage !== FIRST_PAGE,
    hasMore,
    refresh,
    loadMore,
    retry,
    dismissError,
  };
};
