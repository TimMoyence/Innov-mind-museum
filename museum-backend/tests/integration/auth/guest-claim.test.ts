import request from 'supertest';

import { eraseExpiredGuests } from '@modules/auth/jobs/guest-retention.job';
import { UserMemory } from '@modules/chat/domain/memory/userMemory.entity';
import { MessageFeedback } from '@modules/chat/domain/message/messageFeedback.entity';
import { MessageReport } from '@modules/chat/domain/message/messageReport.entity';
import { UserConsent } from '@modules/auth/domain/consent/userConsent.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { createJpegWithExif } from 'tests/helpers/chat/image-fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const DAY_MS = 24 * 60 * 60 * 1000;
const PROFILE = 'third_party_ai_profile_openai';

describeIntegration('ESS-4 · la visite d’essai rejoint le compte [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const claim = (account: GuestSession, refreshToken: string) =>
    request(bench.app).post('/api/auth/guest/claim').set(as(account)).send({ refreshToken });

  const claimed = async (account: GuestSession, guest: GuestSession): Promise<unknown> => {
    const answer = await claim(account, guest.refreshToken);
    expect(answer.status).toBe(200);
    return answer.body;
  };

  const repo = <T extends object>(entity: new () => T) =>
    bench.harness.dataSource.getRepository(entity);

  const photoOf = async (conversation: string): Promise<string> => {
    const message = await repo(ChatMessage).findOneByOrFail({
      session: { id: conversation },
      role: 'user',
    });
    return message.imageRef ?? '';
  };

  it('ESS-4 · compte neuf : 2 conversations dans le carnet, photo lisible, avis suivis, 3 jours entiers', async () => {
    const guest = await bench.open();
    const conversations = [await bench.converse(guest), await bench.converse(guest)];
    const answer = await bench.photo(guest, conversations[0], 'p', await createJpegWithExif());
    const message = (answer.body as { message: { id: string } }).message.id;
    for (const [route, body] of [
      ['feedback', { value: 'positive' }],
      ['report', { reason: 'other' }],
    ] as const) {
      await request(bench.app)
        .post(`/api/chat/messages/${message}/${route}`)
        .set(as(guest))
        .send(body);
    }
    const account = await bench.account();

    expect(await claimed(account, guest)).toEqual({ conversations: 2 });

    expect(new Set(await bench.notebook(account))).toEqual(new Set(conversations));
    expect(bench.photos).toContain(await photoOf(conversations[0]));
    const opened = await request(bench.app)
      .get(`/api/chat/sessions/${conversations[0]}`)
      .set(as(account));
    expect(opened.status).toBe(200);
    expect((await repo(MessageFeedback).findOneByOrFail({})).userId).toBe(account.user.id);
    expect((await repo(MessageReport).findOneByOrFail({})).userId).toBe(account.user.id);
    expect(await bench.count('User')).toBe(1);
    expect((await request(bench.app).get('/api/auth/me').set(as(guest))).status).toBe(401);
    const { sessionsMonthCount, visitDayStartedAt } = await bench.harness.dataSource
      .getRepository<{
        id: number;
        sessionsMonthCount: number;
        visitDayStartedAt: Date | null;
      }>('User')
      .findOneByOrFail({ id: account.user.id });
    expect([sessionsMonthCount, visitDayStartedAt]).toEqual([0, null]);
  });

  it('ESS-4 · un carnet de 5 déjà en cache en montre 7 aussitôt', async () => {
    const account = await bench.account({ tier: 'premium' });
    for (let turn = 0; turn < 5; turn += 1) await bench.converse(account);
    expect(await bench.notebook(account)).toHaveLength(5);
    const guest = await bench.open();
    await bench.converse(guest);
    await bench.converse(guest);

    await claimed(account, guest);

    expect(await bench.notebook(account)).toHaveLength(7);
  });

  it('ESS-4 · reprise rejouée, ou essai déjà effacé → succès, 0 conversation', async () => {
    const account = await bench.account();
    const guest = await bench.open();
    await bench.converse(guest);

    expect(await claimed(account, guest)).toEqual({ conversations: 1 });
    expect(await claimed(account, guest)).toEqual({ conversations: 0 });
    expect(await bench.notebook(account)).toHaveLength(1);

    const erased = await bench.open();
    await request(bench.app).delete('/api/auth/account').set(as(erased)).expect(200);
    expect(await claimed(account, erased)).toEqual({ conversations: 0 });
  });

  it('ESS-4 · le jeton d’un vrai compte, d’un essai déconnecté ou inventé → 400, rien ne bouge', async () => {
    const account = await bench.account();
    const victim = await bench.account();
    await bench.converse(victim);
    const guest = await bench.open();
    await bench.converse(guest);
    await request(bench.app)
      .post('/api/auth/logout')
      .send({ refreshToken: guest.refreshToken })
      .expect(200);

    for (const token of [victim.refreshToken, guest.refreshToken, 'invente']) {
      const refused = await claim(account, token);
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({ error: { code: 'INVALID_GUEST_SESSION' } });
    }
    expect(await bench.notebook(victim)).toHaveLength(1);
    expect(await bench.notebook(account)).toHaveLength(0);
    expect(await bench.count('User')).toBe(3);
  });

  it('ESS-4 · un essai ne reprend pas un autre essai', async () => {
    const [mine, other] = [await bench.open(), await bench.open()];
    await bench.converse(other);

    expect((await claim(mine, other.refreshToken)).status).toBe(403);
    expect(await bench.notebook(other)).toHaveLength(1);
  });

  it('ESS-4 · accords : le choix du compte l’emporte, sinon celui de l’essai est repris', async () => {
    const guest = await bench.open(['image', 'audio', 'profile']);
    const account = await bench.account();
    await bench.grant(account, PROFILE);
    await request(bench.app).delete(`/api/auth/consent/${PROFILE}`).set(as(account)).expect(200);

    await claimed(account, guest);

    const rows = await repo(UserConsent).findBy({ userId: account.user.id });
    const active = rows.filter(({ revokedAt }) => revokedAt === null).map(({ scope }) => scope);
    expect(new Set(active)).toEqual(
      new Set(['third_party_ai_audio_openai', 'third_party_ai_image_openai']),
    );
    expect(rows.filter(({ scope }) => scope === PROFILE)).toHaveLength(1);
  });

  it.each([
    ['sans mémoire', undefined, 'Vermeer'],
    ['avec la sienne', 'Monet', 'Monet'],
  ])('ESS-4 · mémoire du guide, compte %s', async (_cas, own, kept) => {
    const guest = await bench.open();
    const account = await bench.account();
    const memories = repo(UserMemory);
    await memories.save(memories.create({ userId: guest.user.id, favoriteArtists: ['Vermeer'] }));
    if (own) {
      await memories.save(memories.create({ userId: account.user.id, favoriteArtists: [own] }));
    }

    await claimed(account, guest);

    const [memory, ...others] = await memories.find();
    expect(others).toEqual([]);
    expect(memory).toMatchObject({ userId: account.user.id, favoriteArtists: [kept] });
  });

  it('ESS-4 · la purge du 30e jour pendant la reprise : tout ou rien', async () => {
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    await bench.photo(guest, conversation, 'p', await createJpegWithExif());
    const photo = await photoOf(conversation);
    expect(bench.photos).toContain(photo);
    const account = await bench.account();

    await Promise.all([
      claimed(account, guest),
      eraseExpiredGuests(
        bench.harness.dataSource,
        { mediaPurger: bench.mediaPurger, cache: bench.cache },
        new Date(Date.now() + 31 * DAY_MS),
      ),
    ]);

    const kept = (await bench.notebook(account)).length === 1;
    expect(bench.photos.has(photo)).toBe(kept);
    expect(await bench.count('ChatSession')).toBe(kept ? 1 : 0);
    expect(await bench.count('User')).toBe(1);
  });
});
