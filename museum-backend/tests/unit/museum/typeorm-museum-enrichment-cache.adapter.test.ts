import {
  makeEnrichmentCacheAdapter as makeAdapter,
  type FakeMuseumRow,
} from '../../helpers/museum/museum-enrichment-repo.fake';

import type {
  MuseumEnrichmentView,
  ParsedOpeningHours,
} from '@modules/museum/domain/enrichment/enrichment.types';

const makeParsedHours = (): ParsedOpeningHours => ({
  raw: 'Mo-Su 09:00-18:00',
  status: 'open',
  statusReason: 'currently_open',
  closesAtLocal: '18:00',
  opensAtLocal: '09:00',
  weekly: [],
});

const makeView = (overrides: Partial<MuseumEnrichmentView> = {}): MuseumEnrichmentView => ({
  museumId: 42,
  locale: 'en',
  summary: 'A great museum.',
  wikidataQid: 'Q12345',
  website: 'https://example.com',
  phone: '+33 1 23 45 67 89',
  imageUrl: 'https://example.com/banner.jpg',
  openingHours: makeParsedHours(),
  admissionFees: null,
  collections: null,
  currentExhibitions: null,
  accessibility: null,
  fetchedAt: new Date('2026-05-16T10:00:00.000Z').toISOString(),
  ...overrides,
});

describe('TypeOrmMuseumEnrichmentCacheAdapter — stored opening hours', () => {
  it('upsert INSERT path: stores a fresh record of the raw text only when openingHours is non-null', async () => {
    const { adapter, enrichmentRepo } = makeAdapter();
    enrichmentRepo.setExisting(null);

    const view = makeView();
    await adapter.upsert(view);

    expect(enrichmentRepo.saved).toHaveLength(1);
    const persisted = enrichmentRepo.saved[0];
    expect(persisted).toBeDefined();
    expect(persisted.openingHours).not.toBeNull();
    expect(persisted.openingHours).not.toBe(view.openingHours);
    expect(persisted.openingHours).toEqual({ raw: 'Mo-Su 09:00-18:00' });
  });

  it('upsert INSERT path: stores null when openingHours is null (no `{}` regression)', async () => {
    const { adapter, enrichmentRepo } = makeAdapter();
    enrichmentRepo.setExisting(null);

    await adapter.upsert(makeView({ openingHours: null }));

    expect(enrichmentRepo.saved).toHaveLength(1);
    expect(enrichmentRepo.saved[0].openingHours).toBeNull();
  });

  it('upsert UPDATE path: assigns a fresh record of the raw text to the existing entity', async () => {
    const { adapter, enrichmentRepo } = makeAdapter();
    const existing: FakeMuseumRow = {
      museumId: 42,
      locale: 'en',
      openingHours: { stale: true },
      summary: 'stale',
      wikidataQid: null,
      website: null,
      phone: null,
      imageUrl: null,
      fetchedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    enrichmentRepo.setExisting(existing);

    const view = makeView();
    await adapter.upsert(view);

    expect(enrichmentRepo.saved).toHaveLength(1);
    const persisted = enrichmentRepo.saved[0];
    expect(persisted).toBeDefined();
    expect(persisted).toBe(existing);
    expect(persisted.openingHours).not.toBeNull();
    expect(persisted.openingHours).not.toBe(view.openingHours);
    expect(persisted.openingHours).toEqual({ raw: 'Mo-Su 09:00-18:00' });
  });
});
