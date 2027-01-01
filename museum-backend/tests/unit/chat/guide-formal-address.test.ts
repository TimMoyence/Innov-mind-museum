import { buildOrchestratorMessages } from '@modules/chat/useCase/llm/llm-prompt-builder';

const INFORMAL_QUESTION = 'Tu peux me dire ce que je dois regarder dans La Joconde ?';

const systemPromptFor = (locale: string, voiceMode: boolean): string =>
  buildOrchestratorMessages({
    history: [],
    text: INFORMAL_QUESTION,
    locale,
    museumMode: true,
    voiceMode,
  }).systemPrompt;

describe('FIN-5 · le guide vouvoie même un visiteur qui tutoie', () => {
  it.each([
    ['fr', false],
    ['fr', true],
    ['de', false],
    ['de', true],
  ])('en %s, voix %s', (locale, voiceMode) => {
    const prompt = systemPromptFor(locale, voiceMode);
    expect(prompt).toContain(
      'In French always address the visitor as "vous", in German as "Sie", even when they address you as "tu" or "du".',
    );
    expect(prompt).not.toContain(INFORMAL_QUESTION);
  });
});
