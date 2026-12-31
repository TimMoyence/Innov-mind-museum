import { normalize } from './distinct-pages';

import type { CitationSource } from '@modules/chat/domain/chat.types';

const MIN_QUOTE_LENGTH = 10;

export const isWikidataPage = ({ url }: { url: string }): boolean =>
  URL.canParse(url) && /(?:^|\.)wikidata\.org$/.test(new URL(url).hostname);

const citedPages = (
  { url, quote }: CitationSource,
  received: readonly CitationSource[],
): CitationSource[] => {
  const words = normalize(quote);
  const quoted = received.filter(
    (page) =>
      words.length >= MIN_QUOTE_LENGTH && normalize(`${page.title}: ${page.quote}`).includes(words),
  );
  const samePage = (quoted.length > 0 ? quoted : received).filter((page) => page.url === url);
  return samePage.length > 0 ? samePage : quoted;
};

export const withoutWikidata = (sources: readonly CitationSource[]): CitationSource[] =>
  sources.filter((source) => source.type !== 'wikidata' && !isWikidataPage(source));

export const shownPages = (
  cited: readonly CitationSource[],
  received: readonly CitationSource[],
): CitationSource[] => {
  const byAddress = cited.filter(({ url }) => received.some((page) => page.url === url));
  const designated = new Set(
    [...byAddress, ...withoutWikidata(cited)].flatMap((citation) => citedPages(citation, received)),
  );
  const pages = received.filter((page) => designated.has(page));
  return pages.length > 0 ? pages : [...received];
};
