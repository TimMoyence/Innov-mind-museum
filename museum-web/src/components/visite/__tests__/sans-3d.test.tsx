import { act, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Visite from '@/components/visite/Visite';
import { answersFor } from '@/content/answers';
import { middleware } from '@/middleware';

import { installIntersections, look, renderVisite, useReducedMotion } from './visite.fixtures';

const dispose = vi.fn();
let lose: () => void = () => undefined;
const createScene = vi.fn((options: { onLost: () => void }) => {
  lose = options.onLost;
  return Promise.resolve({ dispose });
});
vi.mock('@/components/visite/scene', () => ({
  createScene: (options: { onLost: () => void }) => createScene(options),
}));

const STOPS = [
  'La Liberté guidant le peuple',
  'Les Époux Arnolfini',
  'La Ronde de nuit',
  'Le Voyageur contemplant une mer de nuages',
  'La Naissance de Vénus',
  'Le Jardin des délices',
];
const IDS = [
  'liberty-leading-the-people',
  'arnolfini-portrait',
  'night-watch',
  'wanderer-above-the-sea-of-fog',
  'birth-of-venus',
  'garden-of-earthly-delights',
];

const provideWebgl = (renderer: string | null) => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    renderer === null
      ? null
      : ({
          getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1, loseContext: () => undefined }),
          getParameter: () => renderer,
        } as unknown as RenderingContext),
  );
};
const root = () => document.querySelector('[data-visite]');
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

describe('SITE-VISITE-5 · la visite sans 3D', () => {
  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(false);
    createScene.mockClear();
    dispose.mockClear();
    provideWebgl('Apple M2');
    Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true });
  });

  it('SITE-VISITE-5 · le HTML reçu sans JavaScript porte les six œuvres et leurs réponses', () => {
    const html = renderToString(<Visite locale="fr">fin</Visite>);
    const page = new DOMParser().parseFromString(html, 'text/html');

    for (const id of IDS) {
      const text = page.getElementById(id)?.textContent ?? '';
      const first = answersFor(id, 'fr')[0]?.text.split('\n')[0]?.replaceAll('**', '') ?? 'absente';
      expect(text).toContain(first);
      expect(page.getElementById(id)?.querySelector('img')).not.toBeNull();
    }
  });

  it('SITE-VISITE-5 · animations réduites : six œuvres, aucun fichier 3D demandé', async () => {
    useReducedMotion(true);
    renderVisite();
    await settle();

    for (const name of STOPS) expect(screen.getByRole('region', { name })).toBeInTheDocument();
    expect(createScene).not.toHaveBeenCalled();
    expect(root()).toHaveAttribute('data-visite', 'fixe');
  });

  it.each([
    [
      'WebGL absent',
      () => {
        provideWebgl(null);
      },
    ],
    [
      'WebGL logiciel',
      () => {
        provideWebgl('Google SwiftShader');
      },
    ],
    [
      'économie de données',
      () => {
        Object.defineProperty(navigator, 'connection', {
          value: { saveData: true },
          configurable: true,
        });
      },
    ],
  ])('SITE-VISITE-5 · %s : la version fixe', async (_name, prepare) => {
    prepare();
    renderVisite();
    await settle();

    expect(createScene).not.toHaveBeenCalled();
    expect(root()).toHaveAttribute('data-visite', 'fixe');
  });

  it('SITE-VISITE-5 · la version fixe reste affichée pendant le chargement, puis la 3D prend le relais', async () => {
    renderVisite();

    expect(root()).toHaveAttribute('data-visite', 'fixe');
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });
  });

  it('SITE-VISITE-5 · WebGL perdu : retour à la version fixe, carnet intact', async () => {
    renderVisite();
    await waitFor(() => {
      expect(root()).toHaveAttribute('data-visite', '3d');
    });
    act(() => {
      look('night-watch', true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 2_050)));

    act(() => {
      lose();
    });

    expect(root()).toHaveAttribute('data-visite', 'fixe');
    expect(dispose).toHaveBeenCalled();
    expect(sessionStorage.getItem('musaium.carnet')).toContain('night-watch');
  });

  it.each([
    '/images/oeuvres/night-watch-visite.webp',
    '/images/oeuvres/birth-of-venus-fr.mp3',
    '/_next/static/chunks/scene.js',
  ])('SITE-VISITE-5 · %s n’est jamais redirigé vers une langue', (path) => {
    const response = middleware(new NextRequest(`https://musaium.com${path}`));

    expect(response.headers.get('location')).toBeNull();
  });
});
