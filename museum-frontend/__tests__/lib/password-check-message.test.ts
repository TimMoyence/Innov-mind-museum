import '@/__tests__/helpers/test-utils';

import { makeAppError } from '@/__tests__/helpers/factories';
import { getErrorMessage, getPasswordCheckMessage } from '@/shared/lib/errors';

describe('getPasswordCheckMessage', () => {
  it('blames the current password when the server refuses it', () => {
    expect(
      getPasswordCheckMessage(makeAppError({ kind: 'Unauthorized', code: 'INVALID_CREDENTIALS' })),
    ).toBe('Incorrect password');
  });

  it.each([
    makeAppError({ kind: 'Unauthorized', code: undefined }),
    makeAppError({ kind: 'Network' }),
    new Error('INVALID_CREDENTIALS'),
    undefined,
  ])('keeps the usual message for any other failure: %p', (error) => {
    expect(getPasswordCheckMessage(error)).toBe(getErrorMessage(error));
    expect(getPasswordCheckMessage(error)).not.toBe('Incorrect password');
  });
});
