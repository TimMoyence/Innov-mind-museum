import { RerankerUnavailableError } from '@modules/chat/domain/ports/reranker.port';
import { KnowledgeRouterService } from '@modules/chat/useCase/knowledge/knowledge-router.service';
import { distinctPages } from '@modules/chat/useCase/web-search/distinct-pages';
import { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';

import { makeMockCache } from '../../helpers/chat/cacheService.fixtures';
import {
  askSite,
  installSiteCounter,
  makeSiteApp,
  makeSiteBench,
} from '../../helpers/chat/site-question.fixtures';

import type { SearchResult } from '@modules/chat/domain/ports/web-search.port';

const makePage = (overrides: Partial<SearchResult> = {}): SearchResult => ({
  url: 'https://example.org/page',
  title: 'Mona Lisa overview',
  snippet: 'A celebrated 16th-century portrait painting.',
  ...overrides,
});

const wikipedia = (url: string, title = 'Wanderer above the Sea of Fog - Wikipedia') =>
  makePage({ url: `https://en.wikipedia.org${url}`, title });

const FIRST_WIKIPEDIA = wikipedia('/wiki/Wanderer_above_the_Sea_of_Fog#Interpretation');
const BLOG = makePage({
  url: 'https://vatican.tistory.com/entry/wanderer',
  title: '안개 바다 위의 방랑자 (Wanderer above the Sea of Fog)',
});
const OPEN_MUSEUM = makePage({
  url: 'https://myopenmuseum.com/en/artwork/wanderer-38045',
  title: 'Wanderer above the Sea of Fog (1818) by Caspar David Friedrich',
});
const MEASURED = [
  FIRST_WIKIPEDIA,
  BLOG,
  wikipedia(
    '/w/index.php?title=Wanderer_above_the_Sea_of_Fog&action=history',
    'Wanderer Above the Sea of Fog - Wikipedia',
  ),
  OPEN_MUSEUM,
  wikipedia('/wiki/en:Wanderer_above_the_Sea_of_Fog', 'Wanderer Above  the Sea of Fog - Wikipedia'),
];

const numbered = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    makePage({ url: `https://site-${index}.example/page`, title: `Page ${index}` }),
  );

const searchWeb = async (pages: SearchResult[]) => {
  const search = jest.fn().mockResolvedValue(pages);
  const router = new KnowledgeRouterService({
    kb: { lookup: jest.fn().mockResolvedValue(null) },
    ws: { search },
    judge: { evaluate: jest.fn().mockResolvedValue({ confidence: 0.1, decision: 'allow' }) },
    reranker: { rerank: jest.fn().mockRejectedValue(new RerankerUnavailableError('disabled')) },
    config: {
      threshold: 0.7,
      kbTimeoutMs: 200,
      judgeTimeoutMs: 500,
      wsTimeoutMs: 1_500,
      rerankTimeoutMs: 800,
    },
  });
  const { facts, sources } = await router.resolve('Wanderer above the Sea of Fog');
  return { facts, urls: sources.map(({ url }) => url), search };
};

describe('CHAT-SRC-1 · une même page web n’apparaît qu’une fois dans les sources', () => {
  it('CHAT-SRC-1 · les cinq résultats mesurés en ligne donnent trois sources et trois faits', async () => {
    const { facts, urls } = await searchWeb(MEASURED);

    expect(urls).toEqual([FIRST_WIKIPEDIA.url, BLOG.url, OPEN_MUSEUM.url]);
    expect(facts).toHaveLength(3);
    expect(facts.filter((fact) => fact.includes('- Wikipedia'))).toHaveLength(1);
  });

  it('CHAT-SRC-1 · un sixième résultat distinct prend une place libérée, un musée la première', async () => {
    const sixth = makePage({ url: 'https://www.hamburger-kunsthalle.de/w', title: 'Kunsthalle' });

    const { urls } = await searchWeb([...MEASURED, sixth]);

    expect(urls).toEqual([sixth.url, FIRST_WIKIPEDIA.url, BLOG.url, OPEN_MUSEUM.url]);
  });

  it('CHAT-SRC-1 · dix résultats distincts sont demandés, cinq sont gardés', async () => {
    const { facts, urls, search } = await searchWeb(numbered(10));

    expect(search.mock.calls[0]?.[0]).toMatchObject({ maxResults: 10 });
    expect(urls).toHaveLength(5);
    expect(facts).toHaveLength(5);
  });

  it.each([
    [
      'deux titres différents sur un même site',
      [makePage(), makePage({ url: 'https://example.org/other', title: 'Another page' })],
      2,
    ],
    [
      'un même titre sur deux sites',
      [makePage(), makePage({ url: 'https://louvre.example/mona-lisa' })],
      2,
    ],
    [
      'la version mobile du même site',
      [
        makePage({ url: 'https://en.wikipedia.org/wiki/Mona_Lisa' }),
        makePage({ url: 'https://en.m.wikipedia.org/wiki/Mona_Lisa' }),
      ],
      1,
    ],
    [
      'le même site avec et sans www',
      [
        makePage({ url: 'https://louvre.fr/mona-lisa' }),
        makePage({ url: 'https://www.louvre.fr/fr/mona-lisa' }),
      ],
      1,
    ],
  ])('CHAT-SRC-1 · %s', async (_label, pages, expected) => {
    const { urls } = await searchWeb(pages);

    expect(urls).toEqual(pages.slice(0, expected).map(({ url }) => url));
  });

  it('CHAT-SRC-1 · la première occurrence citable est gardée', async () => {
    const tooShort = makePage({ url: 'https://example.org/short', snippet: 'Too short' });

    expect((await searchWeb([tooShort, makePage()])).urls).toEqual([makePage().url]);
    expect((await searchWeb([tooShort])).urls).toEqual([]);
  });

  it('CHAT-SRC-1 · un long extrait reste citable, et sa page reste la première', async () => {
    const long = makePage({ url: 'https://example.org/long', snippet: 'a'.repeat(800) });

    expect((await searchWeb([long, makePage()])).urls).toEqual([long.url]);
  });

  it('CHAT-SRC-1 · sans titre ni adresse lisible, un résultat n’est le doublon de personne', () => {
    const pages = [
      makePage({ title: '' }),
      makePage({ title: '' }),
      makePage({ url: 'not a url' }),
      makePage({ url: 'not a url' }),
    ];

    expect(distinctPages(pages)).toHaveLength(4);
  });

  it('CHAT-SRC-1 · une question du site remplit les places libérées', async () => {
    installSiteCounter();
    const bench = makeSiteBench();
    const available = [...MEASURED, ...numbered(3)];
    bench.search.mockImplementation(({ maxResults }) =>
      Promise.resolve(available.slice(0, maxResults ?? 5)),
    );

    const response = await askSite(makeSiteApp(bench.service));

    expect(response.status).toBe(200);
    expect(response.body.sources.map(({ url }: { url: string }) => url)).toEqual([
      FIRST_WIKIPEDIA.url,
      BLOG.url,
      OPEN_MUSEUM.url,
      'https://site-0.example/page',
      'https://site-1.example/page',
    ]);
  });

  it('CHAT-SRC-1 · une liste de 5 gardée ne répond pas à une demande de 10', async () => {
    const search = jest.fn(({ maxResults }: { maxResults?: number }) =>
      Promise.resolve(numbered(maxResults ?? 5)),
    );
    const service = new WebSearchService(
      { search },
      { timeoutMs: 1_000, cacheTtlSeconds: 300, maxResults: 5 },
      makeMockCache(),
    );

    expect(await service.searchRaw('Mona Lisa')).toHaveLength(5);
    expect(await service.searchRaw('Mona Lisa', 300, 10)).toHaveLength(10);
    expect(await service.searchRaw(' mona lisa ', 300, 10)).toHaveLength(10);
    expect(search.mock.calls.map(([{ maxResults }]) => maxResults)).toEqual([5, 10]);
  });
});
