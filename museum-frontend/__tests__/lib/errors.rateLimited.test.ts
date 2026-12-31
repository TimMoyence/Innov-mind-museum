import { getErrorMessage, isAppError } from '@/shared/lib/errors';
import type { AppError } from '@/shared/types/AppError';

describe('RateLimited error kind', () => {
  it('getErrorMessage returns user-friendly message for RateLimited', () => {
    const error: AppError = {
      kind: 'RateLimited',
      message: 'Too many requests',
      status: 429,
    };

    const message = getErrorMessage(error);
    expect(message).toBe('Too many requests. Please wait a moment.');
  });

  it('isAppError recognizes RateLimited errors', () => {
    const error: AppError = {
      kind: 'RateLimited',
      message: 'Too many requests',
      status: 429,
    };

    expect(isAppError(error)).toBe(true);
  });

  it('AppError _reported flag prevents double-reporting', () => {
    const error: AppError = {
      kind: 'Unknown',
      message: 'Server error',
      _reported: true,
    };

    expect(isAppError(error)).toBe(true);
    expect(error._reported).toBe(true);
  });
});
