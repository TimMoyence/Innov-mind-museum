interface WebPage {
  url: string;
  title: string;
}

export const normalize = (text: string): string =>
  text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

const pageKey = ({ url, title }: WebPage): string | undefined => {
  const name = normalize(title);
  if (!name || !URL.canParse(url)) return undefined;
  const site = new URL(url).hostname
    .split('.')
    .filter((label) => label !== 'www' && label !== 'm')
    .join('.');
  return `${site} ${name}`;
};

export const distinctPages = <T extends WebPage>(
  pages: readonly T[],
  citable: (page: T) => boolean = () => true,
): T[] => {
  const kept = new Map<string, T>();
  for (const page of pages) {
    const key = pageKey(page);
    if (key === undefined) continue;
    const previous = kept.get(key);
    if (!previous || (!citable(previous) && citable(page))) kept.set(key, page);
  }
  return pages.filter((page) => {
    const key = pageKey(page);
    return key === undefined || kept.get(key) === page;
  });
};
