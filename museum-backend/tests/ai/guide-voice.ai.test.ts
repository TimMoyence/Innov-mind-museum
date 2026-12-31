import { AI_IMAGE_FIXTURES, shouldRunAiTests } from './setup/ai-test-helpers';

import type { OrchestratorInput } from '@modules/chat/domain/ports/chat-orchestrator.port';

const describeAi = shouldRunAiTests ? describe : describe.skip;

interface Work {
  title: string;
  artist: string;
  opening: RegExp;
}

const WORKS: Work[] = [
  {
    title: 'La Liberté guidant le peuple',
    artist: 'Eugène Delacroix',
    opening: /Delacroix|Liberté guidant|1830/iu,
  },
  {
    title: 'Les Époux Arnolfini',
    artist: 'Jan van Eyck',
    opening: /van Eyck|Époux Arnolfini|1434/iu,
  },
  { title: 'La Ronde de nuit', artist: 'Rembrandt', opening: /Rembrandt|Ronde de nuit|1642/iu },
  {
    title: 'Le Déjeuner sur l’herbe',
    artist: 'Édouard Manet',
    opening: /Manet|Déjeuner sur|186[23]/iu,
  },
  {
    title: 'La Naissance de Vénus',
    artist: 'Sandro Botticelli',
    opening: /Botticelli|Naissance de Vénus|148\d/iu,
  },
  {
    title: 'Les Ménines',
    artist: 'Diego Velázquez',
    opening: /V[ée]l[áa](?:zqu|squ)ez|Ménines|1656/iu,
  },
  {
    title: 'Le Radeau de la Méduse',
    artist: 'Théodore Géricault',
    opening: /Géricault|Radeau de la|181[89]/iu,
  },
  { title: 'Guernica', artist: 'Pablo Picasso', opening: /Picasso|Guernica|1937/iu },
];
const ARNOLFINI = WORKS[1];
const JOCONDE = { opening: /Léonard|Vinci|Joconde|150\d/iu, artist: /Léonard|Vinci/iu };

const PLACE =
  /gauche|droite|\ben haut|\ben bas|au centre|au milieu|au fond|au mur|premier plan|arrière-plan|au-dessus|au-dessous|en dessous|\bcoin\b|\bbord\b|derrière|aux pieds|\bpieds\b|miroir|entre /iu;
const NEXT_STEP =
  /prochaine (?:œuvre|salle|étape)|rendez-vous|dirigez-vous|poursuivez|salle suivante/iu;
const LEGEND = [
  /légende|mythe|aurait|on raconte|incertain|douteu/iu,
  /on ne sait pas|certitude|sans preuve|aucune preuve/iu,
  /rien n(?:’indique|’atteste|e prouve|e le prouve)/iu,
  /pas \S{0,15} ?(?:prouvé|confirmé|attesté|établi)/iu,
];
const PICASSO_WORKS =
  /Guernica|Demoiselles|Pleure|Vieux Guitariste|Colombe|Dora Maar|Chèvre|Saltimbanques|Rêve|Gertrude Stein|Science et Charité/giu;

const askGuide = async (input: OrchestratorInput) => {
  jest.resetModules();
  process.env = { ...process.env, LLM_MODEL: '', LLM_TIMEOUT_SUMMARY_MS: '' };
  const { LangChainChatOrchestrator } =
    await import('@modules/chat/adapters/secondary/llm/langchain.orchestrator');
  return await new LangChainChatOrchestrator().generate(input);
};

const guide = async (input: Partial<OrchestratorInput>): Promise<string> => {
  const output = await askGuide({
    history: [],
    locale: 'fr-FR',
    museumMode: true,
    ...input,
  });
  expect(output.degraded).toBe(false);
  return output.text;
};

const inFrontOf = ({ title, artist }: Work, text: string, locale = 'fr-FR') =>
  guide({ text, locale, currentArtwork: { title: `${title}, ${artist}`, roomId: null } });

const words = (text: string): number => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
const sentences = (text: string): string[] => text.trim().split(/(?<=[.!?…]»?)\s+/u);

const expectStory = (text: string, opening: RegExp): void => {
  const [first] = sentences(text);
  expect({ text, words: words(text) >= 60 && words(text) <= 90 }).toEqual({ text, words: true });
  expect(first).not.toMatch(opening);
  expect(text).toMatch(PLACE);
  expect(sentences(text).at(-1)).not.toContain('?');
  expect(text).not.toMatch(NEXT_STEP);
};

describeAi('GUI-1 · le récit du guide (vrai modèle)', () => {
  jest.setTimeout(60_000);

  it.each(WORKS)('GUI-1 · « Parle-moi de ce tableau » devant $title → un récit', async (work) => {
    expectStory(await inFrontOf(work, 'Parle-moi de ce tableau'), work.opening);
  });

  it('GUI-1 · « Qui a peint ce tableau ? » → l’accroche, puis l’auteur', async () => {
    const [first, second] = sentences(await inFrontOf(ARNOLFINI, 'Qui a peint ce tableau ?'));

    expect(first).not.toMatch(/van Eyck/iu);
    expect(second).toMatch(/van Eyck/iu);
  });

  it('GUI-1 · une photo avec la question de l’auteur suit le même ordre', async () => {
    const [first, second] = sentences(
      await guide({
        text: 'Qui a peint ce tableau ?',
        image: {
          source: 'base64',
          value: AI_IMAGE_FIXTURES.art(),
          mimeType: 'image/jpeg',
        },
      }),
    );

    expect(first).not.toMatch(JOCONDE.artist);
    expect(second).toMatch(JOCONDE.artist);
  });

  it('GUI-1 · un titre seul reçoit un récit, pas une question', async () => {
    expectStory(await guide({ text: 'La Joconde' }), JOCONDE.opening);
  });

  it('GUI-1 · un artiste seul reçoit deux ou trois œuvres au choix', async () => {
    const named = new Set((await guide({ text: 'Picasso' })).match(PICASSO_WORKS));

    expect(named.size).toBeGreaterThanOrEqual(2);
    expect(named.size).toBeLessThanOrEqual(3);
  });

  it('GUI-1 · une légende est dite légende', async () => {
    const text = await guide({
      text: 'Est-ce que Van Gogh peignait la nuit avec des bougies sur son chapeau ?',
    });

    expect({ text, told: LEGEND.some((sign) => sign.test(text)) }).toEqual({ text, told: true });
  });

  it.each([
    ['ja-JP', 'この絵について教えてください'],
    ['zh-CN', '请介绍一下这幅画'],
  ])('GUI-1 · %s → 150 à 270 caractères', async (locale, question) => {
    const text = await inFrontOf(ARNOLFINI, question, locale);

    const length = text.replace(/\s/gu, '').length;
    expect({ text, fits: length >= 150 && length <= 270 }).toEqual({ text, fits: true });
  });
});
