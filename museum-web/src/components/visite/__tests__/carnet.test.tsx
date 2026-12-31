import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answersFor } from '@/content/answers';

import { installIntersections, look, renderVisite, useReducedMotion } from './visite.fixtures';

const notebook = () => within(screen.getByRole('region', { name: /carnet|notebook/i }));
const pages = () =>
  notebook()
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('strong')?.textContent);

const watch = (artworkId: string, milliseconds: number) => {
  act(() => {
    look(artworkId, true);
    vi.advanceTimersByTime(milliseconds);
    look(artworkId, false);
  });
};

describe('SITE-VISITE-4 · carnet de sortie', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('SITE-VISITE-4 · rien regardé : une invitation à commencer', () => {
    renderVisite();

    expect(pages()).toEqual([]);
    expect(notebook().getByRole('link', { name: 'Commencer la visite' })).toBeInTheDocument();
  });

  it('SITE-VISITE-4 · deux secondes comptent, 1,9 seconde ne compte pas', () => {
    renderVisite();
    watch('night-watch', 2_000);
    watch('birth-of-venus', 1_900);
    watch('garden-of-earthly-delights', 20);

    expect(pages()).toEqual(['La Ronde de nuit']);
  });

  it('SITE-VISITE-4 · un geste suffit, et la question répondue entre au carnet', () => {
    renderVisite();
    watch('night-watch', 2_000);
    const [first] = answersFor('garden-of-earthly-delights', 'fr');
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Le Jardin des délices' })).getByRole('button', {
        name: first?.question,
      }),
    );

    expect(pages()).toEqual(['La Ronde de nuit', 'Le Jardin des délices']);
    expect(notebook().getByText(first?.question ?? '')).toBeInTheDocument();
    expect(notebook().getByText('Télécharger Musaium')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('SITE-VISITE-4 · survit au rechargement et au changement de langue', () => {
    renderVisite();
    watch('night-watch', 2_000);
    cleanup();
    renderVisite('en');

    expect(pages()).toEqual(['The Night Watch']);
  });

  it('SITE-VISITE-4 · une question en échec n’entre pas au carnet', async () => {
    vi.useRealTimers();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderVisite();
    const wanderer = within(
      screen.getByRole('region', { name: 'Le Voyageur contemplant une mer de nuages' }),
    );
    fireEvent.change(wanderer.getByRole('textbox'), { target: { value: 'Question perdue' } });
    fireEvent.click(wanderer.getByRole('button', { name: 'Envoyer' }));
    await wanderer.findByText(/[Rr]éessayez/);

    expect(notebook().queryByText('Question perdue')).not.toBeInTheDocument();
  });

  it('SITE-VISITE-4 · un carnet illisible dans l’onglet repart de zéro', () => {
    sessionStorage.setItem('musaium.carnet', '{"seen":4');
    renderVisite();

    expect(pages()).toEqual([]);
  });
});
