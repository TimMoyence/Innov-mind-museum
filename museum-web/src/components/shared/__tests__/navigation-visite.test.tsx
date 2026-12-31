import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LocaleLayout from '@/app/[locale]/layout';

const location = { pathname: '/fr', search: '' };

vi.mock('next/navigation', () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));

const renderAt = async (path: string) => {
  const [pathname = '', search = ''] = path.split('?');
  Object.assign(location, { pathname, search });
  const locale = pathname.split('/')[1] ?? 'fr';
  render(await LocaleLayout({ children: 'page', params: Promise.resolve({ locale }) }));
};

const hrefs = (links: HTMLElement[]) =>
  links.map((link) => [link.textContent, link.getAttribute('href')]);

describe('SITE-NAV-1 · navigation', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://musaium.com');
  });

  it('SITE-NAV-1 · l’en-tête mène à la visite, aux œuvres, aux musées, à l’anglais et au téléchargement', async () => {
    await renderAt('/fr');

    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(hrefs(within(nav).getAllByRole('link'))).toEqual([
      ['Visite', '/fr'],
      ['Œuvres', '/fr/oeuvres'],
      ['Pour les musées', '/fr/b2b'],
      ['EN', '/en'],
      ['Télécharger', '/fr#telecharger'],
    ]);
  });

  it('SITE-NAV-1 · l’aide et le légal sont au pied de page, jamais dans l’en-tête', async () => {
    await renderAt('/en');

    const paths = [
      'support',
      'privacy',
      'terms',
      'cookies',
      'subprocessors',
      'security',
      'accessibility',
    ].map((page) => `/en/${page}`);
    const linked = (landmark: 'banner' | 'contentinfo') =>
      within(screen.getByRole(landmark))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
    expect(linked('contentinfo')).toEqual(expect.arrayContaining(paths));
    expect(linked('banner').filter((href) => paths.includes(href ?? ''))).toEqual([]);
  });

  it.each([
    ['/fr/oeuvres/night-watch', 'EN', '/en/oeuvres/night-watch'],
    ['/en/musees/prado', 'FR', '/fr/musees/prado'],
    ['/fr/reset-password?token=abc', 'EN', '/en/reset-password?token=abc'],
  ])('SITE-NAV-1 · %s garde son adresse dans l’autre langue', async (path, label, target) => {
    await renderAt(path);

    expect(screen.getByRole('link', { name: new RegExp(label) })).toHaveAttribute('href', target);
  });

  it('SITE-NAV-1 · l’administration garde son propre cadre', async () => {
    await renderAt('/fr/admin/users');

    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(document.querySelector('.nuit')).toBeNull();
  });
});
