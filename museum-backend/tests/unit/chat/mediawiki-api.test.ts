import {
  fetchMediaWiki,
  searchTitles,
} from '@modules/chat/adapters/secondary/search/mediawiki-api';
import { WikidataPhotoClient } from '@modules/chat/adapters/secondary/search/wikidata-photo.client';

import {
  makeJsonResponse,
  makeWikidataEntity,
  makeWikidataFetch,
} from '../../helpers/search-clients/wikidata.fixture';

const originalFetch = global.fetch;
const { signal } = new AbortController();

const answerWith = (body: unknown, status?: number): jest.Mock => {
  const fetchMock = jest.fn().mockResolvedValue(makeJsonResponse(body, status));
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
};

afterEach(() => {
  global.fetch = originalFetch;
});

describe('fetchMediaWiki', () => {
  it('queries the wiki asked for, in JSON', async () => {
    const fetchMock = answerWith({ query: { pages: {} } });

    await expect(fetchMediaWiki('commons', { titles: 'File:A.jpg' }, signal)).resolves.toEqual({
      query: { pages: {} },
    });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.host).toBe('commons.wikimedia.org');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      action: 'query',
      format: 'json',
      titles: 'File:A.jpg',
    });
  });

  it('names the wiki and the cause of an outage', async () => {
    answerWith({}, 503);
    await expect(fetchMediaWiki('wikidata', {}, signal)).rejects.toThrow('wikidata_http_503');

    answerWith({ error: { code: 'ratelimited' } });
    await expect(fetchMediaWiki('commons', {}, signal)).rejects.toThrow('commons_api_ratelimited');
  });
});

describe('searchTitles', () => {
  const search = { srsearch: 'Olympia', srlimit: '5' };

  it('returns the titles in the order of the search, without the unreadable rows', async () => {
    answerWith({ query: { search: [{ title: 'Q2' }, { title: 7 }, { title: 'Q1' }] } });

    await expect(searchTitles('wikidata', search, signal)).resolves.toEqual(['Q2', 'Q1']);
  });

  it('returns nothing when the answer has no result list', async () => {
    answerWith({});

    await expect(searchTitles('wikidata', search, signal)).resolves.toEqual([]);
  });
});

describe('WikidataPhotoClient', () => {
  it('reports an outage while reading the authors instead of guessing the photo', async () => {
    const work = makeWikidataEntity({
      label: 'Olympia',
      photos: [{ file: 'Olympia.jpg' }],
      authors: ['Q40599'],
    });
    const answers = makeWikidataFetch({ Q737062: work });
    const [found, read] = await Promise.all([
      answers('https://wiki.test/?list=search'),
      answers('https://wiki.test/?ids=Q737062'),
    ]);
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(found)
      .mockResolvedValueOnce(read)
      .mockResolvedValueOnce(makeJsonResponse({}, 503));
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(new WikidataPhotoClient().searchPhotos('Olympia Édouard Manet')).rejects.toThrow(
      'wikidata_http_503',
    );
  });
});
