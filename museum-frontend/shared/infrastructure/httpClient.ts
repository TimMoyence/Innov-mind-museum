import axios, { type AxiosRequestConfig } from 'axios';
import * as Sentry from '@sentry/react-native';

import { openGuestDoor } from '@/features/auth/application/guestDoor';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import type { components } from '@/shared/api/generated/openapi';
import type { AppError } from '@/shared/types/AppError';
import type { QuotaInfo } from '@/shared/types/quota-info';

import { resolveInitialApiBaseUrl } from './apiConfig';
import { reportError } from '@/shared/observability/errorReporting';
import { generateRequestId } from './requestId';
import { guestRefusalOf, isDailyLimitError } from '@/shared/lib/errors';
import { mapAxiosError, toAxiosLikeError } from './httpErrorMapper';
import { getCurrentDataMode } from './dataMode/currentDataMode';
import { recordHttpQualitySample } from './connectivity/qualitySampling';

type UnauthorizedHandler = () => void;

export type AuthRefreshResult =
  | { kind: 'success'; accessToken: string }
  | { kind: 'invalid' }
  | { kind: 'transient' };

type AuthRefreshHandler = () => Promise<AuthRefreshResult>;
type TokenProvider = () => string | null;

type PaywallHandler = (info: QuotaInfo) => void;

type QuotaExceededError = components['schemas']['QuotaExceededError'];

let unauthorizedHandler: UnauthorizedHandler | null = null;
let authRefreshHandler: AuthRefreshHandler | null = null;
let inflightRefresh: Promise<AuthRefreshResult> | null = null;
let tokenProvider: TokenProvider | null = null;
let paywallHandler: PaywallHandler | null = null;

export const setTokenProvider = (fn: TokenProvider | null): void => {
  tokenProvider = fn;
};

export const setUnauthorizedHandler = (handler: UnauthorizedHandler | null): void => {
  unauthorizedHandler = handler;
};

export const setPaywallHandler = (handler: PaywallHandler | null): void => {
  paywallHandler = handler;
};

export const setAuthRefreshHandler = (handler: AuthRefreshHandler | null): void => {
  authRefreshHandler = handler;
};

export const runAuthRefresh = async (): Promise<AuthRefreshResult> => {
  if (!authRefreshHandler) {
    return { kind: 'transient' };
  }
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const handler = authRefreshHandler;
  const cycle = (async (): Promise<AuthRefreshResult> => {
    let result: AuthRefreshResult;
    try {
      result = await handler();
    } catch {
      result = { kind: 'transient' };
    }
    if (result.kind === 'invalid') {
      try {
        unauthorizedHandler?.();
      } catch {}
    }
    return result;
  })();

  inflightRefresh = cycle.finally(() => {
    inflightRefresh = null;
  });
  return inflightRefresh;
};

type HttpRequestConfig = {
  requiresAuth?: boolean;
  _retryCount?: number;
  _retriedAfterAuthRefresh?: boolean;
  _startedAt?: number;
  _isSameSession?: () => boolean;
  skipQualitySample?: boolean;
} & Record<string, unknown>;

const API_BASE_URL = resolveInitialApiBaseUrl();

let runtimeLocale = 'en';

export const setLocale = (locale: string): void => {
  runtimeLocale = locale || 'en';
};

export const getLocale = (): string => runtimeLocale;

const httpClient = axios.create({
  headers: {
    Accept: 'application/json',
  },
  timeout: 15000,
  maxContentLength: 10 * 1024 * 1024,
  maxBodyLength: 10 * 1024 * 1024,
});

const requestUrlOf = (url: unknown): string => (typeof url === 'string' ? url : '');

const wait = async (ms: number): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

httpClient.interceptors.request.use((config) => {
  const finalConfig = config as typeof config & HttpRequestConfig;
  finalConfig.baseURL = API_BASE_URL;
  finalConfig._startedAt = Date.now();
  finalConfig._isSameSession ??= watchSession();

  const requestId = generateRequestId();
  finalConfig.headers.set('Accept-Language', getLocale());
  finalConfig.headers.set('X-Request-Id', requestId);

  if (!finalConfig.headers.get('X-Data-Mode')) {
    finalConfig.headers.set('X-Data-Mode', getCurrentDataMode());
  }

  const shouldAttachAuth = finalConfig.requiresAuth !== false;

  if (shouldAttachAuth) {
    const token = tokenProvider?.() ?? null;
    if (token && !finalConfig.headers.get('Authorization')) {
      finalConfig.headers.set('Authorization', `Bearer ${token}`);
    }
  }

  if (__DEV__) {
    console.debug(
      '[HTTP] ->',
      finalConfig.method?.toUpperCase(),
      finalConfig.baseURL,
      finalConfig.url,
      `[${requestId}]`,
    );
  }

  return finalConfig;
});

const emitHttpBreadcrumb = (
  config: HttpRequestConfig,
  status: number | undefined,
  level: 'info' | 'warning' | 'error',
): void => {
  try {
    if (!Sentry.getClient()) return;
    const startedAt = typeof config._startedAt === 'number' ? config._startedAt : undefined;
    const durationMs = startedAt ? Date.now() - startedAt : undefined;
    Sentry.addBreadcrumb({
      category: 'http',
      level,
      type: 'http',
      data: {
        method: typeof config.method === 'string' ? config.method.toUpperCase() : 'GET',
        url: requestUrlOf(config.url),
        status_code: status,
        duration_ms: durationMs,
      },
    });
  } catch {}
};

const failureLevel = (status: number | undefined): 'warning' | 'error' =>
  status !== undefined && status >= 500 ? 'error' : 'warning';

const notifyPaywall = (status: number | undefined, data: unknown): void => {
  if (status !== 402) return;
  const body = data as Partial<QuotaExceededError> | undefined;
  if (body?.code !== 'QUOTA_EXCEEDED') return;
  paywallHandler?.({
    tier: body.tier ?? 'free',
    currentCount: body.currentCount ?? 0,
    limit: body.limit ?? 0,
    resetAt: body.resetAt ?? '',
  });
};

const canRefreshAuth = (config: HttpRequestConfig): boolean =>
  authRefreshHandler !== null &&
  config.requiresAuth !== false &&
  !config._retriedAfterAuthRefresh &&
  !requestUrlOf(config.url).includes('/api/auth/refresh') &&
  Boolean(config._isSameSession?.());

const retryDelayMs = (
  status: number | undefined,
  retryCount: number,
  response: unknown,
): number => {
  if (status !== 429) return 150 * (retryCount + 1);
  const { headers } = response as { headers?: Record<string, string> };
  const asked = Number(headers?.['retry-after'] ?? headers?.['Retry-After']);
  return asked > 0 && Number.isFinite(asked) ? asked * 1000 : 1000 * 2 ** retryCount;
};

const isRetryDue = (status: number | undefined, retryCount: number, mapped: AppError): boolean => {
  if (isDailyLimitError(mapped)) return false;
  if (status === 429) return retryCount < 3;
  return (!status || status >= 500) && retryCount < 2;
};

const refreshAuthOf = async (
  request: HttpRequestConfig,
  status: number | undefined,
): Promise<boolean> => {
  if (status !== 401 || !canRefreshAuth(request)) return false;
  const refreshed = await runAuthRefresh();
  if (refreshed.kind !== 'success' || !request._isSameSession?.()) return false;
  request._retriedAfterAuthRefresh = true;
  const headers = request.headers as Record<string, unknown> | undefined;
  request.headers = { ...headers, Authorization: `Bearer ${refreshed.accessToken}` };
  return true;
};

const waitBeforeRetry = async (
  request: HttpRequestConfig,
  response: { status?: number } | undefined,
  mapped: AppError,
): Promise<boolean> => {
  const status = response?.status;
  const retryCount = request._retryCount ?? 0;
  if (!isRetryDue(status, retryCount, mapped)) return false;
  request._retryCount = retryCount + 1;
  await wait(retryDelayMs(status, retryCount, response));
  return true;
};

httpClient.interceptors.response.use(
  (response) => {
    if (__DEV__) {
      console.debug('[HTTP] <-', response.status, response.config.url);
    }
    emitHttpBreadcrumb(
      response.config as typeof response.config & HttpRequestConfig,
      response.status,
      'info',
    );
    recordHttpQualitySample(response.config as typeof response.config & HttpRequestConfig, {
      ok: true,
      timedOut: false,
    });
    return response;
  },
  async (error: unknown) => {
    const { config: request, response, code } = toAxiosLikeError(error) ?? {};
    const config = (request ?? {}) as HttpRequestConfig;
    const status = response?.status;

    recordHttpQualitySample(config, {
      ok: Boolean(response),
      timedOut: !response && code === 'ECONNABORTED',
    });

    notifyPaywall(status, response?.data);

    const mapped = mapAxiosError(error);
    if (
      request &&
      ((await refreshAuthOf(config, status)) || (await waitBeforeRetry(config, response, mapped)))
    ) {
      return await httpClient.request(config as AxiosRequestConfig);
    }

    const guestRefusal = guestRefusalOf(mapped);
    if (guestRefusal) openGuestDoor(guestRefusal);

    emitHttpBreadcrumb(config, status, failureLevel(status));
    reportError(mapped);
    return Promise.reject(mapped);
  },
);

export { mapAxiosError };

export { httpClient };
