import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MUSEUMS } from '@/content/artworks';

import MuseumPage, { generateStaticParams } from '../[musee]/page';

const open = async (musee: string, locale = 'fr') =>
  render(await MuseumPage({ params: Promise.resolve({ locale, musee }) }));

const linkedArtworks = () =>
  screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href') ?? '')
    .filter((href) => href.includes('/oeuvres/'))
    .map((href) => href.split('/').pop())
    .sort();

describe('SITE-MUSEE-1 · pages de musées', () => {
  it('SITE-MUSEE-1 · le Prado montre ses deux œuvres et la mention', async () => {
    const { container } = await open('prado');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Musée du Prado');
    expect(linkedArtworks()).toEqual(['garden-of-earthly-delights', 'las-meninas']);
    expect(container).toHaveTextContent('Musaium n’est pas affilié à ce musée');
  });

  it('SITE-MUSEE-1 · la National Gallery de Londres a trois œuvres, sans Le Cri d’Oslo', async () => {
    const { container } = await open('national-gallery', 'en');

    expect(linkedArtworks()).toEqual(['arnolfini-portrait', 'fighting-temeraire', 'hay-wain']);
    expect(container).toHaveTextContent('Musaium is not affiliated with this museum');
    expect(container).not.toHaveTextContent('The Scream');
  });

  it('SITE-MUSEE-1 · six musées, sans horaire, prix ni partenariat', async () => {
    expect(generateStaticParams().map(({ musee }) => musee)).toEqual(Object.keys(MUSEUMS));
    for (const musee of Object.keys(MUSEUMS)) {
      for (const locale of ['fr', 'en']) {
        const { container, unmount } = await open(musee, locale);
        expect(container.textContent).not.toMatch(
          /partenaire|partner|€|£|\d ?h ?\d{2}|\d ?(am|pm)\b|horaires|opening hours|tarif/i,
        );
        unmount();
      }
    }
  });

  it('SITE-MUSEE-1 · un musée hors des six est une page introuvable', async () => {
    await expect(open('orsay')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });
});
