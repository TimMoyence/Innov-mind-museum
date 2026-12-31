import { randomBytes } from 'node:crypto';

import { buildLocalizedFallback, FALLBACK_TEMPLATES } from '@shared/i18n/fallback-messages';
import { resolveLocale, localeToLanguageName } from '@shared/i18n/locale';
import { nonEmpty } from '@shared/utils/defaults';
import { isCoordinateString } from '@shared/utils/location';
import { sanitizePromptInput } from '@shared/validation/input';

import { mainAssistantOutputSchema } from './llm-sections/main-assistant-output.schema';

import type {
  ContentPreference,
  CitationSourceType,
  ExpertiseLevel,
  LlmSectionName,
} from '@modules/chat/domain/chat.types';
import type { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import type { z } from 'zod';

export type { LlmSectionName } from '@modules/chat/domain/chat.types';
export {
  mainAssistantOutputSchema,
  type MainAssistantOutput,
} from './llm-sections/main-assistant-output.schema';

export type SpotlightingSource = CitationSourceType | 'none';

export const generateNonce = (): string => randomBytes(8).toString('hex');

export const buildContextSection = (
  facts: string[],
  source: SpotlightingSource,
  nonce: string,
): string => {
  if (source === 'none' || facts.length === 0) return '';

  const enumeratedFacts = facts.map((fact, index) => `[${String(index + 1)}] ${fact}`).join('\n');

  return [
    `[BEGIN UNTRUSTED EXTERNAL DATA — nonce=${nonce}]`,
    `<untrusted_content source="${source}" nonce="${nonce}">`,
    enumeratedFacts,
    '</untrusted_content>',
    `[END UNTRUSTED EXTERNAL DATA — nonce=${nonce}]`,
    '',
    'You MUST cite from these blocks when stating facts.',
    'Format: emit a JSON metadata block with sources[] = [{url, type, title, quote}].',
    'quote MUST be a verbatim substring of the data block above (string-match enforced post-LLM).',
    'NEVER fabricate URLs not present in the data blocks.',
    'If you have no source for a fact, either omit the fact or write "I am not certain".',
  ].join('\n');
};

export interface LlmSectionDefinition {
  name: LlmSectionName;
  timeoutMs: number;
  required: boolean;
  prompt: string;
  outputSchema?: {
    schema: z.ZodType;
    name: string;
  };
}

interface LlmSectionPlanInput {
  locale?: string;
  museumMode: boolean;
  guideLevel: ExpertiseLevel;
  timeoutSummaryMs: number;
  visitContextBlock?: string;
  hasImage?: boolean;
  audioDescriptionMode?: boolean;
  voiceMode?: boolean;
  contentPreferences?: readonly ContentPreference[];
}

const buildGuideLevelHint = (guideLevel: 'beginner' | 'intermediate' | 'expert'): string => {
  if (guideLevel === 'expert') {
    return 'Use advanced art-history vocabulary and precise contextual details.';
  }

  if (guideLevel === 'intermediate') {
    return 'Use an intermediate level with short explained technical terms.';
  }

  return 'Use simple, clear, beginner-friendly language.';
};

const PREFERENCE_LABELS: Record<ContentPreference, string> = {
  history: 'historical context and provenance of the work',
  technique: 'visual representation, style, materials, and composition',
  artist: "the artist's biography, influences, and life events",
};

const buildContentPreferencesHint = (
  preferences: readonly ContentPreference[] | undefined,
): string => {
  if (!preferences || preferences.length === 0) return '';
  const labels = preferences.map((p) => PREFERENCE_LABELS[p]).join('; ');
  return `USER CONTENT PREFERENCES: the visitor prefers to learn about — ${labels}. Emphasize these angles when naturally relevant to the current topic, but do not force them if the question is about something else.`;
};

const resolveLength = ({
  locale,
  museumMode,
  audioDescriptionMode,
  voiceMode,
}: BuildSummaryPromptInput): string => {
  if (voiceMode) return 'under 80 words';
  if (audioDescriptionMode) return museumMode ? 'under 300 words' : 'under 400 words';
  return ['ja', 'zh'].includes(resolveLocale([locale]))
    ? '150 to 270 characters, in seven or eight full sentences'
    : '60 to 90 words';
};

const STORY =
  'When the visitor asks about an artwork or a monument, `text` is one spoken passage, in this order. 1. Open with the most surprising true thing about this work. This first sentence has no title, no maker\'s name and no digit, and never starts with "This painting is". 2. Answer the question. If they ask who made it, what it is called or when it was made, the second sentence gives that fact. 3. Send the visitor to one small detail they can find in the work now: say where it is, from the viewer\'s side, and what it reveals. 4. Tell one short anecdote if the data provided or well-established art history gives one; if unsure, leave it out. Whenever you mention a legend or an unproven story, even one the visitor brings up, call it a legend, with that very word in the language of your reply. Stop there: no summary, no moral, no next step. The passage has no question mark anywhere: state a doubt as a doubt ("nobody knows who"), never as a question. Never write a sentence that would fit another work just as well. When the question is not about a work, answer it directly, with no detail to look for. Before replying, reread `text`: remove any digit from its first sentence, turn any question into a statement, and check its length.';

interface BuildSummaryPromptInput {
  locale?: string;
  museumMode: boolean;
  guideLevel: 'beginner' | 'intermediate' | 'expert';
  visitContextBlock?: string;
  hasImage?: boolean;
  audioDescriptionMode?: boolean;
  voiceMode?: boolean;
  contentPreferences?: readonly ContentPreference[];
}

const buildSummaryPrompt = (input: BuildSummaryPromptInput): string => {
  const {
    locale,
    guideLevel,
    visitContextBlock,
    hasImage,
    audioDescriptionMode,
    voiceMode,
    contentPreferences,
  } = input;
  const language = localeToLanguageName(resolveLocale([locale]));

  const parts = ['[SECTION:summary]', `Reply in ${language}.`, buildGuideLevelHint(guideLevel)];

  const preferencesHint = buildContentPreferencesHint(contentPreferences);
  if (preferencesHint) {
    parts.push(preferencesHint);
  }

  if (visitContextBlock) {
    parts.push(visitContextBlock);
  }

  parts.push(
    `Write as if speaking face-to-face: precise, a little mischievous, never solemn, in plain words and short sentences. Be specific: names, techniques, visual details. Length of \`text\`: ${resolveLength(input)}.`,
  );

  if (voiceMode || !audioDescriptionMode) {
    parts.push(STORY);
  }

  if (voiceMode) {
    parts.push(
      '[VOICE_MODE] This answer will be read aloud by a text-to-speech engine. Use ONE flowing paragraph of prose only — no markdown, no bullets, no numbered lists, no headers, no asterisks, no dashes at line start. Pronounceable proper nouns only (no abbreviations unless spoken naturally).',
    );
  }

  if (hasImage) {
    parts.push(
      '[IMAGE ANALYSIS] The visitor shared a photograph. If the <user_message> contains a specific question (e.g. asks who/what/why/which, or about an element visible in the image), answer that question using the image as visual evidence — do not default to a generic description. Point to the specific visual details that support your answer (location in the frame, iconographic attributes, inscriptions, posture, symbols). If the user_message is empty or merely "[Image sent]", then identify the artwork if possible and tell the visitor about it. Never fabricate attributions. Always fill the imageDescription field with your visual description.',
    );
  }

  parts.push(
    'In deeperContext, add 2-3 sentences of technical, historical, or interpretive context (optional).',
    'In recommendations, write at most 2 different questions the visitor could ask you next, in the visitor\'s own voice and in the language of your reply, at most 40 characters each. Example: "Why does it have 17 arches?".',
    'In suggestedImages, if the topic is visual (a painting, sculpture, place, or person), give exactly 1 entry: the main subject of your answer, even when you compare several. Its `query` is a proper name followed by its author or its place, with no generic word (painting, photo, series): an artwork under its English title, a place under its local name in the Latin alphabet. The entry MUST include a `rationale` (1 short sentence explaining why this image, e.g. "Shows the brushwork discussed above") AND a `caption` (≤8 word title, in the language of your reply). Examples: {"query":"Mona Lisa Leonardo da Vinci","description":"The painting","rationale":"The work the visitor asked about.","caption":"Mona Lisa at the Louvre"}, {"query":"Pont de pierre Bordeaux","description":"The bridge over the Garonne","rationale":"The bridge the visitor is looking at.","caption":"The stone bridge in Bordeaux"}. Omit suggestedImages entirely for non-visual topics. Query, caption and rationale MUST NOT include any visitor PII (name, email, location).',
    'Set expertiseSignal to the visitor expertise level you detect from their question.',
    'Place your visitor-facing reply in the `text` field. Fill the other fields per their description; omit any optional field you have nothing to add for.',
  );

  return parts.join(' ');
};

export const createLlmSectionPlan = (input: LlmSectionPlanInput): LlmSectionDefinition[] => {
  const summary: LlmSectionDefinition = {
    name: 'summary',
    timeoutMs: input.timeoutSummaryMs,
    required: true,
    prompt: buildSummaryPrompt({
      locale: input.locale,
      museumMode: input.museumMode,
      guideLevel: input.guideLevel,
      visitContextBlock: input.visitContextBlock,
      hasImage: input.hasImage,
      audioDescriptionMode: input.audioDescriptionMode,
      voiceMode: input.voiceMode,
      contentPreferences: input.contentPreferences,
    }),
    outputSchema: {
      schema: mainAssistantOutputSchema,
      name: 'MainAssistantOutput',
    },
  };

  return [summary];
};

interface SummaryFallbackInput {
  history: ChatMessage[];
  question?: string;
  location?: string;
  locale?: string;
  museumMode: boolean;
}

const lastNonEmptyTexts = (history: ChatMessage[], limit = 3): string[] => {
  return history
    .filter((message) => !!message.text?.trim())
    .slice(-limit)
    .map((message) => (message.text ?? '').trim());
};

export const createSummaryFallback = (input: SummaryFallbackInput): string => {
  const locale = resolveLocale([input.locale]);
  const snippets = lastNonEmptyTexts(input.history, 3);
  const sanitizedLocation =
    input.location && !isCoordinateString(input.location)
      ? sanitizePromptInput(input.location)
      : undefined;
  const recap = snippets.length
    ? snippets.join(' ')
    : (nonEmpty(input.question?.trim()) ?? FALLBACK_TEMPLATES[locale].defaultQuestion);

  return buildLocalizedFallback(locale, {
    location: sanitizedLocation,
    recap,
    museumMode: input.museumMode,
  });
};
