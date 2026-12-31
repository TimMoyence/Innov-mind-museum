import { useCallback, useMemo, useState } from 'react';

import { reviewApi, type ReviewDTO, type ReviewStatsResponse } from '../infrastructure/reviewApi';
import { usePagedList } from '@/shared/data/usePagedList';
import { getErrorMessage } from '@/shared/lib/errors';
import { createAppError } from '@/shared/types/AppError';

const PAGE_SIZE = 10;

const reviewError = (code: 'load_failed' | 'load_more_failed' | 'submit_failed'): string =>
  getErrorMessage(createAppError({ kind: 'Review', code, message: code }));

const loadError = (_error: unknown, reading: string): string =>
  reviewError(reading === 'next' ? 'load_more_failed' : 'load_failed');

export const useReviews = () => {
  const [stats, setStats] = useState<ReviewStatsResponse | null>(null);
  const [written, setWritten] = useState<ReviewDTO[]>([]);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fetchPage = useCallback(async (page: number) => {
    const [reviews] = await Promise.all([
      reviewApi.getReviews(page, PAGE_SIZE),
      page === 1 ? reviewApi.getStats().then(setStats) : null,
    ]);
    return reviews;
  }, []);
  const { rows, reading, error, hasMore, loadMore, retry } = usePagedList<ReviewDTO>(
    fetchPage,
    loadError,
  );

  const reviews = useMemo(() => [...written, ...rows], [written, rows]);

  const submitReview = useCallback(
    async (rating: number, comment: string, sessionId?: string): Promise<boolean> => {
      setSubmitLoading(true);
      setSubmitError(null);
      try {
        const { review } = await reviewApi.submitReview(rating, comment, sessionId);
        setWritten((prev) => [review, ...prev]);
        void reviewApi
          .getStats()
          .then(setStats)
          .catch(() => undefined);
        return true;
      } catch {
        setSubmitError(reviewError('submit_failed'));
        return false;
      } finally {
        setSubmitLoading(false);
      }
    },
    [],
  );

  const clearSubmitError = useCallback(() => {
    setSubmitError(null);
  }, []);

  return {
    reviews,
    stats,
    loading: reading !== null,
    error,
    hasMore,
    submitLoading,
    submitError,
    loadMore,
    retry,
    submitReview,
    clearSubmitError,
  };
};
