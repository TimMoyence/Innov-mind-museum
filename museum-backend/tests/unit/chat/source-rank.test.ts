import { RerankerUnavailableError } from '@modules/chat/domain/ports/reranker.port';
import { KnowledgeRouterService } from '@modules/chat/useCase/knowledge/knowledge-router.service';
import { rankPages } from '@modules/chat/useCase/web-search/source-rank';

const page = (host: string, path = 'page') => ({
  url: `https://${host}/${path}`,
  title: `${host} ${path}`,
  snippet: `Une phrase assez longue tirée de ${host}, ${path}.`,
});
const hosts = (pages: { url: string }[]) => pages.map(({ url }) => new URL(url).hostname);
const ranked = (...names: string[]) => hosts(rankPages(names.map((name) => page(name))));

const searched = async (names: string[]) => {
  const router = new KnowledgeRouterService({
    kb: { lookup: () => Promise.resolve(null) },
    ws: { search: () => Promise.resolve(names.map((name) => page(name))) },
    judge: { evaluate: () => Promise.resolve({ confidence: 0, decision: 'review' }) },
    reranker: { rerank: () => Promise.reject(new RerankerUnavailableError('off')) },
    config: {
      threshold: 0.7,
      kbTimeoutMs: 200,
      judgeTimeoutMs: 500,
      wsTimeoutMs: 1_500,
      rerankTimeoutMs: 800,
    },
  });
  return hosts((await router.resolve('La Joconde')).sources);
};

describe('GUI-5 · l’ordre des sources', () => {
  it('GUI-5 · le musée, puis la référence, puis l’encyclopédie pour enfants', () => {
    expect(ranked('fr.vikidia.org', 'fr.wikipedia.org', 'www.louvre.fr')).toEqual([
      'www.louvre.fr',
      'fr.wikipedia.org',
      'fr.vikidia.org',
    ]);
  });

  it('GUI-5 · un site inconnu passe entre la référence et les enfants', () => {
    expect(ranked('fr.vikidia.org', 'blog.example.com', 'fr.wikipedia.org')).toEqual([
      'fr.wikipedia.org',
      'blog.example.com',
      'fr.vikidia.org',
    ]);
  });

  it.each(['collections.louvre.fr', 'COLLECTIONS.LOUVRE.FR', 'www.metmuseum.org'])(
    'GUI-5 · %s est un musée',
    (host) => {
      expect(ranked('fr.wikipedia.org', host)[0]).toBe(host.toLowerCase());
    },
  );

  it.each(['fr.m.wikipedia.org', 'www.britannica.com'])('GUI-5 · %s est une référence', (host) => {
    expect(ranked('blog.example.com', host)[0]).toBe(host);
  });

  it('GUI-5 · l’édition pour enfants d’une référence reste pour enfants', () => {
    expect(ranked('kids.britannica.com', 'blog.example.com')[0]).toBe('blog.example.com');
  });

  it.each(['louvre.fr.exemple.com', 'faux-louvre.fr'])('GUI-5 · %s n’est pas un musée', (host) => {
    expect(ranked('fr.wikipedia.org', host)).toEqual(['fr.wikipedia.org', host]);
  });

  it('GUI-5 · à rang égal, l’ordre de pertinence reste', () => {
    expect(ranked('www.musee-orsay.fr', 'www.louvre.fr', 'a.example.com', 'b.example.com')).toEqual(
      ['www.musee-orsay.fr', 'www.louvre.fr', 'a.example.com', 'b.example.com'],
    );
  });

  it('GUI-5 · une adresse illisible passe avec les sites inconnus', () => {
    expect(
      rankPages([page('fr.vikidia.org'), { url: 'pas une adresse' }]).map(({ url }) => url),
    ).toEqual(['pas une adresse', 'https://fr.vikidia.org/page']);
  });

  it('GUI-5 · aucune page → aucune page', () => {
    expect(rankPages([])).toEqual([]);
  });

  it('GUI-5 · de 6 pages, les 5 gardées laissent Vikidia', async () => {
    expect(
      await searched([
        'fr.vikidia.org',
        'a.example.com',
        'b.example.com',
        'c.example.com',
        'fr.wikipedia.org',
        'www.louvre.fr',
      ]),
    ).toEqual([
      'www.louvre.fr',
      'fr.wikipedia.org',
      'a.example.com',
      'b.example.com',
      'c.example.com',
    ]);
  });

  it('GUI-5 · Vikidia seule trouvée reste une source', async () => {
    expect(await searched(['fr.vikidia.org'])).toEqual(['fr.vikidia.org']);
  });
});
