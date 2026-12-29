import { WikidataPhotoClient } from '@modules/chat/adapters/secondary/search/wikidata-photo.client';

import {
  makeWikidataEntity,
  makeWikidataFetch,
} from '../../helpers/search-clients/wikidata.fixture';

const FILE_PATH = 'https://commons.wikimedia.org/wiki/Special:FilePath';

const AUTHORS = {
  Q42207: makeWikidataEntity({
    label: 'Le Caravage',
    aliases: ['Caravaggio', 'Michelangelo Merisi da Caravaggio'],
  }),
  Q5592: makeWikidataEntity({ label: 'Michel-Ange', aliases: ['Michelangelo'] }),
  Q37562: makeWikidataEntity({ label: 'Donatello' }),
};

const originalFetch = global.fetch;

const filesFor = async (subject: string, found: Parameters<typeof makeWikidataFetch>[0]) => {
  const fetchMock = makeWikidataFetch(found, AUTHORS);
  global.fetch = fetchMock as unknown as typeof fetch;
  const photos = await new WikidataPhotoClient().searchPhotos(subject);
  return { fetchMock, files: photos.map(({ url }) => url.replace(`${FILE_PATH}/`, '')) };
};

afterEach(() => {
  global.fetch = originalFetch;
});

describe('CHAT-IMG-8 · l’œuvre de l’auteur nommé passe devant un homonyme plus connu', () => {
  it('CHAT-IMG-8 · le Bacchus de Michel-Ange, pas celui du Caravage', async () => {
    const { files } = await filesFor('Bacchus Michelangelo', {
      Q2011510: makeWikidataEntity({
        label: 'Bacchus',
        description: 'painting by Michelangelo Merisi da Caravaggio',
        photos: [{ file: 'Caravaggio.jpg' }],
        authors: ['Q42207'],
        sites: 26,
      }),
      Q1144620: makeWikidataEntity({
        label: 'Bacchus',
        description: 'sculpture by Michelangelo',
        photos: [{ file: 'Michelangelo.jpg' }],
        authors: ['Q5592'],
        sites: 23,
      }),
    });

    expect(files).toEqual(['Michelangelo.jpg', 'Caravaggio.jpg']);
  });

  it('CHAT-IMG-8 · le David de Donatello, pas un lauréat du prix de cinéma', async () => {
    const { files } = await filesFor('David Donatello', {
      Q31579: makeWikidataEntity({
        label: 'David di Donatello',
        photos: [{ file: 'Prize.jpg' }],
        sites: 40,
      }),
      Q1: makeWikidataEntity({
        label: 'David',
        description: 'marbre de Donatello',
        photos: [{ file: 'Marble.jpg' }],
        authors: ['Q37562'],
        sites: 7,
      }),
      Q2: makeWikidataEntity({
        label: 'David',
        description: 'bronze de Donatello',
        photos: [{ file: 'Bronze.jpg' }],
        authors: ['Q37562'],
        sites: 31,
      }),
    });

    expect(files).toEqual(['Bronze.jpg', 'Marble.jpg', 'Prize.jpg']);
  });

  it('CHAT-IMG-8 · un lieu sans auteur garde sa photo, sans requête de plus', async () => {
    const { files, fetchMock } = await filesFor('Pont de pierre Bordeaux', {
      Q1773424: makeWikidataEntity({ label: 'Pont de pierre', photos: [{ file: 'Pont.jpg' }] }),
    });

    expect(files).toEqual(['Pont.jpg']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
