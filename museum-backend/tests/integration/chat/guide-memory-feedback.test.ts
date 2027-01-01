jest.mock('node:dns/promises', () => ({
  ...jest.requireActual<typeof import('node:dns/promises')>('node:dns/promises'),
  lookup: jest.fn().mockResolvedValue([{ address: [93, 184, 216, 34].join('.'), family: 4 }]),
}));

import fc from 'fast-check';

import {
  asSource,
  makeFoundPage,
  makeGuide,
  NOT_ANSWERED,
} from 'tests/helpers/chat/guide.fixtures';
import {
  BLOG,
  GALLERY,
  GuideMemory,
  LOUVRE,
} from 'tests/helpers/knowledge-extraction/memory.fixtures';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const WHO = 'Qui a peint Les Époux Arnolfini ?';
const LEA = 7;
const PAUL = 8;
const DAY = 24 * 60;
const GALLERY_LESSON = 'https://nationalgallery.org.uk/learn/arnolfini';
const WIKIPEDIA = 'https://fr.wikipedia.org/wiki/Arnolfini';
const BRITANNICA = 'https://britannica.com/arnolfini';

describeIntegration('MEM-6 · a thumb down expires the pages of the answer [vraie base]', () => {
  const memory = new GuideMemory();

  beforeAll(async () => {
    await memory.open();
  });

  beforeEach(async () => {
    await memory.empty();
    await memory.readArtwork(GALLERY, { artist: 'Jan van Eyck', date: '1434' });
    await memory.readMuseum(LOUVRE, { collections: 'Peintures et sculptures' });
    memory.passMinutes(10);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    memory.close();
  });

  const openGuide = (options: Parameters<typeof makeGuide>[0] = {}) =>
    makeGuide({ pageMemory: memory.kept, found: [makeFoundPage(GALLERY)], ...options });

  it('MEM-6 · the next question searches, the page is read again, the others stay fresh', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);
    expect(guide.searches).toEqual([]);

    await guide.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
    expect(await memory.isFresh(LOUVRE)).toBe(true);

    await guide.ask(WHO, { userId: PAUL });
    expect(guide.searches).toHaveLength(1);
    expect(guide.queued).toContain(GALLERY);
    await memory.readAgain(GALLERY);
    expect(await memory.isFresh(GALLERY)).toBe(true);
  });

  it('MEM-6 · a thumb up changes nothing', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);

    await guide.setFeedback(id, LEA, 'positive');
    expect(await memory.isFresh(GALLERY)).toBe(true);
    await guide.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
  });

  it('MEM-6 · an answer from the web, even completed by a kept blog, expires nothing', async () => {
    await memory.readArtwork(BLOG, { artist: 'Jan van Eyck', date: '1434' });
    const searched = openGuide({ check: NOT_ANSWERED });
    const { id, sources } = await searched.ask(WHO);
    expect(searched.searches).toHaveLength(1);
    expect(sources.map(({ url }) => url)).toEqual([GALLERY, BLOG]);

    await searched.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(true);
    expect(await memory.isFresh(BLOG)).toBe(true);

    const remembered = openGuide();
    const answer = await remembered.ask(WHO);
    await remembered.setFeedback(answer.id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
  });

  it('MEM-6 · a thumb removed then given again expires the page only once', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);
    await guide.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
    memory.passMinutes(20);
    await memory.readAgain(GALLERY);

    await guide.setFeedback(id, LEA, 'negative');
    await guide.setFeedback(id, LEA, 'negative');

    expect(await memory.isFresh(GALLERY)).toBe(true);
  });

  it('MEM-6 · another visitor who got the same answer expires its pages, unless read since', async () => {
    const guide = openGuide();
    const first = await guide.ask(WHO);
    const second = await guide.ask(WHO, { userId: PAUL });

    await guide.setFeedback(second.id, PAUL, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);

    memory.passMinutes(20);
    await memory.readAgain(GALLERY);
    await guide.setFeedback(first.id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(true);
  });

  it('MEM-6 · a search still in cache costs nothing and has the expired page read again', async () => {
    const searched = openGuide({ check: NOT_ANSWERED });
    await searched.ask(WHO, { dictated: true });
    const remembered = openGuide();
    const { id } = await remembered.ask(WHO);
    await remembered.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
    searched.queued.length = 0;

    await searched.ask(WHO, { userId: PAUL, dictated: true });

    expect(searched.searches).toHaveLength(1);
    expect(searched.queued).toEqual([GALLERY]);
  });

  it('MEM-6 · the message of another visitor is refused, the page stays fresh', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);

    await expect(guide.setFeedback(id, PAUL, 'negative')).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await memory.isFresh(GALLERY)).toBe(true);
    await guide.setFeedback(id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(false);
  });

  it.each([
    {
      other: 'of the same site',
      pages: [
        [GALLERY, { artist: 'Jan van Eyck' }],
        [GALLERY_LESSON, { artist: 'Jan van Eyck' }],
      ],
    },
    {
      other: 'given but not cited',
      pages: [
        [GALLERY, { artist: 'Jan van Eyck' }],
        [WIKIPEDIA, { artist: 'Jan van Eyck' }],
      ],
    },
    {
      other: 'contradicted',
      pages: [
        [GALLERY, { date: '1434' }],
        [WIKIPEDIA, { date: '1435' }],
      ],
    },
  ] as const)(
    'MEM-6 · after a thumb down the next question searches, even with another page $other',
    async ({ pages }) => {
      await memory.empty();
      for (const [url, facts] of pages) await memory.readArtwork(url, facts);
      memory.passMinutes(10);
      const guide = openGuide({ cited: [asSource(makeFoundPage(GALLERY))] });
      const { id, sources } = await guide.ask(WHO, { dictated: true });
      expect(guide.searches).toEqual([]);

      await guide.setFeedback(id, LEA, 'negative');
      await guide.ask(WHO, { userId: PAUL, dictated: true });
      expect(guide.searches).toHaveLength(1);

      memory.passMinutes(2 * DAY);
      await memory.purge();
      await guide.ask(WHO, { userId: 9, dictated: true });
      expect(guide.generated[2].facts?.join('\n')).toContain(makeFoundPage(GALLERY).snippet);

      for (const { url } of sources) await memory.readAgain(url);
      const again = await guide.ask(WHO, { userId: 10, dictated: true });
      expect(again.given.facts ?? []).toEqual([]);
    },
  );

  it('MEM-6 · a contested unsigned page still holds the subject when a signed one is read', async () => {
    await memory.empty();
    await memory.readArtwork(GALLERY, { date: '1434' });
    memory.passMinutes(10);
    const guide = openGuide();
    const { id } = await guide.ask(WHO);
    await guide.setFeedback(id, LEA, 'negative');
    await memory.readArtwork(WIKIPEDIA, { artist: 'Jan van Eyck' });

    await guide.ask(WHO, { userId: PAUL });

    expect(guide.searches).toHaveLength(1);
  });

  it('MEM-6 · a contested page never read again is forgotten after 90 days', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);
    await guide.setFeedback(id, LEA, 'negative');
    memory.passMinutes(89 * DAY);
    await memory.purge();
    expect(await memory.isKnown(GALLERY)).toBe(true);

    memory.passMinutes(91 * DAY);
    await memory.purge();
    expect(await memory.isKnown(GALLERY)).toBe(false);
  });

  it('MEM-6 · a cached answer is served again only with the pages that wrote it', async () => {
    await memory.empty();
    const guide = openGuide({ found: [makeFoundPage(BRITANNICA)] });
    const fromWeb = await guide.ask(WHO);
    const repeated = await guide.ask(WHO);
    expect(guide.generated).toHaveLength(1);
    expect([fromWeb, repeated].map(({ sources }) => sources[0].url)).toEqual([
      BRITANNICA,
      BRITANNICA,
    ]);

    await memory.readArtwork(GALLERY, { artist: 'Jan van Eyck' });
    memory.passMinutes(10);
    await guide.setFeedback(repeated.id, LEA, 'negative');
    expect(await memory.isFresh(GALLERY)).toBe(true);

    const fromMemory = await guide.ask(WHO);
    expect(guide.generated).toHaveLength(2);
    expect(fromMemory.sources.map(({ url }) => url)).toEqual([GALLERY]);
  });

  it('MEM-6 · once its page is contested by someone else, a cached answer is written again', async () => {
    const guide = openGuide({ found: [makeFoundPage(BRITANNICA)] });
    await guide.ask(WHO, { dictated: true });
    const { id } = await guide.ask(WHO, { userId: PAUL, dictated: true });
    await guide.setFeedback(id, PAUL, 'negative');

    const { sources } = await guide.ask(WHO, { dictated: true });

    expect(guide.generated).toHaveLength(3);
    expect(sources.map(({ url }) => url)).toEqual([BRITANNICA]);
  });

  it('MEM-6 · a thumb whose expiry fails is not recorded, and can be given again', async () => {
    const guide = openGuide();
    const { id } = await guide.ask(WHO);
    const expire = jest.spyOn(memory.kept, 'expire').mockRejectedValueOnce(new Error('base down'));

    await expect(guide.setFeedback(id, LEA, 'negative')).rejects.toThrow('base down');
    await guide.setFeedback(id, LEA, 'negative');
    expire.mockRestore();

    expect(await memory.isFresh(GALLERY)).toBe(false);
  });

  it('MEM-6 · a page expires once, if and only if it was read before the answer', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 0, max: 50 }),
        async (readMinute, answerMinute) => {
          await memory.empty();
          memory.passMinutes(readMinute);
          await memory.readArtwork(GALLERY, { artist: 'Jan van Eyck' });
          const answeredAt = new Date(Date.now() + (answerMinute - readMinute) * 60_000);

          await memory.kept.expire([GALLERY], answeredAt);
          expect(await memory.isFresh(GALLERY)).toBe(readMinute > answerMinute);

          memory.passMinutes(60);
          await memory.readAgain(GALLERY);
          await memory.kept.expire([GALLERY], answeredAt);
          expect(await memory.isFresh(GALLERY)).toBe(true);
        },
      ),
      { numRuns: 15 },
    );
  });
});
