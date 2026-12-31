import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { loginUser, registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import { describeIntrusion, postJson, uniqueEmail } from 'tests/helpers/security/intrusion';

const NEW_PASSWORD = 'Nouveau-Secret-2027!';

describeIntrusion('Intrusion · accès déjà ouvert', () => {
  let harness: E2EHarness;
  let admin: { token: string; userId: number };

  beforeAll(async () => {
    harness = await createE2EHarness();
    const account = await registerAndLogin(harness);
    await harness.dataSource.query(`UPDATE users SET role = 'super_admin' WHERE id = $1`, [
      account.userId,
    ]);
    const { accessToken } = await loginUser(harness.request, account.email, account.password);
    admin = { token: accessToken, userId: account.userId };
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const me = async (token: string): Promise<number> =>
    (await harness.request('/api/auth/me', {}, token)).status;

  it('DROITS-1 · un rôle retiré coupe tout de suite les écrans d’administration', async () => {
    const other = await registerAndLogin(harness);
    await harness.dataSource.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [other.userId]);
    const { accessToken } = await loginUser(harness.request, other.email, other.password);
    expect((await harness.request('/api/admin/users', {}, accessToken)).status).toBe(200);

    const change = await harness.request(
      `/api/admin/users/${other.userId}/role`,
      { method: 'PATCH', body: JSON.stringify({ role: 'visitor' }) },
      admin.token,
    );
    expect(change.status).toBe(200);

    expect((await harness.request('/api/admin/users', {}, accessToken)).status).toBe(403);
    expect(await me(accessToken)).toBe(200);
  });

  it('DROITS-1 · un compte suspendu ou supprimé perd l’accès déjà ouvert, pas son voisin', async () => {
    const suspended = await registerAndLogin(harness);
    const deleted = await registerAndLogin(harness);
    const neighbour = await registerAndLogin(harness);

    const suspend = await postJson(
      harness,
      `/api/admin/users/${suspended.userId}/suspend`,
      {},
      admin.token,
    );
    expect(suspend.status).toBe(200);
    const remove = await harness.request(
      `/api/admin/users/${deleted.userId}`,
      { method: 'DELETE' },
      admin.token,
    );
    expect(remove.status).toBeLessThan(300);

    expect(await me(suspended.token)).toBe(401);
    expect(await me(deleted.token)).toBe(401);
    expect(await me(neighbour.token)).toBe(200);
  });

  it('DROITS-1 · changer son mot de passe coupe les autres appareils et garde celui-ci', async () => {
    const phone = await registerAndLogin(harness);
    const tablet = await loginUser(harness.request, phone.email, phone.password);

    const change = await harness.request(
      '/api/auth/change-password',
      {
        method: 'PUT',
        body: JSON.stringify({ currentPassword: phone.password, newPassword: NEW_PASSWORD }),
      },
      phone.token,
    );
    expect(change.status).toBe(200);

    expect(await me(tablet.accessToken)).toBe(401);
    expect(await me(phone.token)).toBe(200);
    const refresh = await postJson(harness, '/api/auth/refresh', {
      refreshToken: phone.refreshToken,
    });
    expect(refresh.status).toBe(200);
    const relogin = await loginUser(harness.request, phone.email, NEW_PASSWORD);
    expect(await me(relogin.accessToken)).toBe(200);
  });

  it('DROITS-1 · un mot de passe réinitialisé ou un e-mail changé coupe tous les accès', async () => {
    const reset = await registerAndLogin(harness);
    const forgot = await postJson(harness, '/api/auth/forgot-password', { email: reset.email });
    const { debugResetToken } = forgot.body as { debugResetToken: string };
    const done = await postJson(harness, '/api/auth/reset-password', {
      token: debugResetToken,
      newPassword: NEW_PASSWORD,
    });
    expect(done.status).toBe(200);
    expect(await me(reset.token)).toBe(401);

    const moved = await registerAndLogin(harness);
    const target = uniqueEmail('nouvelle');
    const asked = await harness.request(
      '/api/auth/change-email',
      {
        method: 'PUT',
        body: JSON.stringify({ newEmail: target, currentPassword: moved.password }),
      },
      moved.token,
    );
    expect(asked.status).toBe(200);
    const confirmed = await postJson(harness, '/api/auth/confirm-email-change', {
      token: harness.testEmailService?.findVerificationTokenFor(target),
    });
    expect(confirmed.status).toBe(200);
    expect(await me(moved.token)).toBe(401);
  });

  it('DROITS-1 · la déconnexion coupe le jeton d’accès, une reconnexion immédiate marche', async () => {
    const visitor = await registerAndLogin(harness);
    const logout = await postJson(
      harness,
      '/api/auth/logout',
      { refreshToken: visitor.refreshToken },
      visitor.token,
    );
    expect(logout.status).toBe(200);
    expect(await me(visitor.token)).toBe(401);

    const again = await loginUser(harness.request, visitor.email, visitor.password);
    expect(await me(again.accessToken)).toBe(200);
  });

  it('DROITS-1 · le titulaire qui efface son compte et un jeton sans session sont refusés', async () => {
    const holder = await registerAndLogin(harness);
    const erased = await harness.request('/api/auth/account', { method: 'DELETE' }, holder.token);
    expect(erased.status).toBeLessThan(300);
    expect(await me(holder.token)).toBe(401);

    const visitor = await registerAndLogin(harness);
    const { makeToken } = await import('tests/helpers/auth/token.helpers');
    expect(await me(makeToken({ sub: String(visitor.userId) }))).toBe(401);
    const refreshed = await postJson(harness, '/api/auth/refresh', {
      refreshToken: visitor.refreshToken,
    });
    expect(await me((refreshed.body as { accessToken: string }).accessToken)).toBe(200);
  });
});
