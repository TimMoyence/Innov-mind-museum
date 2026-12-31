import { LlmCostCircuitBreaker } from '@modules/chat/adapters/secondary/llm/llm-cost-circuit-breaker';
import { __setStoreForTest } from '@modules/chat/useCase/guardrail/guardrail-budget';
import { reserveSiteQuestion } from '@modules/chat/useCase/site/site-question.quota';
import { env } from '@src/config/env';

import { buildChatTestService } from '../../helpers/chat/chatTestApp';
import {
  askSite,
  installSiteCounter,
  makeSiteApp,
  makeSiteBench,
  makeSiteQuestion,
} from '../../helpers/chat/site-question.fixtures';

const reserveFromDistinctAddresses = async (count: number): Promise<number> => {
  const outcomes = await Promise.allSettled(
    Array.from(
      { length: count },
      async (_, index) =>
        await reserveSiteQuestion(`10.0.${String(index >> 8)}.${String(index & 255)}`),
    ),
  );
  return outcomes.filter(({ status }) => status === 'fulfilled').length;
};

describe('SITE-DIRECT-3 · le plafond quotidien du site', () => {
  let counter: ReturnType<typeof installSiteCounter>;

  beforeEach(() => {
    counter = installSiteCounter();
  });

  afterEach(() => {
    __setStoreForTest(null);
    jest.restoreAllMocks();
  });

  it('SITE-DIRECT-3 · 1 000 questions passent, la 1 001e est fermée et l’app répond toujours', async () => {
    const bench = makeSiteBench();
    const app = makeSiteApp(bench.service);
    expect(await reserveFromDistinctAddresses(999)).toBe(999);
    expect((await askSite(app)).status).toBe(200);

    const closed = await askSite(app, makeSiteQuestion(), '203.0.113.8');

    expect(closed.status).toBe(503);
    expect(closed.body.error.code).toBe('SITE_QUESTIONS_CLOSED');
    expect(bench.answers).toHaveLength(1);

    const chat = buildChatTestService();
    const session = await chat.createSession({ userId: 7, locale: 'fr' });
    const answer = await chat.postMessage(session.id, { text: 'Qui a peint ce tableau ?' }, 'r', 7);
    expect(answer.message.text).toBe('Synthetic assistant response');
  });

  it('SITE-DIRECT-3 · 1 100 questions simultanées de 1 100 adresses : 1 000 passent', async () => {
    expect(await reserveFromDistinctAddresses(1_100)).toBe(1_000);
  });

  it('SITE-DIRECT-3 · dix questions d’une adresse prennent trois unités du plafond', async () => {
    const app = makeSiteApp(makeSiteBench().service);
    for (let sent = 0; sent < 10; sent += 1) await askSite(app);

    expect(await reserveFromDistinctAddresses(1_100)).toBe(997);
  });

  it('SITE-DIRECT-3 · une question mal formée ne prend rien au plafond', async () => {
    const app = makeSiteApp(makeSiteBench().service);
    expect((await askSite(app, makeSiteQuestion({ consent: false }))).status).toBe(400);

    expect(await reserveFromDistinctAddresses(1_100)).toBe(1_000);
  });

  it('SITE-DIRECT-3 · plafond atteint, une adresse à sa limite lit sa limite, pas la fermeture', async () => {
    const app = makeSiteApp(makeSiteBench().service);
    for (let sent = 0; sent < 3; sent += 1) await askSite(app);
    await reserveFromDistinctAddresses(1_100);

    expect((await askSite(app)).body.error.code).toBe('DAILY_LIMIT_REACHED');
  });

  it('SITE-DIRECT-3 · l’arrêt général de l’IA ferme le direct', async () => {
    jest.replaceProperty(env.llm, 'costGuard', { ...env.llm.costGuard, killSwitch: true });
    const bench = makeSiteBench();

    const response = await askSite(makeSiteApp(bench.service));

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('SITE_QUESTIONS_CLOSED');
    expect(bench.answers).toEqual([]);
  });

  it('SITE-DIRECT-3 · Redis injoignable ferme le direct, sans repli en mémoire', async () => {
    counter.state.down = true;
    const bench = makeSiteBench();

    const response = await askSite(makeSiteApp(bench.service));

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('SITE_QUESTIONS_CLOSED');
    expect(bench.answers).toEqual([]);
  });

  it('SITE-DIRECT-3 · deux questions sur la même œuvre ne lancent qu’une recherche sur le web', async () => {
    const bench = makeSiteBench({
      web: [{ url: 'https://example.org/ronde', title: 'La Ronde', snippet: 'Peinte en 1642.' }],
    });
    const app = makeSiteApp(bench.service);

    await askSite(app, makeSiteQuestion({ question: 'Qui l’a peint ?' }));
    await askSite(app, makeSiteQuestion({ question: 'En quelle année ?' }));

    expect(bench.answers).toHaveLength(2);
    expect(bench.answers[1]).toContain('Peinte en 1642.');
    expect(bench.search).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'trouvée, 23 h plus tard',
      [{ url: 'https://example.org/r', title: 'R', snippet: 'S' }],
      23,
      1,
    ],
    [
      'trouvée, 25 h plus tard',
      [{ url: 'https://example.org/r', title: 'R', snippet: 'S' }],
      25,
      2,
    ],
    ['vide, 2 h plus tard', [], 2, 2],
  ])(
    'SITE-DIRECT-3 · recherche %s : la page trouvée sert 24 heures',
    async (_, web, hours, searches) => {
      const bench = makeSiteBench({ web });
      const app = makeSiteApp(bench.service);
      const start = Date.now();

      await askSite(app, makeSiteQuestion({ question: 'Qui l’a peint ?' }));
      jest.spyOn(Date, 'now').mockReturnValue(start + hours * 3_600_000);
      await askSite(app, makeSiteQuestion({ question: 'En quelle année ?' }));

      expect(bench.answers).toHaveLength(2);
      expect(bench.search).toHaveBeenCalledTimes(searches);
    },
  );

  it('SITE-DIRECT-3 · ni le disjoncteur de coût ni le budget du juge de l’app ne sont touchés', async () => {
    const budget = {
      recordCost: jest.fn(() => Promise.resolve()),
      cumulativeCents: jest.fn(() => Promise.resolve(Number.POSITIVE_INFINITY)),
      reset: jest.fn(() => Promise.resolve()),
    };
    __setStoreForTest(budget);
    const charge = jest.spyOn(LlmCostCircuitBreaker.prototype, 'recordCharge');
    const bench = makeSiteBench();
    const question = 'Pourquoi le capitaine tend-il la main vers le lieutenant en jaune ?';

    const response = await askSite(makeSiteApp(bench.service), makeSiteQuestion({ question }));

    expect(response.status).toBe(200);
    expect(bench.judged).toHaveLength(1);
    expect(budget.recordCost).not.toHaveBeenCalled();
    expect(charge).not.toHaveBeenCalled();
  });
});
