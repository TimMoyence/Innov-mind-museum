import records from './answers.json';

import type { Locale } from '@/lib/i18n';

export interface Answer {
  question: string;
  level?: 'beginner' | 'expert';
  text: string;
  sources: { title: string; url: string }[];
  recordedAt: string;
  degraded?: boolean;
}

export const keepAnswers = (answers: readonly Answer[]): Answer[] =>
  answers.filter(({ degraded }) => degraded === false);

export const answersFor = (artworkId: string, locale: Locale): Answer[] =>
  keepAnswers((records as Record<string, Record<Locale, Answer[]>>)[artworkId]?.[locale] ?? []);
