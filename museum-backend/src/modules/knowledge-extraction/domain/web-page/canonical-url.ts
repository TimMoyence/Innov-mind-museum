const PRESENTATION_LABEL = /(?<=^|\.)(?:www|m)\.(?=[^.]+\.)/g;
const MAX_ADDRESS_LENGTH = 2048;

export function canonicalizeUrl(raw: string): string {
  const url = new URL(raw);

  url.hash = '';
  url.hostname = url.hostname.replace(PRESENTATION_LABEL, '');
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  for (const name of [...url.searchParams.keys()]) {
    if (name.startsWith('utm_')) url.searchParams.delete(name);
  }
  url.searchParams.sort();

  return url.toString();
}

export const pageAddress = (raw: string): string | null => {
  if (!URL.canParse(raw)) return null;
  const address = canonicalizeUrl(raw);
  return address.length <= MAX_ADDRESS_LENGTH ? address : null;
};
