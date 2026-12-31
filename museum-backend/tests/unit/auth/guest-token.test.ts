import jwt from 'jsonwebtoken';

import { AuthSessionService } from '@modules/auth/useCase/session/authSession.service';

import { makeUser } from '../../helpers/auth/user.fixtures';
import { makeRefreshTokenRepo, makeUserRepo } from '../../helpers/auth/user-repo.mock';

const guestMarkOf = (accessToken: string): unknown =>
  (jwt.decode(accessToken) as { guest?: unknown }).guest;

const openThenRefresh = async (guestSince: Date | null) => {
  const user = makeUser({ guestSince });
  const refreshTokenRepo = makeRefreshTokenRepo();
  const sessions = new AuthSessionService(makeUserRepo(user), refreshTokenRepo);

  const opened = await (guestSince
    ? sessions.openGuestSession(user, guestSince)
    : sessions.socialLogin(user));
  refreshTokenRepo.findByJti.mockResolvedValue({
    ...refreshTokenRepo.insert.mock.calls[0][0],
    id: 'token-1',
    rotatedAt: null,
    revokedAt: null,
    reuseDetectedAt: null,
    replacedByTokenId: null,
    createdAt: new Date(),
  });
  const refreshed = await sessions.refresh(opened.refreshToken);
  return [opened, refreshed].map(({ accessToken }) => guestMarkOf(accessToken));
};

describe('JETON-ESSAI', () => {
  it('JETON-ESSAI · le jeton d’un essai se dit essai, à l’ouverture comme au renouvellement', async () => {
    expect(await openThenRefresh(new Date())).toEqual([true, true]);
  });

  it('JETON-ESSAI · le jeton d’un compte ne porte aucune marque d’essai', async () => {
    expect(await openThenRefresh(null)).toEqual([undefined, undefined]);
  });
});
