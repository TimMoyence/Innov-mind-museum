import crypto from 'node:crypto';

import jwt from 'jsonwebtoken';

import { env } from '@src/config/env';
import { AuthSessionService } from '@modules/auth/useCase/session/authSession.service';

import { makeUser } from '../../helpers/auth/user.fixtures';
import { makeRefreshTokenRepo, makeUserRepo } from '../../helpers/auth/user-repo.mock';

const DAY_MS = 86_400_000;

const refreshAfterDaysUnused = async (days: number) => {
  const userRepo = makeUserRepo();
  const refreshTokenRepo = makeRefreshTokenRepo();
  userRepo.getUserById.mockResolvedValue(makeUser());
  const token = jwt.sign(
    { sub: '1', type: 'refresh', jti: 'jti-1', familyId: 'fam-1' },
    env.auth.refreshTokenSecret,
    {
      algorithm: 'HS256',
      expiresIn: '30d',
      issuer: 'musaium-refresh',
      audience: 'musaium-refresh',
    },
  );
  const issuedAt = new Date(Date.now() - days * DAY_MS);
  refreshTokenRepo.findByJti.mockResolvedValue({
    id: 'tok-1',
    userId: 1,
    jti: 'jti-1',
    familyId: 'fam-1',
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    issuedAt,
    expiresAt: new Date(issuedAt.getTime() + 14 * DAY_MS),
    rotatedAt: null,
    revokedAt: null,
    reuseDetectedAt: null,
    replacedByTokenId: null,
    createdAt: issuedAt,
  });
  const outcome = await new AuthSessionService(userRepo, refreshTokenRepo).refresh(token).then(
    () => 'renewed',
    (error: unknown) => (error as { code?: string }).code,
  );
  return { outcome, rotations: refreshTokenRepo.rotate.mock.calls.length };
};

describe('SESSION-14J-2', () => {
  const settings = { ...process.env };

  afterEach(() => {
    process.env = { ...settings };
    jest.resetModules();
  });

  it('SESSION-14J-2 · aucun réglage du serveur ne change les 15 minutes et les 14 jours des jetons', async () => {
    process.env.JWT_ACCESS_TTL = '900';
    process.env.JWT_REFRESH_TTL = '2592000';
    jest.resetModules();
    const { TokenJwtService } = await import('@modules/auth/useCase/session/token-jwt.service');
    const tokens = new TokenJwtService();
    const lifetime = (token: string): number => {
      const { exp, iat } = jwt.decode(token) as { exp: number; iat: number };
      return exp - iat;
    };

    expect({
      access: lifetime(
        tokens.signAccessToken({ userId: 1, role: 'visitor', jti: 'a', familyId: 'family-1' }),
      ),
      refresh: lifetime(tokens.signRefreshToken({ userId: 1, jti: 'r', familyId: 'f' })),
      announced: [tokens.accessTtlSeconds, tokens.refreshTtlSeconds],
    }).toEqual({ access: 900, refresh: 1_209_600, announced: [900, 1_209_600] });
  });
});

describe('SESSION-14J-1', () => {
  it('SESSION-14J-1 · une session sans usage pendant 13 jours se renouvelle, à 15 jours elle est expirée', async () => {
    expect(await refreshAfterDaysUnused(13)).toEqual({ outcome: 'renewed', rotations: 1 });
    expect(await refreshAfterDaysUnused(15)).toEqual({
      outcome: 'REFRESH_TOKEN_EXPIRED',
      rotations: 0,
    });
  });
});
