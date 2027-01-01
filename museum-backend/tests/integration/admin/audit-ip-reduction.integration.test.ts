import { verifyAuditChain, type AuditChainRow } from '@shared/audit/audit-chain';
import { runAuditIpAnonymizer } from '@shared/audit/audit-ip-anonymizer.job';
import { AuditLog } from '@shared/audit/auditLog.entity';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { monthsAgo, seedPerson, seedTrace } from 'tests/helpers/admin/audience.fixtures';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const IPV6 = ADDRESSES.homeIpv6;
const IPV6_REDUCED = ADDRESSES.homeIpv6Reduced;

describeIntegration('ADM-11 · la réduction efface la fin de l’adresse [vraie base]', () => {
  let harness: IntegrationHarness;
  let person: number;

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
  });

  beforeEach(async () => {
    await harness.reset();
    person = await seedPerson(harness.dataSource);
  });

  const kept = async (): Promise<string[]> => {
    const rows = await harness.dataSource.query<{ ip: string }[]>(
      'SELECT host(ip) AS ip FROM audit_logs ORDER BY created_at, id',
    );
    return rows.map(({ ip }) => ip);
  };

  it.each([
    [IPV6, IPV6_REDUCED],
    [`${IPV6}/64`, IPV6_REDUCED],
    [ADDRESSES.home, ADDRESSES.homeReduced],
    [ADDRESSES.homeMapped, ADDRESSES.homeReduced],
  ])('ADM-11 · %s vieille de 14 mois devient %s', async (ip, reduced) => {
    await seedTrace(harness.dataSource, person, ip, monthsAgo(14));

    expect(await runAuditIpAnonymizer(harness.dataSource)).toEqual({ anonymized: 1 });

    expect(await kept()).toEqual([reduced]);
  });

  it('ADM-11 · chaque passage avance jusqu’à la dernière ligne', async () => {
    const start = monthsAgo(14).getTime();
    for (const [index, ip] of [ADDRESSES.public1, ADDRESSES.public2, ADDRESSES.public3].entries()) {
      await seedTrace(harness.dataSource, person, ip, new Date(start + index));
    }

    expect(await runAuditIpAnonymizer(harness.dataSource, 2)).toEqual({ anonymized: 2 });
    expect(await runAuditIpAnonymizer(harness.dataSource, 2)).toEqual({ anonymized: 1 });
    expect(await runAuditIpAnonymizer(harness.dataSource, 2)).toEqual({ anonymized: 0 });

    expect(await kept()).toEqual([
      ADDRESSES.publicReduced,
      ADDRESSES.publicReduced,
      ADDRESSES.publicReduced,
    ]);
  });

  it('ADM-11 · une ligne de 12 mois garde son adresse, et la chaîne reste valide', async () => {
    await seedTrace(harness.dataSource, person, IPV6, monthsAgo(14));
    await seedTrace(harness.dataSource, person, ADDRESSES.home, monthsAgo(12));

    await runAuditIpAnonymizer(harness.dataSource);

    expect(await kept()).toEqual([IPV6_REDUCED, ADDRESSES.home]);
    const chain = await harness.dataSource
      .getRepository(AuditLog)
      .find({ order: { createdAt: 'ASC' } });
    expect(verifyAuditChain(chain as AuditChainRow[])).toMatchObject({ valid: true, checked: 2 });
  });
});
