jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { chatRouteSocketCeilingMs } from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import {
  commonsPageUrl,
  fetchCommonsCredit,
  WikimediaCommonsClient,
} from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';
import { CREDIT_TIMEOUT_MS } from '@modules/chat/domain/ports/image-source.port';
import { env } from '@src/config/env';

import {
  makeAnswer,
  makeAnswerImageBench,
  makeImageBank,
} from '../../helpers/chat/answer-image.fixtures';
import { makeJsonResponse } from '../../helpers/search-clients/wikidata.fixture';

const originalFetch = global.fetch;
const { signal } = new AbortController();

const answerWith = (body: unknown): void => {
  global.fetch = jest.fn(() => Promise.resolve(makeJsonResponse(body)));
};

afterEach(() => {
  global.fetch = originalFetch;
});

describe('commonsPageUrl', () => {
  it.each([
    ['File:Pont de pierre.jpg', 'File:Pont%20de%20pierre.jpg'],
    ['Pont de pierre.jpg', 'File:Pont%20de%20pierre.jpg'],
    ['File:Où ? 100 %.jpg', 'File:O%C3%B9%20%3F%20100%20%25.jpg'],
  ])('%s', (title, path) => {
    expect(commonsPageUrl(title)).toBe(`https://commons.wikimedia.org/wiki/${path}`);
  });
});

describe('fetchCommonsCredit', () => {
  it('reads the author, the license and the page of the file', async () => {
    answerWith({
      query: {
        pages: {
          '1': {
            title: 'File:A.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/a.jpg',
                extmetadata: {
                  Artist: { value: '<b>Chabe01</b>' },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                },
              },
            ],
          },
        },
      },
    });

    await expect(fetchCommonsCredit('File:A.jpg', signal)).resolves.toEqual({
      photographerName: 'Chabe01',
      license: 'CC BY-SA 4.0',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    });
  });

  it.each([{}, { query: { pages: {} } }, { query: { pages: { '-1': { title: 'File:A.jpg' } } } }])(
    'has no credit for %j',
    async (body) => {
      answerWith(body);

      await expect(fetchCommonsCredit('File:A.jpg', signal)).resolves.toEqual({
        photographerName: '',
      });
    },
  );
});

describe('the author received as HTML', () => {
  it.each([
    ['<a href="//x">Jean-David &amp; Anne-Laure</a>', 'Jean-David & Anne-Laure'],
    [
      '<div>Unknown artist<span style="display: none;">Unknown artist</span></div>',
      'Unknown artist',
    ],
    [
      '<span style="display:none">caché</span>L&#39;atelier &quot;Nadar&quot;',
      'L\'atelier "Nadar"',
    ],
    ['&#x00C9;mile&nbsp;Zola', 'Émile Zola'],
    ['&amp;lt;b&amp;gt;', '&lt;b&gt;'],
    ['&inconnue; &#99999999;', '&inconnue; &#99999999;'],
    ['<span style="display:none">jamais fermé', ''],
    ['<img style="display:none" src="x">Jean Dupont', 'Jean Dupont'],
    ['&#0;A&#xD800;', '&#0;A&#xD800;'],
  ])('%s → %s', async (html, author) => {
    answerWith({
      query: {
        pages: {
          '1': {
            title: 'File:A.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/a.jpg',
                extmetadata: { Artist: { value: html } },
              },
            ],
          },
        },
      },
    });

    await expect(fetchCommonsCredit('File:A.jpg', signal)).resolves.toMatchObject({
      photographerName: author,
    });
  });
});

describe('the caption of a Commons photo', () => {
  it('keeps the translated titles that Commons hides', async () => {
    const title = 'File:Starry Night.jpg';
    const hidden = 'The Starry Night<div style="display: none;">La Nuit étoilée</div>';
    const page = {
      title,
      imageinfo: [
        {
          url: 'https://upload.wikimedia.org/a.jpg',
          extmetadata: { ObjectName: { value: hidden } },
        },
      ],
    };
    answerWith({ query: { search: [{ title }], pages: { '1': page } } });

    const [photo] = await new WikimediaCommonsClient().searchPhotos('La Nuit étoilée');

    expect(photo?.caption).toContain('La Nuit étoilée');
  });
});

describe('the connection of a chat request', () => {
  it('stays open during the search of the photo, then of its credit', () => {
    expect(chatRouteSocketCeilingMs).toBeGreaterThan(
      env.llm.totalBudgetMs +
        env.guardrails.judgeTimeoutMs +
        env.imageEnrichment.fetchTimeoutMs +
        CREDIT_TIMEOUT_MS,
    );
  });
});

describe('the credit of the chosen photo', () => {
  const subject = 'Pont de pierre Bordeaux';

  it('is kept when another source never answers', async () => {
    const silent = { searchPhotos: () => new Promise<never>(() => undefined) };
    const findCredit = jest.fn().mockResolvedValue({ photographerName: 'Chabe01' });
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(subject)],
      wikidata: { ...makeImageBank([{ caption: subject }]), findCredit },
      commons: silent,
      fetchTimeoutMs: 50,
    });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toMatchObject([
      { attribution: 'Chabe01' },
    ]);
  });

  it('is never asked when another source wins', async () => {
    const findCredit = jest.fn().mockResolvedValue({ photographerName: 'Chabe01' });
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(subject)],
      musaium: makeImageBank([{ caption: subject }]),
      wikidata: { ...makeImageBank([{ caption: subject }]), findCredit },
    });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toMatchObject([{ source: 'musaium' }]);
    expect(findCredit).not.toHaveBeenCalled();
  });

  it('is asked again at the next question when it failed', async () => {
    const findCredit = jest
      .fn()
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValue({ photographerName: 'Chabe01' });
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(subject), makeAnswer(subject)],
      wikidata: { ...makeImageBank([{ caption: subject }]), findCredit },
    });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toHaveLength(1);
    await expect(bench.imagesOf('Et encore ?')).resolves.toMatchObject([
      { attribution: 'Chabe01' },
    ]);
  });
});

describe('a credit slower than the time left for the image', () => {
  it('leaves the image on the answer', async () => {
    const subject = 'Pont de pierre Bordeaux';
    const wikidata = {
      ...makeImageBank([{ caption: subject }]),
      findCredit: () => new Promise<never>(() => undefined),
    };
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(subject)],
      wikidata,
      fetchTimeoutMs: 50,
    });

    await expect(bench.imagesOf('Que voir ici ?')).resolves.toHaveLength(1);
  });
});
