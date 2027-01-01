import request from 'supertest';

import { visitors } from '@modules/admin/adapters/secondary/pg/audience.sql';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { ArtworkMatch } from '@modules/chat/domain/art-keyword/artworkMatch.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { runChatPurge } from '@modules/chat/jobs/chat-purge.job';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { APPLE, GOOGLE_RELAY, HOME, seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { makeMessage, makeSession, makeSessionUser } from 'tests/helpers/chat/message.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { DataSource } from 'typeorm';

jest.mock('@modules/admin/useCase/audience/knownTestAccounts', () => ({
  knownTestAccounts: {
    automated: 'deploiement@test.musaium.dev',
    storeTester: 'demonstration@test.musaium.dev',
  },
}));

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const MUSEUM = 42;
const OTHER_MUSEUM = 99;
const VISIT_MINUTES = 10;
const BUDGET_MS = 500;

interface Visit {
  questions?: number;
  refused?: number;
  artwork?: string;
  museumId?: number;
  museumName?: string;
  archivedAt?: Date;
}

interface Series {
  count: number;
}

describeIntegration('ADM-5 · les chiffres ne comptent que les visiteurs [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let owner: GuestSession;

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
  });

  beforeEach(async () => {
    await bench.reset();
    const networks = new KnownNetworkRepositoryPg(db);
    for (const known of [APPLE, GOOGLE_RELAY, HOME]) await networks.save(known);
    owner = await bench.account({ role: 'super_admin' });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const seedVisit = async (
    personId: number | null,
    { questions = 1, refused = 0, artwork, ...place }: Visit = {},
  ): Promise<void> => {
    const now = new Date();
    const session = await db.getRepository(ChatSession).save(
      makeSession({
        id: undefined,
        user: personId === null ? null : makeSessionUser(personId),
        createdAt: new Date(now.getTime() - VISIT_MINUTES * 60_000),
        updatedAt: now,
        ...place,
      }),
    );
    for (let index = 0; index < questions; index += 1) {
      for (const role of ['user', 'assistant'] as const) {
        const message = await db.getRepository(ChatMessage).save(
          makeMessage({
            id: undefined,
            session,
            sessionId: session.id,
            role,
            metadata:
              role === 'assistant' && index < refused ? { citations: ['policy:off_topic'] } : null,
            createdAt: now,
          }),
        );
        if (artwork && role === 'assistant') {
          await db
            .getRepository(ArtworkMatch)
            .insert({ message: { id: message.id }, title: artwork, confidence: 1 });
        }
      }
    }
  };

  const seedOthers = async (visit: Visit): Promise<void> => {
    const people = [
      owner.user.id,
      await seedPerson(db, { ip: ADDRESSES.apple }),
      await seedPerson(db, { ip: ADDRESSES.google }),
      await seedPerson(db, { deletedAt: new Date() }),
    ];
    for (let index = 0; index < 13; index += 1) {
      people.push(await seedPerson(db, { ip: ADDRESSES.home, guestSince: new Date() }));
    }
    for (const person of people) await seedVisit(person, visit);
    await seedVisit(null, visit);
  };

  const get = async <T>(path: string, reader = owner): Promise<T> => {
    const answer = await request(bench.app).get(`/api/admin/${path}`).set(as(reader));
    expect(answer.status).toBe(200);
    return answer.body as T;
  };

  const sum = (series: Series[]): number => series.reduce((total, { count }) => total + count, 0);

  it('ADM-5 · le tableau de bord compte l’inscrit et l’invité visiteurs, personne d’autre', async () => {
    await seedOthers({ questions: 2 });
    await seedVisit(await seedPerson(db), { questions: 1 });
    await seedVisit(await seedPerson(db, { guestSince: new Date() }), { questions: 3 });

    expect(await get('stats')).toEqual({
      totalUsers: 2,
      recentSignups: 2,
      totalSessions: 2,
      recentSessions: 2,
      totalMessages: 4,
    });
  });

  it('ADM-5 · l’usage compte les questions et les personnes actives des visiteurs', async () => {
    await seedOthers({ questions: 2 });
    const visitor = await seedPerson(db);
    await seedVisit(visitor, { questions: 1 });
    await seedVisit(visitor, { questions: 1 });
    await seedVisit(await seedPerson(db, { guestSince: new Date() }), { questions: 3 });

    const usage =
      await get<Record<'sessionsCreated' | 'messagesSent' | 'activeUsers', Series[]>>(
        'analytics/usage',
      );

    expect(sum(usage.sessionsCreated)).toBe(3);
    expect(sum(usage.messagesSent)).toBe(5);
    expect(sum(usage.activeUsers)).toBe(2);
  });

  it('ADM-5 · les œuvres, les musées et le taux de refus viennent des visiteurs', async () => {
    await seedOthers({ questions: 2, refused: 2, artwork: 'Le Cri', museumName: 'Musée Munch' });
    await seedVisit(await seedPerson(db, { guestSince: new Date() }), {
      questions: 4,
      refused: 1,
      artwork: 'La Joconde',
      museumName: 'Louvre',
    });

    expect(await get('analytics/content')).toEqual({
      topArtworks: [{ title: 'La Joconde', artist: null, count: 4 }],
      topMuseums: [{ name: 'Louvre', count: 1 }],
      guardrailBlockRate: 0.25,
    });
  });

  it('ADM-5 · l’engagement compte les questions par conversation et le retour des visiteurs', async () => {
    await seedOthers({ questions: 5 });
    await seedOthers({ questions: 5 });
    const guest = await seedPerson(db, { guestSince: new Date() });
    await seedVisit(guest, { questions: 3 });
    await seedVisit(guest, { questions: 3 });
    await seedVisit(await seedPerson(db), { questions: 3 });

    const engagement = await get<{ avgSessionDurationMinutes: number }>('analytics/engagement');

    expect(engagement).toMatchObject({
      avgMessagesPerSession: 3,
      totalUniqueUsers: 2,
      returningUsers: 1,
      returnUserRate: 0.5,
    });
    expect(engagement.avgSessionDurationMinutes).toBeCloseTo(VISIT_MINUTES, 0);
  });

  it('ADM-5 · sans visiteur, tout est à zéro', async () => {
    await seedOthers({ questions: 2, refused: 2, artwork: 'Le Cri', museumName: 'Musée Munch' });

    expect(await get('stats')).toEqual({
      totalUsers: 0,
      recentSignups: 0,
      totalSessions: 0,
      recentSessions: 0,
      totalMessages: 0,
    });
    expect(await get('analytics/content')).toEqual({
      topArtworks: [],
      topMuseums: [],
      guardrailBlockRate: 0,
    });
    expect(await get('analytics/engagement')).toEqual({
      avgMessagesPerSession: 0,
      avgSessionDurationMinutes: 0,
      returnUserRate: 0,
      totalUniqueUsers: 0,
      returningUsers: 0,
    });
  });

  it('ADM-5 · le compte de test du déploiement et le compte de démonstration ne comptent jamais', async () => {
    for (const email of ['deploiement', 'demonstration', 'visiteur']) {
      await seedVisit(await seedPerson(db, { email: `${email}@test.musaium.dev` }));
    }

    expect(await get('stats')).toEqual({
      totalUsers: 1,
      recentSignups: 1,
      totalSessions: 1,
      recentSessions: 1,
      totalMessages: 1,
    });
    expect(await get('analytics/engagement')).toMatchObject({ totalUniqueUsers: 1 });
  });

  it('ADM-5 · une conversation purgée reste comptée, mais sort des moyennes', async () => {
    const visitor = await seedPerson(db);
    await seedVisit(visitor, { questions: 4 });
    await db.query(
      `UPDATE chat_sessions SET "createdAt" = "createdAt" - INTERVAL '200 days',
                                "updatedAt" = "updatedAt" - INTERVAL '200 days'`,
    );
    await runChatPurge(db);
    await seedVisit(visitor, { questions: 2 });

    const engagement = await get<{ avgSessionDurationMinutes: number }>('analytics/engagement');

    expect(engagement).toMatchObject({ avgMessagesPerSession: 2, returningUsers: 1 });
    expect(engagement.avgSessionDurationMinutes).toBeCloseTo(VISIT_MINUTES, 0);
    expect(await get('stats')).toMatchObject({ totalSessions: 2, totalMessages: 2 });
  });

  it('ADM-5 · une conversation archivée garde ses questions dans les chiffres', async () => {
    await seedVisit(await seedPerson(db), { questions: 2, archivedAt: new Date() });

    expect(await get('stats')).toMatchObject({ totalSessions: 1, totalMessages: 2 });
  });

  it('ADM-5 · un invité rattaché à son compte compte pour une personne', async () => {
    const guest = await bench.open([]);
    await bench.converse(guest);
    const account = await bench.account();

    const claimed = await request(bench.app)
      .post('/api/auth/guest/claim')
      .set(as(account))
      .send({ refreshToken: guest.refreshToken });

    expect(claimed.status).toBe(200);
    expect(await get('stats')).toMatchObject({ totalUsers: 1, totalSessions: 1 });
  });

  it('ADM-5 · le responsable d’un musée ne voit que ses visiteurs, sans total de personnes', async () => {
    const manager = await bench.account({ role: 'museum_manager', museumId: MUSEUM });
    await seedOthers({ questions: 2, museumId: MUSEUM });
    await seedVisit(await seedPerson(db), { questions: 3, museumId: MUSEUM });
    await seedVisit(await seedPerson(db), { questions: 1, museumId: OTHER_MUSEUM });

    expect(await get('stats', manager)).toEqual({
      totalSessions: 1,
      recentSessions: 1,
      totalMessages: 3,
    });
  });

  it('ADM-5 · 2 000 personnes et 7 475 plages : chaque écran de chiffres en moins de 500 ms', async () => {
    await new KnownNetworkRepositoryPg(db).replaceGithub(
      Array.from(
        { length: 7475 },
        (_, index) => `20.${String(index >> 8)}.${String(index & 255)}.0/24`,
      ),
      new Date(),
    );
    await db.query(
      `INSERT INTO users (email, email_verified)
       SELECT 'foule-' || n || '@test.musaium.dev', true FROM generate_series(1, 2000) n`,
    );
    await db.query(
      `INSERT INTO audit_logs (actor_type, actor_id, action, ip, prev_hash, row_hash)
       SELECT 'user', id, 'AUTH_REGISTER', ('20.' || id % 29 || '.' || id % 256 || '.7')::inet,
              repeat('0', 64), lpad(id::text, 64, '0')
         FROM users WHERE email LIKE 'foule-%'`,
    );
    await db.query(
      `INSERT INTO chat_sessions ("userId") SELECT id FROM users WHERE email LIKE 'foule-%'`,
    );
    await db.query('ANALYZE users, audit_logs, known_networks, chat_sessions');

    const plan = await db.query<object[]>(
      `EXPLAIN ${visitors({ automated: undefined, storeTester: undefined })}`,
    );
    expect(JSON.stringify(plan)).not.toContain('Seq Scan on audit_logs');

    for (const path of ['stats', 'analytics/usage', 'analytics/content', 'analytics/engagement']) {
      const start = performance.now();
      await get(path);
      expect([path, performance.now() - start < BUDGET_MS]).toEqual([path, true]);
    }
  });
});
