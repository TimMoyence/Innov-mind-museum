import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import {
  describeIntrusion,
  loginAsSuperAdmin,
  postJson,
  rawRequest,
  uniqueEmail,
} from 'tests/helpers/security/intrusion';
import { SQL_PAYLOADS } from 'tests/helpers/security/payloads';

const SLEEP_MS = 3_000;

describeIntrusion('Intrusion · injections', () => {
  let harness: E2EHarness;
  let admin: { token: string; email: string };

  beforeAll(async () => {
    harness = await createE2EHarness({
      env: { EXPORT_PSEUDONYM_SALT: 'sel-de-test-pour-les-exports-de-tableur' },
    });
    admin = await loginAsSuperAdmin(harness);
    await harness.dataSource.query(
      `INSERT INTO museums (name, slug, version) VALUES ('Musée témoin', 'musee-temoin', 1)`,
    );
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const countUsers = async (): Promise<number> => {
    const [{ n }] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM users`,
    );
    return n;
  };

  const searches: [string, (text: string) => string][] = [
    ['recherche de comptes', (text) => `/api/admin/users?search=${text}`],
    ['journal d’audit, action', (text) => `/api/admin/audit-logs?action=${text}`],
    ['journal d’audit, cible', (text) => `/api/admin/audit-logs?targetType=${text}`],
    ['journal d’audit, date', (text) => `/api/admin/audit-logs?dateFrom=${text}`],
    ['signalements, motif', (text) => `/api/admin/reports?reason=${text}`],
    ['signalements, date', (text) => `/api/admin/reports?dateTo=${text}`],
    ['fiche de musée', (text) => `/api/museums/${text}`],
    ['mots-clés d’art', (text) => `/api/chat/art-keywords?locale=${text}`],
    ['conversation', (text) => `/api/chat/sessions/${text}`],
    ['ticket', (text) => `/api/support/tickets/${text}`],
  ];

  describe.each(searches)('SQL-1 · %s', (_name, path) => {
    it.each(Object.entries(SQL_PAYLOADS))('ne laisse pas passer « %s »', async (_key, payload) => {
      const before = await countUsers();
      const start = Date.now();

      const response = await harness.request(path(encodeURIComponent(payload)), {}, admin.token);

      expect(Date.now() - start).toBeLessThan(SLEEP_MS);
      expect([200, 400, 404]).toContain(response.status);
      expect(JSON.stringify(response.body)).not.toContain(admin.email);
      expect(JSON.stringify(response.body)).not.toMatch(/syntax error|pg_|SELECT /i);
      expect(await countUsers()).toBe(before);
    });
  });

  it('SQL-1 · les mêmes recherches trouvent toujours ce qu’elles doivent trouver', async () => {
    const users = await harness.request(
      `/api/admin/users?search=${encodeURIComponent(admin.email)}`,
      {},
      admin.token,
    );
    expect(JSON.stringify(users.body)).toContain(admin.email);

    const museum = await harness.request('/api/museums/musee-temoin', {}, admin.token);
    expect(museum.status).toBe(200);
  });

  it.each(Object.entries(SQL_PAYLOADS))(
    'SQL-2 · « %s » n’ouvre aucune session à la place d’un mot de passe',
    async (_key, payload) => {
      const { email } = await registerAndLogin(harness);
      const response = await postJson(harness, '/api/auth/login', { email, password: payload });
      expect([400, 401]).toContain(response.status);
      expect(response.body).not.toHaveProperty('accessToken');
    },
  );

  it('CORPS-1 · __proto__ et constructor ne donnent aucun droit', async () => {
    const visitor = await registerAndLogin(harness);
    const poisoned =
      '{"__proto__":{"role":"super_admin"},"constructor":{"prototype":{"role":"super_admin"}},"locale":"fr"}';

    const response = await rawRequest(harness, '/api/chat/sessions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${visitor.token}`,
      },
      body: poisoned,
    });

    expect([201, 400]).toContain(response.status);
    expect(({} as { role?: string }).role).toBeUndefined();
    expect((await harness.request('/api/admin/users', {}, visitor.token)).status).toBe(403);
    expect((await harness.request('/api/admin/users', {}, admin.token)).status).toBe(200);
  });

  it('CORPS-2 · des champs ajoutés au profil ou à l’inscription ne changent ni rôle ni formule', async () => {
    const visitor = await registerAndLogin(harness);
    const updated = await harness.request(
      '/api/auth/me/preferences',
      {
        method: 'PATCH',
        body: JSON.stringify({ guideLevel: 'expert', role: 'super_admin', tier: 'premium' }),
      },
      visitor.token,
    );
    expect(updated.status).toBe(200);
    const email = uniqueEmail('ajout');
    const registered = await postJson(harness, '/api/auth/register', {
      email,
      password: visitor.password,
      firstname: 'Ada',
      lastname: 'Visiteuse',
      dateOfBirth: '1990-06-13',
      role: 'super_admin',
      tier: 'premium',
      emailVerified: true,
    });
    expect(registered.status).toBe(201);

    const rows = await harness.dataSource.query<Record<string, unknown>[]>(
      `SELECT role, tier, guide_level, email_verified FROM users
       WHERE id = $1 OR email = $2 ORDER BY id`,
      [visitor.userId, email],
    );
    expect(rows).toEqual([
      { role: 'visitor', tier: 'free', guide_level: 'expert', email_verified: true },
      { role: 'visitor', tier: 'free', guide_level: 'beginner', email_verified: false },
    ]);
  });

  it('CSV-1 · une formule écrite dans un avis arrive inerte dans le tableur', async () => {
    const visitor = await registerAndLogin(harness);
    const review = await postJson(
      harness,
      '/api/reviews',
      { rating: 9, comment: '=HYPERLINK("https://exemple.test","Cliquez ici")' },
      visitor.token,
    );
    expect(review.status).toBe(201);

    const csv = await harness.request('/api/admin/export/reviews.csv', {}, admin.token);

    expect(csv.status).toBe(200);
    expect(String(csv.body)).toContain('Cliquez ici');
    expect(String(csv.body)).not.toMatch(/(^|[,\n])"?=HYPERLINK/);
  });
});
