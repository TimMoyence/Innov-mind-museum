import { describe, expect, it } from 'vitest';

import { pageMetadata } from '@/lib/seo';

const page = { path: '/b2b', title: 'Titre', description: 'Résumé' };

describe('SITE-SEO-1 · pageMetadata', () => {
  it.each([
    ['fr', 'fr_FR', 'en_US'],
    ['en', 'en_US', 'fr_FR'],
  ])('%s : sa propre adresse, l’autre langue en alternative', (locale, own, other) => {
    const { alternates, openGraph } = pageMetadata({ ...page, locale });

    expect(alternates?.canonical).toMatch(new RegExp(`/${locale}/b2b$`));
    expect(Object.keys(alternates?.languages ?? {})).toEqual(
      expect.arrayContaining(['fr', 'en', 'x-default']),
    );
    expect(openGraph).toMatchObject({ locale: own, alternateLocale: other });
  });

  it('sans image donnée, le partage montre la façade ; sinon, l’image de la page', () => {
    const image = '/images/oeuvres/night-watch-partage.jpg';

    expect(pageMetadata({ ...page, locale: 'fr' }).twitter?.images).toEqual([
      '/images/partage.jpg',
    ]);
    expect(pageMetadata({ ...page, locale: 'fr', image }).twitter?.images).toEqual([image]);
  });

  it('l’accueil n’ajoute pas de barre finale à son adresse', () => {
    expect(pageMetadata({ ...page, locale: 'fr', path: '' }).alternates?.canonical).toMatch(
      /\/fr$/,
    );
  });
});
