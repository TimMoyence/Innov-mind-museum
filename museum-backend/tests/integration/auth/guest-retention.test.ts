import { eraseExpiredGuests } from '@modules/auth/jobs/guest-retention.job';
import { UserConsent } from '@modules/auth/domain/consent/userConsent.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { noopMediaPurger, type ChatMediaPurger } from '@modules/chat/jobs/chat-media-purger';
import { loadPrivacyCanonical } from '@shared/legal';
import { as, GuestBench, setClock, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { createJpegWithExif } from 'tests/helpers/chat/image-fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import request from 'supertest';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const OPENED = '2026-06-01T10:00:00.000Z';
const dayAfter = (days: number): Date => new Date(Date.parse(OPENED) + days * 24 * 60 * 60 * 1000);

describeIntegration('ESS-5 · un essai s’efface après 30 jours [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const purge = (days: number, mediaPurger: ChatMediaPurger = bench.mediaPurger) =>
    eraseExpiredGuests(
      bench.harness.dataSource,
      { mediaPurger, cache: bench.cache },
      dayAfter(days),
    );

  const visitWithPhoto = async (openedAt: string | number = OPENED): Promise<GuestSession> => {
    setClock(openedAt);
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    const sent = await bench.photo(guest, conversation, 'p', await createJpegWithExif());
    expect(sent.status).toBe(201);
    expect(bench.photos.size).toBe(1);
    return guest;
  };

  it('ESS-5 · 29 jours → gardé ; 31 jours → effacé, conversations, photo, accords et cache compris', async () => {
    await visitWithPhoto();
    const answer = await bench.harness.dataSource
      .getRepository(ChatMessage)
      .findOneByOrFail({ role: 'assistant' });
    await bench.harness.dataSource
      .getRepository(ChatMessage)
      .update(answer.id, { cacheKey: 'llm:v5:generic:none:1:abc' });
    await bench.cache.set('llm:v5:generic:none:1:abc', 'réponse');

    await purge(29);
    expect(await bench.count('User')).toBe(1);
    expect(bench.photos.size).toBe(1);

    expect(await purge(31)).toEqual({ rowsAffected: 1 });

    for (const table of ['User', 'ChatSession', 'ChatMessage', 'UserConsent', 'AuthRefreshToken']) {
      expect([table, await bench.count(table)]).toEqual([table, 0]);
    }
    expect(bench.photos.size).toBe(0);
    expect(bench.cache.has('llm:v5:generic:none:1:abc')).toBe(false);
  });

  it('ESS-5 · une photo donnée par son adresse web ne retient pas l’essai', async () => {
    setClock(OPENED);
    const guest = await bench.open();
    const conversation = await bench.converse(guest);
    const messages = bench.harness.dataSource.getRepository(ChatMessage);
    await messages.save(
      messages.create({
        session: { id: conversation },
        role: 'user',
        imageRef: 'https://musee.example/tableau.jpg',
      }),
    );

    expect(await purge(31)).toEqual({ rowsAffected: 1 });
    expect(await bench.count('ChatMessage')).toBe(0);
  });

  it('ESS-5 · un message au 29e jour ne prolonge rien', async () => {
    setClock(OPENED);
    const guest = await bench.open();
    setClock(dayAfter(29).getTime());
    const renewed = await request(bench.app)
      .post('/api/auth/refresh')
      .send({ refreshToken: guest.refreshToken });
    const session = renewed.body as GuestSession;
    expect((await bench.ask(session, await bench.converse(session), 'q')).status).toBe(201);

    await purge(30);

    expect(await bench.count('User')).toBe(0);
    expect(await bench.count('ChatMessage')).toBe(0);
  });

  it('ESS-5 · stockage en panne → essai gardé, effacé au passage suivant', async () => {
    await visitWithPhoto();
    const failing: ChatMediaPurger = {
      deleteRefs: async (refs) =>
        await Promise.resolve({
          deleted: [],
          failed: refs.map((ref) => ({ ref, reason: 'panne' })),
          skipped: [],
        }),
    };
    const throwing: ChatMediaPurger = {
      deleteRefs: () => Promise.reject(new Error('stockage injoignable')),
    };

    for (const broken of [failing, throwing, noopMediaPurger]) {
      expect(await purge(31, broken)).toEqual({ rowsAffected: 0 });
      expect(await bench.count('ChatMessage')).toBe(2);
      expect(await bench.count('User')).toBe(1);
    }

    expect(await purge(32)).toEqual({ rowsAffected: 1 });
    expect(bench.photos.size).toBe(0);
  });

  it('ESS-5 · un essai repris par un compte n’est jamais effacé, ni un vrai compte', async () => {
    const guest = await visitWithPhoto(Date.now());
    const account = await bench.account();
    await request(bench.app)
      .post('/api/auth/guest/claim')
      .set(as(account))
      .send({ refreshToken: guest.refreshToken })
      .expect(200);

    expect(await purge(400)).toEqual({ rowsAffected: 0 });

    expect(await bench.count('User')).toBe(1);
    expect(await bench.count('ChatMessage')).toBe(2);
    expect(bench.photos.size).toBe(1);
    const consents = await bench.harness.dataSource.getRepository(UserConsent).find();
    expect(consents.every(({ userId }) => userId === account.user.id)).toBe(true);
  });

  it.each([
    ['fr', 'Essai sans compte', '30 jours'],
    ['en', 'Trial without an account', '30 days'],
  ] as const)('ESS-5 · la politique de confidentialité l’annonce (%s)', (locale, start, delay) => {
    const { locales } = loadPrivacyCanonical();
    const { sections } = locale === 'fr' ? locales.fr : locales.en;
    const retention = sections.find(({ id }) => id === 'retention');
    expect(retention?.paragraphs.find((text) => text.startsWith(start))).toContain(delay);
  });
});
