import { nameOf, namesIn } from '@modules/knowledge-extraction/domain/web-page/names';
import { freshUntil } from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { isSameArtist } from '@modules/knowledge-extraction/domain/web-page/same-fact';
import { museumSite } from '@modules/knowledge-extraction/domain/web-page/site-grade';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import { buildLocalKnowledgeBlock, formatFact, isEstablished } from './db-lookup.prompt';
import { gradeArtwork, gradeMuseum, siteOf } from './grade-facts';

import type { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import type { MuseumEnrichmentRepoPort } from '@modules/knowledge-extraction/domain/ports/museum-enrichment-repo.port';
import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type { NamedPage } from '@modules/knowledge-extraction/domain/web-page/named-page.types';
import type {
  GradedFact,
  ReadPage,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const MIN_QUOTE_LENGTH = 10;
const MAX_QUOTE_LENGTH = 500;
const MAX_TITLE_LENGTH = 300;
const NAMES: readonly string[] = ['title', 'name'];

export interface RememberedPage {
  url: string;
  aliases: readonly string[];
  title: string;
  quote: string;
  facts: readonly string[];
}

export interface KeptSubject {
  title: string;
  artist: string | null;
  facts: readonly GradedFact[];
  pages: readonly NamedPage[];
  contested: boolean;
}

export interface Recollection {
  subjects: readonly KeptSubject[];
  museums: readonly MuseumEnrichment[];
}

export interface RecalledFor {
  lookedAt?: { title: string; artist?: string | null };
  question?: string;
}

export interface ToldMemory {
  block: string;
  pages: RememberedPage[];
  freshUntil?: Date;
}

type NamesOf = (page: NamedPage) => readonly string[];

const byArtworkName: NamesOf = ({ artworkNames }) => artworkNames;
const byMuseumName: NamesOf = ({ museumNames }) => museumNames;

const share = (names: readonly string[], others: readonly string[]): boolean =>
  names.some((name) => others.includes(name));

const allPairs = <T>(items: readonly T[], agree: (one: T, other: T) => boolean): boolean =>
  items.every((one, rank) => items.slice(rank + 1).every((other) => agree(one, other)));

const artistsOf = ({ artwork, artistNames }: NamedPage): string[] => [
  ...new Set([...(artwork?.artist ? [artwork.artist] : []), ...artistNames]),
];

const haveSameArtist = (names: readonly string[], others: readonly string[]): boolean =>
  names.some((name) => others.some((other) => isSameArtist(name, other)));

const pagesNamed = (
  pages: readonly NamedPage[],
  asked: readonly string[],
  namesOf: NamesOf,
): NamedPage[] => {
  const known = new Set(pages.flatMap(namesOf));
  const matched = asked.filter((name) => known.has(name));
  const whole = matched.filter(
    (name) => !matched.some((other) => other !== name && namesIn(other).includes(name)),
  );
  const named = pages.filter((page) => share(namesOf(page), whole));
  return allPairs(named, (one, other) => share(namesOf(one), namesOf(other))) ? named : [];
};

const ofOneMuseum = (pages: readonly NamedPage[]): readonly NamedPage[] => {
  const museums = pages.flatMap(({ url }) => {
    const site = museumSite(url);
    return site ? [`${site} ${siteOf(url)}`] : [];
  });
  return new Set(museums).size > 1 ? [] : pages;
};

const byOneArtist = (
  pages: readonly NamedPage[],
  artist: string | null | undefined,
): readonly NamedPage[] => {
  if (artist) return pages.filter((page) => haveSameArtist(artistsOf(page), [artist]));
  const signed = pages.filter((page) => artistsOf(page).length > 0);
  if (signed.length === 0) return ofOneMuseum(pages);
  const agree = allPairs(signed, (one, other) => haveSameArtist(artistsOf(one), artistsOf(other)));
  return agree ? signed : [];
};

const readPages = (pages: readonly NamedPage[]): ReadPage[] =>
  pages.flatMap(({ readAt, ...page }) => (readAt ? [{ ...page, readAt }] : []));

const isContested = ({ readAt }: NamedPage): boolean => readAt === null;

const valueOf = (facts: readonly GradedFact[], field: string): string | null =>
  facts.find((fact) => fact.field === field)?.value ?? null;

const askedNames = ({
  lookedAt,
  question = '',
}: RecalledFor): { artworkNames: string[]; museumNames: string[]; searched: string } => {
  const inQuestion = namesIn(question);
  if (!lookedAt) return { artworkNames: inQuestion, museumNames: inQuestion, searched: question };
  const title = nameOf(lookedAt.title);
  return {
    artworkNames: title ? [title] : [],
    museumNames: title ? [...new Set([title, ...inQuestion])] : inQuestion,
    searched: title ? lookedAt.title : '',
  };
};

const artworkSubject = (
  named: readonly NamedPage[],
  lookedAt: RecalledFor['lookedAt'],
  now: Date,
): KeptSubject => {
  const pages = byOneArtist(named, lookedAt?.artist);
  const facts = gradeArtwork(readPages(pages), now);
  const unsigned = named.filter((page) => artistsOf(page).length === 0);
  return {
    title: lookedAt?.title ?? valueOf(facts, 'title') ?? '',
    artist: lookedAt?.artist ?? valueOf(facts, 'artist'),
    facts,
    pages,
    contested: [...pages, ...unsigned].some(isContested),
  };
};

const museumSubject = (pages: readonly NamedPage[], now: Date): KeptSubject => {
  const facts = gradeMuseum(readPages(pages), now);
  return {
    title: valueOf(facts, 'name') ?? '',
    artist: null,
    facts,
    pages,
    contested: pages.some(isContested),
  };
};

const quoteOf = (title: string, facts: readonly string[]): string => {
  const told = facts.join(' · ');
  return (told.length < MIN_QUOTE_LENGTH ? `${title} · ${told}` : told).slice(0, MAX_QUOTE_LENGTH);
};

const tellPages = (
  { title, facts, pages }: KeptSubject,
  isTold: (fact: GradedFact) => boolean,
): RememberedPage[] =>
  pages.flatMap((page) => {
    const own = facts.filter((fact) => fact.urls.includes(page.url) && isTold(fact));
    if (own.length === 0) return [];
    const ownTitle = page.artwork?.title ?? page.museum?.name ?? title;
    const values = own.filter(({ field }) => !NAMES.includes(field)).map(({ value }) => value);
    return [
      {
        url: page.url,
        aliases: page.aliases,
        title: ownTitle.slice(0, MAX_TITLE_LENGTH),
        quote: quoteOf(ownTitle, values.length > 0 ? values : own.map(({ value }) => value)),
        facts: values,
      },
    ];
  });

const limitsOf = ({ facts, pages }: KeptSubject, isTold: (fact: GradedFact) => boolean): number[] =>
  facts
    .filter(isTold)
    .flatMap(({ field, urls }) =>
      pages.flatMap(({ url, readAt }) =>
        readAt && urls.includes(url) ? [freshUntil(field, readAt).getTime()] : [],
      ),
    );

export const tellMemory = ({ subjects, museums }: Recollection): ToldMemory => {
  const block = buildLocalKnowledgeBlock(
    subjects.map(({ facts }) => [...facts]),
    museums,
  );
  const lines = new Set(block.split('\n'));
  const isTold = (fact: GradedFact): boolean => lines.has(formatFact(fact));
  const limits = subjects.flatMap((subject) => limitsOf(subject, isTold));
  return {
    block,
    pages: subjects.flatMap((subject) => tellPages(subject, isTold)),
    ...(limits.length > 0 && { freshUntil: new Date(Math.min(...limits)) }),
  };
};

export const establishedLines = ({ facts }: KeptSubject, { block }: ToldMemory): string[] => {
  const lines = new Set(block.split('\n'));
  const told = facts.filter(isEstablished);
  return told.some(({ field }) => !NAMES.includes(field))
    ? told.map(formatFact).filter((line) => lines.has(line))
    : [];
};

export class PageMemory {
  constructor(
    private readonly pages: WebPageRepoPort,
    private readonly museums: MuseumEnrichmentRepoPort,
  ) {}

  async recall({ lookedAt, question }: RecalledFor, locale: string): Promise<Recollection> {
    const { artworkNames, museumNames, searched } = askedNames({ lookedAt, question });
    try {
      const [pages, museums] = await Promise.all([
        museumNames.length > 0 ? this.pages.findNamed(museumNames) : [],
        searched ? this.museums.searchByName(searched, locale) : [],
      ]);
      const now = new Date();
      const artworkPages = pagesNamed(pages, artworkNames, byArtworkName);
      const museumPages = pagesNamed(pages, museumNames, byMuseumName);
      const subjects = [
        artworkSubject(artworkPages, lookedAt, now),
        museumSubject(ofOneMuseum(museumPages), now),
      ];
      return { subjects: subjects.filter(({ facts }) => facts.length > 0), museums };
    } catch (error) {
      logger.warn('page_memory_unavailable', { error: errorMessage(error) });
      return { subjects: [], museums: [] };
    }
  }

  async expire(urls: readonly string[], answeredAt: Date): Promise<void> {
    await this.pages.expire(urls, answeredAt);
  }
}
