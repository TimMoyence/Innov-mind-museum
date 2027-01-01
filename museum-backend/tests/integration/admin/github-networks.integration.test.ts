import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { refreshGithubNetworks } from '@modules/admin/jobs/github-networks.job';
import ADDRESSES from 'tests/fixtures/addresses.json';
import { DAY, read, seedPerson } from 'tests/helpers/admin/audience.fixtures';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const RUNNER = ADDRESSES.githubRunner;
const RANGE = ADDRESSES.githubRange;
const AUTOMATED = ['automated', 'network', 'GitHub'];
const VISITOR = ['visitor', 'no_sign', null];

describeIntegration('ADM-3 · la liste GitHub survit à un échec [vraie base]', () => {
  let harness: IntegrationHarness;
  let audiences: AudienceRepositoryPg;
  let github: jest.SpiedFunction<typeof fetch>;

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
    audiences = new AudienceRepositoryPg(harness.dataSource, {});
  });

  beforeEach(async () => {
    await harness.reset();
    github = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    github.mockRestore();
  });

  const refresh = async (body: unknown, now = new Date(), status = 200): Promise<number> => {
    github.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
    return (await refreshGithubNetworks(harness.dataSource, now)).rowsAffected;
  };

  const audienceFrom = async (ip: string, createdAt = new Date()) =>
    await read(audiences, await seedPerson(harness.dataSource, { ip, createdAt }));

  it('ADM-3 · une réponse complète classe les machines de GitHub', async () => {
    const many = Array.from(
      { length: 7473 },
      (_, index) => `20.${String(index >> 8)}.${String(index & 255)}.0/24`,
    );

    expect(await refresh({ actions: [RANGE, ADDRESSES.githubIpv6Range, ...many] })).toBe(7475);

    expect(github).toHaveBeenCalledWith('https://api.github.com/meta', expect.anything());
    expect(await audienceFrom(RUNNER)).toEqual(AUTOMATED);
  });

  it.each([
    ['une panne', { message: 'down' }, 500],
    ['aucune plage', { actions: [] }, 200],
    ['aucun champ actions', { web: [RANGE] }, 200],
    ['une plage invalide', { actions: [ADDRESSES.elsewhereRange, '300.1.1.1/8'] }, 200],
    ['une plage non textuelle', { actions: [ADDRESSES.elsewhereRange, 7] }, 200],
  ])('ADM-3 · %s laisse la liste de la veille', async (_label, body, status) => {
    await refresh({ actions: [RANGE] });

    await expect(refresh(body, new Date(), status)).rejects.toThrow('github_networks_refused');

    expect(await audienceFrom(RUNNER)).toEqual(AUTOMATED);
    expect(await audienceFrom(ADDRESSES.elsewhere)).toEqual(VISITOR);
  });

  it('ADM-3 · un GitHub injoignable laisse la liste de la veille', async () => {
    await refresh({ actions: [RANGE] });
    github.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));

    await expect(refreshGithubNetworks(harness.dataSource)).rejects.toThrow('timeout');

    expect(await audienceFrom(RUNNER)).toEqual(AUTOMATED);
  });

  it('ADM-3 · une plage retirée vaut encore pour les comptes d’avant', async () => {
    const withdrawal = Date.now() - 5 * DAY;
    const others = { actions: [ADDRESSES.githubOtherRange] };
    await refresh({ actions: [RANGE] }, new Date(withdrawal - 10 * DAY));
    await refresh(others, new Date(withdrawal));
    await refresh(others, new Date(withdrawal + DAY));

    expect(await audienceFrom(RUNNER, new Date(withdrawal - 5 * DAY))).toEqual(AUTOMATED);
    expect(await audienceFrom(RUNNER, new Date(withdrawal + 2 * DAY))).toEqual(VISITOR);

    await refresh({ actions: [RANGE] });

    expect(await audienceFrom(RUNNER)).toEqual(AUTOMATED);
  });
});
