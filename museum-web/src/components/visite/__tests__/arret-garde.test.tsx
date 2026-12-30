import { act, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Visite from '@/components/visite/Visite';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

let lose: () => void = () => undefined;
const createScene = vi.fn((options: { onLost: () => void }) => {
  lose = options.onLost;
  return Promise.resolve({ dispose: () => undefined });
});
vi.mock('@/components/visite/scene', () => ({
  createScene: (options: { onLost: () => void }) => createScene(options),
}));

const IDS = [
  'liberty-leading-the-people',
  'arnolfini-portrait',
  'night-watch',
  'wanderer-above-the-sea-of-fog',
  'birth-of-venus',
  'garden-of-earthly-delights',
];

const root = () => document.querySelector('[data-visite]');

describe('SITE-VISITE-5 · le visiteur reste devant son œuvre', () => {
  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(false);
    createScene.mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1, loseContext: () => undefined }),
      getParameter: () => 'Apple M2',
    } as unknown as RenderingContext);
  });

  it('SITE-VISITE-5 · le HTML sans JavaScript n’a aucune feuille ouverte sur les réponses', () => {
    const html = renderToString(<Visite locale="fr">fin</Visite>);
    const page = new DOMParser().parseFromString(html, 'text/html');

    expect(page.getElementById('night-watch')).not.toBeNull();
    expect(page.querySelector('.voile')).toBeNull();
  });

  it('SITE-VISITE-5 · la 3D arrive puis se perd : le même arrêt reste devant le visiteur', async () => {
    const shown: string[] = [];
    Element.prototype.scrollIntoView = function reveal(this: Element) {
      shown.push(this.id);
    };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function place(
      this: Element,
    ) {
      const index = IDS.indexOf(this.id);
      return new DOMRect(0, index < 0 ? 9_000 : (index - 3) * 900, 800, 900);
    });
    renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });
    expect(shown).toEqual(['wanderer-above-the-sea-of-fog']);

    act(() => {
      lose();
    });

    expect(shown).toEqual(['wanderer-above-the-sea-of-fog', 'wanderer-above-the-sea-of-fog']);
  });

  it.each([
    ['par une adresse directe', null, '/#birth-of-venus', ['birth-of-venus']],
    ['par l’adresse d’un bloc', null, '/#visite-titre', ['visite-titre']],
    ['après un rechargement', 'reload', '/#birth-of-venus', ['night-watch']],
    ['par le bouton retour', 'back_forward', '/#birth-of-venus', ['night-watch']],
    ['par une adresse tapée', 'navigate', '/#birth-of-venus', ['birth-of-venus']],
  ])('SITE-VISITE-5 · arriver %s mène à l’arrêt voulu', async (_name, type, address, wanted) => {
    const shown: string[] = [];
    Element.prototype.scrollIntoView = function reveal(this: Element) {
      shown.push(this.id);
    };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 9_000, 800, 900),
    );
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue(
      type ? [{ type, name: location.origin } as unknown as PerformanceEntry] : [],
    );
    sessionStorage.setItem('musaium.arret/', 'night-watch');
    history.replaceState({ page: 'visite' }, '', address);
    vi.resetModules();
    const fresh = await import('./visite.fixtures');
    fresh.renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });

    expect(shown).toEqual(wanted);
    window.dispatchEvent(new Event('pagehide'));
    expect(history.state).toEqual({ page: 'visite', arret: '' });
    expect(sessionStorage.getItem('musaium.arret/')).toBe('');
    history.replaceState(null, '', '/');
  });

  it.each(['/#telecharger', '/'])(
    'SITE-NAV-1 · l’arrêt quitté ne suit pas le visiteur vers %s',
    async (address) => {
      const shown: string[] = [];
      Element.prototype.scrollIntoView = function reveal(this: Element) {
        shown.push(this.id);
      };
      const spot = vi.spyOn(Element.prototype, 'getBoundingClientRect');
      spot.mockImplementation(function place(this: Element) {
        const index = IDS.indexOf(this.id);
        return new DOMRect(0, index < 0 ? 9_000 : (index - 3) * 900, 800, 900);
      });
      vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
        { type: 'reload', name: location.origin } as unknown as PerformanceEntry,
      ]);
      const { unmount } = renderVisite();
      await waitFor(() => {
        expect(root()).toHaveAttribute('data-visite', '3d');
      });
      document.body.click();
      window.dispatchEvent(new Event('pagehide'));
      unmount();
      history.pushState({ page: 'suivante' }, '', address);
      shown.length = 0;
      spot.mockReturnValue(new DOMRect(0, 9_000, 800, 900));

      renderVisite();
      await waitFor(() => {
        expect(root()).toHaveAttribute('data-visite', '3d');
      });

      expect(shown).toEqual([]);
      history.replaceState(null, '', '/');
    },
  );

  it('SITE-VISITE-5 · revenir d’une page du site ramène à l’arrêt quitté', async () => {
    const shown: string[] = [];
    Element.prototype.scrollIntoView = function reveal(this: Element) {
      shown.push(this.id);
    };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function place(
      this: Element,
    ) {
      const index = IDS.indexOf(this.id);
      return new DOMRect(0, index < 0 ? 9_000 : (index - 3) * 900, 800, 900);
    });
    history.replaceState({ page: 'visite' }, '', '/');
    const { unmount } = renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });
    document.body.click();
    expect(history.state).toEqual({ page: 'visite', arret: 'wanderer-above-the-sea-of-fog' });
    unmount();
    shown.length = 0;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 9_000, 800, 900),
    );

    renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });

    expect(shown).toEqual(['wanderer-above-the-sea-of-fog']);
    history.replaceState(null, '', '/');
  });

  it('SITE-VISITE-7 · un chargement abandonné ne défait pas le suivant', async () => {
    let reduced = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, notify: () => void) => listeners.add(notify),
      removeEventListener: (_: string, notify: () => void) => listeners.delete(notify),
    }));
    const prefer = (next: boolean) => {
      act(() => {
        reduced = next;
        for (const notify of listeners) notify();
      });
    };
    let abandon: (cause: Error) => void = () => undefined;
    createScene.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          abandon = reject;
        }),
    );
    renderVisite();
    await waitFor(() => {
      expect(createScene).toHaveBeenCalledOnce();
    });
    prefer(true);
    prefer(false);
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });

    await act(async () => {
      abandon(new Error('visite quittée'));
      await Promise.resolve();
    });

    expect(root()).toHaveAttribute('data-visite', '3d');
    expect(root()).toHaveAttribute('data-marche', 'true');
  });

  it('SITE-VISITE-5 · le visiteur encore dans la rue n’est déplacé nulle part', async () => {
    const reveal = vi.fn();
    Element.prototype.scrollIntoView = reveal;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function place(
      this: Element,
    ) {
      return new DOMRect(0, this.classList.contains('visite-rue') ? 0 : 1_800, 800, 900);
    });
    renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });

    expect(reveal).not.toHaveBeenCalled();
  });
});
