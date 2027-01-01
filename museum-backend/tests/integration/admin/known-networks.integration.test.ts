import request from 'supertest';

import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { APPLE, HOME, monthsAgo, read, seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { KnownNetworkDTO } from '@modules/admin/domain/audience/audience';
import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const PATH = '/api/admin/networks';
const HOME_IP = ADDRESSES.home;
const HOME_V6 = ADDRESSES.homeIpv6Range;

describeIntegration('ADM-2 · la liste des réseaux reclasse les comptes [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let networks: KnownNetworkRepositoryPg;
  let audiences: AudienceRepositoryPg;
  let owner: GuestSession;
  let delivered: KnownNetworkDTO[];

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
    networks = new KnownNetworkRepositoryPg(db);
    audiences = new AudienceRepositoryPg(db, {});
    delivered = await networks.list();
  });

  beforeEach(async () => {
    await bench.reset();
    owner = await bench.account({ role: 'super_admin' });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const add = (body: object, actor = owner) =>
    request(bench.app).post(PATH).set(as(actor)).send(body);

  const fetchList = (actor = owner) => request(bench.app).get(PATH).set(as(actor));

  const remove = (id: number, actor = owner) =>
    request(bench.app)
      .delete(`${PATH}/${String(id)}`)
      .set(as(actor));

  const listed = async (): Promise<string[]> =>
    (await networks.list())
      .map(({ network, audience }) => `${network} ${audience}`)
      .sort((a, b) => a.localeCompare(b));

  it('ADM-2 · Apple et le relais Google sont livrés', () => {
    expect(
      delivered
        .map(({ network, name, audience, source }) => [network, name, audience, source].join(' '))
        .sort((a, b) => a.localeCompare(b)),
    ).toEqual([
      '139.178.128.0/17 Apple store_tester delivered',
      '66.249.84.0/24 relais Google to_confirm delivered',
      '66.249.88.0/24 relais Google to_confirm delivered',
      '74.125.212.0/24 relais Google to_confirm delivered',
    ]);
  });

  it('ADM-2 · ajouter une adresse reclasse aussitôt, la retirer rend la catégorie calculée', async () => {
    const guestSince = new Date();
    const overIpv6 = await seedPerson(db, { ip: ADDRESSES.homeIpv6, guestSince });
    const overIpv4 = await seedPerson(db, { ip: HOME_IP, guestSince });
    const stranger = await seedPerson(db, { ip: ADDRESSES.homeNeighbour, guestSince });

    expect((await add({ ...HOME, network: ` ${HOME_IP} ` })).status).toBe(201);
    expect((await add({ ...HOME, network: ADDRESSES.homeIpv6Other })).status).toBe(201);

    expect(await read(audiences, overIpv4)).toEqual(['team', 'network', 'Maison']);
    expect(await read(audiences, overIpv6)).toEqual(['team', 'network', 'Maison']);
    expect(await read(audiences, stranger)).toEqual(['visitor', 'no_sign', null]);

    const { body } = await fetchList();
    const home = (body as { networks: KnownNetworkDTO[] }).networks.find(
      ({ network }) => network === HOME.network,
    );
    expect(home).toMatchObject({ name: 'Maison', audience: 'team', source: 'entered' });
    expect((await remove(home?.id ?? 0)).status).toBe(204);

    expect(await read(audiences, overIpv4)).toEqual(['visitor', 'no_sign', null]);
    expect((await remove(home?.id ?? 0)).status).toBe(404);
  });

  it.each([
    [HOME_IP, HOME.network],
    [`${HOME_IP}/24`, ADDRESSES.homeRange],
    [`::ffff:${HOME_IP}`, HOME.network],
    [ADDRESSES.homeIpv6, HOME_V6],
    [ADDRESSES.homeIpv6Narrow, HOME_V6],
    [ADDRESSES.homeIpv6Wide, ADDRESSES.homeIpv6Wide],
  ])('ADM-2 · %s est enregistrée %s', async (network, stored) => {
    expect((await add({ ...HOME, network })).status).toBe(201);

    expect(await listed()).toEqual([`${stored} team`]);
  });

  it.each([
    ['300.1.1.1', 'NETWORK_INVALID'],
    [`${HOME_IP}/33`, 'NETWORK_INVALID'],
    [`${HOME_IP}/`, 'NETWORK_INVALID'],
    ['maison', 'NETWORK_INVALID'],
    ['', 'NETWORK_INVALID'],
    [null, 'NETWORK_INVALID'],
    [12, 'NETWORK_INVALID'],
    [undefined, 'NETWORK_INVALID'],
    ['0.0.0.0/0', 'NETWORK_TOO_WIDE'],
    ['0.0.0.0/1', 'NETWORK_TOO_WIDE'],
    [ADDRESSES.ipv6TooWide, 'NETWORK_TOO_WIDE'],
    [ADDRESSES.dockerRange, 'NETWORK_NOT_PUBLIC'],
    [ADDRESSES.carrierRange, 'NETWORK_NOT_PUBLIC'],
    [ADDRESSES.linkLocal, 'NETWORK_NOT_PUBLIC'],
  ])('ADM-2 · %s est refusée : %s', async (network, code) => {
    await add(HOME);

    const refused = await add({ ...HOME, network });

    expect(refused.status).toBe(400);
    expect((refused.body as { error: { code: string } }).error.code).toBe(code);
    expect(await listed()).toEqual([`${HOME.network} team`]);
  });

  it.each([{ name: '  ' }, { name: undefined }, { audience: 'vip' }, { audience: undefined }])(
    'ADM-2 · sans nom ou catégorie connue, %j est refusé',
    async (broken) => {
      expect((await add(HOME)).status).toBe(201);
      expect((await add({ ...HOME, network: ADDRESSES.public, ...broken })).status).toBe(400);
      expect(await listed()).toEqual([`${HOME.network} team`]);
    },
  );

  it('ADM-2 · la même plage saisie deux fois est mise à jour', async () => {
    await add(HOME);
    await add({ ...HOME, audience: 'visitor' });

    expect(await listed()).toEqual([`${HOME.network} visitor`]);
  });

  it('ADM-2 · la plage la plus précise l’emporte, puis la saisie sur GitHub', async () => {
    await add({ network: ADDRESSES.museumRange, name: 'Musée', audience: 'visitor' });
    await add({ network: ADDRESSES.museum, name: 'Borne', audience: 'team' });
    await networks.replaceGithub([ADDRESSES.githubRange], monthsAgo(1));
    const precise = await seedPerson(db, { ip: ADDRESSES.museum });
    const runner = await seedPerson(db, { ip: ADDRESSES.githubRunner });
    expect(await read(audiences, precise)).toEqual(['team', 'network', 'Borne']);
    expect(await read(audiences, runner)).toEqual(['automated', 'network', 'GitHub']);

    await add({ network: ADDRESSES.githubRange, name: 'Client', audience: 'visitor' });

    expect(await read(audiences, runner)).toEqual(['visitor', 'network', 'Client']);
  });

  it('ADM-2 · deux saisies égales et contraires donnent À confirmer', async () => {
    await add(HOME);
    await add({ network: ADDRESSES.homeOtherNeighbour, name: 'Voisin', audience: 'visitor' });
    const old = await seedPerson(db, { ip: HOME_IP, createdAt: monthsAgo(14) });
    const recent = await seedPerson(db, { ip: HOME_IP });

    expect(await read(audiences, old)).toEqual(['to_confirm', 'network', 'Maison, Voisin']);
    expect(await read(audiences, recent)).toEqual(['team', 'network', 'Maison']);
  });

  it.each(['admin', 'moderator', 'museum_manager'] as const)(
    'ADM-2 · le rôle %s ne lit ni n’écrit la liste',
    async (role) => {
      const actor = await bench.account({ role });

      expect((await add(HOME, actor)).status).toBe(403);
      expect((await fetchList(actor)).status).toBe(403);
      expect((await remove(1, actor)).status).toBe(403);
      expect(await listed()).toEqual([]);
    },
  );

  it('ADM-2 · chaque changement est tracé sans l’adresse', async () => {
    await add({ ...HOME, name: `Maison ${HOME_IP}` });
    const [home] = await networks.list();
    await remove(home?.id ?? 0);

    const traces = await db
      .getRepository(AuditLog)
      .find({ where: { actorId: owner.user.id }, order: { createdAt: 'ASC' } });

    expect(traces.map(({ action, metadata }) => ({ action, metadata }))).toEqual([
      { action: 'ADMIN_NETWORK_SAVED', metadata: { audience: 'team' } },
      { action: 'ADMIN_NETWORK_REMOVED', metadata: { audience: 'team' } },
    ]);
    expect(traces.map(({ targetId }) => targetId).join()).not.toContain('5.39');
  });

  it('ADM-2 · seule une vieille plage saisie et inutile disparaît', async () => {
    for (const network of [
      ADDRESSES.unused1,
      ADDRESSES.unused2,
      ADDRESSES.unused3,
      ADDRESSES.unused4,
    ]) {
      expect((await add({ ...HOME, network })).status).toBe(201);
    }
    const old = monthsAgo(14);
    await db.query(
      `UPDATE known_networks SET created_at = $1, updated_at = $1 WHERE network <> '7.7.7.7/32'`,
      [old],
    );
    await add({ ...HOME, network: ADDRESSES.unused4, name: 'Renommée' });
    await db.query(
      `INSERT INTO known_networks (network, name, audience, source, created_at, updated_at)
       VALUES ($1, $2, $3, 'delivered', $4, $4)`,
      [APPLE.network, APPLE.name, APPLE.audience, old],
    );
    const person = await seedPerson(db, { ip: ADDRESSES.unused2, createdAt: old });

    expect(await networks.purgeUnused({})).toBe(1);

    expect(await listed()).toEqual([
      '139.178.128.0/17 store_tester',
      '6.6.6.6/32 team',
      '7.7.7.7/32 team',
      '8.8.4.4/32 team',
    ]);
    expect(await read(audiences, person)).toEqual(['team', 'network', 'Maison']);
  });

  const TEST_EMAIL = 'fumee@test.musaium.dev';

  it.each([
    ['un compte supprimé', { deletedAt: new Date() }],
    ['un super admin, classé par son rôle', { role: 'super_admin' as const }],
    ['un choix manuel', { audienceChoice: 'team' }],
    ['un compte de test connu', { email: TEST_EMAIL }],
  ])('ADM-2 · une vieille plage qui n’a vu naître que %s disparaît', async (_, person) => {
    await add(HOME);
    const old = monthsAgo(14);
    await db.query('UPDATE known_networks SET updated_at = $1', [old]);
    await seedPerson(db, { ip: HOME_IP, createdAt: old, ...person });

    expect(await networks.purgeUnused({ automated: TEST_EMAIL })).toBe(1);
  });

  it('ADM-2 · une vieille plage disparaît quand une plus précise classe à sa place', async () => {
    await add(HOME);
    await add({ ...HOME, network: ADDRESSES.homeRange, name: 'Quartier' });
    const old = monthsAgo(14);
    await db.query('UPDATE known_networks SET updated_at = $1', [old]);
    await seedPerson(db, { ip: HOME_IP, createdAt: old });

    expect(await networks.purgeUnused({})).toBe(1);

    expect(await listed()).toEqual([`${HOME.network} team`]);
  });

  it('ADM-2 · deux vieilles plages égales et contraires restent toutes les deux', async () => {
    await add(HOME);
    await add({ network: ADDRESSES.homeOtherNeighbour, name: 'Voisin', audience: 'visitor' });
    const old = monthsAgo(14);
    await db.query('UPDATE known_networks SET updated_at = $1', [old]);
    const person = await seedPerson(db, { ip: HOME_IP, createdAt: old });

    expect(await networks.purgeUnused({})).toBe(0);
    expect(await read(audiences, person)).toEqual(['to_confirm', 'network', 'Maison, Voisin']);
  });
});
