import { isAppError } from './errors';

export const isRetryableError = (error: unknown): boolean => {
  if (isAppError(error)) {
    switch (error.kind) {
      case 'Network':
      case 'Timeout':
      case 'RateLimited':
        return true;
      default:
        if (typeof error.status === 'number' && error.status >= 500) return true;
        if (error.status === 408 || error.status === 429) return true;
        return false;
    }
  }
  return true;
};

export const DEFAULT_BACKOFF_MS: readonly number[] = [500, 2000, 8000];

const defaultSleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export const runWithRetry = async <T>(
  op: () => Promise<T>,
  { backoff = DEFAULT_BACKOFF_MS, sleep = defaultSleep } = {},
): Promise<T> => {
  for (const pause of backoff) {
    try {
      return await op();
    } catch (error) {
      if (!isRetryableError(error)) throw error;
      await sleep(pause);
    }
  }
  return op();
};
