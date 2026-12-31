import { randomUUID } from 'node:crypto';

import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { describeIntrusion, rawRequest, uniqueEmail } from 'tests/helpers/security/intrusion';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describeIntrusion('Intrusion · effacer ses traces', () => {
  let harness: E2EHarness;

  beforeAll(async () => {
    harness = await createE2EHarness();
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const failedLogin = async (requestId?: string) => {
    const response = await rawRequest(harness, '/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(requestId === undefined ? {} : { 'x-request-id': requestId }),
      },
      body: JSON.stringify({ email: uniqueEmail(), password: 'Mauvais-Secret-1!' }),
    });
    expect(response.status).toBe(401);
    return String(response.headers['x-request-id']);
  };

  const auditRows = async (requestId: string): Promise<unknown[]> =>
    harness.dataSource.query(`SELECT id FROM audit_logs WHERE request_id::text = $1`, [requestId]);

  it.each(['x', '   ', `${randomUUID()}0`, "' OR 1=1 --"])(
    'TRACE-1 · l’en-tête %p ne supprime pas la trace',
    async (forged) => {
      const requestId = await failedLogin(forged);
      expect(requestId).toMatch(UUID);
      expect(requestId).not.toBe(forged);
      expect(await auditRows(requestId)).toHaveLength(1);
    },
  );

  it('TRACE-1 · un UUID envoyé est repris, une absence en génère un', async () => {
    const sent = randomUUID();
    expect(await failedLogin(sent)).toBe(sent);
    expect(await auditRows(sent)).toHaveLength(1);

    const generated = await failedLogin();
    expect(generated).toMatch(UUID);
    expect(await auditRows(generated)).toHaveLength(1);
  });
});
