import fc from 'fast-check';

import {
  makeNext,
  makePartialRequest,
  makePartialResponse,
} from '../../helpers/http/express-mock.helpers';
import { InMemoryLlmCostCounter } from 'tests/helpers/llm-cost-guard/in-memory-llm-cost-counter';

import type { DataSource } from 'typeorm';

const GUIDE = 'gpt-6.1-terra';
const JUDGE = 'gpt-4o-mini';

const built: Record<string, unknown>[] = [];
const asked: { model: unknown; section: string | undefined }[] = [];
const chatDeps: { llmJudge?: (message: string) => Promise<unknown> }[] = [];

jest.mock('dotenv', () => ({ config: jest.fn() }));

jest.mock('@langchain/openai', () => ({
  ChatOpenAI: jest.fn().mockImplementation((config: Record<string, unknown>) => {
    built.push(config);
    return {
      withStructuredOutput: (_schema: unknown, options?: { name?: string }) => ({
        invoke: () => {
          asked.push({ model: config.model, section: options?.name });
          return Promise.resolve(
            options?.name === 'JudgeDecision'
              ? { decision: 'allow', confidence: 0.95 }
              : { text: 'Une réponse du guide.' },
          );
        },
      }),
    };
  }),
}));

jest.mock('@modules/chat/useCase/orchestration/chat.service', () => ({
  ChatService: jest.fn().mockImplementation((deps: (typeof chatDeps)[number]) => {
    chatDeps.push(deps);
    return {};
  }),
}));

jest.mock('@modules/chat/adapters/secondary/search/wikidata.client', () => ({
  WikidataClient: jest.fn().mockImplementation(() => ({
    lookup: jest.fn().mockResolvedValue(null),
    lookupOrThrow: jest.fn().mockResolvedValue(null),
  })),
  WikidataTransientError: class extends Error {},
}));

jest.mock('@modules/chat/adapters/secondary/search/fallback-search.provider', () => ({
  FallbackSearchProvider: jest.fn().mockImplementation(() => ({
    search: jest.fn().mockResolvedValue([]),
  })),
}));

const originalEnv = { ...process.env };

const configure = (values: Record<string, string>): void => {
  jest.resetModules();
  process.env = {
    ...originalEnv,
    LLM_PROVIDER: 'openai',
    LLM_MODEL: '',
    OPENAI_USER_DAILY_USD_CAP: '',
    OPENAI_API_KEY: 'sk-test',
    EXTRACTION_WORKER_ENABLED: 'false',
    ...values,
  };
  built.length = 0;
  asked.length = 0;
  chatDeps.length = 0;
};

const support = () => import('@modules/chat/adapters/secondary/llm/langchain-orchestrator-support');
const pricing = () => import('@modules/chat/adapters/secondary/llm/llm-cost-pricing');

const buildChat = async () => {
  const { ChatModule } = await import('@modules/chat/chat-module');
  const module = new ChatModule();
  const chat = module.build({
    getRepository: jest.fn().mockReturnValue({ find: jest.fn().mockResolvedValue([]) }),
  } as unknown as DataSource);
  module.stopArtKeywordsRefresh();
  return chat;
};

const openGuard = async () => {
  const { llmCostGuard, setLlmCostCounter } =
    await import('@shared/middleware/llm-cost-guard.middleware');
  const counter = new InMemoryLlmCostCounter();
  const charges = jest.spyOn(counter, 'increment');
  setLlmCostCounter(counter);
  const send = async (path: string): Promise<unknown> => {
    const next = makeNext();
    llmCostGuard(
      makePartialRequest({
        method: 'POST',
        user: { id: 'visiteur' },
        baseUrl: '/api/chat/sessions/s1',
        path,
        originalUrl: `/api/chat/sessions/s1${path}`,
      }),
      makePartialResponse(),
      next,
    );
    await new Promise<void>((resolve) => setImmediate(resolve));
    return (next as jest.Mock).mock.calls[0][0];
  };
  return { charged: () => charges.mock.calls.map(([, , dollars]) => dollars), send };
};

describe('GUI-3 · le modèle du guide et celui du juge', () => {
  beforeEach(() => {
    configure({});
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('GUI-3 · sans réglage, le guide est gpt-6.1-terra, à raisonnement court et sans température', async () => {
    (await support()).toModel();

    expect(built).toHaveLength(1);
    expect(built[0]).toMatchObject({ model: GUIDE, reasoning: { effort: 'low' } });
    expect(built[0]).not.toHaveProperty('temperature');
  });

  it('GUI-3 · un modèle sans raisonnement garde sa température', async () => {
    configure({ LLM_MODEL: 'gpt-4o', LLM_TEMPERATURE: '0.3' });
    (await support()).toModel();

    expect(built[0]).toMatchObject({ model: 'gpt-4o', temperature: 0.3 });
    expect(built[0]).not.toHaveProperty('reasoning');
  });

  it('GUI-2 · une audiodescription de 400 mots a le temps et la place d’être écrite', async () => {
    const { env } = await import('@src/config/env');

    expect(Math.min(env.llm.timeoutMs, env.llm.timeoutSummaryMs)).toBeGreaterThanOrEqual(20_000);
    expect(env.llm.totalBudgetMs).toBeGreaterThan(env.llm.timeoutSummaryMs);
    expect(env.llm.maxOutputTokens).toBeGreaterThanOrEqual(1_200);
  });

  it('GUI-3 · chez un autre fournisseur, le juge suit le modèle réglé', async () => {
    configure({
      LLM_PROVIDER: 'deepseek',
      DEEPSEEK_API_KEY: 'ds-test',
      LLM_MODEL: 'deepseek-chat',
    });
    (await support()).toJudgeModel();

    expect(built).toEqual([expect.objectContaining({ model: 'deepseek-chat' })]);
  });

  it('GUI-3 · le garde-fou de l’app et le juge de recherche restent sur gpt-4o-mini', async () => {
    const chat = await buildChat();
    await chatDeps[0].llmJudge?.('Qui a peint ce tableau ?');
    await chat.knowledgeRouter?.resolve('Une œuvre inconnue');

    expect(asked).toEqual([
      { model: JUDGE, section: 'JudgeDecision' },
      { model: JUDGE, section: 'JudgeDecision' },
    ]);
  });

  it('GUI-3 · le site répond avec gpt-6.1-terra et juge avec gpt-4o-mini', async () => {
    await (
      await buildChat()
    ).siteQuestionService?.ask({
      artwork: 'night-watch',
      question: 'Pourquoi ce tableau est-il si sombre alors que la scène se passe en plein jour ?',
      locale: 'fr',
    });

    expect(asked).toHaveLength(2);
    expect(asked).toEqual(
      expect.arrayContaining([
        { model: JUDGE, section: 'JudgeDecision' },
        { model: GUIDE, section: 'MainAssistantOutput' },
      ]),
    );
  });
});

describe('GUI-3 · le coût du guide', () => {
  beforeEach(() => {
    configure({});
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('GUI-3 · 1 000 jetons lus et 1 000 écrits coûtent 0,6 centime, estimés à 1', async () => {
    const { PRICING, estimateCostCents, BYTES_PER_TOKEN } = await pricing();

    expect(PRICING).toHaveProperty([GUIDE], { inputPer1kCents: 0.1, outputPer1kCents: 0.5 });
    expect(estimateCostCents(1_000 * BYTES_PER_TOKEN, GUIDE, 1_000)).toBe(1);
  });

  it('GUI-3 · le forfait suit le tarif : 0,006 $ écrit, 0,016 $ vocal', async () => {
    const { charged, send } = await openGuard();
    await send('/messages');
    await send('/audio');

    expect(charged()).toEqual([0.006, 0.016]);
  });

  it('GUI-3 · le 100e message du jour passe sous le plafond de 1 $', async () => {
    const { send } = await openGuard();
    const outcomes: unknown[] = [];
    for (let message = 0; message < 100; message += 1) outcomes.push(await send('/messages'));

    expect(outcomes).toEqual(Array.from({ length: 100 }, () => undefined));
  });

  it('GUI-3 · quel que soit le mélange, personne ne dépasse 1 $ par jour', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom('/messages', '/audio', '/tts'), { maxLength: 300 }),
        async (paths) => {
          const { charged, send } = await openGuard();
          for (const path of paths) await send(path);
          const spent = charged().reduce((sum, dollars) => sum + dollars, 0);
          const refused = charged().length < paths.length;

          expect(spent).toBeLessThanOrEqual(1 + 1e-9);
          expect(refused && spent < 1 - 0.016).toBe(false);
        },
      ),
      { numRuns: 25 },
    );
  });

  it('GUI-3 · l’estimation ne descend jamais sous le vrai prix', async () => {
    const { estimateCostCents, BYTES_PER_TOKEN } = await pricing();
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200_000 }),
        fc.integer({ min: 0, max: 20_000 }),
        (read, written) => {
          const estimate = estimateCostCents(read * BYTES_PER_TOKEN, GUIDE, written);
          const real = read === 0 ? 0 : (read * 0.1 + written * 0.5) / 1_000;

          expect(estimate).toBeGreaterThanOrEqual(real - 1e-9);
          expect(estimate).toBeLessThan(real + 1 + 1e-9);
        },
      ),
    );
  });
});
