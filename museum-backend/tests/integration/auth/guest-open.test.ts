import request from 'supertest';

import { User } from '@modules/auth/domain/user/user.entity';
import { NoopBetaSignupNotifier } from '@modules/leads/adapters/secondary/notifier/brevo-beta-signup.notifier';
import { as, GuestBench, setClock, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const OPENED = '2026-06-01T10:00:00.000Z';
const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

describeIntegration('ESS-1 · un essai sans compte [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const refresh = ({ refreshToken }: GuestSession) =>
    request(bench.app).post('/api/auth/refresh').send({ refreshToken });

  const me = (session: GuestSession) => request(bench.app).get('/api/auth/me').set(as(session));

  it('ESS-1 · case cochée → une session de 30 jours, sans e-mail ni mot de passe', async () => {
    const guest = await bench.open();

    expect(guest.refreshExpiresIn).toBe(THIRTY_DAYS_S);
    expect((await me(guest)).status).toBe(200);
    const stored = await bench.harness.dataSource
      .getRepository(User)
      .findOneByOrFail({ id: guest.user.id });
    expect(stored.password).toBeNull();
  });

  it.each([[{}], [{ ageConfirmed: false }], [{ ageConfirmed: null }], [{ ageConfirmed: 'true' }]])(
    'ESS-1 · %j → 400, aucun visiteur créé',
    async (body) => {
      expect((await bench.tryOpen(body)).status).toBe(400);
      expect(await bench.count('User')).toBe(0);
    },
  );

  it('ESS-1 · 20 jours plus tard, le même jeton est reconnu, deux fois de suite', async () => {
    setClock(OPENED);
    const guest = await bench.open();

    setClock('2026-06-21T10:00:00.000Z');
    const first = await refresh(guest);
    const again = await refresh(guest);

    expect([first.status, again.status]).toEqual([200, 200]);
    const renewed = again.body as GuestSession;
    expect(renewed.refreshToken).toBe(guest.refreshToken);
    expect(renewed.refreshExpiresIn).toBe(THIRTY_DAYS_S / 3);
    expect((await me(renewed)).status).toBe(200);
  });

  it('ESS-1 · 30 jours pile après l’ouverture, la session est refusée sans prolongation', async () => {
    setClock(OPENED);
    const guest = await bench.open();

    setClock('2026-07-01T09:59:58.000Z');
    const last = await refresh(guest);
    expect(last.status).toBe(200);

    setClock('2026-07-01T10:00:00.000Z');
    expect((await refresh(guest)).status).toBe(401);
    expect((await me(last.body as GuestSession)).status).toBe(401);
  });

  it('ESS-1 · conversations, accords, profil, réglages et export sont ouverts', async () => {
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    const answer = await bench.ask(guest, conversation, 'q1');
    expect(answer.status).toBe(201);
    const message = (answer.body as { message: { id: string } }).message.id;
    const app = request(bench.app);

    const statuses = [
      await app.get(`/api/chat/sessions/${conversation}`).set(as(guest)),
      await app
        .post(`/api/chat/messages/${message}/feedback`)
        .set(as(guest))
        .send({ value: 'positive' }),
      await app.get('/api/auth/consent').set(as(guest)),
      await app.patch('/api/auth/me/preferences').set(as(guest)).send({ guideLevel: 'expert' }),
      await app.get('/api/users/me/export').set(as(guest)),
    ].map(({ status }) => status);

    expect(statuses.every((status) => status >= 200 && status < 300)).toBe(true);
    const reported = await app
      .post(`/api/chat/messages/${message}/report`)
      .set(as(guest))
      .send({ reason: 'other' });
    expect(reported.status).toBe(201);
  });

  it.each([
    ['put', '/api/auth/change-email', { newEmail: 'a@b.fr', currentPassword: 'x' }],
    ['put', '/api/auth/change-password', { currentPassword: 'x', newPassword: 'Musee-2026-ok' }],
    ['post', '/api/reviews', { rating: 5, comment: 'Une très belle visite', userName: 'Ana' }],
    ['post', '/api/support/tickets', { subject: 'Aide', description: 'Je suis bloqué ici' }],
    ['get', '/api/support/tickets', undefined],
    ['get', '/api/museums/detect-museum?lat=48.86&lng=2.33', undefined],
    ['post', '/api/auth/guest/claim', { refreshToken: 'x' }],
    ['get', '/api/admin/stats', undefined],
  ] as const)('ESS-1 · %s %s exige un compte', async (method, path, body) => {
    const guest = await bench.open();

    const refused = await bench.send(method, path).set(as(guest)).send(body);

    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ error: { code: 'ACCOUNT_REQUIRED' } });
  });

  it('ESS-1 · l’adresse synthétique ne sort jamais du serveur', async () => {
    const guest = await bench.open();
    const { email } = await bench.harness.dataSource
      .getRepository(User)
      .findOneByOrFail({ id: guest.user.id });
    const removeContact = jest.spyOn(NoopBetaSignupNotifier.prototype, 'removeContact');
    expect(email).toContain('@');

    const answers = [
      guest,
      (await refresh(guest)).body,
      (await me(guest)).body,
      (await request(bench.app).get('/api/users/me/export').set(as(guest))).body,
    ];

    for (const answer of answers) {
      expect(answer).toHaveProperty('user');
      expect(JSON.stringify(answer)).not.toContain(email);
    }
    await request(bench.app).post('/api/auth/forgot-password').send({ email }).expect(200);
    const untouched = await bench.harness.dataSource
      .getRepository(User)
      .findOneByOrFail({ id: guest.user.id });
    expect(untouched.reset_token).toBeNull();

    await request(bench.app).delete('/api/auth/account').set(as(guest)).expect(200);
    expect(await bench.count('User')).toBe(0);
    expect(removeContact).not.toHaveBeenCalled();
  });
});
