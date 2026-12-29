import { foldAccents } from '@shared/utils/fold-accents';

import type { EnrichedImageSource } from '@modules/chat/domain/chat.types';

export interface ImageCandidate {
  caption: string;
  source: EnrichedImageSource;
  width?: number;
  height?: number;
  apiPosition: number;
}

const WEIGHTS = { titleMatch: 0.4, resolution: 0.25, source: 0.2, position: 0.15 } as const;

const ARTICLES_AND_PREPOSITIONS = new Set(
  [
    'the a an of in on at by with from to for',
    'le la les l un une de du des d au aux en sur sous dans par pour avec chez',
    'el los las unos unas del al con por para',
    'il lo gli uno dello della dei degli delle dell da dal dallo dalla dai dagli dalle dall',
    'nel nello nella nei negli nelle nell allo alla ai agli alle all sul sulla per',
    'der die das den dem ein eine einer eines einem einen von vom zu zum zur im am auf bei mit aus fur',
  ].flatMap((words) => words.split(' ')),
);

export const significantWords = (text: string): Set<string> =>
  new Set(
    foldAccents(text)
      .replace(/œ/g, 'oe')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 0 && !ARTICLES_AND_PREPOSITIONS.has(word)),
  );

export const wordCoverage = (text: string, expected: string): number => {
  const present = significantWords(text);
  const words = [...significantWords(expected)];
  if (words.length === 0) return 0;
  return words.filter((word) => present.has(word)).length / words.length;
};

const resolutionScore = (width?: number, height?: number): number => {
  if (width == null || height == null) return 0.5;
  const pixels = width * height;
  if (pixels >= 1920 * 1080) return 1;
  if (pixels >= 800 * 600) return 0.6;
  return 0.2;
};

const sourceScore = (source: EnrichedImageSource): number => {
  switch (source) {
    case 'musaium':
      return 1;
    case 'wikidata':
      return 1;
    case 'commons':
      return 0.8;
    case 'unsplash':
      return 0.7;
  }
};

const positionScore = (position: number): number => Math.max(0, 1 - position * 0.2);

export const scoreImage = (candidate: ImageCandidate, searchTerm: string): number =>
  WEIGHTS.titleMatch * wordCoverage(candidate.caption, searchTerm) +
  WEIGHTS.resolution * resolutionScore(candidate.width, candidate.height) +
  WEIGHTS.source * sourceScore(candidate.source) +
  WEIGHTS.position * positionScore(candidate.apiPosition);
