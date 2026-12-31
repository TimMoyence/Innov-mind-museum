import * as pako from 'pako';

import type { AxiosRequestConfig } from 'axios';

import { getCurrentDataMode } from '@/shared/infrastructure/dataMode/currentDataMode';
import { httpClient, mapAxiosError } from '@/shared/infrastructure/httpClient';
import { isAppError } from '@/shared/lib/errors';

type HeadersRecord = Record<string, string>;

const GZIP_MIN_BODY_BYTES = 1024;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  requiresAuth?: boolean;
  headers?: HeadersRecord;
  body?: unknown;
  responseType?: 'json' | 'arraybuffer' | 'blob' | 'text';
  signal?: AbortSignal;
  timeoutMs?: number;
}

const isFormData = (body: unknown): body is FormData => {
  if (typeof FormData === 'undefined') {
    return false;
  }

  return body instanceof FormData;
};

const isJsonBody = (body: unknown): boolean => Boolean(body) && !isFormData(body);

const toJsonString = (body: unknown): string =>
  typeof body === 'string' ? body : JSON.stringify(body);

const utf8ByteLength = (value: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return value.length;
};

interface GzipDecision {
  data: Uint8Array;
  headers: { 'Content-Type': string; 'Content-Encoding': string };
}

const maybeGzipBody = (body: unknown): GzipDecision | null => {
  if (body === undefined || body === null) return null;
  if (isFormData(body)) return null;
  if (getCurrentDataMode() !== 'low') return null;

  const json = toJsonString(body);
  if (utf8ByteLength(json) <= GZIP_MIN_BODY_BYTES) return null;

  return {
    data: pako.gzip(json),
    headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
  };
};

export const httpRequest = async <T>(
  url: string,
  {
    requiresAuth = true,
    headers,
    body,
    method = 'GET',
    responseType,
    signal,
    timeoutMs,
  }: RequestOptions = {},
): Promise<T> => {
  const finalHeaders: HeadersRecord = { ...headers };

  if (isJsonBody(body) && finalHeaders['Content-Type'] === undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  const { data, headers: gzipHeaders } = maybeGzipBody(body) ?? { data: body };
  Object.assign(finalHeaders, gzipHeaders);

  try {
    const requestConfig: AxiosRequestConfig & { requiresAuth: boolean } = {
      url,
      method,
      data,
      headers: finalHeaders,
      requiresAuth,
      responseType,
      signal,
      ...(timeoutMs ? { timeout: timeoutMs } : {}),
    };

    const response = await httpClient.request<T>(requestConfig);

    return response.data;
  } catch (error) {
    if (isAppError(error)) {
      throw error;
    }
    throw mapAxiosError(error);
  }
};
