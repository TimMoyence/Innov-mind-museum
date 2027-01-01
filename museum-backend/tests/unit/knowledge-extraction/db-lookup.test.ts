import { DbLookupService } from '@modules/knowledge-extraction/useCase/lookup/db-lookup.service';
import { setClock } from 'tests/helpers/clock';
import { makeMuseumEnrichment } from 'tests/helpers/knowledge-extraction/extraction.fixtures';
import {
  makeArtworkPage,
  makeMuseumPage,
  NOW,
} from 'tests/helpers/knowledge-extraction/read-page.fixtures';

import type { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const GALLERY = 'https://nationalgallery.org.uk/paintings/arnolfini';
const BLOG = 'https://carnet-dart.fr/arnolfini';
const TITLE = 'Les Époux Arnolfini';

const serviceWith = (pages: ReadPage[], sheets: MuseumEnrichment[] = []) => {
  const findNamed = jest.fn().mockResolvedValue(pages);
  const searchByName = jest.fn().mockResolvedValue(sheets);
  return {
    findNamed,
    searchByName,
    service: new DbLookupService({ findNamed } as never, { searchByName }),
  };
};

describe('DbLookupService', () => {
  beforeEach(() => {
    setClock(NOW.getTime());
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('gives the facts of the pages about the artwork looked at', async () => {
    const { service } = serviceWith([makeArtworkPage(GALLERY, { date: '1434' })]);

    expect(await service.lookup({ title: TITLE }, 'fr')).toContain('[established] Date: 1434');
  });

  it('leaves out the pages about a namesake by another artist', async () => {
    const { service } = serviceWith([
      makeArtworkPage(GALLERY, { artist: 'Jan van Eyck', date: '1434' }),
      makeArtworkPage(BLOG, { artist: 'Fernando Botero', date: '1978' }),
    ]);

    const block = await service.lookup({ title: TITLE, artist: 'Van Eyck' }, 'fr');

    expect(block).toContain('1434');
    expect(block).not.toMatch(/1978|Botero/);
  });

  it('gives nothing when two artists share the title and none is known', async () => {
    const { service } = serviceWith([
      makeArtworkPage(GALLERY, { artist: 'Jan van Eyck', date: '1434' }),
      makeArtworkPage(BLOG, { artist: 'Fernando Botero', date: '1978' }),
    ]);

    expect(await service.lookup({ title: TITLE }, 'fr')).toBe('');
  });

  it('gives the sheet of the museum, unless a page carries established hours', async () => {
    const sheet = makeMuseumEnrichment({ openingHours: { raw: 'Tu-Su 10:00-18:00' } });
    const hours = { openingHours: '9 h – 18 h' };
    const alone = serviceWith([], [sheet]);
    const withMuseumPage = serviceWith([makeMuseumPage('https://louvre.fr', hours)], [sheet]);
    const withBlog = serviceWith([makeMuseumPage(BLOG, hours)], [sheet]);
    const asked = { title: 'Musée du Louvre' };

    expect(await alone.service.lookup(asked, 'fr')).toContain('  Hours: Tu-Su 10:00-18:00');
    expect(alone.searchByName).toHaveBeenCalledWith('Musée du Louvre', 'fr');
    expect(await withMuseumPage.service.lookup(asked, 'fr')).not.toContain('Tu-Su');
    expect(await withBlog.service.lookup(asked, 'fr')).toContain('Tu-Su');
  });

  it('gives nothing for an empty title, without any search', async () => {
    const { service, findNamed } = serviceWith([makeArtworkPage(GALLERY)]);

    expect(await service.lookup({ title: '  ' }, 'fr')).toBe('');
    expect(findNamed).not.toHaveBeenCalled();
  });

  it('gives nothing when the database fails', async () => {
    const { service, findNamed } = serviceWith([]);
    findNamed.mockRejectedValue(new Error('base injoignable'));

    expect(await service.lookup({ title: TITLE }, 'fr')).toBe('');
  });
});
