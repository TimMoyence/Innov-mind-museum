import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { siteNote } from '@modules/knowledge-extraction/domain/web-page/site-grade';

const MAX_PAGES_TO_READ = 5;

export const rankPages = <T extends { url: string }>(pages: readonly T[]): T[] =>
  [...pages].sort((left, right) => siteNote(right.url) - siteNote(left.url));

export const pagesToRead = (found: readonly { url: string }[]): { url: string }[] => {
  const byAddress = new Map<string, { url: string }>();
  for (const { url } of found) {
    const address = pageAddress(url);
    if (address && !byAddress.has(address)) byAddress.set(address, { url });
  }
  return rankPages([...byAddress.values()]).slice(0, MAX_PAGES_TO_READ);
};
