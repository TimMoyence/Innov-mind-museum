import { registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import {
  createSocialHarness,
  describeIntrusion,
  errorCode,
  loginAsSuperAdmin,
  postJson,
  rawRequest,
  uniqueEmail,
  type SocialHarness,
} from 'tests/helpers/security/intrusion';

describeIntrusion('Intrusion · requête illisible', () => {
  let social: SocialHarness;
  let visitor: { token: string; userId: number };

  beforeAll(async () => {
    social = await createSocialHarness();
    visitor = await registerAndLogin(social.harness);
  });

  afterAll(async () => {
    await social?.stop();
  });

  const send = async (
    path: string,
    contentType: string | undefined,
    body: string,
    token = visitor.token,
  ): Promise<number> => {
    const response = await rawRequest(social.harness, path, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-length': String(Buffer.byteLength(body)),
        ...(contentType === undefined ? {} : { 'content-type': contentType }),
      },
      body,
    });
    return response.status;
  };

  const openSession = async (museumId?: number): Promise<string> => {
    const created = await postJson(
      social.harness,
      '/api/chat/sessions',
      { locale: 'fr', museumId },
      visitor.token,
    );
    expect(created.status).toBe(201);
    return (created.body as { session: { id: string } }).session.id;
  };

  it.each([';', '/', 'application/', '; charset=utf-8'])(
    'ILLISIBLE-1 · le type de contenu « %s » est refusé, le bon passe',
    async (contentType) => {
      expect(await send('/api/chat/sessions', contentType, '{"locale":"fr"}')).toBe(400);
      expect(await send('/api/chat/sessions', 'application/json', '{"locale":"fr"}')).toBe(201);
    },
  );

  it.each([
    ['sans séparateur', 'multipart/form-data', 'texte'],
    [
      'à l’en-tête cassé',
      'multipart/form-data; boundary=x',
      '--x\r\nsans-deux-points\r\n\r\na\r\n--x--',
    ],
    [
      'coupé en route',
      'multipart/form-data; boundary=x',
      '--x\r\nContent-Disposition: form-data; name="text"\r\n\r\nQui',
    ],
  ])('ILLISIBLE-2 · un envoi de fichier %s est refusé', async (_name, contentType, body) => {
    const session = await openSession();
    expect(await send(`/api/chat/sessions/${session}/messages`, contentType, body)).toBe(400);
    expect(await send(`/api/chat/sessions/${session}/audio`, contentType, body)).toBe(400);
  });

  it('ILLISIBLE-2 · un envoi de fichier bien formé passe', async () => {
    const body =
      '--x\r\nContent-Disposition: form-data; name="text"\r\n\r\nQui a peint La Joconde ?\r\n--x--\r\n';
    expect(
      await send(
        `/api/chat/sessions/${await openSession()}/messages`,
        'multipart/form-data; boundary=x',
        body,
      ),
    ).toBe(201);
  });

  const addMuseum = async (slug: string): Promise<number> => {
    const [{ id }] = await social.harness.dataSource.query<{ id: number }[]>(
      `INSERT INTO museums (name, slug, version) VALUES ('Musée connu', $1, 1) RETURNING id`,
      [slug],
    );
    return id;
  };

  it('ILLISIBLE-3 · une requête sans contenu est refusée', async () => {
    const admin = await loginAsSuperAdmin(social.harness);
    const museum = `/api/museums/${await addMuseum('musee-a-modifier')}`;
    const update = async (body?: string): Promise<number> =>
      (await social.harness.request(museum, { method: 'PUT', body }, admin.token)).status;
    expect(await update()).toBe(400);
    expect(await update('{}')).toBe(400);
    expect(await update('{"name":"Louvre"}')).toBe(200);
    expect(await send('/api/auth/social-redeem', undefined, '')).toBe(400);
    expect(await send('/api/chat/art-keywords', undefined, '', admin.token)).toBe(400);
    expect(await send('/api/auth/login', undefined, '')).toBe(400);
  });

  const segment = (value: unknown): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

  it.each([
    ['illisible', 'pas-un-jeton'],
    ['sans clé', `${segment({ alg: 'RS256' })}.${segment({ sub: '1' })}.x`],
    [
      'à la clé inconnue',
      `${segment({ alg: 'RS256', kid: 'inconnue' })}.${segment({ sub: '1' })}.x`,
    ],
  ])('ILLISIBLE-4 · un jeton Google ou Apple %s est refusé', async (_name, idToken) => {
    for (const provider of ['google', 'apple']) {
      const refused = await postJson(social.harness, '/api/auth/social-login', {
        provider,
        idToken,
      });
      expect(refused.status).toBe(401);
      expect(errorCode(refused)).toBe('TOKEN_INVALID');
    }
    const accepted = await social.socialLogin('google', {
      sub: uniqueEmail('sub'),
      email: uniqueEmail('social'),
    });
    expect(accepted.status).toBe(200);
  });

  it('ILLISIBLE-5 · un avis part même si la conversation cite un musée inconnu', async () => {
    const known = await addMuseum('musee-connu');
    const review = async (museumId: number): Promise<unknown> => {
      const sessionId = await openSession(museumId);
      const sent = await postJson(
        social.harness,
        '/api/reviews',
        { rating: 9, comment: 'Très belle visite', sessionId },
        visitor.token,
      );
      expect(sent.status).toBe(201);
      const [row] = await social.harness.dataSource.query<{ museum_id: number | null }[]>(
        `SELECT museum_id FROM reviews WHERE session_id = $1`,
        [sessionId],
      );
      return row?.museum_id;
    };

    expect(await review(987_654)).toBeNull();
    expect(await review(known)).toBe(known);
  });
});
