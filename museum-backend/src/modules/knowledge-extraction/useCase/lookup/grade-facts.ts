import { getDomain } from 'tldts';

import { isFresh } from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { agree } from '@modules/knowledge-extraction/domain/web-page/same-fact';
import { MUSEUM_NOTE, siteNote } from '@modules/knowledge-extraction/domain/web-page/site-grade';

import type {
  GradedFact,
  ReadPage,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const AGREEMENT_BONUS = 15;
const MAX_NOTE = 100;
const NEVER_CONTRADICTORY = ['description', 'context'];

interface Claim {
  value: string;
  url: string;
  readAt: Date;
  siteNote: number;
}

interface GradedClaim extends Claim {
  note: number;
  fromMuseum: boolean;
  urls: string[];
}

export const siteOf = (url: string): string => getDomain(url) ?? new URL(url).hostname;

const gradeClaim = (field: string, claim: Claim, claims: readonly Claim[]): GradedClaim => {
  const agreeing = claims.filter(
    (other) => other === claim || agree(field, other.value, claim.value),
  );
  const best = Math.max(...agreeing.map((other) => other.siteNote));
  const sites = new Set(agreeing.map(({ url }) => siteOf(url)));
  return {
    ...claim,
    note: Math.min(MAX_NOTE, best + (sites.size > 1 ? AGREEMENT_BONUS : 0)),
    fromMuseum: best === MUSEUM_NOTE,
    urls: agreeing.map(({ url }) => url),
  };
};

const byTrust = (left: GradedClaim, right: GradedClaim): number =>
  Number(right.fromMuseum) - Number(left.fromMuseum) ||
  right.note - left.note ||
  right.siteNote - left.siteNote ||
  right.readAt.getTime() - left.readAt.getTime();

const gradeField = (field: string, claims: readonly Claim[]): GradedFact[] => {
  const graded = claims.map((claim) => gradeClaim(field, claim, claims)).sort(byTrust);
  return graded
    .slice(0, NEVER_CONTRADICTORY.includes(field) ? graded.length : 1)
    .map(({ value, note, urls }) => ({ field, value, note, urls }));
};

const grade = (
  pages: readonly ReadPage[],
  factsOf: (page: ReadPage) => object | null,
  now: Date,
): GradedFact[] => {
  const claims = new Map<string, Claim[]>();
  for (const page of pages) {
    for (const [field, value] of Object.entries(factsOf(page) ?? {})) {
      if (typeof value !== 'string' || !isFresh(field, page.readAt, now)) continue;
      const claim = { value, url: page.url, readAt: page.readAt, siteNote: siteNote(page.url) };
      claims.set(field, [...(claims.get(field) ?? []), claim]);
    }
  }
  return [...claims].flatMap(([field, fieldClaims]) => gradeField(field, fieldClaims));
};

export const gradeArtwork = (pages: readonly ReadPage[], now: Date): GradedFact[] =>
  grade(pages, ({ artwork }) => artwork, now);

export const gradeMuseum = (pages: readonly ReadPage[], now: Date): GradedFact[] =>
  grade(pages, ({ museum }) => museum, now);
