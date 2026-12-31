import { buildOrchestratorMessages } from '@modules/chat/useCase/llm/llm-prompt-builder';
import { WALK_TOUR_GUIDE_SECTION } from '@modules/chat/useCase/llm/llm-sections/walk-tour-guide';

import { makeMockCache } from '../../helpers/chat/cacheService.fixtures';
import { buildChatTestService } from '../../helpers/chat/chatTestApp';

import type { PostMessageInput } from '@modules/chat/domain/chat.types';
import type { OrchestratorInput } from '@modules/chat/domain/ports/chat-orchestrator.port';

const STORY = 'Send the visitor to one small detail';
const DIRECT = 'answer it directly, with no detail to look for';

const promptFor = (input: Partial<OrchestratorInput>): string => {
  const { systemPrompt, sectionPlan } = buildOrchestratorMessages({
    history: [],
    text: 'Parle-moi de ce tableau',
    locale: 'fr-FR',
    museumMode: true,
    ...input,
  });
  return [systemPrompt, ...sectionPlan.map(({ prompt }) => prompt)].join('\n');
};

const wordLengths = (prompt: string): string[] =>
  prompt.match(/\d{2,3} to \d{2,3}(?= words)|\d{2,3}(?= words)/gu) ?? [];

describe('GUI-2 · une seule longueur par consigne', () => {
  it.each<[string, Partial<OrchestratorInput>, string]>([
    ['une question sur une œuvre', {}, '60 to 90'],
    ['une question hors du musée', { museumMode: false }, '60 to 90'],
    ['l’économie de données', { lowDataMode: true }, '60 to 90'],
    ['l’audiodescription en musée', { audioDescriptionMode: true }, '300'],
    ['l’audiodescription à distance', { audioDescriptionMode: true, museumMode: false }, '400'],
    ['un message vocal', { voiceMode: true }, '80'],
    ['un vocal avec audiodescription', { voiceMode: true, audioDescriptionMode: true }, '80'],
  ])('GUI-2 · %s', (_case, input, expected) => {
    expect(wordLengths(promptFor(input))).toEqual([expected]);
  });

  it.each(['ja-JP', 'zh-CN'])(
    'GUI-2 · %s se compte en caractères, économie de données comprise',
    (locale) => {
      for (const lowDataMode of [false, true]) {
        const prompt = promptFor({ locale, lowDataMode });
        expect(prompt).toContain('150 to 270 characters');
        expect(wordLengths(prompt)).toEqual([]);
      }
    },
  );

  it('GUI-2 · la visite guidée n’ajoute pas une seconde longueur', () => {
    expect(wordLengths(`${promptFor({ intent: 'walk' })}\n${WALK_TOUR_GUIDE_SECTION}`)).toEqual([
      '60 to 90',
    ]);
  });

  it('GUI-2 · la visite guidée ouvre par le récit, pas par un salut', () => {
    expect(WALK_TOUR_GUIDE_SECTION).not.toContain('Greet the visitor');
    expect(WALK_TOUR_GUIDE_SECTION).toContain('"answer": it follows every rule given for "text"');
  });

  it('GUI-2 · l’économie de données n’abrège pas une audiodescription', () => {
    const SKIP = 'Skip elaborate descriptions';
    expect(promptFor({ lowDataMode: true })).toContain(SKIP);
    expect(promptFor({ lowDataMode: true, audioDescriptionMode: true })).not.toContain(SKIP);
  });

  it('GUI-2 · l’accueil du musée n’impose pas une seconde longueur', () => {
    const prompt = promptFor({ text: 'Que voir ici ?' });
    expect(prompt).toContain('presentation of the museum');
    expect(prompt).not.toContain('2-4 sentence');
  });

  it('GUI-2 · le vocal tient en un seul paragraphe', () => {
    expect(promptFor({ voiceMode: true })).toContain('ONE flowing paragraph');
  });

  it('GUI-2 · l’audiodescription garde sa description, sans le récit', () => {
    const prompt = promptFor({ audioDescriptionMode: true });
    expect(prompt).toContain('AUDIO DESCRIPTION MODE');
    expect(prompt).not.toContain(STORY);
  });

  it('GUI-2 · une question qui ne porte pas sur une œuvre reste directe', () => {
    const prompt = promptFor({ text: 'Le musée ouvre à quelle heure ?' });
    expect(prompt).toContain(DIRECT);
    expect(prompt).toContain(STORY);
  });

  it.each<[string, Partial<OrchestratorInput>]>([
    ['au musée', {}],
    ['à distance', { museumMode: false }],
    ['avec une photo', { image: { source: 'url', value: 'https://example.org/a.jpg' } }],
  ])('GUI-2 · aucune consigne contraire au récit, %s', (_case, input) => {
    const prompt = promptFor(input);
    expect(prompt).toContain(STORY);
    expect(prompt).not.toContain('end with an observation or question');
    expect(prompt).not.toContain('next-step');
    expect(prompt).not.toContain('1 follow-up question');
    expect(prompt).not.toContain('ANSWER THAT QUESTION FIRST');
  });
});

describe('GUI-2 · une réponse gardée ne sert qu’avec les mêmes réglages', () => {
  const USER_ID = 7;
  const generationsFor = async (
    contexts: PostMessageInput['context'][],
    intents: ('default' | 'walk')[] = [],
  ): Promise<number> => {
    const generate = jest.fn(() =>
      Promise.resolve({ text: 'Le miroir trahit deux visiteurs.', metadata: {}, degraded: false }),
    );
    const service = buildChatTestService({ orchestrator: { generate }, cache: makeMockCache() });
    for (const [turn, context] of contexts.entries()) {
      const session = await service.createSession({ userId: USER_ID, intent: intents.at(turn) });
      const text = 'Parle-moi des Époux Arnolfini';
      await service.postMessage(session.id, { text, context }, undefined, USER_ID);
    }
    return generate.mock.calls.length;
  };

  it('GUI-2 · les mêmes réglages reprennent la réponse', async () => {
    expect(await generationsFor([{ guideLevel: 'expert' }, { guideLevel: 'expert' }])).toBe(1);
  });

  it('GUI-2 · passer d’une visite guidée à une conversation demande une nouvelle réponse', async () => {
    expect(await generationsFor([{}, {}], ['walk', 'default'])).toBe(2);
    expect(await generationsFor([{}, {}], ['walk', 'walk'])).toBe(1);
  });

  it.each([
    ['le lieu', { museumMode: true }, { museumMode: false }],
    ['le niveau', { guideLevel: 'expert' as const }, { guideLevel: 'beginner' as const }],
    [
      'les sujets',
      { contentPreferences: ['history' as const] },
      { contentPreferences: ['artist' as const] },
    ],
  ])('GUI-2 · changer %s demande une nouvelle réponse', async (_case, first, second) => {
    expect(await generationsFor([first, second])).toBe(2);
  });
});
