import { randomUUID } from 'node:crypto';
import dns from 'node:dns';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';

import { loginUser, makePassword, registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import { startSocialJwtSpoof, type SocialJwtSpoof } from 'tests/helpers/auth/social-jwt-spoof';
import {
  createE2EHarness,
  type E2EHarness,
  type E2EHarnessOptions,
  type E2EResponse,
} from 'tests/helpers/e2e/e2e-app-harness';

export const closeOutsideNetwork = (): void => {
  const resolve = dns.lookup as (...args: unknown[]) => void;
  let lookup: jest.SpyInstance;

  beforeAll(() => {
    lookup = jest.spyOn(dns, 'lookup').mockImplementation(((host: string, ...rest: unknown[]) => {
      if (host === 'localhost') {
        resolve(host, ...rest);
        return;
      }
      const done = rest.at(-1) as (error: Error) => void;
      setImmediate(done, Object.assign(new Error(`réseau fermé : ${host}`), { code: 'ENOTFOUND' }));
    }) as typeof dns.lookup);
  });

  afterAll(() => {
    lookup.mockRestore();
  });
};

export const describeIntrusion = (name: string, suite: () => void): void => {
  const played = process.env.RUN_INTEGRATION === 'true' || process.env.RUN_E2E === 'true';
  (played ? describe : describe.skip)(name, () => {
    closeOutsideNetwork();
    suite();
  });
};

export const loginAsSuperAdmin = async (
  harness: E2EHarness,
): Promise<{ token: string; email: string }> => {
  const { userId, email, password } = await registerAndLogin(harness);
  await harness.dataSource.query(`UPDATE users SET role = 'super_admin' WHERE id = $1`, [userId]);
  const { accessToken } = await loginUser(harness.request, email, password);
  return { token: accessToken, email };
};

export const PASSWORD = makePassword();

export const uniqueEmail = (label = 'cible'): string =>
  `${label}-${randomUUID().slice(0, 12)}@musaium.test`;

export interface RawResponse {
  status: number;
  headers: IncomingHttpHeaders;
  cookies: string[];
  body: string;
}

export const rawRequest = (
  harness: E2EHarness,
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    const { hostname, port } = new URL(harness.baseUrl);
    const req = httpRequest(
      { hostname, port, path, method: init.method ?? 'GET', headers: init.headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            cookies: res.headers['set-cookie'] ?? [],
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.end(init.body);
  });

export const sessionCookies = (response: RawResponse): string[] =>
  response.cookies.filter((cookie) => /^(access_token|refresh_token)=[^;]/.test(cookie));

export const errorCode = (response: E2EResponse): string | undefined =>
  (response.body as { error?: { code?: string } } | null)?.error?.code;

export const postJson = (
  harness: E2EHarness,
  path: string,
  body: unknown,
  token?: string,
): Promise<E2EResponse> =>
  harness.request(path, { method: 'POST', body: JSON.stringify(body) }, token);

export const login = (harness: E2EHarness, email: string, password: string): Promise<E2EResponse> =>
  postJson(harness, '/api/auth/login', { email, password });

export const registerOnly = (
  harness: E2EHarness,
  email: string,
  password = PASSWORD,
  extra: Record<string, unknown> = {},
): Promise<E2EResponse> =>
  postJson(harness, '/api/auth/register', {
    email,
    password,
    firstname: 'Ada',
    lastname: 'Visiteuse',
    dateOfBirth: '1990-06-13',
    ...extra,
  });

export interface SocialClaims {
  sub: string;
  email: string;
  emailVerified?: boolean;
  nonce?: string;
}

export interface SocialHarness {
  harness: E2EHarness;
  idToken: (provider: 'google' | 'apple', claims: SocialClaims) => string;
  socialLogin: (provider: 'google' | 'apple', claims: SocialClaims) => Promise<E2EResponse>;
  stop: () => Promise<void>;
}

export const createSocialHarness = async (options?: E2EHarnessOptions): Promise<SocialHarness> => {
  const spoof: SocialJwtSpoof = await startSocialJwtSpoof();
  process.env.APPLE_OIDC_JWKS_URL = spoof.jwksUrl;
  process.env.GOOGLE_OIDC_JWKS_URL = spoof.jwksUrl;
  const harness = await createE2EHarness(options);

  const idToken: SocialHarness['idToken'] = (provider, claims) => {
    const now = Math.floor(Date.now() / 1000);
    const google = provider === 'google';
    return spoof.signToken({
      iss: google ? 'https://accounts.google.com' : 'https://appleid.apple.com',
      aud: google ? process.env.GOOGLE_OAUTH_CLIENT_ID : process.env.APPLE_CLIENT_ID,
      sub: claims.sub,
      email: claims.email,
      email_verified: claims.emailVerified ?? true,
      nonce: claims.nonce,
      iat: now - 5,
      exp: now + 600,
    });
  };

  return {
    harness,
    idToken,
    socialLogin: (provider, claims) =>
      postJson(harness, '/api/auth/social-login', {
        provider,
        idToken: idToken(provider, claims),
      }),
    stop: async () => {
      await harness.stop();
      await spoof.stop();
    },
  };
};
