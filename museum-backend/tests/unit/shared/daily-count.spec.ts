import { countNetworkToday, countToday, hashIp } from '@shared/rate-limit/daily-count';
import { _resetRedisStore } from '@shared/middleware/rate-limit.middleware';
import { installSiteCounter } from 'tests/helpers/chat/site-question.fixtures';

const VISITOR = '203.0.113.7';

describe('compteurs du jour', () => {
  afterEach(() => {
    _resetRedisStore();
  });

  it('compte par compteur et par jour UTC', async () => {
    const { counts } = installSiteCounter();

    expect(await countToday('essai')).toBe(1);
    expect(await countToday('essai')).toBe(2);
    expect(await countToday('site')).toBe(1);
    expect([...counts.keys()][0]).toMatch(/essai:\d{4}-\d{2}-\d{2}$/);
  });

  it('sans compteur, ou compteur en panne → null', async () => {
    expect(await countToday('essai')).toBeNull();
    installSiteCounter().state.down = true;
    expect(await countToday('essai')).toBeNull();
  });

  it('un réseau IPv6 ou une IPv4 encapsulée n’est compté qu’une fois, jamais en clair', async () => {
    const { counts } = installSiteCounter();

    await countNetworkToday('essai', VISITOR);
    expect(await countNetworkToday('essai', `::ffff:${VISITOR}`)).toBe(2);
    await countNetworkToday('essai', '2001:db8:1:2::1');
    expect(await countNetworkToday('essai', '2001:db8:1:2:ffff::9')).toBe(2);
    expect([...counts.keys()].join()).not.toContain(VISITOR);
    expect([...counts.keys()].join()).toContain(hashIp(VISITOR));
  });
});
