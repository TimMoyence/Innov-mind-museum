import { randomUUID } from 'node:crypto';

import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { loginUser, makePassword, registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import { describeIntrusion, errorCode, postJson } from 'tests/helpers/security/intrusion';

describeIntrusion('Intrusion · rejouer un jeton de renouvellement', () => {
  let harness: E2EHarness;

  beforeAll(async () => {
    harness = await createE2EHarness();
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const refresh = (refreshToken: string) =>
    postJson(harness, '/api/auth/refresh', { refreshToken });

  const tokenOf = ({ body }: { body: unknown }): string =>
    (body as { refreshToken: string }).refreshToken;

  it('JETON-COURSE-1 · deux renouvellements simultanés : un seul passe, puis la session est coupée', async () => {
    for (let round = 0; round < 5; round += 1) {
      const visitor = await registerAndLogin(harness);
      const results = await Promise.all([
        refresh(visitor.refreshToken),
        refresh(visitor.refreshToken),
      ]);
      const winners = results.filter(({ status }) => status === 200);
      const losers = results.filter(({ status }) => status === 401);
      expect([winners.length, losers.length]).toEqual([1, 1]);
      expect(errorCode(losers[0])).toBe('REFRESH_TOKEN_REUSE_DETECTED');
      expect((await refresh(tokenOf(winners[0]))).status).toBe(401);

      const live: unknown[] = await harness.dataSource.query(
        `SELECT id FROM auth_refresh_tokens WHERE "userId" = $1 AND "revokedAt" IS NULL`,
        [visitor.userId],
      );
      expect(live).toHaveLength(0);
    }
  });

  const familyOf = (accessToken: string): string =>
    (
      JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()) as {
        familyId: string;
      }
    ).familyId;

  const isWaitingForLock = async (): Promise<boolean> => {
    const waiting: unknown[] = await harness.dataSource.query(
      `SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%auth_refresh_tokens%'`,
    );
    return waiting.length > 0;
  };

  const revokeDuringRotation = async (
    familyId: string,
    revoke: () => Promise<{ status: number }>,
  ): Promise<number> => {
    const rotation = harness.dataSource.createQueryRunner();
    await rotation.startTransaction();
    await rotation.query(
      `UPDATE auth_refresh_tokens SET "rotatedAt" = NOW() WHERE "familyId" = $1`,
      [familyId],
    );
    await rotation.query(
      `INSERT INTO auth_refresh_tokens ("userId", jti, "familyId", "tokenHash", "issuedAt", "expiresAt")
       SELECT "userId", $2, "familyId", $3, NOW(), "expiresAt" FROM auth_refresh_tokens WHERE "familyId" = $1`,
      [familyId, randomUUID(), randomUUID()],
    );
    const revoked = revoke();
    while (!(await isWaitingForLock())) await new Promise((resolve) => setTimeout(resolve, 20));
    await rotation.commitTransaction();
    await rotation.release();
    expect((await revoked).status).toBeLessThan(300);

    const live: unknown[] = await harness.dataSource.query(
      `SELECT id FROM auth_refresh_tokens WHERE "familyId" = $1 AND "revokedAt" IS NULL`,
      [familyId],
    );
    return live.length;
  };

  it('JETON-COURSE-1 · un mot de passe changé pendant un renouvellement coupe le jeton qui naît', async () => {
    const phone = await registerAndLogin(harness);
    const tablet = await loginUser(harness.request, phone.email, phone.password);
    const alive = await revokeDuringRotation(familyOf(tablet.accessToken), () =>
      harness.request(
        '/api/auth/change-password',
        {
          method: 'PUT',
          body: JSON.stringify({ currentPassword: phone.password, newPassword: makePassword() }),
        },
        phone.token,
      ),
    );
    expect(alive).toBe(0);
    expect((await refresh(phone.refreshToken)).status).toBe(200);
  });

  it('JETON-COURSE-1 · une déconnexion pendant un renouvellement coupe le jeton qui naît', async () => {
    const visitor = await registerAndLogin(harness);
    const alive = await revokeDuringRotation(familyOf(visitor.token), () =>
      postJson(harness, '/api/auth/logout', {}, visitor.token),
    );
    expect(alive).toBe(0);
  });

  it('JETON-COURSE-1 · des renouvellements successifs passent', async () => {
    const visitor = await registerAndLogin(harness);
    const first = await refresh(visitor.refreshToken);
    expect(first.status).toBe(200);
    expect((await refresh(tokenOf(first))).status).toBe(200);
  });
});
