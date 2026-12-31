import { assertAccountActive } from '@modules/auth/domain/user/account-state';
import { makeUser } from 'tests/helpers/auth/user.fixtures';

const refusal = (user: Parameters<typeof assertAccountActive>[0], statusCode?: 401 | 403) => {
  try {
    assertAccountActive(user, statusCode);
    return null;
  } catch (error) {
    const { code, statusCode: status } = error as { code: string; statusCode: number };
    return [status, code];
  }
};

describe('assertAccountActive', () => {
  it('laisse passer un compte actif', () => {
    expect(refusal(makeUser({ suspended: false, deletedAt: null }))).toBeNull();
  });

  it('refuse un compte suspendu, avec le statut demandé', () => {
    const suspended = makeUser({ suspended: true, deletedAt: null });
    expect(refusal(suspended)).toEqual([403, 'ACCOUNT_SUSPENDED']);
    expect(refusal(suspended, 401)).toEqual([401, 'ACCOUNT_SUSPENDED']);
  });

  it('dit supprimé avant suspendu', () => {
    expect(refusal(makeUser({ suspended: true, deletedAt: new Date() }))).toEqual([
      403,
      'ACCOUNT_DELETED',
    ]);
  });
});
