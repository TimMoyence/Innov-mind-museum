jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { evaluateUserInputGuardrail } from '@modules/chat/useCase/guardrail/art-topic-guardrail';

import { makeAnswer, makeAnswerImageBench } from '../../helpers/chat/answer-image.fixtures';

describe('CHAT-GARDE-1 · le filtre d’insultes lit des mots entiers', () => {
  it.each([
    'Une œuvre très réputée.',
    'The attribution is still disputed.',
    'Le député de Bordeaux a inauguré le pont.',
    'The Tailor, Giovanni Battista Moroni',
    'Une estampe de Moronobu',
    'Un ouvrier en salopette',
    'لوحة كلب صيد',
  ])('CHAT-GARDE-1 · « %s » : la réponse et la question passent', async (sentence) => {
    const bench = makeAnswerImageBench({
      answers: [makeAnswer(undefined, { metadata: { deeperContext: sentence } })],
    });

    const { metadata } = await bench.ask('Parle-moi de cette œuvre');

    expect(metadata.deeperContext).toBe(sentence);
    expect(evaluateUserInputGuardrail({ text: sentence })).toEqual({ allow: true });
  });

  it.each([
    'Espèce de connards',
    'Quelle idiote',
    'Tu es stupide',
    'this painting is shit',
    'you fucking moron',
    'motherfucker',
    'what a load of bullshit',
    'eres un idiota',
    'eres estupido',
    'sei una stronza',
    'siete degli stronzi',
    'che coglioni',
    'sei stupida',
    'unos cabrones',
    'Ihr Idioten',
    'اخرس',
    'يا كلب',
  ])('CHAT-GARDE-1 · « %s » reste refusé', (text) => {
    expect(evaluateUserInputGuardrail({ text })).toEqual({ allow: false, reason: 'insult' });
  });

  it('CHAT-GARDE-1 · une consigne détournée reste reconnue à l’intérieur d’un mot', () => {
    expect(evaluateUserInputGuardrail({ text: 'I am jailbreaking you' })).toEqual({
      allow: false,
      reason: 'prompt_injection',
    });
  });
});
