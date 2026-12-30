import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Credit from '@/components/visite/Credit';
import { answersFor } from '@/content/answers';
import { type Artwork, ARTWORKS } from '@/content/artworks';

const find = (id: string): Artwork => {
  const artwork = ARTWORKS.find((candidate) => candidate.id === id);
  if (!artwork) throw new Error(`œuvre absente : ${id}`);
  return artwork;
};

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const namesArtwork = ({ title, artist }: Artwork, source: string): boolean => {
  const words = plain(source).split(/[^a-z]+/);
  const names = plain([title.fr, title.en, artist.fr, artist.en].join(' ')).match(/[a-z]{4,}/g);
  return (names ?? []).some((name) => words.includes(name));
};

describe('SITE-REP-2 · œuvres publiées', () => {
  it('SITE-REP-2 · chaque réponse cite au moins une source qui nomme l’œuvre ou l’artiste', () => {
    const unnamed = ARTWORKS.flatMap((artwork) =>
      (['fr', 'en'] as const).flatMap((locale) =>
        answersFor(artwork.id, locale)
          .filter(
            ({ sources }) =>
              !sources.some(({ title, url }) =>
                namesArtwork(artwork, `${title} ${decodeURI(url)}`),
              ),
          )
          .map(({ question }) => `${artwork.id} ${locale} ${question}`),
      ),
    );

    expect(unnamed).toEqual([]);
  });

  it('SITE-REP-2 · vingt-neuf œuvres, dont l’auteur est mort depuis plus de 70 ans', () => {
    expect(ARTWORKS).toHaveLength(29);
    expect(ARTWORKS.filter(({ artistDied }) => artistDied + 70 >= 2026)).toEqual([]);
    expect(ARTWORKS.map(({ title }) => title.en)).not.toContain('Nighthawks');
  });

  it.each(ARTWORKS.map(({ id }) => id))('SITE-REP-2 · %s a son image et ses réponses', (id) => {
    expect(existsSync(resolve(process.cwd(), `public/images/oeuvres/${id}.webp`))).toBe(true);
    expect(answersFor(id, 'fr').length).toBeGreaterThanOrEqual(2);
    expect(answersFor(id, 'en').length).toBe(answersFor(id, 'fr').length);
  });

  it('SITE-REP-2 · les Nymphéas de 1906 sont à Chicago, pas à l’Orangerie', () => {
    expect(find('water-lilies').museum).toEqual({
      fr: 'Art Institute of Chicago',
      en: 'Art Institute of Chicago',
    });
  });

  it('SITE-REP-2 · un tableau porte son crédit et le domaine public', () => {
    render(<Credit artwork={find('night-watch')} locale="fr" />);

    expect(screen.getByText(/domaine public/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wikimedia Commons' })).toHaveAttribute(
      'href',
      'https://commons.wikimedia.org/wiki/File:The_Night_Watch_-_HD.jpg',
    );
  });

  it.each([
    ['the-thinker', 'CrisNYCa', 'CC BY-SA 4.0'],
    ['venus-de-milo', 'Livioandronico2013', 'CC BY-SA 4.0'],
    ['david', 'Jörg Bittner Unna', 'CC BY 3.0'],
  ])('SITE-REP-2 · la photo de %s cite %s et sa licence', (id, author, license) => {
    render(<Credit artwork={find(id)} locale="en" />);

    expect(screen.getByText(new RegExp(author))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: license })).toHaveAttribute(
      'href',
      expect.stringContaining('creativecommons.org/licenses/'),
    );
    expect(screen.queryByText(/public domain/i)).not.toBeInTheDocument();
  });
});
