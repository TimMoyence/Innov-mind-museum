import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

const stop = (title: string) => within(screen.getByRole('region', { name: title }));

describe('SITE-VISITE-11 · le téléphone s’ouvre en haut de son accueil', () => {
  it('SITE-VISITE-11 · la conversation ne défile qu’après une première question', () => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500);
    renderVisite();
    const wanderer = stop('Le Voyageur contemplant une mer de nuages');
    const thread = wanderer.getByRole('region', { name: /^Conversation/ });

    expect(thread.scrollTop).toBe(0);

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function place(
      this: Element,
    ) {
      return { top: this === thread ? 100 : 340 } as DOMRect;
    });
    const [suggestion] = within(wanderer.getAllByRole('list')[0] as HTMLElement).getAllByRole(
      'button',
    );
    if (suggestion) fireEvent.click(suggestion);

    expect(thread.scrollTop).toBeGreaterThan(0);
  });
});

describe('SITE-VISITE-11 · le téléphone répond comme un vrai', () => {
  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    renderVisite();
  });

  it('SITE-VISITE-11 · la touche Échap ferme la feuille des pièces jointes', () => {
    const liberty = stop('La Liberté guidant le peuple');
    fireEvent.click(liberty.getByRole('button', { name: 'Ouvrir les pièces jointes' }));
    expect(liberty.getByRole('button', { name: 'Photo' })).toBeVisible();

    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(liberty.queryByRole('button', { name: 'Photo' })).toBeNull();
  });

  it('SITE-VISITE-11 · une autre touche laisse la feuille ouverte', () => {
    const liberty = stop('La Liberté guidant le peuple');
    fireEvent.click(liberty.getByRole('button', { name: 'Ouvrir les pièces jointes' }));

    fireEvent.keyDown(document.body, { key: 'a' });

    expect(liberty.getByRole('button', { name: 'Photo' })).toBeVisible();
  });

  it('SITE-VISITE-11 · la feuille prend le focus à l’ouverture et le rend à la fermeture', () => {
    const liberty = stop('La Liberté guidant le peuple');
    const add = liberty.getByRole('button', { name: 'Ouvrir les pièces jointes' });
    add.focus();
    fireEvent.click(add);

    expect(liberty.getByRole('dialog', { name: 'Pièces jointes' })).toBeVisible();
    expect(liberty.getByRole('button', { name: 'Photo' })).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(add).toHaveFocus();
  });

  it('SITE-VISITE-11 · une suggestion choisie laisse le focus dans la conversation', () => {
    const wanderer = stop('Le Voyageur contemplant une mer de nuages');
    const [suggestion] = within(wanderer.getAllByRole('list')[0] as HTMLElement).getAllByRole(
      'button',
    );
    suggestion?.focus();
    if (suggestion) fireEvent.click(suggestion);

    expect(wanderer.getByRole('region', { name: /^Conversation/ })).toHaveFocus();
  });

  it.each(['pause', 'ended'])(
    'SITE-VISITE-11 · quand le son s’arrête seul (%s), le bouton propose de réécouter',
    (event) => {
      const venus = stop('La Naissance de Vénus');
      fireEvent.click(venus.getByRole('button', { name: 'Écouter la réponse' }));
      expect(venus.getAllByRole('button', { name: 'Mettre en pause' })).not.toHaveLength(0);

      const audio = document.querySelector('audio');
      if (audio) fireEvent(audio, new Event(event));

      expect(venus.queryAllByRole('button', { name: 'Mettre en pause' })).toHaveLength(0);
    },
  );
});
