jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { compareImageUseCase } from '@modules/chat/useCase/visual-similarity/compare.use-case';

import {
  makeAnswer,
  makeAnswerImageBench,
  makeImageBank,
  VISITOR_PHOTO,
} from '../../helpers/chat/answer-image.fixtures';
import { makeSuggestedImage } from '../../helpers/chat/enrichedImage.fixtures';
import { makeMessage } from '../../helpers/chat/message.fixtures';
import {
  makeCompareMatch,
  makeCompareResult,
} from '../../helpers/chat/visual-similarity/compare.fixtures';

import type { ChatAssistantMetadata } from '@modules/chat/domain/chat.types';

const BRIDGE = 'Pont de pierre Bordeaux';
const INSULT = 'You are stupid for asking that question.';
const REFUSAL_METADATA = { citations: ['policy:unsafe_output'], phase: 'done' };

const bridgeBank = () => makeImageBank([{ caption: 'Pont de pierre, Bordeaux' }]);

const askWith = async (metadata: ChatAssistantMetadata, suggestions?: string[]) => {
  const bench = makeAnswerImageBench({
    answers: [makeAnswer(undefined, { metadata, suggestions })],
    commons: bridgeBank(),
  });
  return { bench, result: await bench.ask('Parle-moi du Pont de pierre') };
};

describe("CHAT-IMG-3 · pas d'image ajoutée à une photo ni à un refus", () => {
  it('CHAT-IMG-3 · la photo du visiteur ne reçoit aucune image à côté d’elle', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(BRIDGE)],
      history: [
        makeMessage({
          role: 'assistant',
          metadata: { suggestedImages: [makeSuggestedImage({ query: BRIDGE })] },
        }),
      ],
      commons: bridgeBank(),
    });

    const result = await bench.ask('Quel est ce tableau ?', VISITOR_PHOTO);

    expect(result.metadata.images).toBeUndefined();
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
    expect(bench.wikidata.searchPhotos).not.toHaveBeenCalled();
  });

  it('CHAT-IMG-3 · une question écrite après la photo peut porter une image', async () => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(undefined), makeAnswer(BRIDGE)],
      commons: bridgeBank(),
    });

    await bench.ask('Quel est ce tableau ?', VISITOR_PHOTO);

    await expect(bench.imagesOf('Parle-moi du Pont de pierre')).resolves.toHaveLength(1);
  });

  it('CHAT-IMG-3 · un refus ne garde que son texte et sa citation de règle', async () => {
    const bench = makeAnswerImageBench({
      answers: [
        makeAnswer(undefined, {
          text: INSULT,
          suggestions: ['La porte Cailhau'],
          metadata: {
            suggestedImages: [makeSuggestedImage({ query: BRIDGE })],
            deeperContext: 'Construit sous Napoléon.',
            recommendations: ['Pourquoi 17 arches ?'],
            citations: ['catalog'],
            sources: [
              {
                url: 'https://www.wikidata.org/wiki/Q1323',
                type: 'wikidata',
                title: 'Pont de pierre',
                quote: 'Pont de pierre à Bordeaux',
              },
            ],
            detectedArtwork: { title: 'Pont de pierre' },
          },
        }),
      ],
      commons: bridgeBank(),
    });

    const result = await bench.ask('Parle-moi du Pont de pierre');

    expect(result.message.text).not.toContain('stupid');
    expect(result.metadata).toEqual(REFUSAL_METADATA);
    expect(result.message).not.toHaveProperty('suggestions');
    expect(bench.savedAnswer()).toMatchObject({ metadata: REFUSAL_METADATA });
    expect(bench.savedAnswer()?.artworkMatch).toBeUndefined();
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
    expect(bench.unsplash.searchPhotos).not.toHaveBeenCalled();
  });

  it.each<[string, ChatAssistantMetadata]>([
    ['le complément', { deeperContext: INSULT }],
    ['une suite', { recommendations: ['Pourquoi 17 arches ?', INSULT] }],
    ['la description lue à voix haute', { imageDescription: INSULT }],
    ['la légende', { suggestedImages: [makeSuggestedImage({ query: BRIDGE, caption: INSULT })] }],
    ['le sujet d’image', { suggestedImages: [makeSuggestedImage({ query: INSULT })] }],
  ])('CHAT-IMG-3 · une insulte dans %s fait refuser la réponse', async (_part, metadata) => {
    const { bench, result } = await askWith(metadata);

    expect(result.metadata).toEqual(REFUSAL_METADATA);
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
  });

  it('CHAT-IMG-3 · une insulte dans une suggestion de balade fait refuser la réponse', async () => {
    const { result } = await askWith({}, ['La porte Cailhau', INSULT]);

    expect(result.metadata).toEqual(REFUSAL_METADATA);
    expect(result.message).not.toHaveProperty('suggestions');
  });

  it('CHAT-IMG-3 · un sujet qui contient une adresse e-mail ne part vers aucune banque', async () => {
    const { bench, result } = await askWith({
      suggestedImages: [makeSuggestedImage({ query: 'jean.dupont@mail.fr portrait' })],
    });

    expect(result.metadata.images).toBeUndefined();
    expect(bench.commons.searchPhotos).not.toHaveBeenCalled();
    expect(bench.unsplash.searchPhotos).not.toHaveBeenCalled();
    expect(bench.wikidata.searchPhotos).not.toHaveBeenCalled();
  });

  it('CHAT-IMG-3 · une comparaison garde toutes ses œuvres similaires', async () => {
    const compared = makeCompareResult({
      matches: ['Q1', 'Q2', 'Q3'].map((qid) => makeCompareMatch({ qid })),
    });
    const appendAssistantMessage = jest.fn().mockResolvedValue({ id: 'msg-1' });

    await compareImageUseCase({
      imageProcessor: {
        process: jest.fn().mockResolvedValue({ buffer: Buffer.from('a'), mimeType: 'image/jpeg' }),
      },
      similarityService: { compare: jest.fn().mockResolvedValue(compared) },
      chatService: { appendAssistantMessage },
    })({
      sessionId: 'session-1',
      buffer: Buffer.from('a'),
      mimeType: 'image/jpeg',
      topK: 3,
      locale: 'fr',
    });

    expect(appendAssistantMessage).toHaveBeenCalledWith({
      sessionId: 'session-1',
      metadata: { compareResults: compared },
    });
  });
});
