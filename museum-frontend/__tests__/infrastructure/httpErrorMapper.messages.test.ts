import {
  mapAxiosError,
  toAxiosLikeError,
  getApiErrorCode,
  getApiRequestId,
} from '@/shared/infrastructure/httpErrorMapper';

describe('mapAxiosError', () => {
  it('null input returns AppError kind=Unknown', () => {
    const result = mapAxiosError(null);
    expect(result.kind).toBe('Unknown');
    expect(result.message).toBe('Unexpected error');
  });

  it('undefined input returns AppError kind=Unknown', () => {
    const result = mapAxiosError(undefined);
    expect(result.kind).toBe('Unknown');
    expect(result.message).toBe('Unexpected error');
  });

  it('ECONNABORTED code returns Timeout', () => {
    const result = mapAxiosError({ code: 'ECONNABORTED', message: 'timeout' });
    expect(result.kind).toBe('Timeout');
    expect(result.message).toBe('Request timed out');
  });

  it('Network Error message returns Network', () => {
    const result = mapAxiosError({ message: 'Network Error', isAxiosError: true });
    expect(result.kind).toBe('Network');
    expect(result.message).toBe('Network unavailable');
  });

  it('response.status 401 returns Unauthorized', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: { status: 401, data: {} },
      config: {},
    });
    expect(result.kind).toBe('Unauthorized');
    expect(result.message).toBe('Authentication required');
    expect(result.status).toBe(401);
  });

  it('response.status 403 FORBIDDEN stays Forbidden whatever its text ("Invalid token provided")', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: {
        status: 403,
        data: {
          error: {
            code: 'FORBIDDEN',
            message: 'Invalid token provided',
          },
        },
      },
      config: {},
    });
    expect(result.kind).toBe('Forbidden');
    expect(result.message).toBe('Access denied');
    expect(result.status).toBe(403);
  });

  it('response.status 403 with another code returns Forbidden', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: {
        status: 403,
        data: { error: { code: 'OTHER', message: 'Not allowed' } },
      },
      config: {},
    });
    expect(result.kind).toBe('Forbidden');
    expect(result.message).toBe('Access denied');
    expect(result.status).toBe(403);
  });

  it('response.status 404 returns NotFound', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: { status: 404, data: {} },
      config: {},
    });
    expect(result.kind).toBe('NotFound');
    expect(result.message).toBe('Resource not found');
    expect(result.status).toBe(404);
  });

  it('response.status 429 returns RateLimited', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: { status: 429, data: {} },
      config: {},
    });
    expect(result.kind).toBe('RateLimited');
    expect(result.message).toBe('Too many requests');
    expect(result.status).toBe(429);
  });

  it('response.status 400-499 generic returns Validation', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: { status: 422, data: {} },
      config: {},
    });
    expect(result.kind).toBe('Validation');
    expect(result.message).toBe('Request validation error');
    expect(result.status).toBe(422);
  });

  it('response.status 500+ returns Unknown', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: { status: 502, data: { error: { message: 'Bad Gateway' } } },
      config: {},
    });
    expect(result.kind).toBe('Unknown');
    expect(result.message).toBe('Unexpected server error');
    expect(result.status).toBe(502);
  });

  it('extracts apiCode, apiMessage, requestId from response.data', () => {
    const result = mapAxiosError({
      isAxiosError: true,
      response: {
        status: 404,
        data: {
          error: {
            code: 'NOT_FOUND',
            message: 'Session not found',
            requestId: 'req-abc-123',
          },
        },
      },
      config: {},
    });
    expect(result.kind).toBe('NotFound');
    expect(result.requestId).toBe('req-abc-123');
  });

  it('a plain object with no axios-like properties returns Unknown', () => {
    const result = mapAxiosError({ foo: 'bar' });
    expect(result.kind).toBe('Unknown');
    expect(result.message).toBe('Unexpected error');
  });

  it('a string error returns Unknown', () => {
    const result = mapAxiosError('something broke');
    expect(result.kind).toBe('Unknown');
  });
});

describe('helper functions', () => {
  it('toAxiosLikeError returns null for non-objects', () => {
    expect(toAxiosLikeError(null)).toBeNull();
    expect(toAxiosLikeError(42)).toBeNull();
    expect(toAxiosLikeError('str')).toBeNull();
  });

  it('toAxiosLikeError recognizes objects with response/config/code', () => {
    expect(toAxiosLikeError({ response: {} })).toBeTruthy();
    expect(toAxiosLikeError({ config: {} })).toBeTruthy();
    expect(toAxiosLikeError({ code: 'ERR' })).toBeTruthy();
    expect(toAxiosLikeError({ isAxiosError: true })).toBeTruthy();
  });

  it('getApiErrorCode extracts from nested error.code', () => {
    expect(getApiErrorCode({ error: { code: 'AUTH_FAIL' } })).toBe('AUTH_FAIL');
  });

  it('getApiErrorCode extracts from top-level code', () => {
    expect(getApiErrorCode({ code: 'TOP_CODE' })).toBe('TOP_CODE');
  });

  it('getApiErrorCode returns undefined for non-string code', () => {
    expect(getApiErrorCode({ code: 123 })).toBeUndefined();
  });

  it('getApiRequestId extracts from nested error.requestId', () => {
    expect(getApiRequestId({ error: { requestId: 'req-42' } })).toBe('req-42');
  });

  it('getApiRequestId returns undefined when missing', () => {
    expect(getApiRequestId({ error: {} })).toBeUndefined();
    expect(getApiRequestId(null)).toBeUndefined();
  });
});
