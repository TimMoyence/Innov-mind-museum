jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { WikidataPhotoClient } from '@modules/chat/adapters/secondary/search/wikidata-photo.client';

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
const FILE_PATH = 'https://commons.wikimedia.org/wiki/Special:FilePath';

const entity = (setup: Parameters<typeof makeWikidataEntity>[0]) =>
  makeWikidataEntity({
    aliases: ['cathédrale de Bordeaux'],
    description: 'édifice à Bordeaux',
    ...setup,
  });

const ORGAN = entity({
  label: 'orgue de la cathédrale Saint-André',
  photos: [{ file: 'Bordeaux Cathedral organ.jpg' }],
  sites: 1,
});
const CATHEDRAL = entity({
  label: 'cathédrale Saint-André',
  photos: [{ file: 'Cathédrale St André Bordeaux 3.jpg' }],
  sites: 30,
});

const benchWithWikidata = (setup: { commons?: ReturnType<typeof makeImageBank> } = {}) =>
  makeAnswerImageBench({
    answers: [makeAnswer(SUBJECT), makeAnswer(SUBJECT)],
    wikidata: new WikidataPhotoClient(),
    ...setup,
  });

const originalFetch = global.fetch;

const useFetch = (mock: jest.Mock): jest.Mock => {
  global.fetch = mock as unknown as typeof fetch;
  return mock;
};

afterEach(() => {
  global.fetch = originalFetch;
});

describe('CHAT-IMG-6 · la photo officielle du lieu ou de l’œuvre passe en premier', () => {
  it('CHAT-IMG-6 · la cathédrale, la plus connue, passe devant son orgue', async () => {
    useFetch(makeWikidataFetch({ Q1: ORGAN, Q2: CATHEDRAL }));
    const bench = benchWithWikidata({
      commons: makeImageBank([
        { url: 'https://commons.test/chaire.jpg', caption: `${SUBJECT}, chaire` },
      ]),
    });

    const file = `${FILE_PATH}/Cath%C3%A9drale%20St%20Andr%C3%A9%20Bordeaux%203.jpg`;
    await expect(bench.imagesOf('Que voir ici ?')).resolves.toMatchObject([
      { source: 'wikidata', url: file, thumbnailUrl: `${file}?width=960` },
    ]);
  });

  it('CHAT-IMG-6 · deux photos sur la fiche : celle que Wikidata préfère', async () => {
    const photos = [{ file: 'Ancienne.jpg' }, { file: 'Préférée.jpg', rank: 'preferred' }];
    useFetch(makeWikidataFetch({ Q2: entity({ label: SUBJECT, photos, sites: 3 }) }));

    const [photo] = await new WikidataPhotoClient().searchPhotos(SUBJECT);

    expect(photo?.url).toBe(`${FILE_PATH}/Pr%C3%A9f%C3%A9r%C3%A9e.jpg`);
  });

  it.each([
    ['sans photo', []],
    ['avec un plan que l’app ne sait pas afficher', [{ file: 'Plan.tif' }]],
    ['dont la photo est périmée', [{ file: 'Fausse.jpg', rank: 'deprecated' }]],
  ])('CHAT-IMG-6 · une fiche %s laisse la place à Commons', async (_case, photos) => {
    useFetch(makeWikidataFetch({ Q2: entity({ label: SUBJECT, photos, sites: 30 }) }));
    const bench = benchWithWikidata({ commons: makeImageBank([{ caption: SUBJECT }]) });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toMatchObject([{ source: 'commons' }]);
  });

  it('CHAT-IMG-6 · une fiche connue d’un autre lieu n’est jamais affichée', async () => {
    const photos = [{ file: 'Notre-Dame.jpg' }];
    const fetchMock = useFetch(
      makeWikidataFetch({ Q9: entity({ label: 'Notre-Dame', photos, sites: 200 }) }),
    );

    await expect(benchWithWikidata().imagesOf('Que voir ici ?')).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('CHAT-IMG-6 · aucune fiche trouvée : la seconde requête ne part pas', async () => {
    const fetchMock = useFetch(makeWikidataFetch({}));

    await expect(new WikidataPhotoClient().searchPhotos(SUBJECT)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['saturé', () => makeJsonResponse({ error: { code: 'cirrussearch-too-busy-error' } })],
    ['en panne', () => makeJsonResponse({}, 503)],
  ])(
    'CHAT-IMG-6 · Wikidata %s : la demande suivante le réinterroge et montre la photo',
    async (_case, outage) => {
      const answers = makeWikidataFetch({ Q2: CATHEDRAL });
      useFetch(answers.mockImplementationOnce(() => Promise.resolve(outage())));
      const bench = benchWithWikidata();

      await expect(bench.imagesOf('Que voir ici ?')).resolves.toEqual([]);
      await expect(bench.imagesOf('Et maintenant ?')).resolves.toHaveLength(1);
    },
  );
});
