jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { makeAnswer, makeAnswerImageBench } from '../../helpers/chat/answer-image.fixtures';
import { makeSuggestedImage } from '../../helpers/chat/enrichedImage.fixtures';

import type { ChatAssistantMetadata } from '@modules/chat/domain/chat.types';

const REFUSAL_METADATA = { citations: ['policy:unsafe_output'], phase: 'done' };
const INSULT = 'You are stupid';

const metadataOf = async (metadata: ChatAssistantMetadata, text?: string) => {
  const answer = makeAnswer(undefined, { metadata, ...(text === undefined ? {} : { text }) });
  const result = await makeAnswerImageBench({ answers: [answer] }).ask('Quelle est cette œuvre ?');
  return result.metadata;
};

describe('CHAT-GARDE-2 · tout ce que le visiteur lit est contrôlé', () => {
  it.each<[string, ChatAssistantMetadata]>([
    ['une suite', { recommendations: ['Pourquoi 17 arches ?'] }],
    ['un complément', { deeperContext: 'Construit sous Napoléon.' }],
    ['un sujet d’image', { suggestedImages: [makeSuggestedImage()] }],
  ])('CHAT-GARDE-2 · un texte vide accompagné d’%s est refusé', async (_part, metadata) => {
    await expect(metadataOf(metadata, ' \n ')).resolves.toEqual(REFUSAL_METADATA);
  });

  it.each<[string, ChatAssistantMetadata]>([
    ['le titre', { detectedArtwork: { title: INSULT } }],
    ['l’artiste', { detectedArtwork: { title: 'Olympia', artist: INSULT } }],
    ['le musée', { detectedArtwork: { title: 'Olympia', museum: INSULT } }],
    ['la salle', { detectedArtwork: { title: 'Olympia', room: INSULT } }],
  ])('CHAT-GARDE-2 · une insulte dans %s de l’œuvre fait refuser', async (_part, metadata) => {
    await expect(metadataOf(metadata)).resolves.toEqual(REFUSAL_METADATA);
  });

  it('CHAT-GARDE-2 · une fiche d’œuvre ordinaire est gardée', async () => {
    const detectedArtwork = { title: 'Olympia', artist: 'Édouard Manet', museum: 'Musée d’Orsay' };

    await expect(metadataOf({ detectedArtwork })).resolves.toMatchObject({ detectedArtwork });
  });
});
