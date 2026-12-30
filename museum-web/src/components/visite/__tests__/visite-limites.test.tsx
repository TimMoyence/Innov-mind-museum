import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { visitOrder } from '@/components/visite/depart';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

const works = () => screen.getAllByRole('region').filter(({ id }) => id !== '');
const notebook = () => within(screen.getByRole('region', { name: /carnet/i }));
const wanderer = () =>
  within(screen.getByRole('region', { name: 'Le Voyageur contemplant une mer de nuages' }));

const ask = async (question: string) => {
  fireEvent.change(wanderer().getByRole('textbox'), { target: { value: question } });
  await act(async () => {
    fireEvent.click(wanderer().getByRole('button', { name: 'Envoyer' }));
    await Promise.resolve();
  });
};

describe('SITE-VISITE-6 · la visite tient à ses limites', () => {
  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ text: 'Oui.', sources: [], remaining: 0 }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        ),
      ),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('SITE-VISITE-6 · la troisième réponse reste lisible et propose déjà l’app', async () => {
    renderVisite();

    await ask('Et lui ?');

    expect(await wanderer().findByText('Oui.')).toBeInTheDocument();
    expect(wanderer().getByRole('link', { name: /App Store/ })).toBeInTheDocument();
    expect(wanderer().getByRole('link', { name: /Android/ })).toHaveAttribute(
      'href',
      '/fr#telecharger',
    );
  });

  it.each([
    ['lecture et écriture interdites', ['getItem', 'setItem']],
    ['écriture interdite', ['setItem']],
  ] as const)(
    'SITE-VISITE-6 · stockage, %s : la visite et son carnet vivent',
    async (_, methods) => {
      for (const method of methods) {
        vi.spyOn(Storage.prototype, method).mockImplementation(() => {
          throw new DOMException('refusé', 'SecurityError');
        });
      }
      renderVisite();
      expect(works().length).toBeGreaterThanOrEqual(6);

      await ask('Et lui ?');

      expect(await wanderer().findByText('Oui.')).toBeInTheDocument();
      expect(wanderer().queryByText(/n’est pas arrivée/)).not.toBeInTheDocument();
      expect(notebook().getByText(/Et lui \?/)).toBeInTheDocument();
    },
  );

  it.each(['Atlantic/Faroe', 'Atlantic/Faeroe'])(
    'SITE-VISITE-6 · %s, ancien ou nouveau nom, arrive à la National Gallery',
    (timeZone) => {
      expect(visitOrder(timeZone, 'fr')[0]).toBe('national-gallery');
    },
  );
});
