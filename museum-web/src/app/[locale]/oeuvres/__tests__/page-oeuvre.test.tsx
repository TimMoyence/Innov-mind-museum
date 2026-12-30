import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { answersFor } from '@/content/answers';
import { ARTWORKS } from '@/content/artworks';

import ArtworkPage, { generateStaticParams } from '../[oeuvre]/page';
import ArtworksPage from '../page';

const open = async (oeuvre: string, locale = 'fr') =>
  render(await ArtworkPage({ params: Promise.resolve({ locale, oeuvre }) }));

describe('SITE-OEUVRE-1 · pages d’œuvres', () => {
  it('SITE-OEUVRE-1 · La Ronde de nuit : artiste, date, musée en lien, questions et réponses', async () => {
    const { container } = await open('night-watch');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('La Ronde de nuit');
    expect(container).toHaveTextContent('Rembrandt');
    expect(container).toHaveTextContent('1642');
    expect(screen.getByRole('link', { name: 'Rijksmuseum' })).toHaveAttribute(
      'href',
      '/fr/musees/rijksmuseum',
    );
    for (const { question } of answersFor('night-watch', 'fr')) {
      expect(screen.getByRole('heading', { name: question })).toBeInTheDocument();
    }
    expect(screen.getByRole('img', { name: /La Ronde de nuit/ })).toBeInTheDocument();
  });

  it('SITE-OEUVRE-1 · la date s’écrit dans la langue de la page', async () => {
    const french = await open('wanderer-above-the-sea-of-fog');
    expect(french.container).toHaveTextContent('vers 1818');
    expect(french.container.textContent).not.toContain('c. 1818');
    french.unmount();

    const english = await open('wanderer-above-the-sea-of-fog', 'en');
    expect(english.container).toHaveTextContent('c. 1818');
  });

  it('SITE-OEUVRE-1 · un musée hors de la visite reste un texte', async () => {
    const { container } = await open('starry-night');

    expect(container).toHaveTextContent('Museum of Modern Art, New York');
    expect(screen.queryByRole('link', { name: /Museum of Modern Art/ })).not.toBeInTheDocument();
  });

  it.each(['fr', 'en'] as const)(
    'SITE-OEUVRE-1 · en %s, chaque réponse est dans le HTML reçu',
    async (locale) => {
      for (const { id } of ARTWORKS) {
        const html = renderToString(
          await ArtworkPage({ params: Promise.resolve({ locale, oeuvre: id }) }),
        );
        const text = new DOMParser().parseFromString(html, 'text/html').body.textContent;
        const answers = answersFor(id, locale);
        expect(answers.length).toBeGreaterThan(1);
        for (const answer of answers) {
          expect(text).toContain(answer.text.split('\n')[0]?.replaceAll('*', ''));
        }
      }
    },
  );

  it('SITE-OEUVRE-1 · la liste mène à chaque œuvre publiée', async () => {
    render(await ArtworksPage({ params: Promise.resolve({ locale: 'fr' }) }));

    const targets = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(targets).toEqual(expect.arrayContaining(ARTWORKS.map(({ id }) => `/fr/oeuvres/${id}`)));
    expect(generateStaticParams()).toHaveLength(ARTWORKS.length);
  });

  it('SITE-OEUVRE-1 · une œuvre inconnue est une page introuvable', async () => {
    await expect(open('nighthawks')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });
});
