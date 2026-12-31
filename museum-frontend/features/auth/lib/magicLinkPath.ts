const MAGIC_LINK_ROUTES = new Set(['verify-email', 'reset-password', 'confirm-email-change']);

const LOCALE_PREFIXES = new Set(['fr', 'en']);

export const mapMagicLinkPath = (input: string): string => {
  const address = input.replace(/[?#].*$/s, '');
  const segments = address
    .replace(/^(https?:\/\/[^/]*|[a-z][a-z0-9+.-]*:\/\/)/i, '')
    .split('/')
    .filter((segment) => segment && !segment.startsWith('('));
  if (LOCALE_PREFIXES.has(segments[0] ?? '')) segments.shift();

  const [route = '', ...others] = segments;
  return others.length === 0 && MAGIC_LINK_ROUTES.has(route)
    ? `/${route}${input.slice(address.length)}`
    : address;
};
