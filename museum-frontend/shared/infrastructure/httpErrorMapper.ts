import { createAppError } from '../types/AppError';
import type { AppError } from '../types/AppError';

interface AxiosLikeError {
  isAxiosError?: boolean;
  code?: string;
  message?: string;
  response?: {
    status?: number;
    data?: unknown;
  };
  config?: Record<string, unknown>;
}

interface ApiErrorPayload {
  error?: {
    code?: unknown;
    requestId?: unknown;
  };
  code?: unknown;
}

export const toAxiosLikeError = (error: unknown): AxiosLikeError | null => {
  if (!error || typeof error !== 'object') {
    return null;
  }

  const candidate = error as AxiosLikeError;
  if (
    candidate.isAxiosError ||
    'response' in candidate ||
    'config' in candidate ||
    'code' in candidate
  ) {
    return candidate;
  }

  return null;
};

export const toApiErrorPayload = (value: unknown): ApiErrorPayload | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return value as ApiErrorPayload;
};

export const getApiErrorCode = (value: unknown): string | undefined => {
  const payload = toApiErrorPayload(value);
  const nested = payload?.error?.code;
  if (typeof nested === 'string') return nested;
  const flat = payload?.code;
  return typeof flat === 'string' ? flat : undefined;
};

export const getApiRequestId = (value: unknown): string | undefined => {
  const payload = toApiErrorPayload(value);
  if (!payload) {
    return undefined;
  }

  const nested = payload.error;
  if (nested && typeof nested.requestId === 'string') {
    return nested.requestId;
  }

  return undefined;
};

const REFUSALS: Partial<Record<number, Pick<AppError, 'kind' | 'message'>>> = {
  401: { kind: 'Unauthorized', message: 'Authentication required' },
  403: { kind: 'Forbidden', message: 'Access denied' },
  404: { kind: 'NotFound', message: 'Resource not found' },
  429: { kind: 'RateLimited', message: 'Too many requests' },
};

const describeRefusal = (
  status: number | undefined,
  code: string | undefined,
): Pick<AppError, 'kind' | 'message'> => {
  if (status === 429 && code === 'DAILY_LIMIT_REACHED') {
    return { kind: 'DailyLimitReached', message: 'Daily chat limit reached' };
  }
  const known = status === undefined ? undefined : REFUSALS[status];
  if (known) return known;
  return status && status >= 400 && status < 500
    ? { kind: 'Validation', message: 'Request validation error' }
    : { kind: 'Unknown', message: 'Unexpected server error' };
};

export const mapAxiosError = (error: unknown): AppError & Error => {
  const axiosLike = toAxiosLikeError(error);
  if (!axiosLike) {
    return createAppError({ kind: 'Unknown', message: 'Unexpected error', details: error });
  }
  if (axiosLike.code === 'ECONNABORTED') {
    return createAppError({ kind: 'Timeout', message: 'Request timed out', details: axiosLike });
  }
  if (axiosLike.message === 'Network Error') {
    return createAppError({ kind: 'Network', message: 'Network unavailable', details: axiosLike });
  }

  const { status, data } = axiosLike.response ?? {};
  const code = getApiErrorCode(data);
  return createAppError({
    ...describeRefusal(status, code),
    code,
    status,
    details: data ?? axiosLike,
    requestId: getApiRequestId(data),
  });
};
