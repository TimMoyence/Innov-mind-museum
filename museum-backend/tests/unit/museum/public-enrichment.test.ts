import express from 'express';
import request from 'supertest';

import { createMuseumRouter } from '@modules/museum/adapters/primary/http/routes/museum.route';
import { EnrichMuseumUseCase } from '@modules/museum/useCase/enrichment/enrichMuseum.useCase';
import { errorHandler } from '@shared/middleware/error.middleware';
import {
  clearRateLimitBuckets,
  stopRateLimitSweep,
} from '@shared/middleware/rate-limit.middleware';
import { makeToken } from 'tests/helpers/auth/token.helpers';
import {
  InMemoryEnrichmentCache,
  makeEnrichmentView,
} from 'tests/helpers/museum/in-memory-museum-enrichment-cache';
import { InMemoryMuseumEnrichmentQueue } from 'tests/helpers/museum/in-memory-museum-enrichment-queue';
import { InMemoryMuseumRepository } from 'tests/helpers/museum/inMemoryMuseumRepository';

const ACTIVE = 1;
const DISABLED = 2;
const READINGS_PER_MINUTE = 60;
const VISITOR = '203.0.113.7';
const sheet = (query: string, id: number | string = ACTIVE) => `/museums/${id}/enrichment?${query}`;
const progress = (query: string, id: number | string = ACTIVE) =>
  `/museums/${id}/enrichment/status?${query}`;

const openBench = async () => {
  const museums = new InMemoryMuseumRepository();
  await museums.create({ name: 'Louvre', slug: 'louvre' });
  await museums.create({ name: 'Fermé', slug: 'ferme' });
  await museums.update(DISABLED, { isActive: false });
  const cache = new InMemoryEnrichmentCache();
  const queue = new InMemoryMuseumEnrichmentQueue();
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    '/museums',
    createMuseumRouter({ enrichMuseumUseCase: new EnrichMuseumUseCase(museums, cache, queue) }),
  );
  app.use(errorHandler);

  const read = async (path: string, ip = VISITOR) =>
    await request(app).get(path).set('X-Forwarded-For', ip);
  const readMany = async (path: string, times: number) => {
    const statuses = new Set<number>();
    for (let turn = 0; turn < times; turn += 1) statuses.add((await read(path)).status);
    return [...statuses];
  };
  const fill = async (museumId = ACTIVE, locale = 'fr') => {
    const view = makeEnrichmentView({ museumId, locale, fetchedAt: new Date().toISOString() });
    await cache.upsert(view);
    return view;
  };
  return { app, queue, read, readMany, fill, searches: () => queue.snapshot().map((j) => j.jobId) };
};

describe('les informations d’un musée se lisent sans compte', () => {
  let bench: Awaited<ReturnType<typeof openBench>>;

  beforeEach(async () => {
    clearRateLimitBuckets();
    bench = await openBench();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  describe('MUS-1 · sans session, pour les musées actifs', () => {
    it('MUS-1 · une fiche fraîche est rendue sans lancer de recherche', async () => {
      const view = await bench.fill();

      const res = await bench.read(sheet('locale=fr'));

      expect([res.status, res.body]).toEqual([200, { status: 'ready', data: view }]);
      expect(bench.searches()).toEqual([]);
    });

    it('MUS-1 · une fiche absente lance une recherche, dont l’avancement se lit aussi', async () => {
      const pending = { status: 'pending', jobId: 'mus:1:fr' };

      const first = await bench.read(sheet('locale=fr'));
      const waiting = await bench.read(progress('locale=fr&jobId=mus:1:fr'));
      const view = await bench.fill();
      const done = await bench.read(progress('locale=fr&jobId=mus:1:fr'));

      expect([first.status, first.body]).toEqual([202, pending]);
      expect([waiting.status, waiting.body]).toEqual([202, pending]);
      expect([done.status, done.body]).toEqual([200, { status: 'ready', data: view }]);
      expect(bench.searches()).toEqual(['mus:1:fr']);
    });

    it.each(['completed', 'mus:2:en', 'mus:1:de'])(
      'MUS-1 · le jobId « %s » n’est jamais cherché ni renvoyé',
      async (jobId) => {
        const res = await bench.read(progress(`locale=fr&jobId=${jobId}`));

        expect([res.status, res.body]).toEqual([202, { status: 'pending', jobId: 'mus:1:fr' }]);
        expect(bench.searches()).toEqual([]);
      },
    );

    it.each(['locale=fr', 'locale=fr&jobId=', `locale=fr&jobId=${'x'.repeat(129)}`])(
      'MUS-1 · un avancement sans jobId valable est refusé (%#)',
      async (query) => {
        expect((await bench.read(progress(query))).status).toBe(400);
      },
    );

    it.each(['Bearer perime', `Bearer ${makeToken()}`])(
      'MUS-1 · une session, valide ou non, ne change pas la réponse (%#)',
      async (authorization) => {
        const view = await bench.fill();

        const res = await request(bench.app)
          .get(sheet('locale=fr'))
          .set('Authorization', authorization);

        expect([res.status, res.body]).toEqual([200, { status: 'ready', data: view }]);
      },
    );

    it.each([DISABLED, 9999])(
      'MUS-1 · le musée %i, désactivé ou inconnu, est introuvable sur les deux routes',
      async (id) => {
        await bench.fill(id);

        for (const path of [
          sheet('locale=fr', id),
          sheet('locale=de', id),
          progress('locale=fr&jobId=mus:2:fr', id),
        ]) {
          const res = await bench.read(path);
          expect([res.status, res.body.error]).toEqual([
            404,
            expect.objectContaining({ code: 'NOT_FOUND', message: 'Museum not found' }),
          ]);
        }
        expect(bench.searches()).toEqual([]);
      },
    );
  });

  describe('MUS-2 · une recherche par langue de l’app, 60 lectures par minute et par réseau', () => {
    it.each([
      [['fr-FR', 'fr', 'FR', 'fr_CA'], 'mus:1:fr'],
      [['zh-TW', 'zh'], 'mus:1:zh'],
      [['xx', 'yy', 'en'], 'mus:1:en'],
    ])('MUS-2 · %j ne lancent qu’une recherche', async (locales, jobId) => {
      for (const locale of locales) {
        const res = await bench.read(sheet(`locale=${locale}`));
        expect([res.status, res.body]).toEqual([202, { status: 'pending', jobId }]);
        const status = await bench.read(progress(`locale=${locale}&jobId=x`));
        expect([status.status, status.body]).toEqual([202, { status: 'pending', jobId }]);
      }
      expect(bench.searches()).toEqual([jobId]);
    });

    it('MUS-2 · « FR » lit la fiche française', async () => {
      await bench.fill();

      const res = await bench.read(sheet('locale=FR'));

      expect([res.status, res.body.data?.locale]).toEqual([200, 'fr']);
    });

    it.each(['locale=ca-valencia', 'locale=f', 'locale=fr&locale=en', ''])(
      'MUS-2 · la demande « %s » est refusée pour sa forme',
      async (query) => {
        expect((await bench.read(sheet(query))).status).toBe(400);
      },
    );

    it('MUS-2 · la 61e lecture d’un réseau est refusée, pas celle d’un autre', async () => {
      await bench.fill();

      expect(await bench.readMany(sheet('locale=fr'), READINGS_PER_MINUTE)).toEqual([200]);

      expect((await bench.read(sheet('locale=fr'))).status).toBe(429);
      expect((await bench.read(sheet('locale=fr'), '203.0.113.8')).status).toBe(200);
      expect((await bench.read(sheet('locale=fr', 'abc'))).status).toBe(429);
      expect((await bench.read(sheet(''))).status).toBe(400);
    });

    it.each([sheet(''), sheet('locale=fr', 'abc'), sheet('locale=fr', 2_147_483_648)])(
      'MUS-2 · soixante demandes mal formées ne consomment rien (%s)',
      async (path) => {
        await bench.fill();

        expect(await bench.readMany(path, READINGS_PER_MINUTE)).toEqual([400]);

        expect((await bench.read(sheet('locale=fr'))).status).toBe(200);
      },
    );

    it.each([9999, 2_147_483_647])(
      'MUS-2 · le musée inconnu %i compte dans la limite',
      async (id) => {
        expect(await bench.readMany(sheet('locale=fr', id), READINGS_PER_MINUTE)).toEqual([404]);

        expect((await bench.read(sheet('locale=fr'))).status).toBe(429);
      },
    );

    it('MUS-2 · suivre l’avancement ne consomme pas la limite', async () => {
      expect(await bench.readMany(progress('locale=fr&jobId=mus:1:fr'), 84)).toEqual([202]);

      expect((await bench.read(sheet('locale=fr'))).status).toBe(202);
    });
  });
});
