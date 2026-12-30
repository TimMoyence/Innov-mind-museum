import { afterEach, describe, expect, it, vi } from 'vitest';

import sitemap from '@/app/sitemap';
import { answersFor } from '@/content/answers';
import { ARTWORKS, MUSEUMS } from '@/content/artworks';

const paths = () => sitemap().map(({ url }) => new URL(url).pathname);

describe('SITE-SEO-2 · plan du site', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('SITE-SEO-2 · liste chaque page publique dans les deux langues', () => {
    const pages = [
      '',
      '/b2b',
      '/oeuvres',
      ...ARTWORKS.map(({ id }) => `/oeuvres/${id}`),
      ...Object.keys(MUSEUMS).map((id) => `/musees/${id}`),
      '/support',
      '/privacy',
      '/terms',
      '/cookies',
      '/subprocessors',
      '/security',
      '/accessibility',
    ];

    expect(paths().sort()).toEqual(
      ['fr', 'en'].flatMap((locale) => pages.map((page) => `/${locale}${page}`)).sort(),
    );
  });

  it('SITE-SEO-2 · deux générations à deux instants donnent le même plan', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01T00:00:00Z') });
    const first = sitemap();
    vi.setSystemTime(new Date('2027-06-01T00:00:00Z'));

    expect(sitemap()).toEqual(first);
  });

  it('SITE-SEO-2 · une œuvre porte la date de sa réponse la plus récente', () => {
    const latest = answersFor('night-watch', 'fr')
      .map(({ recordedAt }) => recordedAt)
      .sort()
      .at(-1);
    const entry = sitemap().find(({ url }) => url.endsWith('/fr/oeuvres/night-watch'));

    expect(latest).toBeDefined();
    expect(entry?.lastModified).toBe(latest);
    expect(sitemap().find(({ url }) => url.endsWith('/fr/b2b'))?.lastModified).toBeUndefined();
  });
});
