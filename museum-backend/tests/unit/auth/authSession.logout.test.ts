import jwt from 'jsonwebtoken';

import { AuthSessionService } from '@modules/auth/useCase/session/authSession.service';
import { env } from '@src/config/env';

import { makeRefreshTokenRepo, makeUserRepo } from '../../helpers/auth/user-repo.mock';

const refreshToken = jwt.sign(
  { sub: '1', type: 'refresh', jti: 'refresh-jti-r7', familyId: 'family-refresh' },
  env.auth.refreshTokenSecret,
  { algorithm: 'HS256', expiresIn: '14d', issuer: 'musaium-refresh', audience: 'musaium-refresh' },
);

describe('AuthSessionService.logout — session family (R7)', () => {
  it.each([
    ['refresh token only', refreshToken, undefined, ['family-refresh']],
    ['access token only', undefined, 'family-access', ['family-access']],
    ['both tokens', refreshToken, 'family-access', ['family-refresh', 'family-access']],
    ['neither', undefined, undefined, []],
  ])('%s → revokes %#', async (_label, token, accessFamilyId, revoked) => {
    const refreshRepo = makeRefreshTokenRepo();
    await new AuthSessionService(makeUserRepo(null), refreshRepo).logout(token, accessFamilyId);
    expect(refreshRepo.revokeFamily.mock.calls.map(([familyId]) => familyId)).toEqual(revoked);
  });
});
