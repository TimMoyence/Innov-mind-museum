import * as Sentry from '@sentry/node';
import request from 'supertest';

import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { User } from '@modules/auth/domain/user/user.entity';
import { AUDIT_AUTH_GUEST_OPENED } from '@shared/audit/audit.types';
import { msUntilMidnightUtc } from '@shared/utils/utc-day';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { DAY, HOME, read, seedTrace } from 'tests/helpers/admin/audience.fixtures';
import { as, GuestBench, setClock, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';
import { collectSentry, type SentryCollector } from 'tests/helpers/observability/sentry-collector';

import type { GuestBurstDTO } from '@modules/admin/domain/audience/audience';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const PATH = '/api/admin/networks';
const SIGNAL = 'guest_burst';
const HOUR = 3_600_000;

describeIntegration("ADM-10 · une rafale d'invités alerte une fois [vraie base]", () => {
  let bench: GuestBench;
  let sentry: SentryCollector;
  let owner: GuestSession;

  beforeAll(async () => {
    bench = await GuestBench.create();
    sentry = await collectSentry();
  });

  beforeEach(async () => {
    await bench.reset();
    sentry.envelopes.length = 0;
    owner = await bench.account({ role: 'super_admin' });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(async () => {
    await sentry.close();
    jest.restoreAllMocks();
    stopRateLimitSweep();
  });

  const openFrom = async (ip: string): Promise<GuestSession> => {
    const opened = await bench.tryOpen().set('X-Forwarded-For', ip);
    expect(opened.status).toBe(201);
    return opened.body as GuestSession;
  };

  const openTimes = async (times: number, ip: string): Promise<void> => {
    for (let opened = 0; opened < times; opened += 1) await openFrom(ip);
  };

  const openedAgo = async (ago: number, ip: string): Promise<void> => {
    await seedTrace(
      bench.harness.dataSource,
      1,
      ip,
      new Date(Date.now() - ago),
      AUDIT_AUTH_GUEST_OPENED,
    );
  };

  const fetchNetworks = (actor = owner) => request(bench.app).get(PATH).set(as(actor));

  const bursts = async (): Promise<GuestBurstDTO[]> =>
    ((await fetchNetworks()).body as { bursts: GuestBurstDTO[] }).bursts;

  const signals = async (): Promise<number> => {
    await Sentry.flush(2_000);
    return sentry.envelopes.filter((envelope) => envelope.includes(SIGNAL)).length;
  };

  it('ADM-10 · le 3e invité ouvre un bandeau et un signalement, le 4e aucun de plus', async () => {
    await openTimes(2, ADDRESSES.public1);
    expect(await bursts()).toEqual([]);
    expect(await signals()).toBe(0);

    await openFrom(ADDRESSES.public1);
    expect(await bursts()).toEqual([{ network: `${ADDRESSES.public1}/32`, guests: 3 }]);
    expect(await signals()).toBe(1);

    await openFrom(ADDRESSES.public1);
    expect(await bursts()).toEqual([{ network: `${ADDRESSES.public1}/32`, guests: 4 }]);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · un nouveau jour UTC signale de nouveau la même adresse', async () => {
    setClock('2027-01-10T23:50:00Z');
    await openTimes(3, ADDRESSES.public1);
    expect(await signals()).toBe(1);

    setClock('2027-01-11T00:10:00Z');
    await openFrom(ADDRESSES.public1);
    expect(await signals()).toBe(2);
  });

  it('ADM-10 · trois ouvertures étalées sur 24 h ne font pas une rafale', async () => {
    await openedAgo(DAY, ADDRESSES.public1);
    await openedAgo(DAY - HOUR, ADDRESSES.public1);

    await openFrom(ADDRESSES.public1);

    expect(await bursts()).toEqual([]);
    expect(await signals()).toBe(0);
  });

  it('ADM-10 · trois IPv6 du même /64 comptent ensemble, trois IPv4 voisines non', async () => {
    await openFrom(ADDRESSES.homeIpv6);
    await openFrom(ADDRESSES.homeIpv6Other);
    await openFrom(ADDRESSES.homeIpv6);
    for (const ip of [ADDRESSES.public1, ADDRESSES.public2, ADDRESSES.public3]) await openFrom(ip);

    expect(await bursts()).toEqual([{ network: ADDRESSES.homeIpv6Range, guests: 3 }]);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · une IPv4 notée en IPv6 compte avec la même adresse', async () => {
    await openTimes(2, ADDRESSES.home);
    await openFrom(ADDRESSES.homeMapped);

    expect(await bursts()).toEqual([{ network: HOME.network, guests: 3 }]);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · deux ouvertures simultanées ne signalent qu’une fois', async () => {
    await openTimes(2, ADDRESSES.public1);

    await Promise.all([openFrom(ADDRESSES.public1), openFrom(ADDRESSES.public1)]);

    expect(await bursts()).toEqual([{ network: `${ADDRESSES.public1}/32`, guests: 4 }]);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · un invité effacé depuis compte toujours', async () => {
    const { user } = await openFrom(ADDRESSES.public1);
    await bench.harness.dataSource.getRepository(User).delete(user.id);

    await openTimes(2, ADDRESSES.public1);

    expect(await bursts()).toEqual([{ network: `${ADDRESSES.public1}/32`, guests: 3 }]);
  });

  it('ADM-10 · classer l’adresse, Visiteur compris, ferme le bandeau et les signalements', async () => {
    await openTimes(2, ADDRESSES.museum);
    const { user } = await openFrom(ADDRESSES.museum);
    const audiences = new AudienceRepositoryPg(bench.harness.dataSource, {});
    expect(await read(audiences, user.id)).toEqual(['visitor', 'no_sign', null]);
    const [{ network }] = await bursts();
    expect(
      (
        await request(bench.app)
          .post(PATH)
          .set(as(owner))
          .send({ network, name: 'Wi-Fi du musée', audience: 'visitor' })
      ).status,
    ).toBe(201);

    expect(await bursts()).toEqual([]);
    expect(await read(audiences, user.id)).toEqual(['visitor', 'network', 'Wi-Fi du musée']);
    setClock(Date.now() + msUntilMidnightUtc());
    await openFrom(ADDRESSES.museum);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · une adresse connue ou non publique n’alerte jamais', async () => {
    await request(bench.app).post(PATH).set(as(owner)).send(HOME);

    await openTimes(13, ADDRESSES.home);
    await openTimes(3, ADDRESSES.docker);

    expect(await bursts()).toEqual([]);
    expect(await signals()).toBe(0);
  });

  it('ADM-10 · une plage retirée par GitHub reste connue pour les invités ouverts avant son retrait', async () => {
    const networks = new KnownNetworkRepositoryPg(bench.harness.dataSource);
    await networks.replaceGithub([ADDRESSES.githubRange], new Date(Date.now() - 3 * HOUR));
    for (let opened = 0; opened < 3; opened += 1) {
      await openedAgo(2 * HOUR, ADDRESSES.githubRunner);
    }
    await networks.replaceGithub([ADDRESSES.githubOtherRange], new Date(Date.now() - HOUR));
    expect(await bursts()).toEqual([]);

    await openTimes(2, ADDRESSES.githubRunner);
    expect(await bursts()).toEqual([]);
    expect(await signals()).toBe(0);

    await openFrom(ADDRESSES.githubRunner);
    expect(await bursts()).toEqual([{ network: `${ADDRESSES.githubRunner}/32`, guests: 3 }]);
    expect(await signals()).toBe(1);
  });

  it('ADM-10 · Sentry ne reçoit jamais l’adresse', async () => {
    await openTimes(3, ADDRESSES.public1);

    expect(await signals()).toBe(1);
    expect(sentry.envelopes.join('\n')).not.toContain(ADDRESSES.public1);
  });

  it('ADM-10 · un admin simple ne voit ni la rafale ni l’adresse', async () => {
    await openTimes(3, ADDRESSES.public1);

    const refused = await fetchNetworks(await bench.account({ role: 'admin' }));

    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.body)).not.toContain(ADDRESSES.public1);
  });

  it('ADM-10 · une alerte en erreur n’empêche pas l’essai de s’ouvrir', async () => {
    jest
      .spyOn(KnownNetworkRepositoryPg.prototype, 'guestBursts')
      .mockRejectedValueOnce(new Error('database down'));

    await openFrom(ADDRESSES.public1);

    expect(await signals()).toBe(0);
  });
});
