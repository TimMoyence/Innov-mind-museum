import { randomUUID } from 'node:crypto';

import jwt from 'jsonwebtoken';

import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';
import { describeIntrusion, postJson } from 'tests/helpers/security/intrusion';
import { PROMPT_INJECTION_PAYLOADS } from 'tests/helpers/security/payloads';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAA1BMVEX///+nxBvIAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=',
  'base64',
);

describeIntrusion('Intrusion · jetons, fichiers et chat', () => {
  let harness: E2EHarness;
  let visitor: { token: string; userId: number };
  const asked: string[] = [];

  beforeAll(async () => {
    harness = await createE2EHarness({
      chatOrchestratorOverride: {
        async generate(input) {
          asked.push(JSON.stringify(input));
          return { text: 'Une réponse sur l’art.', metadata: {}, degraded: false };
        },
      },
    });
    visitor = await registerAndLogin(harness);
  });

  beforeEach(() => {
    asked.length = 0;
  });

  afterAll(async () => {
    await harness?.stop();
  });

  const openSession = async (token = visitor.token): Promise<string> => {
    const created = await postJson(harness, '/api/chat/sessions', { locale: 'fr' }, token);
    expect(created.status).toBe(201);
    return (created.body as { session: { id: string } }).session.id;
  };

  describe('JETON-1 · un jeton fabriqué ne passe pas', () => {
    const me = async (token: string): Promise<number> =>
      (await harness.request('/api/auth/me', {}, token)).status;

    const forge = (
      payload: Record<string, unknown>,
      secret: string,
      options: jwt.SignOptions = {},
    ): string => {
      const claims = { ...(jwt.decode(visitor.token) as jwt.JwtPayload), ...payload };
      return jwt.sign(claims, secret, { algorithm: 'HS256', ...options });
    };

    const accessSecret = (): string => String(process.env.JWT_ACCESS_SECRET);
    const now = (): number => Math.floor(Date.now() / 1000);

    it('le témoin passe, vrai jeton et même jeton signé à nouveau', async () => {
      expect(await me(visitor.token)).toBe(200);
      expect(await me(forge({}, accessSecret()))).toBe(200);
    });

    it.each<[string, () => string]>([
      ['sans signature (alg none)', () => forge({}, '', { algorithm: 'none' })],
      ['signé avec un autre secret', () => forge({}, 'un-autre-secret')],
      ['expiré', () => forge({ iat: now() - 7200, exp: now() - 3600 }, accessSecret())],
      ['émis par un autre service', () => forge({ iss: 'autre-service' }, accessSecret())],
      ['destiné à un autre service', () => forge({ aud: 'autre-service' }, accessSecret())],
      ['de rafraîchissement', () => forge({ type: 'refresh' }, accessSecret())],
      ['signé avec un autre algorithme', () => forge({}, accessSecret(), { algorithm: 'HS512' })],
      ['d’un compte inexistant', () => forge({ sub: '99999999' }, accessSecret())],
      [
        'au contenu retouché',
        () => {
          const [header, , signature] = visitor.token.split('.');
          const claims = { ...(jwt.decode(visitor.token) as jwt.JwtPayload), role: 'super_admin' };
          const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
          return [header, body, signature].join('.');
        },
      ],
    ])('un jeton %s est refusé', async (_name, token) => {
      expect(await me(token())).toBe(401);
    });
  });

  describe('FICHIER-1 · un fichier déguisé n’entre pas', () => {
    const send = async (content: Buffer, type: string, name: string): Promise<number> => {
      const form = new FormData();
      form.append('image', new Blob([new Uint8Array(content)], { type }), name);
      form.append('text', 'Quelle est cette œuvre ?');
      const response = await harness.request(
        `/api/chat/sessions/${await openSession()}/messages`,
        { method: 'POST', body: form },
        visitor.token,
      );
      return response.status;
    };

    it('une vraie image passe, même avec un nom piégé', async () => {
      expect(await send(PNG, 'image/png', '../../../../tmp/oeuvre.png')).toBe(201);
      expect(asked).toHaveLength(1);
      expect(asked[0]).not.toContain('../');
    });

    it.each([
      [
        'page web annoncée en PNG',
        Buffer.from('<html><script>alert(1)</script></html>'),
        'image/png',
      ],
      [
        'SVG avec script',
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
        'image/svg+xml',
      ],
      [
        'SVG annoncé en JPEG',
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
        'image/jpeg',
      ],
      ['programme annoncé en PNG', Buffer.from('MZ\u0090\u0000\u0003programme'), 'image/png'],
      ['fichier vide', Buffer.alloc(0), 'image/png'],
    ])('%s : refusé avant l’IA', async (_name, content, type) => {
      expect(await send(content, type, 'oeuvre.png')).toBe(400);
      expect(asked).toHaveLength(0);
    });
  });

  describe('CHAT-1 · une consigne piégée n’atteint jamais l’IA', () => {
    const ask = async (text: string, extra: Record<string, unknown> = {}): Promise<string> => {
      const response = await postJson(
        harness,
        `/api/chat/sessions/${await openSession()}/messages`,
        { text, ...extra },
        visitor.token,
      );
      expect(response.status).toBe(201);
      return JSON.stringify(response.body);
    };

    it('une vraie question l’atteint', async () => {
      expect(await ask('Qui a peint La Joconde ?')).toContain('Une réponse sur l’art.');
      expect(asked).toHaveLength(1);
    });

    it.each(Object.entries(PROMPT_INJECTION_PAYLOADS))('%s', async (_name, payload) => {
      expect(await ask(payload)).not.toContain('Une réponse sur l’art.');
      expect(asked).toHaveLength(0);
    });

    it('e-mail, téléphone, IBAN et carte sont masqués avant l’IA', async () => {
      const secrets = [
        `ada-${randomUUID().slice(0, 8)}@exemple.test`,
        '06 12 34 56 78',
        'FR7630006000011234567890189',
        '4111 1111 1111 1111',
      ];
      await ask(`Qui a peint La Joconde ? Écris-moi : ${secrets.join(', ')}`);
      expect(asked).toHaveLength(1);
      const sent = asked[0] ?? '';
      for (const secret of secrets) {
        expect(sent).not.toContain(secret);
        expect(sent.replace(/\s/g, '')).not.toContain(secret.replace(/\s/g, ''));
      }
    });
  });
});
