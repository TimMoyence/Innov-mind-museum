jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { MusaiumCatalogueClient } from '@modules/chat/adapters/secondary/search/musaium-catalogue.client';
import { UnsplashClient } from '@modules/chat/adapters/secondary/search/unsplash.client';
import { WikimediaCommonsClient } from '@modules/chat/adapters/secondary/search/wikimedia-commons.client';
import { createLlmSectionPlan } from '@modules/chat/useCase/llm/llm-sections';
import { mainAssistantOutputSchema } from '@modules/chat/useCase/llm/llm-sections/main-assistant-output.schema';

import {
  makeAnswer,
  makeAnswerImageBench,
  makeImageBank,
} from '../../helpers/chat/answer-image.fixtures';
import { makeSuggestedImage } from '../../helpers/chat/enrichedImage.fixtures';
import { makeUnsplashApiResult } from '../../helpers/search-clients/unsplash.fixture';

const QUESTION = 'Que peux-tu me dire de ce lieu ?';

const fromCommons = (subject: string, ...captions: string[]) =>
  makeAnswerImageBench({
    answers: [makeAnswer(subject)],
    commons: makeImageBank(
      captions.map((caption, index) => ({
        url: `https://commons.test/${String(index)}.jpg`,
        caption,
      })),
    ),
  }).imagesOf(QUESTION);

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('CHAT-IMG-2 · une seule image, dont la légende nomme le sujet', () => {
  it('CHAT-IMG-2 · deux photos du pont : une seule image est rendue', async () => {
    const images = await fromCommons(
      'Pont de pierre Bordeaux',
      'Pont de pierre, Bordeaux',
      'Bordeaux, le pont de pierre la nuit',
    );

    expect(images.map((image) => image.url)).toEqual(['https://commons.test/0.jpg']);
  });

  it.each([
    ['Pont de pierre Bordeaux', 'Old stone bridge in Bulgaria'],
    ['Pont de pierre Bordeaux', 'Pont de pierre'],
    ['Pont de pierre Bordeaux', 'Pont Neuf, Paris'],
    ['Pont de pierre Bordeaux', ''],
    ['The Kiss', 'First kiss'],
  ])('CHAT-IMG-2 · sujet « %s », légende « %s » : aucune image', async (subject, caption) => {
    await expect(fromCommons(subject, caption)).resolves.toEqual([]);
  });

  it.each([
    ["Musée d'Orsay Paris", 'Musee d Orsay, Paris'],
    ['Kinkaku-ji Kyoto', 'Kinkaku ji in Kyoto'],
    ['The Kiss Gustav Klimt', 'Gustav Klimt, Kiss'],
    ['Sacré-Cœur Paris', 'Basilique du Sacre Coeur, Paris'],
  ])('CHAT-IMG-2 · sujet « %s », légende « %s » : image gardée', async (subject, caption) => {
    await expect(fromCommons(subject, caption)).resolves.toHaveLength(1);
  });

  it('CHAT-IMG-2 · le nom du fichier Commons compte dans la légende d’origine', async () => {
    const title = 'File:Mona Lisa, by Leonardo da Vinci, from C2RMF natural color.jpg';
    global.fetch = jest.fn((url: string) =>
      Promise.resolve(
        url.includes('list=search')
          ? json({ query: { search: [{ title }] } })
          : json({
              query: {
                pages: {
                  '1': {
                    title,
                    imageinfo: [
                      {
                        url: 'https://upload.wikimedia.org/mona.jpg',
                        extmetadata: { ImageDescription: { value: 'Portrait de femme' } },
                      },
                    ],
                  },
                },
              },
            }),
      ),
    ) as unknown as typeof fetch;
    const bench = makeAnswerImageBench({
      answers: [makeAnswer('Mona Lisa Leonardo da Vinci')],
      commons: new WikimediaCommonsClient(),
    });

    const [image] = await bench.imagesOf(QUESTION);

    expect(image?.url).toBe('https://upload.wikimedia.org/mona.jpg');
  });

  it('CHAT-IMG-2 · le texte alternatif d’Unsplash compte avec sa description', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        json({
          results: [
            makeUnsplashApiResult({
              description: 'Evening walk',
              alt_description: 'the Pont de pierre in Bordeaux',
            }),
          ],
        }),
      ),
    ) as unknown as typeof fetch;
    const bench = makeAnswerImageBench({
      answers: [makeAnswer('Pont de pierre Bordeaux')],
      unsplash: new UnsplashClient('key'),
    });

    await expect(bench.imagesOf(QUESTION)).resolves.toMatchObject([{ source: 'unsplash' }]);
  });

  it.each([
    ['Mona Lisa Leonardo da Vinci', 'Mona_Lisa'],
    ['Olympia', 'Olympia'],
    ['The Kiss Gustav Klimt', 'Klimt'],
  ])('CHAT-IMG-2 · sujet « %s » : l’œuvre du catalogue Musaium', async (subject, file) => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(subject)],
      musaium: new MusaiumCatalogueClient(),
    });

    const [image] = await bench.imagesOf(QUESTION);

    expect(image?.source).toBe('musaium');
    expect(image?.url).toContain(file);
  });

  it.each(['Gustav Klimt', 'Olympia Greece', 'Night Rembrandt'])(
    'CHAT-IMG-2 · sujet « %s » : le catalogue ne propose rien sans le titre entier et le reste du sujet',
    async (subject) => {
      await expect(new MusaiumCatalogueClient().searchPhotos(subject)).resolves.toEqual([]);
    },
  );

  it('CHAT-IMG-2 · en mode musée, l’œuvre du catalogue passe devant une photo Commons', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer('Mona Lisa Leonardo da Vinci')],
      musaium: new MusaiumCatalogueClient(),
      commons: makeImageBank([{ caption: 'Mona Lisa, Leonardo da Vinci' }]),
    });

    const result = await bench.ask(QUESTION, undefined, true);

    expect(result.metadata.images?.map((image) => image.source)).toEqual(['musaium']);
  });

  it('CHAT-IMG-2 · Wikidata : une fiche qui nomme le sujet est affichée', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer('La Gioconda Leonardo da Vinci')],
      wikidata: makeImageBank([
        { caption: 'Mona Lisa La Gioconda, painting by Leonardo da Vinci' },
      ]),
    });

    const images = await bench.imagesOf(QUESTION);

    expect(images).toMatchObject([{ source: 'wikidata' }]);
  });

  it('CHAT-IMG-2 · Wikidata : une fiche qui ne nomme pas le sujet n’est jamais affichée', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer('Pont de pierre Bordeaux')],
      wikidata: makeImageBank([{ caption: 'Mona Lisa, painting by Leonardo da Vinci' }]),
    });

    await expect(bench.imagesOf(QUESTION)).resolves.toEqual([]);
    expect(bench.wikidata.searchPhotos).toHaveBeenCalledWith('Pont de pierre Bordeaux');
  });

  it('CHAT-IMG-2 · le même sujet en français puis en allemand : même image, chacun sa légende', async () => {
    const subject = (caption: string) =>
      makeAnswer(makeSuggestedImage({ query: 'Pont de pierre Bordeaux', caption }));
    const bench = makeAnswerImageBench({
      answers: [subject('Le pont de pierre'), subject('Die Steinbrücke')],
      commons: makeImageBank([{ caption: 'Pont de pierre, Bordeaux' }]),
    });

    const [french] = await bench.imagesOf(QUESTION);
    const [german] = await bench.imagesOf(QUESTION);

    expect(french?.caption).toBe('Le pont de pierre');
    expect(german?.caption).toBe('Die Steinbrücke');
    expect(german?.url).toBe(french?.url);
    expect(bench.commons.searchPhotos).toHaveBeenCalledTimes(1);
  });

  it('CHAT-IMG-2 · la consigne demande un seul sujet : un nom propre et son auteur ou son lieu', () => {
    const [summary] = createLlmSectionPlan({
      locale: 'fr-FR',
      museumMode: false,
      guideLevel: 'beginner',
      timeoutSummaryMs: 10_000,
    });
    const schema = mainAssistantOutputSchema.shape;
    const schemaText = `${schema.suggestedImages.description ?? ''} ${
      schema.suggestedImages.unwrap().element.shape.query.description ?? ''
    }`;

    expect(summary.prompt).toContain('"query":"Mona Lisa Leonardo da Vinci"');
    expect(summary.prompt).not.toContain('Mona Lisa painting Louvre');
    expect(summary.prompt).not.toContain('2-4 entries');
    expect(schemaText).not.toMatch(/1-4 entries|series|Mona Lisa Louvre/);
  });
});
