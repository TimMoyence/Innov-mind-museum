import records from './comparison.json';

import type { Locale } from '@/lib/i18n';

export interface ComparisonMatch {
  artworkId: string;
}

export interface Comparison {
  matches: ComparisonMatch[];
  fallbackReason?: string;
}

export const keepComparison = ({ matches, fallbackReason }: Comparison): ComparisonMatch[] =>
  fallbackReason ? [] : matches;

export const COMPARED = 'night-watch';

export const comparisonFor = (locale: Locale): ComparisonMatch[] =>
  keepComparison(records[locale]).filter(({ artworkId }) => artworkId !== COMPARED);
