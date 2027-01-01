import { WikidataNamesClient } from '@modules/knowledge-extraction/adapters/secondary/external/wikidata-names.client';
import {
  ARNOLFINI,
  FakeWikidata,
  LOUVRE_MUSEUM,
} from 'tests/helpers/knowledge-extraction/wikidata.fixtures';

describe('MEM-3 · the names Wikidata knows', () => {
  const wikidata = new FakeWikidata();
  const names = new WikidataNamesClient(0);

  beforeEach(() => {
    wikidata.reset();
    wikidata.knows(...ARNOLFINI, LOUVRE_MUSEUM);
    jest
      .spyOn(global, 'fetch')
      .mockImplementation((input) => Promise.resolve(wikidata.answer(new Request(input).url)));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('MEM-3 · a busy Wikidata is asked again', async () => {
    wikidata.goesDown(1);
    const { titles, artists } = await names.ofArtwork('Les Époux Arnolfini', 'van Eyck');
    expect(titles).toContain('The Arnolfini Portrait');
    expect(artists).toContain('Jan van Eyck');

    wikidata.goesDown(1);
    expect(await names.ofMuseum('Musée du Louvre')).toContain('Louvre Museum');
  });

  it('MEM-3 · a Wikidata that stays down is asked twice, no more', async () => {
    wikidata.goesDown();

    await expect(names.ofMuseum('Musée du Louvre')).rejects.toThrow('wikidata_http_503');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('MEM-3 · the same title by another artist brings no name', async () => {
    expect(await names.ofArtwork('Les Époux Arnolfini', 'Fernando Botero')).toEqual({
      titles: [],
      artists: [],
    });
  });
});
