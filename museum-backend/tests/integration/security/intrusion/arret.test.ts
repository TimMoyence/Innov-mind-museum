import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { loginUser, registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import {
  describeIntrusion,
  errorCode,
  postJson,
  rawRequest,
} from 'tests/helpers/security/intrusion';

describeIntrusion('Intrusion · entrées mal écrites', () => {
  let harness: E2EHarness;

  beforeAll(async () => {
    harness = await createE2EHarness();
  });

  afterAll(async () => {
    await harness?.stop();
  });

  it('ARRET-1 · une adresse mal encodée ne tue pas le serveur', async () => {
    const attack = await rawRequest(harness, '/api/health?%=1');
    expect(attack.status).toBe(200);

    const next = await rawRequest(harness, '/api/health');
    expect(next.status).toBe(200);
  });

  it('ARRET-1 · un chemin mal encodé et un octet nul sont refusés, jamais une erreur 500', async () => {
    const path = await harness.request('/api/museums/%E0%A4%A');
    expect(path.status).toBe(400);
    expect(errorCode(path)).toBe('BAD_REQUEST');

    const { token } = await registerAndLogin(harness);
    const nul = await harness.request('/api/museums/search?q=%00', {}, token);
    expect([200, 400]).toContain(nul.status);
  });

  it('ARRET-1 · une donnée au mauvais format est refusée en 400', async () => {
    const visitor = await registerAndLogin(harness);

    const ticket = await harness.request('/api/support/tickets/abc', {}, visitor.token);
    expect(ticket.status).toBe(400);

    const session = await postJson(
      harness,
      '/api/chat/sessions',
      { locale: 'fr', museumMode: true, museumName: 'M'.repeat(300) },
      visitor.token,
    );
    expect(session.status).toBe(400);

    const admin = await registerAndLogin(harness);
    await harness.dataSource.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [admin.userId]);
    const { accessToken } = await loginUser(harness.request, admin.email, admin.password);

    const logs = await harness.request('/api/admin/audit-logs?dateFrom=abc', {}, accessToken);
    expect(logs.status).toBe(400);

    const valid = await harness.request(
      '/api/admin/audit-logs?dateFrom=2026-01-01',
      {},
      accessToken,
    );
    expect(valid.status).toBe(200);
  });
});
