jest.mock('node:dns/promises', () => ({
  ...jest.requireActual<typeof import('node:dns/promises')>('node:dns/promises'),
  lookup: jest.fn().mockResolvedValue([{ address: [93, 184, 216, 34].join('.'), family: 4 }]),
}));

import fc from 'fast-check';

import { nameOf, namesIn } from '@modules/knowledge-extraction/domain/web-page/names';
import {
  asSource,
  makeFoundPage,
  makeGuide,
  NOT_ANSWERED,
  OTHER_SUBJECT,
} from 'tests/helpers/chat/guide.fixtures';
import {
  BLOG,
  GALLERY,
  GuideMemory,
  LOUVRE,
} from 'tests/helpers/knowledge-extraction/memory.fixtures';
import { ARNOLFINI, LOUVRE_MUSEUM } from 'tests/helpers/knowledge-extraction/wikidata.fixtures';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const WHO = 'Qui a peint Les Époux Arnolfini ?';
const FOUND = makeFoundPage('https://britannica.com/a');
const VAN_EYCK = 'Jan van Eyck';
const KLIMT = 'https://belvedere.at/kuss';
const RODIN = 'https://musee-rodin.fr/baiser';

describe('MEM-3 · a name is recognised whole', () => {
  const word = fc.constantFrom('nuit', 'étoilée', 'Époux', 'portrait', 'Guernica', '1434');
  const words = fc.array(word, { minLength: 1, maxLength: 4 });

  it('MEM-3 · a title is found in a question wherever its whole words are, and only there', () => {
    fc.assert(
      fc.property(words, words, words, (before, title, after) => {
        const name = nameOf(title.join(' '));
        expect(name).not.toBeNull();
        expect(namesIn(`${[...before, ...title, ...after].join(' ').toUpperCase()} ?`)).toContain(
          name,
        );
        expect(namesIn(`x-${title.join(' ')}-x`)).not.toContain(name);
      }),
    );
  });

  it.each([
    ['モナ・リザ', 'モナ・リザは誰が描いた？'],
    ['モナ・リザ', 'モナリザは誰が描いた？'],
    [
      "Rêve causé par le vol d'une abeille autour d'une pomme-grenade une seconde avant l'éveil",
      "Qui a peint Rêve causé par le vol d'une abeille autour d'une pomme-grenade une seconde avant l'éveil ?",
    ],
  ])('MEM-3 · the title « %s » is found in « %s »', (title, question) => {
    expect(namesIn(question)).toContain(nameOf(title));
  });

  it('MEM-3 · a sign or an article is no name', () => {
    expect(['%', '…', 'The', 'la'].map(nameOf)).toEqual([null, null, null, null]);
    expect(nameOf('Les  Époux ARNOLFINI')).toBe('les epoux arnolfini');
  });
});

describeIntegration('MEM-3 · the guide answers from the pages it kept [vraie base]', () => {
  const memory = new GuideMemory();

  beforeAll(async () => {
    await memory.open();
  });

  beforeEach(async () => {
    await memory.empty();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    memory.close();
  });

  const guideWith = (options: Parameters<typeof makeGuide>[0] = {}) =>
    makeGuide({ pageMemory: memory.kept, found: [FOUND], ...options });

  const readGallery = async (title = 'Les Époux Arnolfini'): Promise<void> => {
    memory.wikidata.knows(...ARNOLFINI);
    await memory.readArtwork(GALLERY, { title, artist: VAN_EYCK, date: '1434' });
  };

  it('MEM-3 · a kept museum page answers alone, and is the source shown', async () => {
    await readGallery();
    const guide = guideWith();

    const { given, sources } = await guide.ask(WHO);

    expect(guide.searches).toEqual([]);
    expect(given.localKnowledgeBlock).toContain('[established] Artist: Jan van Eyck');
    expect(sources).toEqual([
      expect.objectContaining({ url: GALLERY, type: 'web', title: 'Les Époux Arnolfini' }),
    ]);
    expect(sources[0].quote).toContain(VAN_EYCK);
  });

  it('MEM-3 · a page in English answers a French visitor before the same artwork', async () => {
    await readGallery('The Arnolfini Portrait');
    const guide = guideWith();

    const { sources } = await guide.ask('De quand date ce tableau ?', {
      lookedAt: { title: 'Les Époux Arnolfini', artist: 'van Eyck' },
    });

    expect(guide.searches).toEqual([]);
    expect(sources.map(({ url }) => url)).toEqual([GALLERY]);
  });

  it('MEM-3 · a page read for a French visitor answers an English one', async () => {
    await readGallery();
    const guide = guideWith();

    await guide.ask(WHO);
    const { sources } = await guide.ask('Who painted The Arnolfini Portrait?', {
      locale: 'en',
      userId: 8,
    });

    expect(guide.searches).toEqual([]);
    expect(sources.map(({ url }) => url)).toEqual([GALLERY]);
  });

  it('MEM-3 · a page still answers by its own title when Wikidata is down', async () => {
    memory.wikidata.goesDown();
    await memory.readArtwork(GALLERY, { artist: VAN_EYCK });
    const guide = guideWith();

    await guide.ask(WHO);

    expect(guide.searches).toEqual([]);
  });

  it('MEM-3 · a blog alone never answers: the web is searched, its facts are added', async () => {
    await memory.readArtwork(BLOG, { artist: VAN_EYCK, date: '1434' });
    const guide = guideWith();

    const { given } = await guide.ask(WHO);

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toEqual([]);
    expect(given.localKnowledgeBlock).toContain('[to confirm] Date: 1434');
    expect(given.facts?.join('\n')).toContain(FOUND.snippet);
  });

  it('MEM-3 · an artwork never read is searched on the web', async () => {
    const guide = guideWith();

    const { sources } = await guide.ask(WHO);

    expect(guide.searches).toHaveLength(1);
    expect(sources.map(({ url }) => url)).toEqual([FOUND.url]);
  });

  it('MEM-3 · a question the facts do not answer is searched, the facts are added', async () => {
    await readGallery();
    const guide = guideWith({ check: NOT_ANSWERED });

    const { given } = await guide.ask("Combien vaut-elle aujourd'hui ?", {
      lookedAt: { title: 'Les Époux Arnolfini', artist: VAN_EYCK },
    });

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toHaveLength(1);
    expect(guide.checked[0]).toContain("Combien vaut-elle aujourd'hui ?");
    expect(guide.checked[0]).toContain('Les Époux Arnolfini');
    expect(guide.checked[0]).toContain(VAN_EYCK);
    expect(guide.checked[0]).toContain('1434');
    expect(given.localKnowledgeBlock).toContain('1434');
  });

  it('MEM-3 · the hours read yesterday on the site of the museum answer alone', async () => {
    memory.wikidata.knows(LOUVRE_MUSEUM);
    await memory.readMuseum(LOUVRE, { openingHours: '9 h – 18 h' });
    memory.passMinutes(24 * 60);
    const guide = guideWith();

    const { given, sources } = await guide.ask('Quels sont les horaires du Louvre ?');

    expect(guide.searches).toEqual([]);
    expect(given.localKnowledgeBlock).toContain('[established] Hours: 9 h – 18 h');
    expect(sources.map(({ url }) => url)).toEqual([LOUVRE]);
  });

  it('MEM-3 · two artworks of the same title are never mixed', async () => {
    await memory.readArtwork(KLIMT, { title: 'Le Baiser', artist: 'Gustav Klimt' });
    await memory.readArtwork(RODIN, { title: 'Le Baiser', artist: 'Auguste Rodin' });
    const guide = guideWith();

    const { given } = await guide.ask('Où est Le Baiser ?');

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toEqual([]);
    expect(given.localKnowledgeBlock).not.toMatch(/Klimt|Rodin/);
  });

  it('MEM-3 · two unsigned artworks of the same title are never mixed', async () => {
    const title = 'Tête de Bouddha';
    await memory.readArtwork('https://metmuseum.org/a', { title, location: 'New York' });
    await memory.readArtwork('https://britishmuseum.org/a', { title, location: 'Londres' });
    const guide = guideWith();

    const asked = await guide.ask('Où est la Tête de Bouddha ?');
    const seen = await guide.ask('Où est-elle conservée ?', { lookedAt: { title } });

    expect(guide.searches).toHaveLength(2);
    expect(guide.checked).toEqual([]);
    expect(asked.given.localKnowledgeBlock).not.toMatch(/New York|Londres/);
    expect(seen.given.localKnowledgeBlock).not.toMatch(/New York|Londres/);
  });

  it('MEM-3 · two unsigned artworks of two museums of Paris are never mixed', async () => {
    const title = 'Buste de femme';
    await memory.readArtwork('https://petitpalais.paris.fr/a', { title, date: '1750' });
    await memory.readArtwork('https://carnavalet.paris.fr/a', { title, date: '1890' });
    const guide = guideWith();

    const { given } = await guide.ask('De quand date le Buste de femme ?');

    expect(guide.searches).toHaveLength(1);
    expect(given.localKnowledgeBlock).not.toMatch(/1750|1890/);
  });

  it('MEM-3 · two unsigned pages of one museum are about one artwork', async () => {
    const title = 'Buste de femme';
    await memory.readArtwork('https://louvre.fr/a', { title, date: '1750' });
    await memory.readArtwork('https://collections.louvre.fr/a', { title, location: 'Paris' });
    const guide = guideWith();

    await guide.ask('De quand date le Buste de femme ?');

    expect(guide.searches).toEqual([]);
  });

  it('MEM-3 · every page given from memory is a source, even when the guide cites one', async () => {
    const wikipedia = 'https://fr.wikipedia.org/wiki/Arnolfini';
    await memory.readArtwork(GALLERY, { date: '1434' });
    await memory.readArtwork(wikipedia, { technique: 'Huile sur bois' });
    const guide = guideWith({ cited: [asSource(makeFoundPage(wikipedia))] });

    const { sources } = await guide.ask('De quand date Les Époux Arnolfini ?');

    expect(guide.searches).toEqual([]);
    expect(sources.map(({ url }) => url)).toEqual([GALLERY, wikipedia]);
  });

  it('MEM-3 · two titles in one question are never mixed', async () => {
    const artist = 'Léonard de Vinci';
    await memory.readArtwork(LOUVRE, { title: 'La Joconde', artist, date: '1503' });
    await memory.readArtwork(GALLERY, { title: 'La Vierge aux rochers', artist, date: '1508' });
    const guide = guideWith();

    await guide.ask('La Joconde est-elle plus ancienne que La Vierge aux rochers ?');

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toEqual([]);
  });

  it.each(['late', 'down'] as const)('MEM-3 · a check that is %s means a search', async (check) => {
    await readGallery();
    const guide = guideWith({ check });

    const { given } = await guide.ask(WHO);

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toHaveLength(1);
    expect(given.localKnowledgeBlock).toContain('1434');
  });

  it('MEM-3 · a kept page is a source without any link check', async () => {
    await readGallery();
    const guide = guideWith({ statuses: { [GALLERY]: 403 } });

    const { sources } = await guide.ask(WHO);

    expect(sources.map(({ url }) => url)).toEqual([GALLERY]);
    expect(guide.probed).toEqual([]);
  });

  it('MEM-3 · six kept pages show five sources, the best site first', async () => {
    const blogs = [1, 2, 3, 4, 5].map((rank) => `https://blog-${String(rank)}.fr/arnolfini`);
    for (const [rank, url] of blogs.entries()) {
      await memory.readArtwork(url, {
        artist: VAN_EYCK,
        description: `Récit numéro ${String(rank)} du tableau.`,
      });
    }
    await readGallery();
    const guide = guideWith();

    const { sources } = await guide.ask(WHO);

    expect(sources).toHaveLength(5);
    expect(sources[0].url).toBe(GALLERY);
  });

  it('MEM-3 · the hours of a museum never come from one of its artworks', async () => {
    memory.wikidata.knows(LOUVRE_MUSEUM);
    await memory.readArtwork(LOUVRE, { title: 'La Joconde', location: 'Musée du Louvre' });
    const guide = guideWith();

    await guide.ask('Quels sont les horaires du Louvre ?');

    expect(guide.searches).toHaveLength(1);
    expect(guide.checked).toEqual([]);
  });

  it('MEM-3 · before the Kiss of Rodin, the one of Klimt is never given', async () => {
    await memory.readArtwork(KLIMT, { title: 'Le Baiser', artist: 'Gustav Klimt', date: '1908' });
    const guide = guideWith();

    const { given } = await guide.ask('De quand date cette œuvre ?', {
      lookedAt: { title: 'Le Baiser', artist: 'Auguste Rodin' },
    });

    expect(guide.searches).toHaveLength(1);
    expect(given.localKnowledgeBlock).not.toMatch(/Klimt|1908/);
  });

  it('MEM-3 · words that happen to be a title do not answer about it', async () => {
    await memory.readArtwork(RODIN, { title: 'La Nuit', artist: 'Auguste Rodin', date: '1900' });
    const guide = guideWith({ check: OTHER_SUBJECT });

    const { given, sources } = await guide.ask('Que voir la nuit au Louvre ?');

    expect(guide.searches).toHaveLength(1);
    expect(given.localKnowledgeBlock).not.toContain('1900');
    expect(sources.map(({ url }) => url)).toEqual([FOUND.url]);
  });

  it('MEM-3 · the Louvre-Lens never gets the hours of the Louvre', async () => {
    memory.wikidata.knows(LOUVRE_MUSEUM);
    await memory.readMuseum(LOUVRE, { openingHours: '9 h – 18 h' });
    const guide = guideWith();

    const { given } = await guide.ask('Horaires du Louvre-Lens ?');

    expect(guide.searches).toHaveLength(1);
    expect(given.localKnowledgeBlock).not.toContain('9 h');
  });

  it('MEM-3 · « Louvre Lens » without a hyphen never gets the hours of the Louvre', async () => {
    memory.wikidata.knows(LOUVRE_MUSEUM);
    await memory.readMuseum(LOUVRE, { openingHours: '9 h – 18 h' });
    const guide = guideWith({ check: OTHER_SUBJECT });

    const { given } = await guide.ask('Horaires du Louvre Lens ?');

    expect(guide.searches).toHaveLength(1);
    expect(given.localKnowledgeBlock).not.toContain('9 h');
  });

  it.each(['%', 'The'])('MEM-3 · the title « %s » designates no other artwork', async (title) => {
    await readGallery('The Arnolfini Portrait');
    await memory.readArtwork(RODIN, { title: 'The', artist: 'Auguste Rodin' });
    const guide = guideWith();

    const looking = await guide.ask('De quand date cette œuvre ?', { lookedAt: { title } });
    const asking = await guide.ask('Who painted The Night Watch?');

    expect(guide.searches).toHaveLength(2);
    expect(guide.checked).toEqual([]);
    expect(looking.given.localKnowledgeBlock).toBe('');
    expect(asking.given.localKnowledgeBlock).toBe('');
  });
});
