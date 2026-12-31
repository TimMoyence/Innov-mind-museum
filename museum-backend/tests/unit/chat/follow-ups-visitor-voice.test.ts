jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { LlmCacheServiceImpl } from '@modules/chat/useCase/llm/llm-cache.service';
import { createLlmSectionPlan } from '@modules/chat/useCase/llm/llm-sections';
import { mainAssistantOutputSchema } from '@modules/chat/useCase/llm/llm-sections/main-assistant-output.schema';
import { extractMetadata } from '@modules/chat/useCase/orchestration/assistant-response';

import { makeAnswer, makeAnswerImageBench } from '../../helpers/chat/answer-image.fixtures';
import { makeLlmCacheKeyInput } from '../../helpers/chat/cache.fixtures';
import { makeMockCache } from '../../helpers/chat/cacheService.fixtures';

const promptFor = (museumMode: boolean): string =>
  createLlmSectionPlan({
    locale: 'fr-FR',
    museumMode,
    guideLevel: 'beginner',
    timeoutSummaryMs: 10_000,
  })[0].prompt;

const followUps = (recommendations: string[]) =>
  extractMetadata({ recommendations }).recommendations;

describe('CHAT-SUITE-0 · deux suites au plus, à la voix du visiteur', () => {
  it('CHAT-SUITE-0 · trois suites rendues par l’IA : les deux premières', () => {
    expect(followUps(['Pourquoi 17 arches ?', 'Qui l’a construit ?', 'Et la nuit ?'])).toEqual([
      'Pourquoi 17 arches ?',
      'Qui l’a construit ?',
    ]);
  });

  it('CHAT-SUITE-0 · une suite répétée ou vide est retirée', () => {
    expect(
      followUps(['Pourquoi 17 arches ?', ' Pourquoi 17 arches ? ', '  ', 'Qui l’a construit ?']),
    ).toEqual(['Pourquoi 17 arches ?', 'Qui l’a construit ?']);
  });

  it('CHAT-SUITE-0 · une suite de 55 caractères est rendue en entier', () => {
    const long = 'Pourquoi le pont de pierre a-t-il exactement 17 arches ?'.padEnd(55, '?');

    expect(followUps([long])).toEqual([long]);
  });

  it.each([false, true])(
    'CHAT-SUITE-0 · la consigne demande deux questions du visiteur (mode musée : %s)',
    (museumMode) => {
      const prompt = promptFor(museumMode);

      expect(prompt).toContain('In recommendations');
      expect(prompt).toContain('at most 2 different questions the visitor could ask you next');
      expect(prompt).toContain('at most 40 characters');
      expect(prompt).toContain('in the language of your reply');
      expect(prompt).not.toContain('1-3 nearby artworks or rooms');
      expect(prompt).not.toContain('related artworks or topics to explore');
      expect(mainAssistantOutputSchema.shape.recommendations.description).not.toMatch(
        /nearby artworks|related artworks/,
      );
    },
  );

  it('CHAT-SUITE-0 · la question ouverte n’est plus demandée ni rendue', () => {
    expect(promptFor(false)).not.toContain('openQuestion');
    expect(Object.keys(mainAssistantOutputSchema.shape)).not.toContain('openQuestion');
    expect(extractMetadata({ openQuestion: 'Avez-vous vu les arches ?' })).not.toHaveProperty(
      'openQuestion',
    );
  });

  it('CHAT-SUITE-0 · une réponse gardée avec l’ancienne consigne n’est pas resservie', async () => {
    const cache = makeMockCache();
    const llmCache = new LlmCacheServiceImpl(cache);
    const input = makeLlmCacheKeyInput();
    await cache.set(llmCache.computeKey(input).replace(/^llm:v\d+:/, 'llm:v4:'), {
      text: 'Ancienne réponse',
    });

    await expect(llmCache.lookup(input)).resolves.toMatchObject({ hit: false });
  });

  it('CHAT-SUITE-0 · la balade garde ses trois suggestions', async () => {
    const suggestions = ['La porte Cailhau', 'Le miroir d’eau', 'La place du Parlement'];
    const bench = makeAnswerImageBench({ answers: [makeAnswer(undefined, { suggestions })] });

    const result = await bench.ask('Où aller ensuite dans le quartier ?');

    expect(result.message.suggestions).toEqual(suggestions);
  });
});
