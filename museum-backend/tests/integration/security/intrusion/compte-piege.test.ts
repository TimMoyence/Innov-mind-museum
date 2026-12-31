import { randomUUID } from 'node:crypto';

import { registerUser } from 'tests/helpers/e2e/e2e-auth.helpers';
import {
  createSocialHarness,
  describeIntrusion,
  errorCode,
  login,
  PASSWORD,
  postJson,
  registerOnly,
  uniqueEmail,
  type SocialHarness,
} from 'tests/helpers/security/intrusion';

const OWNER_PASSWORD = 'Titulaire-Secret-2027!';

const userId = (response: { body: unknown }): number =>
  (response.body as { user: { id: number } }).user.id;

describeIntrusion('Intrusion · compte créé d’avance avec l’e-mail d’une victime', () => {
  let social: SocialHarness;

  beforeAll(async () => {
    social = await createSocialHarness();
  });

  afterAll(async () => {
    await social?.stop();
  });

  it('COMPTE-PIEGE-1 · le mot de passe du piège ne marche plus après la connexion Google', async () => {
    const { harness } = social;
    const email = uniqueEmail('victime');
    expect((await registerOnly(harness, email)).status).toBe(201);
    const trapToken = harness.testEmailService?.findVerificationTokenFor(email);

    expect((await social.socialLogin('google', { sub: randomUUID(), email })).status).toBe(200);

    const oldLink = await postJson(harness, '/api/auth/verify-email', { token: trapToken });
    expect(oldLink.status).toBe(400);
    const trap = await login(harness, email, PASSWORD);
    expect([trap.status, errorCode(trap)]).toEqual([401, 'INVALID_CREDENTIALS']);

    const forgot = await postJson(harness, '/api/auth/forgot-password', { email });
    const { debugResetToken } = forgot.body as { debugResetToken: string };
    await postJson(harness, '/api/auth/reset-password', {
      token: debugResetToken,
      newPassword: OWNER_PASSWORD,
    });
    expect((await login(harness, email, OWNER_PASSWORD)).status).toBe(200);
  });

  it('COMPTE-PIEGE-1 · un compte déjà vérifié garde son mot de passe', async () => {
    const { email } = await registerUser(social.harness, {
      email: uniqueEmail(),
      password: PASSWORD,
    });
    expect((await social.socialLogin('google', { sub: randomUUID(), email })).status).toBe(200);
    expect((await login(social.harness, email, PASSWORD)).status).toBe(200);
  });

  it.each([
    [false, null],
    [true, 'prouve'],
  ])(
    'COMPTE-PIEGE-1 · e-mail prouvé par Google : %s, enregistré : %s',
    async (emailVerified, kept) => {
      const email = uniqueEmail('prouve');
      const sub = randomUUID();
      const response = await social.socialLogin('google', { sub, email, emailVerified });
      expect(response.status).toBe(200);
      const rows: { email: string | null }[] = await social.harness.dataSource.query(
        `SELECT email FROM social_accounts WHERE "providerUserId" = $1`,
        [sub],
      );
      expect(rows).toEqual([{ email: kept && email }]);
    },
  );

  it('COMPTE-PIEGE-1 · un e-mail non prouvé n’ouvre jamais le compte d’un autre', async () => {
    const google = await registerUser(social.harness, {
      email: uniqueEmail(),
      password: PASSWORD,
    });
    const unproven = await social.socialLogin('google', {
      sub: randomUUID(),
      email: google.email,
      emailVerified: false,
    });
    expect(unproven.status).toBe(200);
    expect(userId(unproven)).not.toBe(google.userId);
    expect((await login(social.harness, google.email, PASSWORD)).status).toBe(200);

    const relay = await registerUser(social.harness, {
      email: `${randomUUID().slice(0, 8)}@privaterelay.appleid.com`,
    });
    const apple = await social.socialLogin('apple', { sub: randomUUID(), email: relay.email });
    expect(apple.status).toBe(200);
    expect(userId(apple)).not.toBe(relay.userId);
  });
});
