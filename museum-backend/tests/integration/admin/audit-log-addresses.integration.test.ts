import request from 'supertest';

import ADDRESSES from 'tests/fixtures/addresses.json';
import { seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { as, GuestBench } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

describeIntegration('ADM-13 · le journal réserve les adresses au super admin [vraie base]', () => {
  let bench: GuestBench;
  let person: number;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
    person = await seedPerson(bench.harness.dataSource, { ip: ADDRESSES.google });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  it.each([
    ['super_admin', ADDRESSES.google],
    ['admin', null],
  ] as const)('ADM-13 · le rôle %s lit l’adresse %s', async (role, ip) => {
    const reader = await bench.account({ role });

    const journal = await request(bench.app)
      .get(`/api/admin/audit-logs?actorId=${String(person)}`)
      .set(as(reader));

    expect(journal.status).toBe(200);
    expect((journal.body as { data: unknown[] }).data).toEqual([
      expect.objectContaining({ actorId: person, action: 'AUTH_REGISTER', ip }),
    ]);
  });
});
