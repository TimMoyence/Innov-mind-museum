import { WikimediaCommonsClient } from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';

const page = (title: string) => ({
  title,
  imageinfo: [{ url: `https://upload.wikimedia.org/${title.replace('File:', '')}` }],
});

const respond = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

describe('CHAT-IMG-5 · Commons images come in the order of the search', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('keeps the relevance order of the search, not the age of the pages', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        respond({
          query: {
            search: [{ title: 'File:Guernica.jpg' }, { title: 'File:Mural.jpg' }],
          },
        }),
      )
      .mockResolvedValueOnce(
        respond({
          query: { pages: { '12': page('File:Mural.jpg'), '9000': page('File:Guernica.jpg') } },
        }),
      );

    const photos = await new WikimediaCommonsClient().searchPhotos('Guernica Pablo Picasso');

    expect(photos.map((photo) => photo.url)).toEqual([
      'https://upload.wikimedia.org/Guernica.jpg',
      'https://upload.wikimedia.org/Mural.jpg',
    ]);
  });
});
