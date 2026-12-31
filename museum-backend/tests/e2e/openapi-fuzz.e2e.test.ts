import { join } from 'node:path';

import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { runDocker } from 'tests/helpers/e2e/postgres-testcontainer';
import { registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import { closeOutsideNetwork, loginAsSuperAdmin } from 'tests/helpers/security/intrusion';

const SCHEMATHESIS =
  'schemathesis/schemathesis@sha256:99257264f68626e01d55a07478fc8a58f4f6a4a09d1899c1ddc5a98fb3239ba4';
const ENDS_THE_SESSION = String.raw`^/api/(auth/(account|logout|refresh|change-|guest)|admin/users/\{id\})`;
const OPENAPI_DIR = join(__dirname, '..', '..', 'openapi');
const CONFIG = join(__dirname, '..', 'helpers', 'security', 'schemathesis.toml');
const MINUTES = 60_000;

const describeFuzz = process.env.RUN_FUZZ === 'true' ? describe : describe.skip;

const explore = (baseUrl: string, token: string): Promise<string> =>
  runDocker(
    'run',
    '--rm',
    '--add-host=host.docker.internal:host-gateway',
    `--volume=${OPENAPI_DIR}:/openapi:ro`,
    `--volume=${CONFIG}:/schemathesis.toml:ro`,
    SCHEMATHESIS,
    '--config-file=/schemathesis.toml',
    'run',
    '/openapi/openapi.json',
    `--url=${baseUrl.replace('127.0.0.1', 'host.docker.internal')}`,
    `--header=Authorization: Bearer ${token}`,
    `--exclude-path-regex=${ENDS_THE_SESSION}`,
    '--checks=not_a_server_error',
    '--phases=examples,coverage,fuzzing',
    '--workers=4',
    '--request-retries=3',
    '--suppress-health-check=too_slow',
    '--continue-on-failure',
    '--no-color',
  );

describeFuzz('Exploration au hasard de toutes les routes documentées', () => {
  let harness: E2EHarness;

  closeOutsideNetwork();

  beforeAll(async () => {
    harness = await createE2EHarness({
      env: {
        EXPORT_PSEUDONYM_SALT: 'sel-de-test-pour-les-exports-de-tableur',
        RATE_LIMIT_IP: '1000000',
        RATE_LIMIT_USER: '1000000',
        RATE_LIMIT_SESSION: '1000000',
      },
    });
  });

  afterAll(async () => {
    await harness?.stop();
  });

  it.each([
    ['visiteur', async () => (await registerAndLogin(harness)).token],
    ['administrateur', async () => (await loginAsSuperAdmin(harness)).token],
  ])(
    'aucune requête d’un %s ne fait tomber une route',
    async (_role, openAccount) => {
      const token = await openAccount();

      expect(await explore(harness.baseUrl, token)).toMatch(/Tested: \d{2}/);
      expect((await harness.request('/api/auth/me', {}, token)).status).toBe(200);
    },
    14 * MINUTES,
  );
});
