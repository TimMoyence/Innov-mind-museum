import fc from 'fast-check';

import { givenPages } from '@modules/chat/useCase/knowledge/given-pages';
import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { siteNote } from '@modules/knowledge-extraction/domain/web-page/site-grade';
import { PageMemory } from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';
import {
  asSource,
  makeFoundPage,
  makeGuide,
  NOT_ANSWERED,
} from 'tests/helpers/chat/guide.fixtures';
import { setClock } from 'tests/helpers/clock';
import { makeNamedPage } from 'tests/helpers/knowledge-extraction/named-page.fixtures';
import { makeArtworkPage, NOW } from 'tests/helpers/knowledge-extraction/read-page.fixtures';

const WHO = 'Qui a peint Les Époux Arnolfini ?';
const BLOG = 'https://carnet-dart.fr/arnolfini';
const CHILDREN = makeFoundPage('https://vikidia.org/a');
const OTHER = makeFoundPage('https://regards.net/a');
const REFERENCE = makeFoundPage('https://britannica.com/a');
const GALLERY = makeFoundPage('https://nationalgallery.org.uk/a');
const TATE = makeFoundPage('https://tate.org.uk/a');
const FIVE = [CHILDREN, OTHER, REFERENCE, GALLERY, TATE];
const BEST_FIRST = [GALLERY, TATE, REFERENCE, OTHER, CHILDREN];
const GUERNICA = { qid: 'Q175036', title: 'Guernica', artist: 'Pablo Picasso' };
const ARNOLFINI = { title: 'Les Époux Arnolfini', artist: 'Jan van Eyck' };

const urls = (pages: readonly { url: string }[]): string[] => pages.map(({ url }) => url);

const memoryOf = (...kept: (string | { url: string; aliases: string[] })[]): PageMemory =>
  new PageMemory(
    {
      findNamed: () =>
        Promise.resolve(
          kept.map((page) =>
            makeNamedPage(
              makeArtworkPage(typeof page === 'string' ? page : page.url, {
                artist: 'Jan van Eyck',
                description: 'Un chien dans le miroir.',
              }),
              { aliases: typeof page === 'string' ? [] : page.aliases },
            ),
          ),
        ),
    } as never,
    { searchByName: () => Promise.resolve([]) },
  );

describe('MEM-7 · one question, one search, and its pages as sources', () => {
  beforeEach(() => {
    setClock(NOW.getTime());
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('MEM-7 · Wikidata late and the AI sure of itself: the pages given are still shown', async () => {
    const guide = makeGuide({ found: FIVE, wikidata: 'late', judgeConfidence: 1 });

    const { given, sources } = await guide.ask(WHO);

    expect(guide.searches).toEqual([WHO]);
    expect(guide.judged).toEqual([]);
    expect(given.facts).toEqual(BEST_FIRST.map(({ title, snippet }) => `${title}: ${snippet}`));
    expect(sources).toEqual(BEST_FIRST.map(asSource));
  });

  it('MEM-7 · Wikidata answers: its facts and the pages, for one search', async () => {
    const guide = makeGuide({ found: FIVE, wikidata: GUERNICA });

    const { given, sources } = await guide.ask('Qui a peint Guernica ?');

    expect(guide.searches).toHaveLength(1);
    expect(given.facts).toContain('Artist: Pablo Picasso.');
    expect(urls(sources)).toEqual(urls(BEST_FIRST));
  });

  it('MEM-7 · a greeting the AI is sure of searches nothing', async () => {
    const guide = makeGuide({ found: FIVE, judgeConfidence: 1 });

    const { sources } = await guide.ask('Bonjour');

    expect(guide.searches).toEqual([]);
    expect(guide.judged).toHaveLength(1);
    expect(sources).toEqual([]);
  });

  it('MEM-7 · a short question is searched without the judge when Wikidata knows it', async () => {
    const guide = makeGuide({ found: FIVE, wikidata: GUERNICA, judgeConfidence: 1 });

    await guide.ask('Guernica ?');

    expect(guide.searches).toHaveLength(1);
    expect(guide.judged).toEqual([]);
  });

  it('MEM-7 · a short question before a recognised artwork is searched with its title and artist', async () => {
    const guide = makeGuide({ found: FIVE, judgeConfidence: 1 });

    await guide.ask('Pourquoi ?', { lookedAt: ARNOLFINI });

    expect(guide.searches).toEqual(['Les Époux Arnolfini Jan van Eyck Pourquoi ?']);
    expect(guide.judged).toEqual([]);
  });

  it('MEM-7 · the same question twice within the hour is searched once', async () => {
    const guide = makeGuide({ found: FIVE });

    await guide.ask(WHO);
    const { sources } = await guide.ask(WHO, { userId: 8 });

    expect(guide.searches).toHaveLength(1);
    expect(urls(sources)).toEqual(urls(BEST_FIRST));
  });

  it('MEM-7 · a page that refuses the link check stays a source', async () => {
    const statuses = Object.fromEntries(FIVE.map(({ url }) => [url, 403]));
    const guide = makeGuide({ found: FIVE, statuses });

    expect(urls((await guide.ask(WHO)).sources)).toEqual(urls(BEST_FIRST));
  });

  it.each([404, 410])('MEM-7 · a page gone (%i) is removed, alone', async (status) => {
    const guide = makeGuide({ found: FIVE, statuses: { [TATE.url]: status } });

    expect(urls((await guide.ask(WHO)).sources)).toEqual(
      urls(BEST_FIRST.filter((page) => page !== TATE)),
    );
  });

  it('MEM-7 · the only page cited is gone: the others are shown', async () => {
    const guide = makeGuide({
      found: FIVE,
      cited: [asSource(TATE)],
      statuses: { [TATE.url]: 404 },
    });

    expect(urls((await guide.ask(WHO)).sources)).toEqual(
      urls(BEST_FIRST.filter((page) => page !== TATE)),
    );
  });

  it('MEM-7 · every page is gone: no source', async () => {
    const statuses = Object.fromEntries(FIVE.map(({ url }) => [url, 404]));
    const guide = makeGuide({ found: FIVE, statuses });

    expect((await guide.ask(WHO)).sources).toEqual([]);
    expect(guide.probed).toHaveLength(5);
  });

  it('MEM-7 · five pages and a kept blog: the blog when cited, else the best five', async () => {
    const pageMemory = memoryOf(BLOG);
    const quoted = {
      url: 'https://invente.example/x',
      type: 'web' as const,
      title: 'Carnet',
      quote: 'Un chien dans le miroir',
    };
    const citing = makeGuide({ found: FIVE, pageMemory, cited: [quoted] });
    const silent = makeGuide({ found: FIVE, pageMemory });

    expect(urls((await citing.ask(WHO)).sources)).toEqual([BLOG]);
    expect(urls((await silent.ask(WHO)).sources)).toEqual([
      GALLERY.url,
      TATE.url,
      REFERENCE.url,
      OTHER.url,
      BLOG,
    ]);
  });

  it('MEM-7 · a page both found and kept counts once', async () => {
    const guide = makeGuide({
      found: [REFERENCE, makeFoundPage(`${BLOG}/?utm_source=x#haut`)],
      pageMemory: memoryOf(BLOG),
      check: NOT_ANSWERED,
    });

    const { sources } = await guide.ask(WHO);

    expect(sources).toHaveLength(2);
    expect(sources[0].url).toBe(REFERENCE.url);
  });

  it('MEM-7 · a photo not recognised searches nothing, neither on the web nor in memory', async () => {
    const guide = makeGuide({ found: FIVE, pageMemory: memoryOf(BLOG) });

    const { given, sources } = await guide.ask(WHO, { lookedAt: 'unrecognised' });

    expect(guide.searches).toEqual([]);
    expect(given.localKnowledgeBlock).toBe('');
    expect(sources).toEqual([]);
  });

  it('MEM-7 · a page that cannot be a source is never given, the next one takes its place', async () => {
    const unusable = [
      makeFoundPage('https://www.wikidata.org/wiki/Q220859', { snippet: 'Peinture de 1434.' }),
      makeFoundPage('https://louvre.fr/a', { title: '', snippet: 'Une page sans aucun titre.' }),
      makeFoundPage('https://moma.org/a', { snippet: 'Court' }),
    ];
    const guide = makeGuide({ found: [...unusable, ...FIVE] });

    const { given, sources } = await guide.ask(WHO);

    expect(urls(sources)).toEqual(urls(BEST_FIRST));
    expect(given.facts?.join('\n')).not.toMatch(/1434|sans aucun titre|Court/);
  });

  it('MEM-7 · a page found but not given is never shown, even cited', async () => {
    const sixth = makeFoundPage('https://enfants.vikidia.org/b');
    const guide = makeGuide({ found: [...FIVE, sixth], cited: [asSource(sixth)] });

    const { given, sources } = await guide.ask(WHO);

    expect(given.facts?.join('\n')).not.toContain(sixth.snippet);
    expect(urls(sources)).toEqual(urls(BEST_FIRST));
  });

  it('MEM-7 · without any page given, an address cited is never shown', async () => {
    const guide = makeGuide({ found: [], cited: [asSource(GALLERY)] });

    expect((await guide.ask(WHO)).sources).toEqual([]);
    expect(guide.searches).toHaveLength(1);
  });

  it('MEM-7 · a refused answer has no source', async () => {
    const refused = makeGuide({ found: FIVE, refused: true });
    const accepted = makeGuide({ found: FIVE });

    expect((await refused.ask(WHO)).sources).toEqual([]);
    expect((await accepted.ask(WHO)).sources).toHaveLength(5);
  });

  it.each([
    { kept: 'an alias of a kept page', second: `${BLOG}/suite`, aliases: [`${BLOG}/suite`] },
    { kept: 'the same address with a tag', second: `${BLOG}?utm_source=x`, aliases: [] },
  ])('MEM-7 · a page cited under $kept is the only source', async ({ second, aliases }) => {
    const other = makeFoundPage(second, {
      title: 'Suite',
      snippet: 'Un second extrait du carnet.',
    });
    const found = [makeFoundPage(BLOG), other, TATE];
    const pageMemory = memoryOf({ url: BLOG, aliases });
    const byQuote = { ...asSource(other), url: 'https://inconnu.fr' };
    const byAddress = { ...asSource(other), quote: 'Une phrase reformulée par le guide.' };

    for (const citation of [byQuote, byAddress]) {
      const guide = makeGuide({ found, pageMemory, check: NOT_ANSWERED, cited: [citation] });
      expect(urls((await guide.ask(WHO)).sources)).toEqual([BLOG]);
    }
  });

  it('MEM-7 · a page found under several of its addresses counts once', () => {
    const addresses = fc.uniqueArray(fc.constantFrom(...urls(FIVE)), { minLength: 1 });
    fc.assert(
      fc.property(addresses, addresses, (found, [url, ...aliases]) => {
        const pages = givenPages(
          found.map((address) => asSource(makeFoundPage(address))),
          [{ url, aliases, title: 'Guernica', quote: 'Peint en 1937.', facts: ['1937'] }],
        );
        const others = found.filter((address) => address !== url && !aliases.includes(address));

        expect(pages).toHaveLength(others.length + 1);
        expect(pages.filter(({ facts }) => facts.includes('1937'))).toHaveLength(1);
      }),
    );
  });

  it('MEM-7 · whatever is found and kept, each page is given once, the best site first', () => {
    const address = fc.constantFrom(...urls(FIVE), BLOG, `${GALLERY.url}#haut`, `${BLOG}/`);
    fc.assert(
      fc.property(
        fc.uniqueArray(address, { maxLength: 5 }),
        fc.uniqueArray(address, { maxLength: 6 }),
        (found, kept) => {
          const pages = givenPages(
            found.map((url) => asSource(makeFoundPage(url))),
            kept.map((url) => ({
              url,
              aliases: [],
              title: 'Les Époux Arnolfini',
              quote: 'Un chien dans le miroir.',
              facts: ['Un chien dans le miroir.'],
            })),
          );
          const shown = pages.map(({ source }) => pageAddress(source.url));
          const known = [...found, ...kept].map(pageAddress);
          const notes = pages.map(({ source }) => siteNote(source.url));

          expect(new Set(shown)).toEqual(new Set(known));
          expect(shown).toHaveLength(new Set(known).size);
          expect(notes).toEqual([...notes].sort((left, right) => right - left));
        },
      ),
    );
  });
});
