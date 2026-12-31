jest.mock('@shared/logger/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

import { WikimediaCommonsClient } from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';
import { ImageEnrichmentService } from '@modules/chat/useCase/image/image-enrichment.service';

import type { ImageEnrichmentConfig } from '@modules/chat/useCase/image/image-enrichment.service';
import { makeSuggestedImage } from '../../helpers/chat/enrichedImage.fixtures';
import {
  makeUnsplashClientMock,
  makeUnsplashPhoto,
} from '../../helpers/search-clients/unsplash.fixture';

const makeConfig = (overrides: Partial<ImageEnrichmentConfig> = {}): ImageEnrichmentConfig => ({
  cacheTtlMs: 60_000,
  cacheMaxEntries: 100,
  fetchTimeoutMs: 5_000,
  ...overrides,
});

const MONA_LISA = makeSuggestedImage({ query: 'Mona Lisa' });

describe('ImageEnrichmentService', () => {
  describe('cache', () => {
    it('serves the second search of the same subject from the cache', async () => {
      const unsplash = makeUnsplashClientMock([makeUnsplashPhoto()]);
      const service = new ImageEnrichmentService(unsplash, makeConfig());

      const first = await service.enrich(MONA_LISA);
      const second = await service.enrich(MONA_LISA);

      expect(first).toHaveLength(1);
      expect(second).toEqual(first);
      expect(unsplash.searchPhotos).toHaveBeenCalledTimes(1);
    });

    it('ignores case and surrounding spaces in the subject', async () => {
      const unsplash = makeUnsplashClientMock([makeUnsplashPhoto()]);
      const service = new ImageEnrichmentService(unsplash, makeConfig());

      await service.enrich(makeSuggestedImage({ query: '  Mona Lisa  ' }));
      await service.enrich(makeSuggestedImage({ query: 'mona lisa' }));

      expect(unsplash.searchPhotos).toHaveBeenCalledTimes(1);
    });

    it('drops the oldest subject when the cache is full', async () => {
      const unsplash = makeUnsplashClientMock();
      const service = new ImageEnrichmentService(unsplash, makeConfig({ cacheMaxEntries: 2 }));

      for (const query of ['First', 'Second', 'Third', 'Third', 'First']) {
        await service.enrich(makeSuggestedImage({ query }));
      }

      expect(unsplash.searchPhotos.mock.calls.map(([query]) => query)).toEqual([
        'First',
        'Second',
        'Third',
        'First',
      ]);
    });

    it('searches again once the entry has expired', async () => {
      jest.useFakeTimers();
      try {
        const unsplash = makeUnsplashClientMock([makeUnsplashPhoto()]);
        const service = new ImageEnrichmentService(unsplash, makeConfig({ cacheTtlMs: 1 }));

        await service.enrich(MONA_LISA);
        jest.advanceTimersByTime(10);
        await service.enrich(MONA_LISA);

        expect(unsplash.searchPhotos).toHaveBeenCalledTimes(2);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it.each(['', '   '])('searches nothing for an empty subject "%s"', async (query) => {
    const unsplash = makeUnsplashClientMock([makeUnsplashPhoto()]);
    const service = new ImageEnrichmentService(unsplash, makeConfig());

    await expect(service.enrich(makeSuggestedImage({ query }))).resolves.toEqual([]);
    expect(unsplash.searchPhotos).not.toHaveBeenCalled();
  });

  it('returns nothing when no source is configured', async () => {
    const service = new ImageEnrichmentService(undefined, makeConfig());

    await expect(service.enrich(MONA_LISA)).resolves.toEqual([]);
  });

  it('keeps the image of a source that answers when another one times out', async () => {
    jest.useFakeTimers();
    try {
      const silent = { searchPhotos: jest.fn(() => new Promise<never>(() => undefined)) };
      const service = new ImageEnrichmentService(
        silent,
        makeConfig({ fetchTimeoutMs: 10 }),
        makeUnsplashClientMock([makeUnsplashPhoto()]),
      );

      const pending = service.enrich(MONA_LISA);
      await jest.advanceTimersByTimeAsync(11);

      await expect(pending).resolves.toMatchObject([{ source: 'commons' }]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the image of a source that answers when another one fails', async () => {
    const down = { searchPhotos: jest.fn().mockRejectedValue(new Error('connection refused')) };
    const service = new ImageEnrichmentService(
      makeUnsplashClientMock([makeUnsplashPhoto()]),
      makeConfig(),
      down,
    );

    await expect(service.enrich(MONA_LISA)).resolves.toMatchObject([{ source: 'unsplash' }]);
  });

  it('credits the Unsplash photographer', async () => {
    const service = new ImageEnrichmentService(
      makeUnsplashClientMock([makeUnsplashPhoto({ photographerName: 'Jane Doe' })]),
      makeConfig(),
    );

    const [image] = await service.enrich(MONA_LISA);

    expect(image?.attribution).toBe('Photo by Jane Doe on Unsplash');
  });

  it('shows the caption and the rationale written by the assistant', async () => {
    const service = new ImageEnrichmentService(
      makeUnsplashClientMock([makeUnsplashPhoto()]),
      makeConfig(),
    );

    const [image] = await service.enrich(
      makeSuggestedImage({
        query: 'Mona Lisa',
        caption: 'Mona Lisa at the Louvre',
        rationale: 'The exact work the visitor asked about.',
      }),
    );

    expect(image).toMatchObject({
      caption: 'Mona Lisa at the Louvre',
      rationale: 'The exact work the visitor asked about.',
    });
  });

  it('TIMER · une source qui rejette avant le délai ne laisse aucun minuteur armé', async () => {
    jest.useFakeTimers();
    try {
      const unsplash = makeUnsplashClientMock();
      unsplash.searchPhotos.mockRejectedValue(new Error('Unsplash 503'));
      const service = new ImageEnrichmentService(unsplash, makeConfig());

      await expect(service.enrich(MONA_LISA)).resolves.toEqual([]);

      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('PANNE-CACHE · un vrai vide de Commons (200 sans résultat) se garde en cache : la demande suivante n’interroge pas Commons', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ batchcomplete: '', query: { search: [] } }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const service = new ImageEnrichmentService(
        undefined,
        makeConfig(),
        new WikimediaCommonsClient(),
      );

      await expect(service.enrich(MONA_LISA)).resolves.toEqual([]);
      await expect(service.enrich(MONA_LISA)).resolves.toEqual([]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
