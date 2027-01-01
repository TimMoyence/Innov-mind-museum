import { AddPeopleAudience1798823274973 } from '@data/db/migrations/1798823274973-AddPeopleAudience';
import {
  peopleWithAudience,
  touchesPrivateNetwork,
} from '@modules/admin/adapters/secondary/pg/audience.sql';
import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { KnownNetwork } from '@modules/admin/domain/audience/knownNetwork.entity';
import { ChooseAudienceUseCase } from '@modules/admin/useCase/audience/chooseAudience.useCase';
import { KnownNetworksUseCase } from '@modules/admin/useCase/audience/knownNetworks.useCase';
import { reducedIp, unmappedIp } from '@shared/audit/audit-ip-anonymizer.job';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { HOME, monthsAgo, seedPerson, seedTrace } from 'tests/helpers/admin/audience.fixtures';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const QUOTED_EMAIL = "l'essai@test.musaium.dev";

describeIntegration('les briques du classement [vraie base]', () => {
  let harness: IntegrationHarness;
  let db: DataSource;

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
    db = harness.dataSource;
  });

  beforeEach(async () => {
    await harness.reset();
  });

  const compute = async <T>(expression: string, ip: string): Promise<T | undefined> =>
    (await db.query<{ value: T }[]>(`SELECT ${expression} AS value`, [ip])).at(0)?.value;

  it.each([
    [ADDRESSES.homeMapped, ADDRESSES.home, `${ADDRESSES.homeReduced}/24`],
    [ADDRESSES.home, ADDRESSES.home, `${ADDRESSES.homeReduced}/24`],
    [ADDRESSES.homeIpv6, ADDRESSES.homeIpv6, ADDRESSES.homeIpv6Range],
  ])('%s se lit %s et se réduit à %s', async (ip, unmapped, reduced) => {
    expect(await compute(unmappedIp('$1::inet'), ip)).toBe(unmapped);
    expect(await compute(reducedIp('$1::inet'), ip)).toBe(reduced);
  });

  it.each([
    [ADDRESSES.docker, true],
    [ADDRESSES.linkLocal, true],
    [ADDRESSES.home, false],
    [ADDRESSES.homeIpv6, false],
  ])('%s touche un réseau non public : %s', async (ip, expected) => {
    expect(await compute(touchesPrivateNetwork('$1::inet'), ip)).toBe(expected);
  });

  it('un e-mail de test qui contient une apostrophe se reconnaît', async () => {
    const id = await seedPerson(db, { email: QUOTED_EMAIL });

    expect(await db.query(peopleWithAudience({ automated: QUOTED_EMAIL }))).toEqual([
      expect.objectContaining({ id, audience: 'automated', reason: 'known_account' }),
    ]);
  });

  it('les cas d’usage classent, listent et retirent', async () => {
    const networks = new KnownNetworksUseCase(new KnownNetworkRepositoryPg(db));
    const choices = new ChooseAudienceUseCase(new AudienceRepositoryPg(db, {}));
    const actor = { actorId: await seedPerson(db, { role: 'super_admin' }) };
    const person = await seedPerson(db, { ip: ADDRESSES.home });

    const { id } = await networks.save(HOME, actor);
    expect(await db.getRepository(KnownNetwork).findOneByOrFail({ id })).toMatchObject({
      network: HOME.network,
      source: 'entered',
      retiredAt: null,
    });
    expect(await choices.execute(person, 'visitor', actor)).toMatchObject({ audience: 'visitor' });
    expect(await choices.execute(person, null, actor)).toMatchObject({ audience: 'team' });

    await networks.remove(id, actor);
    expect(await networks.list()).toEqual([]);
    await expect(networks.remove(id, actor)).rejects.toMatchObject({ statusCode: 404 });
    await expect(choices.execute(0, 'team', actor)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('une ouverture récente notée en IPv6 garde la vieille plage IPv4', async () => {
    const networks = new KnownNetworkRepositoryPg(db);
    await networks.save(HOME);
    await db.query('UPDATE known_networks SET updated_at = $1', [monthsAgo(14)]);
    const person = await seedPerson(db, { deletedAt: new Date() });
    await seedTrace(db, person, ADDRESSES.homeMapped, monthsAgo(2));

    expect(await networks.purgeUnused({})).toBe(0);

    expect(await db.getRepository(AuditLog).count()).toBe(1);
  });

  it('la migration se défait et se refait, avec les quatre plages livrées', async () => {
    const migration = new AddPeopleAudience1798823274973();
    const runner = db.createQueryRunner();
    try {
      await migration.down(runner);
      expect(await runner.hasTable('known_networks')).toBe(false);
      expect(await runner.hasColumn('users', 'audience_choice')).toBe(false);
      await migration.up(runner);
      expect(await runner.hasColumn('users', 'audience_choice')).toBe(true);
    } finally {
      await runner.release();
    }

    expect(await db.getRepository(KnownNetwork).countBy({ source: 'delivered' })).toBe(4);
  });
});
