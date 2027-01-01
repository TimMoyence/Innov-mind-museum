import request from 'supertest';

import { createMuseumRouter } from '@modules/museum/adapters/primary/http/routes/museum.route';
import { Museum } from '@modules/museum/domain/museum/museum.entity';
import { errorHandler } from '@shared/middleware/error.middleware';
import { as, GuestBench } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';
import express from 'express';

import type { EnrichMuseumUseCase } from '@modules/museum/useCase/enrichment/enrichMuseum.useCase';

jest.mock('@shared/http/nominatim.client', () => ({
  ...jest.requireActual<typeof import('@shared/http/nominatim.client')>(
    '@shared/http/nominatim.client',
  ),
  geocodeWithNominatim: async () => await Promise.resolve(null),
}));

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const TOO_MANY = 429;

describeIntegration('ESS-7 · lire avant la première question, sans session [vraie base]', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const PUBLIC = [
    '/api/daily-art',
    '/api/museums/directory',
    '/api/museums/search?q=tenant',
    '/api/museums/test-tenant-42',
    '/api/museums/42/low-data-pack',
  ];

  it.each(PUBLIC)('ESS-7 · %s → 200', async (path) => {
    expect((await request(bench.app).get(path)).status).toBe(200);
  });

  it('ESS-7 · un musée désactivé est introuvable sans compte : numéro, adresse et pack hors ligne', async () => {
    const museums = bench.harness.dataSource.getRepository(Museum);
    const closed = await museums.save(
      museums.create({ name: 'Musée fermé', slug: 'musee-ferme', isActive: false }),
    );

    for (const path of [String(closed.id), closed.slug, `${String(closed.id)}/low-data-pack`]) {
      expect((await request(bench.app).get(`/api/museums/${path}`)).status).toBe(404);
    }
  });

  it('ESS-7 · la fiche publique montre la charte, jamais les autres réglages ; le personnel lit tout', async () => {
    const config = { kbLocale: 'fr', branding: { primaryColor: '#aa0000' } };
    const museums = bench.harness.dataSource.getRepository(Museum);
    const { id } = await museums.save(
      museums.create({ name: 'Musée ouvert', slug: 'musee-ouvert', config }),
    );

    const card = await request(bench.app).get(`/api/museums/${String(id)}`);
    expect(card.body).toMatchObject({ museum: { id, name: 'Musée ouvert' } });
    expect((card.body as { museum: Museum }).museum.config).toEqual({ branding: config.branding });

    const staff = await bench.account({ role: 'super_admin' });
    const list = await request(bench.app).get('/api/museums').set(as(staff));
    const { museums: all } = list.body as { museums: Museum[] };
    expect(all.find((museum) => museum.id === id)?.config).toEqual(config);
  });

  it('ESS-7 · les mots-clés d’art ne demandent pas de session', async () => {
    const { status } = await request(bench.app).get('/api/chat/art-keywords?locale=fr');
    expect([200, 404]).toContain(status);
  });

  it('ESS-7 · la recherche garde une limite par réseau', async () => {
    const statuses: number[] = [];
    for (let turn = 0; turn < 61; turn += 1) {
      const { status } = await request(bench.app)
        .get('/api/museums/search?q=tenant')
        .set('X-Forwarded-For', '203.0.113.7');
      statuses.push(status);
    }
    expect(statuses[0]).toBe(200);
    expect(statuses.at(-1)).toBe(TOO_MANY);
    const elsewhere = await request(bench.app)
      .get('/api/museums/search?q=tenant')
      .set('X-Forwarded-For', '203.0.113.8');
    expect(elsewhere.status).toBe(200);
  });

  it.each([
    ['get', '/api/chat/sessions'],
    ['post', '/api/chat/sessions'],
    ['post', '/api/chat/art-keywords'],
    ['get', '/api/museums'],
    ['post', '/api/museums'],
    ['put', '/api/museums/42'],
    ['get', '/api/museums/detect-museum?lat=48.86&lng=2.33'],
  ] as const)('ESS-7 · %s %s sans session → 401', async (method, path) => {
    expect((await bench.send(method, path)).status).toBe(401);
  });

  it('ESS-7 · les informations d’un musée se lisent sans session et pendant un essai', async () => {
    const execute = jest.fn().mockResolvedValue({ status: 'pending', jobId: 'mus:42:fr' });
    const app = express();
    app.use(
      '/museums',
      createMuseumRouter({ enrichMuseumUseCase: { execute } as unknown as EnrichMuseumUseCase }),
    );
    app.use(errorHandler);

    const guest = await bench.open();
    for (const headers of [{}, as(guest)]) {
      const res = await request(app).get('/museums/42/enrichment?locale=fr').set(headers);
      expect(res.status).toBe(202);
    }
    expect(execute).toHaveBeenCalledWith({ museumId: 42, locale: 'fr' });
  });
});
