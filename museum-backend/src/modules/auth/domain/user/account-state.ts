import { AppError } from '@shared/errors/app.error';

import type { User } from './user.entity';

export function assertAccountActive(
  user: Pick<User, 'deletedAt' | 'suspended'>,
  statusCode: 401 | 403 = 403,
): void {
  if (user.deletedAt) {
    throw new AppError({ message: 'Account deleted', statusCode, code: 'ACCOUNT_DELETED' });
  }
  if (user.suspended) {
    throw new AppError({
      message: 'Account suspended. Contact support to restore access.',
      statusCode,
      code: 'ACCOUNT_SUSPENDED',
    });
  }
}
