import {
  extractUserIdFromToken,
  getTokenExpiryMs,
  isAccessTokenExpired,
  isAuthInvalidError,
} from '@/features/auth/domain/authLogic.pure';

const fakeJwt = (payload: Record<string, unknown>): string => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.fake-signature`;
};

describe('extractUserIdFromToken', () => {
  it('extracts user id from "id" field', () => {
    const token = fakeJwt({ id: 'user-42', email: 'a@b.com' });
    expect(extractUserIdFromToken(token)).toBe('user-42');
  });

  it('extracts user id from "sub" field when "id" is missing', () => {
    const token = fakeJwt({ sub: 'user-99' });
    expect(extractUserIdFromToken(token)).toBe('user-99');
  });

  it('prefers "id" over "sub" when both are present', () => {
    const token = fakeJwt({ id: 'from-id', sub: 'from-sub' });
    expect(extractUserIdFromToken(token)).toBe('from-id');
  });

  it('converts numeric id to string', () => {
    const token = fakeJwt({ id: 123 });
    expect(extractUserIdFromToken(token)).toBe('123');
  });

  it('returns null when payload has no id or sub', () => {
    const token = fakeJwt({ email: 'a@b.com' });
    expect(extractUserIdFromToken(token)).toBeNull();
  });

  it('returns null for malformed JWT (not three parts)', () => {
    expect(extractUserIdFromToken('not-a-jwt')).toBeNull();
  });

  it('returns null for invalid base64 in payload', () => {
    expect(extractUserIdFromToken('header.!!!invalid!!!.sig')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(extractUserIdFromToken('')).toBeNull();
  });
});

describe('getTokenExpiryMs', () => {
  it('returns the exp claim in milliseconds', () => {
    const expSec = Math.floor(Date.now() / 1000) + 900;
    const token = fakeJwt({ sub: '1', exp: expSec });
    expect(getTokenExpiryMs(token)).toBe(expSec * 1000);
  });

  it('returns null when exp claim is missing', () => {
    const token = fakeJwt({ sub: '1' });
    expect(getTokenExpiryMs(token)).toBeNull();
  });

  it('returns null when exp claim is not a number', () => {
    const token = fakeJwt({ sub: '1', exp: 'soon' });
    expect(getTokenExpiryMs(token)).toBeNull();
  });

  it('returns null for a malformed token', () => {
    expect(getTokenExpiryMs('malformed')).toBeNull();
  });
});

describe('isAccessTokenExpired', () => {
  it('returns true for null or empty token', () => {
    expect(isAccessTokenExpired(null)).toBe(true);
    expect(isAccessTokenExpired('')).toBe(true);
  });

  it('returns true for a token without exp claim', () => {
    const token = fakeJwt({ sub: '1' });
    expect(isAccessTokenExpired(token)).toBe(true);
  });

  it('returns true for a token that already expired', () => {
    const expSec = Math.floor(Date.now() / 1000) - 10;
    const token = fakeJwt({ sub: '1', exp: expSec });
    expect(isAccessTokenExpired(token)).toBe(true);
  });

  it('returns true for a token expiring within the default skew window (60s)', () => {
    const expSec = Math.floor(Date.now() / 1000) + 10;
    const token = fakeJwt({ sub: '1', exp: expSec });
    expect(isAccessTokenExpired(token)).toBe(true);
  });

  it('returns false for a token with ample remaining validity', () => {
    const expSec = Math.floor(Date.now() / 1000) + 900;
    const token = fakeJwt({ sub: '1', exp: expSec });
    expect(isAccessTokenExpired(token)).toBe(false);
  });

  it('respects a custom skew window', () => {
    const expSec = Math.floor(Date.now() / 1000) + 10;
    const token = fakeJwt({ sub: '1', exp: expSec });
    expect(isAccessTokenExpired(token, 0)).toBe(false);
  });
});

describe('isAuthInvalidError', () => {
  it('returns true for Unauthorized', () => {
    expect(isAuthInvalidError({ kind: 'Unauthorized' })).toBe(true);
  });

  it('returns true for Forbidden', () => {
    expect(isAuthInvalidError({ kind: 'Forbidden' })).toBe(true);
  });

  it('returns false for Network', () => {
    expect(isAuthInvalidError({ kind: 'Network' })).toBe(false);
  });

  it('returns false for Timeout', () => {
    expect(isAuthInvalidError({ kind: 'Timeout' })).toBe(false);
  });

  it('returns false for Unknown (5xx)', () => {
    expect(isAuthInvalidError({ kind: 'Unknown' })).toBe(false);
  });

  it('returns false for a plain Error', () => {
    expect(isAuthInvalidError(new Error('boom'))).toBe(false);
  });

  it('returns false for null / undefined / string', () => {
    expect(isAuthInvalidError(null)).toBe(false);
    expect(isAuthInvalidError(undefined)).toBe(false);
    expect(isAuthInvalidError('nope')).toBe(false);
  });
});
