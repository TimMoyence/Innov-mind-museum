import request from 'supertest';

import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { User } from '@modules/auth/domain/user/user.entity';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { GOOGLE_RELAY, read, seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const UNDECIDED = ['visitor', 'unknown_network', null];

describeIntegration('ADM-4 · le choix manuel est tracé et réversible [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let audiences: AudienceRepositoryPg;
  let owner: GuestSession;

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
    audiences = new AudienceRepositoryPg(db, {});
  });

  beforeEach(async () => {
    await bench.reset();
    await new KnownNetworkRepositoryPg(db).save(GOOGLE_RELAY);
    owner = await bench.account({ role: 'super_admin' });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const choose = (personId: number, body: object, actor = owner) =>
    request(bench.app)
      .patch(`/api/admin/users/${String(personId)}/audience`)
      .set(as(actor))
      .send(body);

  const traces = async () => {
    const rows = await db.getRepository(AuditLog).find({
      where: { action: 'ADMIN_AUDIENCE_CHOSEN' },
      order: { createdAt: 'ASC' },
    });
    return rows.map(({ actorId, targetId, metadata }) => ({ actorId, targetId, metadata }));
  };

  const claim = async (guest: GuestSession, account: GuestSession) => {
    const answer = await request(bench.app)
      .post('/api/auth/guest/claim')
      .set(as(account))
      .send({ refreshToken: guest.refreshToken });
    expect(answer.status).toBe(200);
  };

  it('ADM-4 · À confirmer devient Visiteur, puis revient à l’automatique', async () => {
    const person = await seedPerson(db, { ip: ADDRESSES.google });

    const chosen = await choose(person, { choice: 'visitor' });
    expect(chosen.status).toBe(200);
    expect(chosen.body).toEqual({
      audience: 'visitor',
      reason: { kind: 'manual', network: null },
    });

    const automatic = await choose(person, { choice: null });
    expect(automatic.body).toEqual({
      audience: 'to_confirm',
      reason: { kind: 'network', network: 'relais Google' },
    });

    const common = { actorId: owner.user.id, targetId: String(person) };
    expect(await traces()).toEqual([
      { ...common, metadata: { from: null, to: 'visitor' } },
      { ...common, metadata: { from: 'visitor', to: null } },
    ]);
  });

  it('ADM-4 · le même choix renvoyé ne laisse pas de deuxième trace', async () => {
    const person = await seedPerson(db);
    await choose(person, { choice: 'team' });
    const again = await choose(person, { choice: 'team' });

    expect(again.body).toMatchObject({ audience: 'team' });
    expect(await traces()).toHaveLength(1);
  });

  it('ADM-4 · le choix suit l’invité dans son compte, sans écraser celui du compte', async () => {
    const guest = await bench.open([]);
    const account = await bench.account();
    await choose(guest.user.id, { choice: 'team' });
    await claim(guest, account);
    expect(await read(audiences, account.user.id)).toEqual(['team', 'manual', null]);

    const second = await bench.open([]);
    const decided = await bench.account();
    await choose(second.user.id, { choice: 'team' });
    await choose(decided.user.id, { choice: 'visitor' });
    await claim(second, decided);
    expect(await read(audiences, decided.user.id)).toEqual(['visitor', 'manual', null]);
    expect((await choose(second.user.id, { choice: 'team' })).status).toBe(404);
  });

  it('ADM-4 · une personne supprimée ou inconnue est introuvable', async () => {
    const gone = await seedPerson(db, { deletedAt: new Date() });
    const present = await seedPerson(db);

    expect((await choose(present, { choice: 'team' })).status).toBe(200);
    expect((await choose(gone, { choice: 'team' })).status).toBe(404);
    expect((await choose(present + 50, { choice: 'team' })).status).toBe(404);
  });

  it.each(['admin', 'moderator', 'museum_manager'] as const)(
    'ADM-4 · le rôle %s ne choisit jamais',
    async (role) => {
      const person = await seedPerson(db);
      const actor = await bench.account({ role });

      expect((await choose(person, { choice: 'team' }, actor)).status).toBe(403);
      expect(await read(audiences, person)).toEqual(UNDECIDED);
    },
  );

  it.each([{ choice: 'to_confirm' }, { choice: 'vip' }, {}])(
    'ADM-4 · %j n’est jamais enregistré',
    async (body) => {
      const person = await seedPerson(db);

      expect((await choose(person, body)).status).toBe(400);
      expect(await read(audiences, person)).toEqual(UNDECIDED);
      expect(await traces()).toEqual([]);
    },
  );

  it('ADM-4 · une suspension en cours n’efface pas un choix posé entre-temps', async () => {
    const users = db.getRepository(User);
    const person = await users.findOneByOrFail({ id: await seedPerson(db) });
    expect((await choose(person.id, { choice: 'team' })).status).toBe(200);

    person.suspended = true;
    await users.save(person);

    expect(await read(audiences, person.id)).toEqual(['team', 'manual', null]);
  });
});
