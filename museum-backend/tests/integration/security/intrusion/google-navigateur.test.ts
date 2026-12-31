import { randomUUID } from 'node:crypto';

import {
  createSocialHarness,
  describeIntrusion,
  rawRequest,
  sessionCookies,
  uniqueEmail,
  type RawResponse,
  type SocialHarness,
} from 'tests/helpers/security/intrusion';

const HOST = 'musaium.test';
const CLIENT_ID = 'phase5-test-audience.apps.googleusercontent.com';

interface Departure {
  state: string;
  nonce: string;
  cookie: string;
}

describeIntrusion('Intrusion · retour de Google dans un autre navigateur', () => {
  let social: SocialHarness;
  let exchange: jest.SpyInstance;
  let issued: string;
  const realFetch = global.fetch;

  beforeAll(async () => {
    social = await createSocialHarness({
      env: {
        GOOGLE_OAUTH_WEB_CLIENT_ID: CLIENT_ID,
        GOOGLE_OAUTH_WEB_CLIENT_SECRET: 'secret-de-test',
        GOOGLE_OAUTH_REDIRECT_URI: `https://${HOST}/api/auth/google/callback`,
      },
    });
  });

  afterAll(async () => {
    await social?.stop();
  });

  beforeEach(async () => {
    const { clearRateLimitBuckets } = await import('@shared/middleware/rate-limit.middleware');
    clearRateLimitBuckets();
    exchange = jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      return url.startsWith('https://oauth2.googleapis.com/')
        ? Promise.resolve(Response.json({ id_token: issued }))
        : realFetch(input, init);
    });
  });

  afterEach(() => {
    exchange.mockRestore();
  });

  const exchanges = (): number =>
    exchange.mock.calls.filter(([url]) => String(url).startsWith('https://oauth2.googleapis.com/'))
      .length;

  const depart = async (platform = 'web'): Promise<Departure> => {
    const response = await rawRequest(
      social.harness,
      `/api/auth/google/initiate?platform=${platform}`,
      { headers: { host: HOST } },
    );
    expect(response.status).toBe(302);
    const target = new URL(String(response.headers.location));
    expect(target.host).toBe('accounts.google.com');
    const nonce = String(target.searchParams.get('nonce'));
    issued = social.idToken('google', { sub: randomUUID(), email: uniqueEmail(), nonce });
    return {
      state: String(target.searchParams.get('state')),
      nonce,
      cookie: response.cookies.map((cookie) => cookie.split(';')[0]).join('; '),
    };
  };

  const comeBack = (departure: Departure, cookie?: string): Promise<RawResponse> =>
    rawRequest(
      social.harness,
      `/api/auth/google/callback?code=abc&state=${encodeURIComponent(departure.state)}`,
      { headers: { host: HOST, ...(cookie ? { cookie } : {}) } },
    );

  it('GOOGLE-NAVIGATEUR-1 · le même navigateur ouvre sa session', async () => {
    const departure = await depart();
    const response = await comeBack(departure, departure.cookie);
    expect(response.status).toBe(302);
    expect(String(response.headers.location)).not.toContain('oauth_error');
    expect(sessionCookies(response)).toHaveLength(2);
  });

  it('GOOGLE-NAVIGATEUR-1 · le lien de l’attaquant n’ouvre rien chez la victime', async () => {
    const attacker = await depart();

    const stranger = await comeBack(attacker);
    expect(String(stranger.headers.location)).toContain('/login?oauth_error=');
    expect(sessionCookies(stranger)).toHaveLength(0);

    const victim = await depart();
    const crossed = await comeBack(attacker, victim.cookie);
    expect(String(crossed.headers.location)).toContain('/login?oauth_error=');
    expect(sessionCookies(crossed)).toHaveLength(0);
    expect(exchanges()).toBe(0);
  });

  it.each([
    ['error=access_denied', 'cancelled'],
    ['code=abc', 'invalid_response'],
    ['state=abc', 'invalid_response'],
    ['code=abc&code=def&state=abc', 'invalid_response'],
    ['code=abc&state=faux', 'session_expired'],
  ])('GOOGLE-NAVIGATEUR-2 · un retour « %s » mène à l’erreur %s', async (query, reason) => {
    const response = await rawRequest(social.harness, `/api/auth/google/callback?${query}`, {
      headers: { host: HOST },
    });
    expect(response.status).toBe(302);
    expect(String(response.headers.location)).toContain(`/login?oauth_error=${reason}`);
    expect(sessionCookies(response)).toHaveLength(0);
    expect(exchanges()).toBe(0);
  });

  it('GOOGLE-NAVIGATEUR-1 · le témoin est protégé et limité à ce parcours', async () => {
    const response = await rawRequest(social.harness, '/api/auth/google/initiate', {
      headers: { host: HOST },
    });
    expect(response.cookies).toHaveLength(1);
    expect(response.cookies[0]).toMatch(/HttpOnly/);
    expect(response.cookies[0]).toMatch(/SameSite=Lax/);
    expect(response.cookies[0]).toMatch(/Path=\/api\/auth\/google/);
    expect(response.cookies[0]).toMatch(/Max-Age=300/);
  });

  it('GOOGLE-NAVIGATEUR-1 · l’app reçoit un code avec son témoin, une erreur sans lui', async () => {
    const departure = await depart('mobile');
    const refused = await comeBack(departure);
    expect(refused.headers.location).toBe('musaium://auth/google/error?reason=session_expired');

    const accepted = await comeBack(departure, departure.cookie);
    expect(String(accepted.headers.location)).toMatch(/^musaium:\/\/auth\/google\/callback\?code=/);
  });

  it('GOOGLE-NAVIGATEUR-1 · un départ depuis l’autre domaine repart du bon', async () => {
    const response = await rawRequest(
      social.harness,
      '/api/auth/google/initiate?returnTo=%2Ffr%2Fadmin',
      { headers: { host: 'musaium.autre' } },
    );
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      `https://${HOST}/api/auth/google/initiate?returnTo=%2Ffr%2Fadmin`,
    );
    expect(response.cookies).toHaveLength(0);
  });
});
