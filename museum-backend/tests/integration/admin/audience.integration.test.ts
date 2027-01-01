import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { runAuditIpAnonymizer } from '@shared/audit/audit-ip-anonymizer.job';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import {
  APPLE,
  DAY,
  GOOGLE_RELAY,
  HOME,
  monthsAgo,
  read,
  seedPerson,
  seedTrace,
} from 'tests/helpers/admin/audience.fixtures';
import { GuestBench } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const FROM_APPLE = ADDRESSES.apple;
const FROM_ELSEWHERE = ADDRESSES.elsewhere;

describeIntegration('ADM-1 · la catégorie suit un seul ordre [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let networks: KnownNetworkRepositoryPg;
  let audiences: AudienceRepositoryPg;

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
    networks = new KnownNetworkRepositoryPg(db);
    audiences = new AudienceRepositoryPg(db, {
      automated: ' Smoke@Musaium.test ',
      storeTester: 'demo@musaium.test',
    });
  });

  beforeEach(async () => {
    await bench.reset();
    await networks.save(APPLE);
    await networks.save(GOOGLE_RELAY);
    await networks.replaceGithub([ADDRESSES.githubRange], monthsAgo(20));
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  it('ADM-1 · le choix manuel prime sur tout', async () => {
    const tester = await seedPerson(db, { ip: FROM_APPLE });
    await audiences.choose(tester, 'visitor');

    expect(await read(audiences, tester)).toEqual(['visitor', 'manual', null]);
  });

  it.each(['super_admin', 'admin', 'museum_manager', 'moderator'] as const)(
    'ADM-1 · le rôle %s est de l’Équipe, même depuis Apple',
    async (role) => {
      const person = await seedPerson(db, { role, ip: FROM_APPLE });

      expect(await read(audiences, person)).toEqual(['team', 'role', null]);
    },
  );

  it('ADM-1 · un compte de test se reconnaît à son e-mail, jamais à son nom', async () => {
    const smoke = await seedPerson(db, { email: 'smoke@musaium.test' });
    const demo = await seedPerson(db, { email: 'demo@musaium.test', ip: FROM_ELSEWHERE });
    const namesake = await seedPerson(db, {
      firstname: 'Smoke',
      lastname: 'Test',
      ip: FROM_ELSEWHERE,
    });

    expect(await read(audiences, smoke)).toEqual(['automated', 'known_account', null]);
    expect(await read(audiences, demo)).toEqual(['store_tester', 'known_account', null]);
    expect(await read(audiences, namesake)).toEqual(['visitor', 'no_sign', null]);
    expect(await read(new AudienceRepositoryPg(db, {}), smoke)).toEqual([
      'visitor',
      'unknown_network',
      null,
    ]);
  });

  it.each([
    [FROM_APPLE, 'store_tester', 'network', 'Apple'],
    [ADDRESSES.google, 'to_confirm', 'network', 'relais Google'],
    [ADDRESSES.githubRunner, 'automated', 'network', 'GitHub'],
    [`::ffff:${FROM_APPLE}`, 'store_tester', 'network', 'Apple'],
    [FROM_ELSEWHERE, 'visitor', 'no_sign', null],
    [ADDRESSES.docker, 'visitor', 'unknown_network', null],
    [undefined, 'visitor', 'unknown_network', null],
  ])('ADM-1 · créé depuis %s → %s', async (ip, audience, reason, network) => {
    const person = await seedPerson(db, { ip });

    expect(await read(audiences, person)).toEqual([audience, reason, network]);
  });

  it('ADM-1 · une connexion plus tardive ne dit rien de la création', async () => {
    const yesterday = new Date(Date.now() - DAY);
    const elsewhere = await seedPerson(db, { ip: FROM_ELSEWHERE, createdAt: yesterday });
    await seedTrace(db, elsewhere, FROM_APPLE);
    const docker = await seedPerson(db, { ip: ADDRESSES.docker, createdAt: yesterday });
    await seedTrace(db, docker, FROM_APPLE);
    const late = await seedPerson(db, { createdAt: new Date(Date.now() - 3 * DAY) });
    await seedTrace(db, late, FROM_APPLE);

    expect(await read(audiences, elsewhere)).toEqual(['visitor', 'no_sign', null]);
    expect(await read(audiences, docker)).toEqual(['visitor', 'unknown_network', null]);
    expect(await read(audiences, late)).toEqual(['visitor', 'unknown_network', null]);
  });

  it('ADM-1 · la réduction à 13 mois ne change pas la catégorie', async () => {
    await networks.save(HOME);
    const person = await seedPerson(db, { ip: ADDRESSES.home, createdAt: monthsAgo(14) });
    expect(await read(audiences, person)).toEqual(['team', 'network', 'Maison']);

    await runAuditIpAnonymizer(db);

    expect(await read(audiences, person)).toEqual(['team', 'network', 'Maison']);
  });

  it('ADM-1 · l’ouverture d’un invité écrit son adresse dans le journal', async () => {
    const guest = await bench.open([]);

    const traces = await db.getRepository(AuditLog).findBy({ actorId: guest.user.id });

    expect(traces.map(({ action }) => action)).toEqual(['AUTH_GUEST_OPENED']);
    expect(traces[0].ip).toMatch(/127\.0\.0\.1|::1/);
  });

  it('ADM-1 · une personne inconnue n’a pas de catégorie', async () => {
    const known = await seedPerson(db);

    expect(await audiences.find(known)).not.toBeNull();
    expect(await audiences.find(known + 1)).toBeNull();
  });
});
