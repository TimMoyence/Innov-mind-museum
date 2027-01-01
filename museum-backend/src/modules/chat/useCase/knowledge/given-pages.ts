import { rankPages } from '@modules/chat/useCase/web-search/source-rank';
import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type { CitationSource } from '@modules/chat/domain/chat.types';
import type { UrlHeadProbe } from '@modules/chat/useCase/orchestration/url-head-probe';
import type { RememberedPage } from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';

export interface GivenPage {
  source: CitationSource;
  urls: readonly string[];
  facts: readonly string[];
  found: boolean;
}

const GONE: readonly (number | undefined)[] = [404, 410];

const addressOf = (url: string): string => pageAddress(url) ?? url;

const gather = (first: GivenPage, others: readonly GivenPage[]): GivenPage => ({
  ...first,
  urls: [first, ...others].flatMap(({ urls }) => urls),
  facts: [
    ...first.facts,
    ...others.flatMap(({ source, facts }) => [`${source.title}: ${source.quote}`, ...facts]),
  ],
});

export const givenPages = (
  found: readonly CitationSource[],
  remembered: readonly RememberedPage[],
): GivenPage[] => {
  const byAddress = new Map<string, GivenPage>();
  for (const source of found) {
    const address = addressOf(source.url);
    const page: GivenPage = { source, urls: [source.url], facts: [], found: true };
    const given = byAddress.get(address);
    byAddress.set(address, given ? gather(given, [page]) : page);
  }
  for (const { url, aliases, title, quote, facts } of remembered) {
    const [address = addressOf(url), ...others] = new Set(
      [url, ...aliases].map(addressOf).filter((known) => byAddress.has(known)),
    );
    const given = byAddress.get(address) ?? {
      source: { url, type: 'web', title, quote },
      urls: [],
      facts: [],
      found: false,
    };
    const gathered = gather(
      given,
      others.flatMap((other) => byAddress.get(other) ?? []),
    );
    for (const other of others) byAddress.delete(other);
    byAddress.set(address, {
      ...gathered,
      urls: [...gathered.urls, url],
      facts: [...gathered.facts, ...facts],
    });
  }
  return rankPages([...byAddress.values()].map((page) => ({ url: page.source.url, page }))).map(
    ({ page }) => page,
  );
};

export const withoutGonePages = async (
  pages: readonly GivenPage[],
  urlHeadProbe: UrlHeadProbe | undefined,
): Promise<readonly GivenPage[]> => {
  const toProbe = pages.filter(({ found }) => found).map(({ source }) => source.url);
  if (!urlHeadProbe || toProbe.length === 0) return pages;
  try {
    const probed = await urlHeadProbe.probeBatch(toProbe);
    return pages.filter(({ source }) => !GONE.includes(probed.get(source.url)?.statusCode));
  } catch (error) {
    logger.warn('citation_probe_unavailable', { error: errorMessage(error) });
    return pages;
  }
};
