import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { registerUser } from 'tests/helpers/e2e/e2e-auth.helpers';
import {
  describeIntrusion,
  PASSWORD,
  rawRequest,
  sessionCookies,
} from 'tests/helpers/security/intrusion';

describeIntrusion('Intrusion · formulaire envoyé par un autre site', () => {
  let harness: E2EHarness;
  let email: string;

  beforeAll(async () => {
    harness = await createE2EHarness();
    ({ email } = await registerUser(harness, { password: PASSWORD }));
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const send = (contentType: string, body: string) =>
    rawRequest(harness, '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': contentType, origin: 'https://evil.example' },
      body,
    });

  it('FORMULAIRE-1 · les trois formats d’un formulaire HTML sont refusés', async () => {
    const forms: [string, string][] = [
      [
        'application/x-www-form-urlencoded',
        new URLSearchParams({ email, password: PASSWORD }).toString(),
      ],
      ['text/plain', JSON.stringify({ email, password: PASSWORD })],
      [
        'multipart/form-data; boundary=b',
        `--b\r\nContent-Disposition: form-data; name="email"\r\n\r\n${email}\r\n--b\r\nContent-Disposition: form-data; name="password"\r\n\r\n${PASSWORD}\r\n--b--\r\n`,
      ],
    ];
    for (const [contentType, body] of forms) {
      const response = await send(contentType, body);
      expect([contentType, response.status]).toEqual([contentType, 400]);
      expect(sessionCookies(response)).toHaveLength(0);
    }
  });

  it('FORMULAIRE-1 · la connexion en JSON marche', async () => {
    const response = await send('application/json', JSON.stringify({ email, password: PASSWORD }));
    expect(response.status).toBe(200);
    expect(sessionCookies(response)).toHaveLength(2);
  });
});
