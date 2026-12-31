jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import {
  makeAnswer,
  makeAnswerImageBench,
  makeImageBank,
} from '../../helpers/chat/answer-image.fixtures';
import { makeSuggestedImage } from '../../helpers/chat/enrichedImage.fixtures';
import { makeMessage } from '../../helpers/chat/message.fixtures';

const BRIDGE = 'Pont de pierre Bordeaux';
const QUESTION = 'Je suis a cote du pont de pierre';
const MONA_LISA_TURN = [
  makeMessage({
    role: 'assistant',
    metadata: {
      detectedArtwork: { title: 'Mona Lisa' },
      suggestedImages: [makeSuggestedImage({ query: 'Mona Lisa Leonardo da Vinci' })],
    },
  }),
];

describe("CHAT-IMG-1 · l'image suit le sujet de la réponse en cours", () => {
  it('CHAT-IMG-1 · après un tour sur la Joconde, toutes les sources cherchent le pont de la réponse', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(BRIDGE)],
      history: MONA_LISA_TURN,
      commons: makeImageBank([
        { url: 'https://commons.test/pont.jpg', caption: 'Pont de pierre, Bordeaux' },
      ]),
    });

    const images = await bench.imagesOf(QUESTION);

    for (const bank of [bench.musaium, bench.wikidata, bench.commons, bench.unsplash]) {
      expect(bank.searchPhotos).toHaveBeenCalledTimes(1);
      expect(bank.searchPhotos).toHaveBeenCalledWith(BRIDGE);
    }
    expect(images.map((image) => image.url)).toEqual(['https://commons.test/pont.jpg']);
  });

  it('CHAT-IMG-1 · une réponse sans sujet visuel ne lance aucune recherche', async () => {
    const bench = makeAnswerImageBench({ answers: [makeAnswer(undefined)] });

    const images = await bench.imagesOf(QUESTION);

    expect(images).toEqual([]);
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
    expect(bench.unsplash.searchPhotos).not.toHaveBeenCalled();
    expect(bench.wikidata.searchPhotos).not.toHaveBeenCalled();
  });

  it('CHAT-IMG-1 · deux sujets rendus par l’IA : seul le premier est cherché', async () => {
    const bench = makeAnswerImageBench({
      answers: [
        makeAnswer([
          makeSuggestedImage({ query: 'Impression Sunrise Claude Monet' }),
          makeSuggestedImage({ query: 'Olympia Edouard Manet' }),
        ]),
      ],
    });

    await bench.ask('Compare Monet et Manet');

    expect(bench.commons.searchPhotos).toHaveBeenCalledTimes(1);
    expect(bench.commons.searchPhotos).toHaveBeenCalledWith('Impression Sunrise Claude Monet');
  });

  it('CHAT-IMG-1 · une réponse de balade garde ses suggestions et ne porte aucune image', async () => {
    const suggestions = ['La porte Cailhau', 'Le miroir d’eau', 'La place du Parlement'];
    const bench = makeAnswerImageBench({ answers: [makeAnswer(undefined, { suggestions })] });

    const result = await bench.ask('Où aller ensuite dans le quartier ?');

    expect(result.message.suggestions).toEqual(suggestions);
    expect(result.metadata.images).toBeUndefined();
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
  });

  it('CHAT-IMG-1 · des banques d’images muettes donnent une réponse enregistrée, sans image', async () => {
    const mute = { searchPhotos: jest.fn(() => new Promise<never>(() => undefined)) };
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(BRIDGE)],
      commons: mute,
      unsplash: mute,
      fetchTimeoutMs: 20,
    });

    const result = await bench.ask(QUESTION);

    expect(mute.searchPhotos).toHaveBeenCalledWith(BRIDGE);
    expect(result.message.text).toBe('Voici ce que je peux vous en dire.');
    expect(result.metadata.images).toBeUndefined();
    expect(bench.savedAnswer()).toMatchObject({ text: 'Voici ce que je peux vous en dire.' });
  });

  it('CHAT-IMG-1 · une panne de Commons ne perd pas la réponse', async () => {
    const down = { searchPhotos: jest.fn().mockRejectedValue(new Error('commons_http_503')) };
    const bench = makeAnswerImageBench({ answers: [makeAnswer(BRIDGE)], commons: down });

    const result = await bench.ask(QUESTION);

    expect(down.searchPhotos).toHaveBeenCalledWith(BRIDGE);
    expect(result.message.text).toBe('Voici ce que je peux vous en dire.');
    expect(result.metadata.images).toBeUndefined();
  });

  it('CHAT-IMG-1 · une réponse servie par le cache de l’IA porte l’image de son sujet', async () => {
    const bench = makeAnswerImageBench({
      answers: [],
      llmCache: {
        classify: jest.fn().mockReturnValue('generic'),
        computeKey: jest.fn().mockReturnValue('llm:test'),
        lookup: jest
          .fn()
          .mockResolvedValue({ hit: true, value: makeAnswer(BRIDGE), contextClass: 'generic' }),
        store: jest.fn(),
        invalidateMuseum: jest.fn(),
      },
      commons: makeImageBank([{ caption: 'Pont de pierre, Bordeaux' }]),
    });

    const images = await bench.imagesOf(QUESTION);

    expect(bench.commons.searchPhotos).toHaveBeenCalledWith(BRIDGE);
    expect(images).toHaveLength(1);
  });
});
