import { randomUUID } from 'node:crypto';

import {
  createSocialHarness,
  describeIntrusion,
  errorCode,
  uniqueEmail,
  type SocialHarness,
} from 'tests/helpers/security/intrusion';
import { registerUser } from 'tests/helpers/e2e/e2e-auth.helpers';

describeIntrusion('Intrusion · compte suspendu ou supprimé', () => {
  let social: SocialHarness;

  beforeAll(async () => {
    social = await createSocialHarness();
  });

  afterAll(async () => {
    await social?.stop();
  });

  const setState = (email: string, state: { suspended: boolean; deleted: boolean }) =>
    social.harness.dataSource.query(
      `UPDATE users SET suspended = $2, "deleted_at" = CASE WHEN $3 THEN NOW() ELSE NULL END WHERE email = $1`,
      [email, state.suspended, state.deleted],
    );

  it.each(['google', 'apple'] as const)(
    'COMPTE-COUPE-1 · %s : un compte lié coupé ne se reconnecte pas',
    async (provider) => {
      const claims = { sub: randomUUID(), email: uniqueEmail() };
      expect((await social.socialLogin(provider, claims)).status).toBe(200);

      await setState(claims.email, { suspended: true, deleted: false });
      const suspended = await social.socialLogin(provider, claims);
      expect([suspended.status, errorCode(suspended)]).toEqual([403, 'ACCOUNT_SUSPENDED']);

      await setState(claims.email, { suspended: false, deleted: true });
      const deleted = await social.socialLogin(provider, claims);
      expect([deleted.status, errorCode(deleted)]).toEqual([403, 'ACCOUNT_DELETED']);

      await setState(claims.email, { suspended: true, deleted: true });
      const both = await social.socialLogin(provider, claims);
      expect([both.status, errorCode(both)]).toEqual([403, 'ACCOUNT_DELETED']);

      await setState(claims.email, { suspended: false, deleted: false });
      expect((await social.socialLogin(provider, claims)).status).toBe(200);
    },
  );

  it('COMPTE-COUPE-1 · un compte suspendu non lié est refusé avant tout lien', async () => {
    const { email, userId } = await registerUser(social.harness, { email: uniqueEmail() });
    await setState(email, { suspended: true, deleted: false });

    const attempt = await social.socialLogin('google', { sub: randomUUID(), email });
    expect([attempt.status, errorCode(attempt)]).toEqual([403, 'ACCOUNT_SUSPENDED']);

    const links: unknown[] = await social.harness.dataSource.query(
      `SELECT id FROM social_accounts WHERE "userId" = $1`,
      [userId],
    );
    expect(links).toHaveLength(0);
  });
});
