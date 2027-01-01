import { processMuseumEnrichmentJob } from '@modules/museum/adapters/primary/museum-enrichment.worker';
import { EnrichMuseumUseCase } from '@modules/museum/useCase/enrichment/enrichMuseum.useCase';

import { InMemoryMuseumEnrichmentQueue } from '../../helpers/museum/in-memory-museum-enrichment-queue';
import { makeEnrichmentCacheAdapter } from '../../helpers/museum/museum-enrichment-repo.fake';
import { InMemoryMuseumRepository } from '../../helpers/museum/inMemoryMuseumRepository';
import {
  closed,
  closedUntil,
  dayOf,
  hoursAt,
  LOUVRE,
  open,
  paris,
} from '../../helpers/museum/opening-hours';

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const job = { museumId: 1, locale: 'fr' };

const storedRow = (openingHours: Record<string, unknown> | null) => ({
  ...job,
  summary: null,
  wikidataQid: null,
  website: null,
  phone: null,
  imageUrl: null,
  openingHours,
  fetchedAt: new Date('2027-01-01T08:00:00Z'),
});

const museumWithCoordinates = async () => {
  const museumRepo = new InMemoryMuseumRepository();
  await museumRepo.create({ name: 'Louvre', slug: 'louvre', latitude: 48.86, longitude: 2.33 });
  return museumRepo;
};

const readAt = async (openingHours: Record<string, unknown> | null, now: Date) => {
  const { adapter, enrichmentRepo } = makeEnrichmentCacheAdapter();
  enrichmentRepo.setExisting(storedRow(openingHours));
  const queue = new InMemoryMuseumEnrichmentQueue();
  const useCase = new EnrichMuseumUseCase(
    await museumWithCoordinates(),
    adapter,
    queue,
    THIRTY_DAYS,
    () => now,
  );
  const results = [await useCase.execute(job), await useCase.getJobStatus(job)];
  expect(queue.snapshot()).toHaveLength(0);
  return results.map((result) => {
    if (result.status !== 'ready') throw new Error('expected a ready sheet');
    return result.data.openingHours;
  });
};

const storeFromTag = async (tag: string | null) => {
  const { adapter, enrichmentRepo } = makeEnrichmentCacheAdapter();
  await processMuseumEnrichmentJob(job, {
    museumRepo: await museumWithCoordinates(),
    cache: adapter,
    wikidata: { findMuseumQid: async () => null, fetchFacts: async () => null },
    wikipedia: { fetchSummary: async () => null },
    fetchOpeningHoursTag: async () => tag,
    clock: () => paris('2027-01-06 12:00'),
  });
  return enrichmentRepo.saved[0].openingHours;
};

describe('HOR-1 · open or closed is computed at every read, in Paris time', () => {
  const oldRow = {
    raw: 'Tu-Su 10:00-18:00',
    status: 'open',
    statusReason: 'currently_open',
    opensAtLocal: '10:00',
    closesAtLocal: '18:00',
    weekly: [],
  };

  it('closes an old row stored as open once the day is over, on both routes', async () => {
    const [sheet, status] = await readAt(oldRow, paris('2027-01-02 20:00'));
    expect(sheet).toMatchObject(closed);
    expect(status).toMatchObject(closed);
  });

  it('opens the same old row during the day', async () => {
    const [sheet, status] = await readAt(oldRow, paris('2027-01-02 11:00'));
    expect(sheet).toMatchObject(open('10:00', '18:00'));
    expect(status).toEqual(sheet);
  });

  it('reads again a row that was stored as unparseable', async () => {
    const [sheet] = await readAt(
      { raw: LOUVRE, status: 'unknown', statusReason: 'unparseable' },
      paris('2027-01-02 11:00'),
    );
    expect(sheet).toMatchObject(open('09:00', '18:00'));
  });

  it.each([[null], [{ status: 'open' }], [{ raw: 12 }]])(
    'shows no hours when %j holds no raw text',
    async (stored) => {
      expect(await readAt(stored, paris('2027-01-02 11:00'))).toEqual([null, null]);
    },
  );

  it.each([
    ['Tu-Su 10:00-18:00', '2026-07-15T08:30:00Z', open('10:00', '18:00')],
    ['Tu-Su 10:00-18:00', '2027-01-06T08:30:00Z', closedUntil('10:00', '18:00')],
    ['Tu-Su 10:00-18:00', '2027-01-03T23:30:00Z', closed],
    ['Mo-Su 10:00-18:00', '2027-01-03T23:30:00Z', closedUntil('10:00', '18:00')],
  ])('reads %s at %s on the Paris clock', async (raw, instant, expected) => {
    const [sheet] = await readAt({ raw }, new Date(instant));
    expect(sheet).toMatchObject(expected);
  });

  it.each([
    ['2027-01-04 10:00', open('10:00', '18:00')],
    ['2027-01-04 17:59', open('10:00', '18:00')],
    ['2027-01-04 18:00', closed],
  ])('counts the opening minute in and the closing minute out at %s', (local, expected) => {
    expect(hoursAt('Mo-Su 10:00-18:00', local)).toMatchObject(expected);
  });

  it('points to the next open day once the day is over', () => {
    const hours = hoursAt('Mo 10:00-18:00; We-Su 10:00-18:00', '2027-01-04 19:00');
    expect(hours).toMatchObject(closed);
    expect(dayOf(hours, 'tue')).toBe('closed');
    expect(dayOf(hours, 'wed')).toBe('10:00-18:00');
  });

  it('stores the raw text alone', async () => {
    expect(await storeFromTag('Mo-Fr 09:00-18:00')).toEqual({ raw: 'Mo-Fr 09:00-18:00' });
    expect(await storeFromTag(null)).toBeNull();
  });
});
