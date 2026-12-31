import { randomUUID } from 'node:crypto';

import { registerAndLogin, registerUser } from 'tests/helpers/e2e/e2e-auth.helpers';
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

const OTHER_PASSWORD = 'Autre-Secret-2027!';

describeIntrusion('Intrusion · deviner qui a un compte', () => {
  let social: SocialHarness;

  beforeAll(async () => {
    social = await createSocialHarness();
  });

  afterAll(async () => {
    await social?.stop();
  });

  const mails = (email: string) =>
    (social.harness.testEmailService?.all() ?? []).filter((mail) => mail.to === email);

  const row = async (email: string): Promise<Record<string, unknown>[]> =>
    social.harness.dataSource.query(
      `SELECT id, password, firstname, date_of_birth FROM users WHERE email = $1`,
      [email],
    );

  const resetToken = (email: string): string =>
    String(/reset-password\?token=([A-Za-z0-9_-]+)/.exec(mails(email).at(-1)?.html ?? '')?.[1]);

  it('INSCRIPTION-1 · e-mail neuf ou connu : même réponse, compte inchangé, titulaire prévenu', async () => {
    const { harness } = social;
    const fresh = uniqueEmail('neuf');
    const created = await registerOnly(harness, ` ${fresh.toUpperCase()} `);
    expect([created.status, created.body]).toEqual([201, { email: fresh }]);
    expect(mails(fresh)).toHaveLength(1);
    expect(mails(fresh)[0].html).toContain('/verify-email?token=');

    const known = await registerUser(harness, { email: uniqueEmail('connu') });
    const before = await row(known.email);
    const again = await registerOnly(harness, known.email, OTHER_PASSWORD, { firstname: 'Pirate' });
    expect([again.status, again.body]).toEqual([201, { email: known.email }]);
    expect(await row(known.email)).toEqual(before);
    expect(mails(known.email)).toHaveLength(2);
    expect(mails(known.email)[1].html).toContain('/reset-password?token=');

    expect((await registerOnly(harness, known.email, OTHER_PASSWORD)).status).toBe(201);
    expect(mails(known.email)).toHaveLength(2);
  });

  it('INSCRIPTION-1 · la connexion d’un compte non vérifié répond comme un mauvais mot de passe', async () => {
    const email = uniqueEmail();
    await registerOnly(social.harness, email);
    const unverified = await login(social.harness, email, PASSWORD);
    const unknown = await login(social.harness, uniqueEmail(), PASSWORD);
    expect([unverified.status, errorCode(unverified)]).toEqual([401, 'INVALID_CREDENTIALS']);
    expect([unknown.status, errorCode(unknown)]).toEqual([401, 'INVALID_CREDENTIALS']);
  });

  it('INSCRIPTION-1 · réinscription d’un compte non vérifié : le lien reçu choisit le mot de passe', async () => {
    const { harness } = social;
    const email = uniqueEmail('piege');
    await registerOnly(harness, email, PASSWORD);
    expect((await registerOnly(harness, email, OTHER_PASSWORD)).status).toBe(201);

    const chosen = 'Choisi-Par-Le-Titulaire-1!';
    const reset = await postJson(harness, '/api/auth/reset-password', {
      token: resetToken(email),
      newPassword: chosen,
    });
    expect(reset.status).toBe(200);
    expect((await login(harness, email, chosen)).status).toBe(200);
    expect((await login(harness, email, PASSWORD)).status).toBe(401);
  });

  it('INSCRIPTION-1 · compte Google, suspendu, supprimé, ou lien déjà envoyé', async () => {
    const { harness } = social;
    const google = uniqueEmail('google');
    await social.socialLogin('google', { sub: randomUUID(), email: google });
    expect((await registerOnly(harness, google)).status).toBe(201);
    expect(mails(google)).toHaveLength(1);

    const suspended = await registerUser(harness, {
      email: uniqueEmail('suspendu'),
      password: PASSWORD,
    });
    await harness.dataSource.query(`UPDATE users SET suspended = true WHERE id = $1`, [
      suspended.userId,
    ]);
    expect((await registerOnly(harness, suspended.email)).status).toBe(201);
    expect(mails(suspended.email)).toHaveLength(2);
    expect(errorCode(await login(harness, suspended.email, PASSWORD))).toBe('ACCOUNT_SUSPENDED');

    const deleted = await registerUser(harness, { email: uniqueEmail('supprime') });
    await harness.dataSource.query(`UPDATE users SET deleted_at = NOW() WHERE id = $1`, [
      deleted.userId,
    ]);
    expect((await registerOnly(harness, deleted.email)).status).toBe(201);
    expect(mails(deleted.email)).toHaveLength(1);

    const forgot = await registerUser(harness, { email: uniqueEmail('oubli') });
    await postJson(harness, '/api/auth/forgot-password', { email: forgot.email });
    expect((await registerOnly(harness, forgot.email)).status).toBe(201);
    expect(mails(forgot.email)).toHaveLength(2);
  });

  it('INSCRIPTION-1 · deux inscriptions simultanées créent un seul compte', async () => {
    const email = uniqueEmail('course');
    const both = await Promise.all([
      registerOnly(social.harness, email),
      registerOnly(social.harness, email, OTHER_PASSWORD),
    ]);
    expect(both.map(({ status }) => status)).toEqual([201, 201]);
    expect(await row(email)).toHaveLength(1);
  });

  it('INSCRIPTION-1 · changer d’e-mail ne révèle pas non plus un compte', async () => {
    const { harness } = social;
    const known = await registerUser(harness, { email: uniqueEmail('pris') });
    const visitor = await registerAndLogin(harness, { password: PASSWORD });
    const change = (newEmail: string) =>
      harness.request(
        '/api/auth/change-email',
        { method: 'PUT', body: JSON.stringify({ newEmail, currentPassword: PASSWORD }) },
        visitor.token,
      );

    const free = uniqueEmail('libre');
    const first = await change(free);
    const freeToken = harness.testEmailService?.findVerificationTokenFor(free);
    const taken = await change(known.email);
    expect([first.status, taken.status]).toEqual([200, 200]);
    const message = ({ body }: { body: unknown }) => (body as { message: string }).message;
    expect(message(taken)).toBe(message(first));
    expect(mails(known.email)).toHaveLength(1);

    await registerUser(harness, { email: free });
    const late = await postJson(harness, '/api/auth/confirm-email-change', { token: freeToken });
    expect(late.status).toBe(400);
    expect((late.body as { error: { message: string } }).error.message).toBe(
      'Invalid or expired email change token',
    );
  });
});
