import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { answersFor } from '@/content/answers';
import { ARTWORKS } from '@/content/artworks';
import { comparisonFor } from '@/content/comparison';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

const stop = (title: string) => within(screen.getByRole('region', { name: title }));

const firstLine = (text: string | undefined): string =>
  (text ?? 'réponse absente').split('\n')[0]?.replaceAll('**', '') ?? '';

const shown = (view: ReturnType<typeof stop>, text: string | undefined) =>
  view.queryAllByText((_, node) => node?.tagName === 'P' && node.textContent === firstLine(text));

const pick = (view: ReturnType<typeof stop>, question: string) => {
  fireEvent.click(view.getByRole('button', { name: question }));
};

describe('SITE-VISITE-2 · chaque œuvre fait vivre une fonction', () => {
  const play = vi.fn(() => Promise.resolve());
  const getUserMedia = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    play.mockClear();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
    });
  });

  it('SITE-VISITE-2 · photographier La Liberté montre la réponse, sans demander la caméra', () => {
    renderVisite();
    const liberty = stop('La Liberté guidant le peuple');

    fireEvent.click(liberty.getByRole('button', { name: 'Photographier' }));

    expect(shown(liberty, answersFor('liberty-leading-the-people', 'fr')[0]?.text)).toHaveLength(1);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('SITE-VISITE-2 · le niveau change la réponse devant les Arnolfini', () => {
    renderVisite();
    const arnolfini = stop('Les Époux Arnolfini');
    const [beginner, expert] = answersFor('arnolfini-portrait', 'fr');

    fireEvent.click(arnolfini.getByRole('radio', { name: 'Débutant' }));
    expect(shown(arnolfini, beginner?.text)).toHaveLength(1);
    fireEvent.click(arnolfini.getByRole('radio', { name: 'Expert' }));

    expect(beginner?.text).not.toBe(expert?.text);
    expect(shown(arnolfini, expert?.text)).toHaveLength(1);
    expect(shown(arnolfini, beginner?.text)).toHaveLength(0);
  });

  it('SITE-VISITE-2 · la voix lit la réponse affichée, seulement à la demande', () => {
    renderVisite();
    const venus = stop('La Naissance de Vénus');
    const audio = document.querySelector('audio');

    expect(play).not.toHaveBeenCalled();
    expect(audio?.autoplay).toBe(false);
    fireEvent.click(venus.getByRole('button', { name: 'Écouter la réponse' }));

    expect(play).toHaveBeenCalledTimes(1);
    expect(audio?.getAttribute('src')).toBe('/images/oeuvres/birth-of-venus-fr.mp3');
    expect(shown(venus, answersFor('birth-of-venus', 'fr')[0]?.text)).toHaveLength(1);
  });

  it('SITE-VISITE-2 · comparer suit les œuvres et l’ordre enregistrés', () => {
    renderVisite();
    const watch = stop('La Ronde de nuit');

    fireEvent.click(watch.getByRole('button', { name: 'Comparer' }));

    const titles = comparisonFor('fr').map(
      ({ artworkId }) => ARTWORKS.find(({ id }) => id === artworkId)?.title.fr,
    );
    expect(titles.length).toBeGreaterThan(1);
    expect(
      within(watch.getByRole('list', { name: 'Œuvres proches' }))
        .getAllByRole('link')
        .map((link) => link.querySelector('strong')?.textContent),
    ).toEqual(titles);
  });

  it('SITE-VISITE-2 · demander un détail du Jardin des délices approche l’image', () => {
    renderVisite();
    const garden = stop('Le Jardin des délices');
    const [first] = answersFor('garden-of-earthly-delights', 'fr');

    pick(garden, first?.question ?? '');

    expect(shown(garden, first?.text)).toHaveLength(1);
    expect(garden.getByRole('img', { name: /Le Jardin des délices/ }).style.scale).not.toBe('1');
  });

  it('SITE-VISITE-2 · en anglais, les réponses sont les anglaises', () => {
    renderVisite('en');
    const wanderer = stop('Wanderer above the Sea of Fog');
    const [first] = answersFor('wanderer-above-the-sea-of-fog', 'en');

    pick(wanderer, first?.question ?? '');

    expect(shown(wanderer, first?.text)).toHaveLength(1);
  });
});
