import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';
import {
  startRedisTestContainer,
  type StartedRedisTestContainer,
} from 'tests/helpers/e2e/redis-testcontainer';
import { waitFor } from 'tests/helpers/integration/wait-for';

import type { WikidataMuseumClient } from '@modules/museum/adapters/secondary/external/wikidata-museum.client';
import type { WikipediaClient } from '@modules/museum/adapters/secondary/external/wikipedia.client';

const shouldRunIntegration = process.env.RUN_INTEGRATION === 'true';
const describeIntegration = shouldRunIntegration ? describe : describe.skip;

const FRESH_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;

const makeNoQidWikidata = (): WikidataMuseumClient =>
  ({
    findMuseumQid: jest.fn(async () => null),
    fetchFacts: jest.fn(async () => null),
  }) as unknown as WikidataMuseumClient;

const makeNoopWikipedia = (): WikipediaClient =>
  ({
    fetchSummary: jest.fn(async () => null),
  }) as unknown as WikipediaClient;

const noOverpass = async (): Promise<string | null> => null;

describeIntegration(
  'MuseumEnrichmentWorker boot wiring (real Redis + Postgres) [integration]',
  () => {
    jest.setTimeout(60_000);

    let container: StartedRedisTestContainer;
    let harness: IntegrationHarness;

    let buildMuseumEnrichmentWorker: (typeof import('@modules/museum/useCase'))['buildMuseumEnrichmentWorker'];
    let BullmqMuseumEnrichmentQueueAdapter: (typeof import('@modules/museum/adapters/secondary/enrichment/bullmq-museum-enrichment-queue.adapter'))['BullmqMuseumEnrichmentQueueAdapter'];
    let TypeOrmMuseumEnrichmentCacheAdapter: (typeof import('@modules/museum/adapters/secondary/enrichment/typeorm-museum-enrichment-cache.adapter'))['TypeOrmMuseumEnrichmentCacheAdapter'];
    let Museum: (typeof import('@modules/museum/domain/museum/museum.entity'))['Museum'];

    const originalUnhandled = process.listeners('unhandledRejection').slice();

    beforeAll(async () => {
      process.removeAllListeners('unhandledRejection');
      process.on('unhandledRejection', (reason, promise) => {
        const message = reason instanceof Error ? reason.message : String(reason);
        if (/Connection is closed/i.test(message)) return;
        for (const listener of originalUnhandled) {
          listener.call(process, reason, promise);
        }
      });
      container = await startRedisTestContainer();
      harness = await createIntegrationHarness();
      harness.scheduleStop();

      ({ buildMuseumEnrichmentWorker } = await import('@modules/museum/useCase'));
      ({ BullmqMuseumEnrichmentQueueAdapter } =
        await import('@modules/museum/adapters/secondary/enrichment/bullmq-museum-enrichment-queue.adapter'));
      ({ TypeOrmMuseumEnrichmentCacheAdapter } =
        await import('@modules/museum/adapters/secondary/enrichment/typeorm-museum-enrichment-cache.adapter'));
      ({ Museum } = await import('@modules/museum/domain/museum/museum.entity'));
    });

    afterAll(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await container.stop();
      process.removeAllListeners('unhandledRejection');
      for (const listener of originalUnhandled) {
        process.on('unhandledRejection', listener);
      }
    });

    beforeEach(async () => {
      await harness.reset();
    });

    it('drains an enqueued museum-enrichment job and upserts the cache row (UC-01)', async () => {
      const museumId = 42;
      const locale = 'fr';

      const cache = new TypeOrmMuseumEnrichmentCacheAdapter(harness.dataSource, Museum);

      await expect(
        cache.findFresh({ museumId, locale, freshWindowMs: FRESH_WINDOW_MS }),
      ).resolves.toBeNull();

      const worker = buildMuseumEnrichmentWorker(container.connection, {
        dataSource: harness.dataSource,
        wikidata: makeNoQidWikidata(),
        wikipedia: makeNoopWikipedia(),
        fetchOpeningHoursTag: noOverpass,
      });

      const producer = new BullmqMuseumEnrichmentQueueAdapter(container.connection);

      try {
        worker.start();
        await producer.enqueue({ museumId, locale });

        await waitFor(async () => {
          const row = await cache.findFresh({ museumId, locale, freshWindowMs: FRESH_WINDOW_MS });
          expect(row).not.toBeNull();
          expect(row?.museumId).toBe(museumId);
          expect(row?.locale).toBe(locale);
        });
      } finally {
        await worker.close();
        await producer.close();
      }
    });

    it('still persists a (degraded, mostly-null) cache row when all external sources fail open (UC-09)', async () => {
      const museumId = 42;
      const locale = 'en';

      const cache = new TypeOrmMuseumEnrichmentCacheAdapter(harness.dataSource, Museum);

      const worker = buildMuseumEnrichmentWorker(container.connection, {
        dataSource: harness.dataSource,
        wikidata: makeNoQidWikidata(),
        wikipedia: makeNoopWikipedia(),
        fetchOpeningHoursTag: noOverpass,
      });
      const producer = new BullmqMuseumEnrichmentQueueAdapter(container.connection);

      try {
        worker.start();
        await producer.enqueue({ museumId, locale });

        await waitFor(async () => {
          const row = await cache.findFresh({ museumId, locale, freshWindowMs: FRESH_WINDOW_MS });
          expect(row).not.toBeNull();
        });

        const row = await cache.findFresh({ museumId, locale, freshWindowMs: FRESH_WINDOW_MS });
        expect(row?.summary).toBeNull();
        expect(row?.wikidataQid).toBeNull();
        expect(row?.website).toBeNull();
      } finally {
        await worker.close();
        await producer.close();
      }
    });

    describe('MUS-4 · chaque musée a sa propre fiche', () => {
      const addSheet = async (museumId: number | null, name: string) =>
        await harness.dataSource.query(
          `INSERT INTO "museum_enrichment" ("museumId", name, locale, confidence) VALUES ($1, $2, 'fr', 1)`,
          [museumId, name],
        );

      const owners = async () =>
        (
          await harness.dataSource.query<{ museumId: number | null }[]>(
            `SELECT "museumId" FROM "museum_enrichment" ORDER BY "museumId" NULLS LAST`,
          )
        ).map((r) => r.museumId);

      const save = async (museumId: number, summary: string | null = null) => {
        const cache = new TypeOrmMuseumEnrichmentCacheAdapter(harness.dataSource, Museum);
        await cache.upsert({
          museumId,
          locale: 'fr',
          summary,
          wikidataQid: null,
          website: null,
          phone: null,
          imageUrl: null,
          openingHours: null,
          admissionFees: null,
          collections: null,
          currentExhibitions: null,
          accessibility: null,
          fetchedAt: new Date().toISOString(),
        });
        return await cache.findFresh({ museumId, locale: 'fr', freshWindowMs: FRESH_WINDOW_MS });
      };

      it('MUS-4 · une ligne du web de même nom n’empêche pas la fiche du musée', async () => {
        await addSheet(null, 'Test Tenant 42');

        expect(await save(42)).toMatchObject({ museumId: 42 });
        expect(await owners()).toEqual([42, null]);
      });

      it('MUS-4 · deux musées homonymes ont chacun leur ligne', async () => {
        await harness.dataSource.query(
          `UPDATE "museums" SET name = 'Test Tenant 42' WHERE id = 99`,
        );

        expect(await save(42)).toMatchObject({ museumId: 42 });
        expect(await save(99)).toMatchObject({ museumId: 99 });
        expect(await owners()).toEqual([42, 99]);
      });

      it('MUS-4 · une deuxième recherche met à jour la même ligne', async () => {
        await addSheet(null, 'Test Tenant 42');
        await save(42, 'premier');

        expect(await save(42, 'second')).toMatchObject({ summary: 'second' });
        expect(await owners()).toEqual([42, null]);
      });

      it('MUS-4 · la base refuse deux lignes du même musée, ou deux lignes du web de même nom', async () => {
        await addSheet(42, 'Un nom');
        await addSheet(null, 'Un nom');

        await expect(addSheet(42, 'Un autre nom')).rejects.toMatchObject({ code: '23505' });
        await expect(addSheet(null, 'Un nom')).rejects.toMatchObject({ code: '23505' });
      });

      it('MUS-4 · une page du web ne réécrit jamais la fiche d’un musée de même nom', async () => {
        const { MuseumEnrichment } =
          await import('@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity');
        const { TypeOrmMuseumEnrichmentRepo } =
          await import('@modules/knowledge-extraction/adapters/secondary/pg/typeorm-museum-enrichment.repo');
        const web = new TypeOrmMuseumEnrichmentRepo(
          harness.dataSource.getRepository(MuseumEnrichment),
        );
        const page = (confidence: number, website: string) => ({
          museumId: null,
          name: 'Test Tenant 42',
          locale: 'fr',
          openingHours: null,
          admissionFees: null,
          website,
          collections: null,
          currentExhibitions: null,
          accessibility: null,
          summary: null,
          phone: null,
          imageUrl: null,
          wikidataQid: null,
          sourceUrls: [],
          confidence,
          needsReview: false,
          fetchedAt: new Date(),
        });
        await save(42, 'écrit par le musée');

        await web.upsertFromClassification(page(0.9, 'https://a.test'), 'https://a.test/1');
        await web.upsertFromClassification(page(0.95, 'https://b.test'), 'https://b.test/2');

        expect(
          await harness.dataSource.query(
            `SELECT "museumId", summary, website FROM "museum_enrichment" ORDER BY "museumId" NULLS LAST`,
          ),
        ).toEqual([
          { museumId: 42, summary: 'écrit par le musée', website: null },
          { museumId: null, summary: null, website: 'https://b.test' },
        ]);
      });

      it('MUS-4 · rejouer les données de départ n’ajoute rien', async () => {
        const { MuseumEnrichment } =
          await import('@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity');
        await save(42);
        await addSheet(null, 'Test Tenant 42');

        await harness.dataSource
          .getRepository(MuseumEnrichment)
          .createQueryBuilder()
          .insert()
          .values({ name: 'Test Tenant 42', locale: 'fr', confidence: 1 })
          .orIgnore()
          .execute();

        expect(await owners()).toEqual([42, null]);
      });
    });
  },
);
