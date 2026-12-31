import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

const addressesOf = (image: Element | null | undefined) => image?.getAttribute('srcset');

const advanceUntil = async <T,>(find: () => T | null | undefined) => {
  for (let step = 0; step < 200 && !find(); step += 1) {
    await act(() => vi.advanceTimersByTimeAsync(100));
  }
  return find();
};

describe('SITE-IMAGES-5 · la photo jointe est une image déjà prête', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(false);
    renderVisite();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('SITE-IMAGES-5 · la vignette de la barre reprend les adresses de la photo envoyée', async () => {
    const liberty = screen.getByRole('region', { name: 'La Liberté guidant le peuple' });
    fireEvent.click(within(liberty).getByRole('button', { name: 'Ouvrir les pièces jointes' }));
    fireEvent.click(within(liberty).getByRole('button', { name: 'Photo' }));

    const joined = addressesOf(await advanceUntil(() => liberty.querySelector('form img')));
    const sent = addressesOf(await advanceUntil(() => liberty.querySelector('.bulle img')));

    expect(sent).toContain('w=256');
    expect(joined).toBe(sent);
  });
});
