jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { WikidataPhotoClient } from '@modules/chat/adapters/secondary/search/wikidata-photo.client';
import { WikimediaCommonsClient } from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';

import {
  makeAnswer,
  makeAnswerImageBench,
  makeImageBank,
} from '../../helpers/chat/answer-image.fixtures';
import {
  makeJsonResponse,
  makeWikidataEntity,
  makeWikidataFetch,
} from '../../helpers/search-clients/wikidata.fixture';

const SUBJECT = 'Cathédrale Saint-André Bordeaux';
const FILE = 'Cathédrale St André Bordeaux 3.jpg';
const PAGE = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(FILE)}`;

const CATHEDRAL = makeWikidataEntity({
  label: SUBJECT,
  photos: [{ file: FILE }, { file: 'Autre.jpg' }],
  sites: 30,
});

const commonsPage = (extmetadata: Record<string, { value: string }>) => ({
  query: {
    pages: {
      '1': {
        title: `File:${FILE}`,
        imageinfo: [
          {
            url: 'https://upload.wikimedia.org/cathedrale.jpg',
            thumburl: 'https://upload.wikimedia.org/960px-cathedrale.jpg',
            width: 1920,
            height: 1080,
            extmetadata: { ObjectName: { value: SUBJECT }, ...extmetadata },
          },
        ],
      },
    },
  },
});

const CREDIT = {
  Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Chabe01">Chabe01</a>' },
  LicenseShortName: { value: 'CC BY-SA 4.0' },
};

const originalFetch = global.fetch;

const answerFrom = (commons: () => Response) => {
  const wikidata = makeWikidataFetch({ Q2: CATHEDRAL });
  const fetchMock = jest.fn((url: string) =>
    new URL(url).host === 'commons.wikimedia.org' ? Promise.resolve(commons()) : wikidata(url),
  );
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
};

const officialImage = async () => {
  const bench = makeAnswerImageBench({
    answers: [makeAnswer(SUBJECT)],
    wikidata: new WikidataPhotoClient(),
  });
  const [image] = await bench.imagesOf('Que voir ici ?');
  return image;
};

afterEach(() => {
  global.fetch = originalFetch;
});

describe('CHAT-CREDIT-1 · la photo arrive avec son auteur, sa licence et sa page', () => {
  it('CHAT-CREDIT-1 · photo officielle : auteur sans balise, licence et page', async () => {
    const fetchMock = answerFrom(() => makeJsonResponse(commonsPage(CREDIT)));

    await expect(officialImage()).resolves.toMatchObject({
      source: 'wikidata',
      attribution: 'Chabe01',
      license: 'CC BY-SA 4.0',
      pageUrl: PAGE,
    });

    const asked = fetchMock.mock.calls
      .map(([url]) => new URL(url))
      .filter(({ host }) => host === 'commons.wikimedia.org')
      .map(({ searchParams }) => searchParams.get('titles'));
    expect(asked).toEqual([`File:${FILE}`]);
  });

  it.each([
    ['en panne', () => makeJsonResponse({}, 503)],
    ['sans auteur ni licence', () => makeJsonResponse(commonsPage({}))],
  ])('CHAT-CREDIT-1 · crédit %s : la photo garde sa page', async (_case, commons) => {
    answerFrom(commons);

    const image = await officialImage();

    expect(image).toMatchObject({ source: 'wikidata', pageUrl: PAGE });
    expect(image).not.toHaveProperty('attribution');
    expect(image).not.toHaveProperty('license');
  });

  it('CHAT-CREDIT-1 · photo de Commons : tout arrive avec la recherche', async () => {
    const answers = [
      makeJsonResponse({ query: { search: [{ title: `File:${FILE}` }] } }),
      makeJsonResponse(commonsPage(CREDIT)),
    ];
    const fetchMock = jest.fn(() => Promise.resolve(answers.shift()));
    global.fetch = fetchMock as unknown as typeof fetch;
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(SUBJECT)],
      commons: new WikimediaCommonsClient(),
    });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toMatchObject([
      { source: 'commons', attribution: 'Chabe01', license: 'CC BY-SA 4.0', pageUrl: PAGE },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['musaium', 'unsplash'] as const)(
    'CHAT-CREDIT-1 · %s : ni licence ni page inventées',
    async (source) => {
      const bench = makeAnswerImageBench({
        answers: [makeAnswer(SUBJECT)],
        [source]: makeImageBank([{ caption: SUBJECT }]),
      });

      const [image] = await bench.imagesOf('Que voir ici ?');

      expect(image).toMatchObject({ source });
      expect(image).not.toHaveProperty('license');
      expect(image).not.toHaveProperty('pageUrl');
    },
  );
});
