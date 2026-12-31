import { RerankerUnavailableError } from '@modules/chat/domain/ports/reranker.port';
import { KnowledgeRouterService } from '@modules/chat/useCase/knowledge/knowledge-router.service';

import { buildChatTestService } from '../../helpers/chat/chatTestApp';

import type { CitationSource } from '@modules/chat/domain/chat.types';
import type { SearchResult } from '@modules/chat/domain/ports/web-search.port';

const USER_ID = 7;
const PAGES: SearchResult[] = [
  {
    url: 'https://www.nationalgallery.org.uk/arnolfini',
    title: 'The Arnolfini Portrait',
    snippet: 'The mirror reflects two figures standing in the doorway.',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Arnolfini_Portrait',
    title: 'Arnolfini Portrait',
    snippet: 'The signature is written on the wall above the mirror.',
  },
  {
    url: 'https://example.org/arnolfini',
    title: 'A closer look',
    snippet: 'The little dog has no reflection in the convex mirror.',
  },
];
const asSource = ({ url, title, snippet }: SearchResult): CitationSource => ({
  url,
  type: 'web',
  title,
  quote: snippet,
});
const WIKIDATA: CitationSource = {
  url: 'https://www.wikidata.org/wiki/Q220859',
  type: 'wikidata',
  title: 'The Arnolfini Portrait',
  quote: 'Artist: Jan van Eyck.',
};
const FACTS = {
  qid: 'Q220859',
  title: 'The Arnolfini Portrait',
  artist: 'Jan van Eyck',
  date: '1434',
};

const bench = (web: () => Promise<SearchResult[]>, known = true) => {
  const search = jest.fn(web);
  const evaluate = jest.fn().mockResolvedValue({ confidence: 0.95, decision: 'allow' });
  const router = new KnowledgeRouterService({
    kb: { lookup: () => Promise.resolve(known ? FACTS : null) },
    ws: { search },
    judge: { evaluate },
    reranker: { rerank: () => Promise.reject(new RerankerUnavailableError('off')) },
    config: {
      threshold: 0.7,
      kbTimeoutMs: 200,
      judgeTimeoutMs: 500,
      wsTimeoutMs: 1_500,
      rerankTimeoutMs: 800,
    },
  });
  return { evaluate, router, search };
};

const shownSources = async (
  cited: CitationSource[] | undefined,
  web = () => Promise.resolve(PAGES),
) => {
  const service = buildChatTestService({
    orchestrator: {
      generate: () =>
        Promise.resolve({
          text: 'Deux silhouettes se cachent dans le miroir.',
          metadata: cited ? { sources: cited } : {},
          degraded: false,
        }),
    },
    knowledgeRouter: bench(web).router,
  });
  const session = await service.createSession({ userId: USER_ID });
  const answer = await service.postMessage(
    session.id,
    { text: 'Que voit-on dans le miroir des Époux Arnolfini ?' },
    undefined,
    USER_ID,
  );
  expect(answer.message.text).toContain('miroir');
  if (!answer.metadata.sources) expect(answer.metadata).not.toHaveProperty('sources');
  return answer.metadata.sources;
};

describe('GUI-4 · Wikidata et le web ensemble', () => {
  it('GUI-4 · une œuvre reconnue apporte ses faits et 3 pages', async () => {
    const { evaluate, router, search } = bench(() => Promise.resolve(PAGES));
    const result = await router.resolve('Les Époux Arnolfini');

    expect(search).toHaveBeenCalledTimes(1);
    expect(evaluate).not.toHaveBeenCalled();
    expect(result.source).toBe('wikidata');
    expect(result.facts).toEqual([
      'The Arnolfini Portrait (Wikidata Q220859).',
      'Artist: Jan van Eyck.',
      'Date: 1434.',
      ...PAGES.map(({ title, snippet }) => `${title}: ${snippet}`),
    ]);
    expect(result.sources).toEqual(PAGES.map(asSource));
  });

  it('GUI-4 · le web en panne laisse les faits de Wikidata', async () => {
    const { router, search } = bench(() => Promise.reject(new Error('web en panne')));
    const result = await router.resolve('Les Époux Arnolfini');

    expect(search).toHaveBeenCalledTimes(1);
    expect(result.facts).toEqual([
      'The Arnolfini Portrait (Wikidata Q220859).',
      'Artist: Jan van Eyck.',
      'Date: 1434.',
    ]);
    expect(result.sources).toEqual([]);
  });

  it('GUI-4 · une œuvre inconnue de Wikidata garde la règle actuelle', async () => {
    const { evaluate, router, search } = bench(() => Promise.resolve(PAGES), false);
    const result = await router.resolve('Une œuvre connue du modèle');

    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(search).not.toHaveBeenCalled();
    expect(result.source).toBe('none');
  });

  it('GUI-4 · aucune page citée → les 3 pages', async () => {
    expect(await shownSources(undefined)).toEqual(PAGES.map(asSource));
  });

  it('GUI-4 · une page citée → cette page', async () => {
    expect(await shownSources([asSource(PAGES[1])])).toEqual([asSource(PAGES[1])]);
  });

  it.each<[string, CitationSource]>([
    ['par son type', WIKIDATA],
    ['par son adresse', { ...WIKIDATA, type: 'web' }],
  ])('GUI-4 · Wikidata cité seul, reconnu %s → les 3 pages', async (_case, cited) => {
    expect(await shownSources([cited])).toEqual(PAGES.map(asSource));
  });

  it.each([
    ['trouvée par Wikidata', true],
    ['inconnue de Wikidata', false],
  ])(
    'GUI-4 · une page wikidata.org trouvée par le web n’est jamais une source, œuvre %s',
    async (_case, known) => {
      const wikidataPage = { url: WIKIDATA.url, title: WIKIDATA.title, snippet: 'Painting, 1434.' };
      const { evaluate, router } = bench(() => Promise.resolve([wikidataPage, ...PAGES]), known);
      evaluate.mockResolvedValue({ confidence: 0.1, decision: 'review' });
      const result = await router.resolve('Les Époux Arnolfini');

      expect(result.sources).toEqual(PAGES.map(asSource));
      expect(result.facts.join()).not.toContain(wikidataPage.snippet);
    },
  );

  const invented = (quote: string): CitationSource => ({
    url: 'https://invente.example/x',
    type: 'web',
    title: 'Une page jamais reçue',
    quote,
  });

  it('GUI-4 · un fait de Wikidata cité avec une adresse inventée → les 3 pages reçues', async () => {
    expect(await shownSources([invented('Artist: Jan van Eyck.')])).toEqual(PAGES.map(asSource));
  });

  it('GUI-4 · une phrase reçue, citée avec une adresse inventée → la page d’où elle vient', async () => {
    expect(await shownSources([invented(PAGES[1].snippet)])).toEqual([asSource(PAGES[1])]);
  });

  it('GUI-4 · une adresse inventée et le web en panne → aucune source', async () => {
    expect(
      await shownSources([invented('Artist: Jan van Eyck.')], () =>
        Promise.reject(new Error('web en panne')),
      ),
    ).toBeUndefined();
  });

  it.each(['The Arnolfini Portrait', 'Jan van Eyck'])(
    'GUI-4 · Wikidata cité seul par « %s », aussi écrit dans une page → les 3 pages',
    async (quote) => {
      const [first, ...others] = PAGES;
      const pages = [{ ...first, snippet: `${first.snippet} Painted by Jan van Eyck.` }, ...others];
      const web = () => Promise.resolve(pages);

      expect(await shownSources([{ ...WIKIDATA, quote }], web)).toEqual(pages.map(asSource));
    },
  );

  it('GUI-4 · Wikidata et une page cités → cette page seule', async () => {
    const cited = [{ ...WIKIDATA, quote: 'The Arnolfini Portrait' }, asSource(PAGES[2])];
    expect(await shownSources(cited)).toEqual([asSource(PAGES[2])]);
  });

  it('GUI-4 · une page citée par son adresse, sa phrase aussi écrite dans une autre → cette page seule', async () => {
    const cited = { ...asSource(PAGES[1]), quote: 'Arnolfini Portrait' };
    expect(await shownSources([cited])).toEqual([asSource(PAGES[1])]);
  });

  it('GUI-4 · la phrase d’une page, citée avec l’adresse d’une autre page reçue → la page d’où vient la phrase', async () => {
    const cited = { ...asSource(PAGES[0]), url: PAGES[1].url };
    expect(await shownSources([cited])).toEqual([asSource(PAGES[0])]);
  });

  it('GUI-4 · une page reçue, citée par son adresse mais étiquetée wikidata → cette page seule', async () => {
    const cited: CitationSource = { ...asSource(PAGES[1]), type: 'wikidata' };
    expect(await shownSources([cited])).toEqual([asSource(PAGES[1])]);
  });

  it('GUI-4 · une page trop longue : le guide ne reçoit que le texte vérifiable', async () => {
    const long = { ...PAGES[0], title: 'T'.repeat(320), snippet: `${'s'.repeat(560)} fin.` };
    const { facts, sources } = await bench(() => Promise.resolve([long])).router.resolve('Œuvre');

    expect(sources).toHaveLength(1);
    expect(facts.at(-1)).toBe(`${sources[0].title}: ${sources[0].quote}`);
  });

  it('GUI-4 · Wikidata cité et le web en panne → aucune source, réponse donnée', async () => {
    expect(
      await shownSources([WIKIDATA], () => Promise.reject(new Error('web en panne'))),
    ).toBeUndefined();
  });
});
