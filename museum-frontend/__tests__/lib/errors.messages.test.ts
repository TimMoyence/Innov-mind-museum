import { createAppError } from '@/shared/types/AppError';
import { getErrorMessage } from '@/shared/lib/errors';

test('maps app error kinds to user friendly messages', () => {
  const networkError = createAppError({
    kind: 'Network',
    message: 'Network unavailable',
  });

  expect(getErrorMessage(networkError)).toBe(
    'Network unavailable. Check your connection and try again.',
  );

  const timeoutError = createAppError({
    kind: 'Timeout',
    message: 'Request timeout',
  });

  expect(getErrorMessage(timeoutError)).toBe('Request timed out. Please try again.');
});

test('falls back to generic messages', () => {
  expect(getErrorMessage(new Error('Boom'))).toBe('Something went wrong. Please try again.');
  expect(getErrorMessage(null)).toBe('Something went wrong. Please try again.');
});
