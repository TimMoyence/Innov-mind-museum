jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { MusaiumCatalogueClient } from '@modules/chat/adapters/secondary/search/musaium-catalogue.client';
import { UnsplashClient } from '@modules/chat/adapters/secondary/search/unsplash.client';
import { WikimediaCommonsClient } from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';

import { makeUnsplashApiResult } from '../../helpers/search-clients/unsplash.fixture';

const TITLE = 'File:Bordeaux Pont de pierre R02.jpg';
const ORIGINAL =
  'https://upload.wikimedia.org/wikipedia/commons/e/e4/Bordeaux_Pont_de_pierre_R02.jpg';
const THUMB_960 =
  'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Bordeaux_Pont_de_pierre_R02.jpg/960px-Bordeaux_Pont_de_pierre_R02.jpg';

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const commonsApi =
  (originalWidth: number) =>
  (url: string): Promise<Response> => {
    if (url.includes('list=search')) {
      return Promise.resolve(json({ query: { search: [{ title: TITLE }] } }));
    }
    const asked = Number(new URL(url).searchParams.get('iiurlwidth'));
    const thumburl = asked >= originalWidth ? ORIGINAL : THUMB_960.replace('960px', `${asked}px`);
    return Promise.resolve(
      json({
        query: {
          pages: { '1': { title: TITLE, imageinfo: [{ url: ORIGINAL, thumburl }] } },
        },
      }),
    );
  };

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('CHAT-IMG-4 · une vignette nette en pleine largeur', () => {
  it('CHAT-IMG-4 · Commons : vignette de 960 px, original à part', async () => {
    global.fetch = jest.fn(commonsApi(6016)) as unknown as typeof fetch;

    const [photo] = await new WikimediaCommonsClient().searchPhotos('Pont de pierre Bordeaux', 1);

    expect(photo).toMatchObject({ url: ORIGINAL, thumbnailUrl: THUMB_960 });
  });

  it('CHAT-IMG-4 · Commons : un original plus étroit garde sa taille réelle', async () => {
    global.fetch = jest.fn(commonsApi(640)) as unknown as typeof fetch;

    const [photo] = await new WikimediaCommonsClient().searchPhotos('Pont de pierre Bordeaux', 1);

    expect(photo?.thumbnailUrl).toBe(ORIGINAL);
  });

  it('CHAT-IMG-4 · Unsplash : vignette de 960 px tirée de la grande photo', async () => {
    const regular = 'https://images.unsplash.com/photo-1?ixid=abc&q=80&w=1080';
    global.fetch = jest.fn(() =>
      Promise.resolve(
        json({
          results: [
            makeUnsplashApiResult({
              urls: { regular, small: 'https://images.unsplash.com/photo-1?ixid=abc&q=80&w=400' },
            }),
          ],
        }),
      ),
    ) as unknown as typeof fetch;

    const [photo] = await new UnsplashClient('key').searchPhotos('Pont de pierre Bordeaux');

    expect(photo).toMatchObject({
      url: regular,
      thumbnailUrl: 'https://images.unsplash.com/photo-1?ixid=abc&q=80&w=960',
    });
  });

  it('CHAT-IMG-4 · catalogue Musaium : vignette de 960 px, 1280 px en plein écran', async () => {
    const [photo] = await new MusaiumCatalogueClient().searchPhotos('Olympia');

    expect(photo?.url).toContain('/1280px-');
    expect(photo?.thumbnailUrl).toBe(photo?.url.replace('/1280px-', '/960px-'));
  });
});
