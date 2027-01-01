let mockQueueOptions: { defaultJobOptions?: Record<string, unknown> } = {};

jest.mock('node:dns/promises', () => ({
  ...jest.requireActual<typeof import('node:dns/promises')>('node:dns/promises'),
  lookup: jest.fn().mockResolvedValue([{ address: [93, 184, 216, 34].join('.'), family: 4 }]),
}));

jest.mock('bullmq', () => ({
  ...jest.requireActual<typeof import('bullmq')>('bullmq'),
  Queue: jest.fn().mockImplementation((_name: string, options: typeof mockQueueOptions) => {
    mockQueueOptions = options;
    return { on: jest.fn(), close: jest.fn(), addBulk: jest.fn() };
  }),
}));

import { ExtractionWorker } from '@modules/knowledge-extraction/adapters/primary/extraction.worker';
import { TypeOrmMuseumEnrichmentRepo } from '@modules/knowledge-extraction/adapters/secondary/pg/typeorm-museum-enrichment.repo';
import { WebPageRepositoryPg } from '@modules/knowledge-extraction/adapters/secondary/pg/web-page.repository.pg';
import { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import {
  buildPageReader,
  type PageReader,
} from '@modules/knowledge-extraction/useCase/extraction/page-reader.service';
import {
  PageMemory,
  tellMemory,
} from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';
import { setClock } from 'tests/helpers/clock';
import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';
import {
  aboutArtwork,
  aboutMuseum,
  FakeWeb,
  html,
  OFF_TOPIC,
  redirect,
} from 'tests/helpers/knowledge-extraction/web.fixtures';

import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const START = Date.parse('2027-01-01T12:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const GALLERY = 'https://nationalgallery.org.uk/paintings/arnolfini';
const BLOG = 'https://carnet-dart.fr/arnolfini';
const LOUVRE = 'https://louvre.fr/visiter';

describeIntegration('MEM-4 · a fact is as old as the last reading of its page [vraie base]', () => {
  const web = new FakeWeb();
  let harness: IntegrationHarness;
  let pages: WebPageRepoPort;
  let reader: PageReader;
  let memory: PageMemory;

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
    web.install();
    pages = new WebPageRepositoryPg(harness.dataSource);
    reader = buildPageReader(pages, {
      openAiApiKey: 'sk-test',
      llmModel: 'gpt-4o-mini',
      timeoutMs: 5_000,
    });
    memory = new PageMemory(
      pages,
      new TypeOrmMuseumEnrichmentRepo(harness.dataSource.getRepository(MuseumEnrichment)),
    );
  });

  beforeEach(async () => {
    await harness.reset();
    web.reset();
    setClock(START);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    web.uninstall();
  });

  const after = (elapsed: number): void => {
    setClock(START + elapsed);
  };

  const readArtwork = async (url = GALLERY, date = '1434'): Promise<void> => {
    web.serve(url, () => html('Les Époux Arnolfini'));
    web.aiFinds(aboutArtwork({ date }));
    await reader.read(url);
  };

  const readMuseum = async (): Promise<void> => {
    web.serve(LOUVRE, () => html('Le Louvre'));
    web.aiFinds(
      aboutMuseum({
        openingHours: '9 h – 18 h',
        admissionFees: '22 €',
        currentExhibitions: 'Jacques-Louis David',
        collections: 'Peintures et sculptures',
      }),
    );
    await reader.read(LOUVRE);
  };

  const artwork = async (): Promise<string> =>
    tellMemory(await memory.recall({ lookedAt: { title: 'Les Époux Arnolfini' } }, 'fr')).block;
  const museum = async (): Promise<string> =>
    tellMemory(await memory.recall({ lookedAt: { title: 'Musée du Louvre' } }, 'fr')).block;

  it('MEM-4 · an artwork is fresh at 89 days, not at 90, when its page is read again', async () => {
    await readArtwork();

    after(89 * DAY);
    expect(await artwork()).toContain('1434');
    await reader.read(GALLERY);
    expect(web.aiRequests).toHaveLength(1);

    after(90 * DAY);
    expect(await artwork()).not.toContain('1434');
    await reader.read(GALLERY);
    expect(web.aiRequests).toHaveLength(2);
    expect(await artwork()).toContain('1434');
  });

  it('MEM-4 · hours, fees and exhibitions are fresh at 6 days, not at 7', async () => {
    await readMuseum();

    after(6 * DAY);
    expect(await museum()).toContain('9 h – 18 h');
    await reader.read(LOUVRE);
    expect(web.aiRequests).toHaveLength(1);

    after(7 * DAY);
    const given = await museum();
    expect(given).toContain('Peintures et sculptures');
    expect(given).not.toMatch(/9 h – 18 h|22 €|David/);
    await reader.read(LOUVRE);
    expect(web.aiRequests).toHaveLength(2);
    expect(await museum()).toContain('9 h – 18 h');
  });

  it('MEM-4 · a failed reading changes neither the facts nor their date, and waits 24 hours', async () => {
    await readMuseum();
    after(7 * DAY);
    web.serve(LOUVRE, () => new Response('', { status: 503 }));
    await reader.read(LOUVRE);
    expect(web.reads).toHaveLength(2);
    expect(await museum()).toContain('Peintures et sculptures');
    expect(await museum()).not.toContain('9 h – 18 h');

    after(7 * DAY + 23 * HOUR);
    await reader.read(LOUVRE);
    expect(web.reads).toHaveLength(2);

    after(8 * DAY);
    await readMuseum();
    expect(web.reads).toHaveLength(3);
    expect(await museum()).toContain('9 h – 18 h');
  });

  it('MEM-4 · a page never read whose AI failed waits 24 hours too', async () => {
    web.serve(GALLERY, () => html('Les Époux Arnolfini'));
    web.aiFinds(400);
    await reader.read(GALLERY);
    expect(web.reads).toHaveLength(1);

    after(23 * HOUR);
    await reader.read(GALLERY);
    expect(web.reads).toHaveLength(1);

    after(24 * HOUR);
    await readArtwork();
    expect(await artwork()).toContain('1434');
  });

  it('MEM-4 · an off-topic page read 10 days ago is neither read nor paid again', async () => {
    web.serve(BLOG, () => html('La bourse'));
    await reader.read(BLOG);
    expect(web.aiRequests).toHaveLength(1);

    after(10 * DAY);
    await reader.read(BLOG);
    expect(web.reads).toHaveLength(1);
  });

  it('MEM-4 · a new reading replaces every fact, even by nothing', async () => {
    await readMuseum();
    after(7 * DAY);
    web.aiFinds(OFF_TOPIC);
    await reader.read(LOUVRE);

    expect(await museum()).toBe('');
    expect(await pages.findByAddress(LOUVRE)).toMatchObject({ artwork: null, museum: null });
  });

  it('MEM-4 · a page that redirects is paid once the same day', async () => {
    web.serve('https://louvre.fr/a', () => redirect(BLOG));
    await readArtwork(BLOG);
    await reader.read('https://louvre.fr/a');
    await reader.read('https://louvre.fr/a');

    expect(web.aiRequests).toHaveLength(1);
    expect((await pages.findByAddress('https://louvre.fr/a'))?.url).toBe(BLOG);
  });

  it('MEM-4 · two addresses that redirect to one page, read at the same time, are paid once', async () => {
    web.serve('https://louvre.fr/a', () => redirect(BLOG));
    web.serve('https://louvre.fr/b', () => redirect(BLOG));
    web.serve(BLOG, () => html('Les Époux Arnolfini'));
    web.aiFinds(aboutArtwork({ date: '1434' }));

    await Promise.all([reader.read('https://louvre.fr/a'), reader.read('https://louvre.fr/b')]);

    expect(web.aiRequests).toHaveLength(1);
    expect(await artwork()).toContain('1434');
  });

  it('MEM-4 · an AI failure behind a redirect pauses the final page for 24 hours', async () => {
    web.serve('https://louvre.fr/a', () => redirect(BLOG));
    web.serve('https://louvre.fr/b', () => redirect(BLOG));
    web.serve(BLOG, () => html('Les Époux Arnolfini'));
    web.aiFinds(400);

    await reader.read('https://louvre.fr/a');
    await reader.read('https://louvre.fr/b');
    await reader.read(BLOG);
    expect(web.aiRequests).toHaveLength(1);

    after(24 * HOUR);
    await readArtwork(BLOG);
    expect(await artwork()).toContain('1434');
  });

  it('MEM-4 · a blog read today does not freshen the facts of the museum', async () => {
    await readArtwork(GALLERY, '1434');
    after(95 * DAY);
    await readArtwork(BLOG, '1440');

    const given = await artwork();
    expect(given).toContain('1440');
    expect(given).not.toContain('1434');
  });

  it('MEM-4 · the daily purge removes a page of 90 days, not one of 89', async () => {
    await readArtwork(GALLERY);
    after(DAY);
    await readArtwork(BLOG);
    expect(await pages.findByAddress(GALLERY)).not.toBeNull();

    await pages.prune(new Date(START + 90 * DAY));

    expect(await pages.findByAddress(GALLERY)).toBeNull();
    expect(await pages.findByAddress(BLOG)).not.toBeNull();
  });

  it('MEM-4 · the purge keeps the 24-hour pause of a page that has just failed', async () => {
    await readArtwork(GALLERY);
    after(90 * DAY);
    web.serve(GALLERY, () => new Response('', { status: 503 }));
    await reader.read(GALLERY);
    await pages.prune(new Date());
    await reader.read(GALLERY);

    expect(web.reads).toHaveLength(2);
    expect(await pages.findByAddress(GALLERY)).toMatchObject({ artwork: null, readAt: null });
  });

  it('MEM-4 · a finished job never blocks the next reading of its page', () => {
    const worker = new ExtractionWorker(reader, {
      concurrency: 1,
      rateLimitMax: 1,
      connection: { host: 'localhost', port: 1 },
    });

    expect(worker).toBeInstanceOf(ExtractionWorker);
    expect(mockQueueOptions.defaultJobOptions).toMatchObject({
      removeOnComplete: true,
      removeOnFail: true,
    });
  });
});
