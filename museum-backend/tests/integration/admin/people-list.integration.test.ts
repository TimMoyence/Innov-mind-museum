import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { User } from '@modules/auth/domain/user/user.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { HOME, seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { seedQuestions } from 'tests/helpers/admin/visit.fixtures';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const BUDGET_MS = 500;
const at = (day: number): Date => new Date(Date.UTC(2026, 11, day, 10));

interface Person {
  id: number;
  email: string | null;
  guest: boolean;
  questions: number;
  lastActivityAt: string;
  audience: { audience: string; reason: { kind: string; network: string | null } };
}

interface People {
  data: Person[];
  total: number;
  totalPages: number;
}

describeIntegration('ADM-6 · la liste réunit inscrits et invités [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let owner: GuestSession;

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
  });

  beforeEach(async () => {
    await bench.reset();
    owner = await bench.account({ role: 'super_admin', createdAt: at(1) });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const list = async (query = '', reader = owner): Promise<People> => {
    const answer = await request(bench.app).get(`/api/admin/users?${query}`).set(as(reader));
    expect(answer.status).toBe(200);
    return answer.body as People;
  };

  const idsOf = ({ data }: People): number[] => data.map(({ id }) => id);

  const seedGuest = async (day = 2, ip?: string): Promise<number> =>
    await seedPerson(db, {
      email: `essai-${String(day)}-${randomUUID()}@guest.invalid`,
      guestSince: at(day),
      createdAt: at(day),
      ip,
    });

  it('ADM-6 · un invité figure avec ses questions, sans adresse e-mail', async () => {
    const guest = await seedGuest(2);
    await seedQuestions(db, guest, { asked: [{ at: at(3) }, { at: at(4) }] });

    const { data, total } = await list();

    expect(total).toBe(2);
    expect(data[0]).toMatchObject({
      id: guest,
      email: null,
      guest: true,
      questions: 2,
      lastActivityAt: at(4).toISOString(),
      audience: { audience: 'visitor', reason: { kind: 'unknown_network', network: null } },
    });
    expect(data[1]).toMatchObject({ id: owner.user.id, guest: false, questions: 0 });
  });

  it('ADM-6 · la catégorie et le rôle s’ajoutent, avec un total exact', async () => {
    await new KnownNetworkRepositoryPg(db).save(HOME);
    const account = await seedPerson(db, { createdAt: at(3) });
    const guest = await seedGuest(2);
    const home = await seedGuest(4, ADDRESSES.home);
    await seedPerson(db, { deletedAt: new Date() });

    expect(idsOf(await list('audience=visitor'))).toEqual([account, guest]);
    expect(idsOf(await list('audience=team'))).toEqual([home, owner.user.id]);
    expect(idsOf(await list('audience=team&role=visitor'))).toEqual([home]);
    expect(await list('audience=visitor&limit=1&page=2')).toMatchObject({
      data: [{ id: guest }],
      total: 2,
      totalPages: 2,
    });
    expect(await list('audience=visitor&limit=1&page=9')).toMatchObject({ data: [], total: 2 });
    const stats = await request(bench.app).get('/api/admin/stats').set(as(owner));
    expect(stats.body).toMatchObject({ totalUsers: 2 });
  });

  it('ADM-6 · la plus récente activité d’abord, puis le numéro le plus grand', async () => {
    const first = await seedGuest(5);
    const second = await seedGuest(5);
    const old = await seedGuest(2);
    await seedQuestions(db, old, { asked: [{ at: at(9) }] });

    expect(idsOf(await list())).toEqual([old, second, first, owner.user.id]);
  });

  it('ADM-6 · une conversation effacée par la personne ne compte plus', async () => {
    const guest = await seedGuest(2);
    await seedQuestions(db, guest, { asked: [{ at: at(8) }], archivedAt: at(9) });

    expect((await list('audience=visitor')).data).toEqual([
      expect.objectContaining({ id: guest, questions: 0, lastActivityAt: at(2).toISOString() }),
    ]);
  });

  it('ADM-6 · changer le forfait ou le rôle n’est pas une activité', async () => {
    const account = await seedPerson(db, { createdAt: at(2) });
    await request(bench.app)
      .patch(`/api/admin/users/${String(account)}/tier`)
      .set(as(owner))
      .send({ tier: 'premium' })
      .expect(200);

    expect((await list('audience=visitor')).data[0].lastActivityAt).toBe(at(2).toISOString());
  });

  it('ADM-6 · la recherche trouve un inscrit par son nom et un invité par son numéro', async () => {
    const claire = await seedPerson(db, {
      firstname: 'Claire',
      lastname: 'Dubois',
      email: 'c_d@exemple.fr',
    });
    const guest = await seedGuest(2);

    for (const search of ['claire', 'DUBOIS', 'c_d@exemple', 'claire dubois']) {
      expect([search, idsOf(await list(`search=${encodeURIComponent(search)}`))]).toEqual([
        search,
        [claire],
      ]);
    }
    for (const label of ['', 'Invité ', 'invité n° ', 'Guest ']) {
      const search = `${label}${String(guest)}`;
      expect([search, idsOf(await list(`search=${encodeURIComponent(search)}`))]).toEqual([
        search,
        [guest],
      ]);
    }
    for (const search of ['guest.invalid', 'essai-2', '%', 'c%d', '99999999999']) {
      expect([search, idsOf(await list(`search=${encodeURIComponent(search)}`))]).toEqual([
        search,
        [],
      ]);
    }
  });

  it('ADM-6 · la fiche d’un invité se lit, mais rien ne change son compte', async () => {
    const guest = await seedGuest(2);
    const path = `/api/admin/users/${String(guest)}`;

    const sheet = await request(bench.app).get(path).set(as(owner));
    expect(sheet.status).toBe(200);
    expect(sheet.body).toMatchObject({ user: { id: guest, email: null, guest: true } });

    const changes = [
      await request(bench.app).patch(`${path}/role`).set(as(owner)).send({ role: 'admin' }),
      await request(bench.app).patch(`${path}/tier`).set(as(owner)).send({ tier: 'premium' }),
      await request(bench.app).post(`${path}/suspend`).set(as(owner)),
      await request(bench.app).delete(path).set(as(owner)),
    ];
    expect(changes.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
    expect(await db.getRepository(User).findOneByOrFail({ id: guest })).toMatchObject({
      role: 'visitor',
      tier: 'free',
      suspended: false,
      deletedAt: null,
    });
  });

  it('ADM-6 · une personne supprimée n’a plus de fiche', async () => {
    const gone = await seedPerson(db, { deletedAt: new Date() });

    const sheet = await request(bench.app)
      .get(`/api/admin/users/${String(gone)}`)
      .set(as(owner));

    expect(sheet.status).toBe(404);
  });

  it('ADM-6 · un invité supprime lui-même son essai', async () => {
    const guest = await bench.open([]);

    const deleted = await request(bench.app).delete('/api/auth/account').set(as(guest));

    expect(deleted.status).toBe(200);
    expect(await db.getRepository(User).countBy({ id: guest.user.id })).toBe(0);
  });

  it('ADM-6 · seul le super admin lit le nom du réseau qui classe', async () => {
    await new KnownNetworkRepositoryPg(db).save(HOME);
    const home = await seedGuest(4, ADDRESSES.home);
    const admin = await bench.account({ role: 'admin' });
    const path = `/api/admin/users/${String(home)}`;

    const reasonFor = async (reader: GuestSession) => {
      const listed = (await list('audience=team&role=visitor', reader)).data[0];
      const sheet = (await request(bench.app).get(path).set(as(reader))).body as { user: Person };
      return [listed.audience.reason, sheet.user.audience.reason];
    };

    const named = { kind: 'network', network: HOME.name };
    const masked = { kind: 'network', network: null };
    expect(await reasonFor(owner)).toEqual([named, named]);
    expect(await reasonFor(admin)).toEqual([masked, masked]);
  });

  it('ADM-6 · le responsable d’un musée n’a pas la liste', async () => {
    const manager = await bench.account({ role: 'museum_manager', museumId: 42 });

    const answer = await request(bench.app).get('/api/admin/users').set(as(manager));

    expect(answer.status).toBe(403);
  });

  it('ADM-6 · 2 000 personnes et 7 475 plages : la liste en moins de 500 ms', async () => {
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
    await db.query(
      `INSERT INTO chat_messages ("sessionId", role, text)
       SELECT id, 'user', 'Qui ?' FROM chat_sessions, generate_series(1, 5)`,
    );
    await db.query('ANALYZE users, audit_logs, known_networks, chat_sessions, chat_messages');

    const start = performance.now();
    expect((await list('audience=automated')).total).toBe(2000);
    expect(performance.now() - start).toBeLessThan(BUDGET_MS);
  });
});
