import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup } from '@testing-library/react';
import { ImageBitmapLoader, Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createStream } from '@/components/visite/flux';
import { createScene } from '@/components/visite/scene';

import { release, useStillScreen } from './rendu.fixtures';
import {
  installIntersections,
  renderVisite,
  stubPictures,
  stubStream,
  useBareWalls,
  useBlankPen,
  useReducedMotion,
} from './visite.fixtures';

vi.mock(import('three'), async (original) => ({
  ...(await original()),
  WebGLRenderer: (await import('./rendu.fixtures')).StillRenderer as never,
}));

vi.mock(import('@/components/visite/lumieres'), async (original) => ({
  ...(await original()),
  reflectionsOf: () => Promise.resolve(new Texture()),
}));

vi.mock(import('@/components/visite/modeles'), async (original) => {
  const { createModels, ...rest } = await original();
  return {
    ...rest,
    createModels: (...options: Parameters<typeof createModels>) => ({
      ...createModels(...options),
      load: () => Promise.resolve(),
    }),
  };
});

const works = () => [...document.querySelectorAll<HTMLImageElement>('.visite-oeuvre img')];
const isNeighbour = (source: string) => source.includes('/_next/image') && source.includes('w=828');

const open = () => {
  const root = document.querySelector<HTMLElement>('[data-visite]');
  if (!root) throw new Error('visite absente');
  const leaving = new AbortController();
  return {
    leaving,
    scene: createScene({ root, museum: 'louvre', leaving, onLost: () => undefined }),
  };
};

describe('SITE-IMAGES-2 · le tableau 3D reprend l’image de la page', () => {
  let pictures: ReturnType<typeof stubPictures>;
  const fetched = () =>
    vi.mocked(ImageBitmapLoader.prototype).loadAsync.mock.calls.map(([source]) => source);

  const openWaiting = async () => {
    pictures.loaded.mockReturnValue(false);
    pictures.loaded.mockClear();
    const opened = open();
    opened.scene.catch(() => undefined);
    await vi.waitFor(
      () => {
        expect(pictures.loaded).toHaveBeenCalledTimes(6);
      },
      { timeout: 4_000 },
    );
    return opened;
  };

  beforeEach(() => {
    useStillScreen();
    installIntersections();
    useReducedMotion(true);
    useBlankPen();
    stubStream();
    useBareWalls();
    pictures = stubPictures();
    renderVisite();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['750', '384'])(
    'SITE-IMAGES-2 · la page a choisi %s px : les six tableaux sont peints avec ce fichier',
    async (width) => {
      const choice = (work: HTMLImageElement) => `http://localhost/${work.alt}?w=${width}`;
      pictures.chosen.mockImplementation(function (this: HTMLImageElement) {
        return choice(this);
      });
      const { scene } = open();
      (await scene).dispose();

      expect(pictures.drawn.slice(0, 6)).toEqual(
        works().map((work) => ({ source: encodeURI(choice(work)), srcset: '' })),
      );
      expect(fetched().filter((source) => source.includes('apercu'))).toEqual([]);
    },
  );

  it('SITE-IMAGES-2 · téléphone tourné pendant l’attente : la 3D s’ouvre avec le nouveau choix', async () => {
    const { scene } = await openWaiting();
    expect(pictures.drawn).toEqual([]);

    pictures.chosen.mockReturnValue('http://localhost/tournee?w=1080');
    for (const work of works()) work.dispatchEvent(new Event('load'));
    (await scene).dispose();

    expect(pictures.drawn[0]?.source).toBe('http://localhost/tournee?w=1080');
  });

  it('SITE-IMAGES-2 · une œuvre déjà en erreur laisse la version fixe et libère la 3D', async () => {
    pictures.width.mockReturnValue(0);

    await expect(open().scene).rejects.toThrow();
    expect(release).toHaveBeenCalledOnce();
  });

  it('SITE-IMAGES-2 · une œuvre qui échoue pendant l’attente laisse la version fixe', async () => {
    const { scene } = await openWaiting();
    pictures.width.mockReturnValue(0);
    works()[2]?.dispatchEvent(new Event('error'));

    await expect(scene).rejects.toThrow();
    expect(release).toHaveBeenCalledOnce();
  });

  it('SITE-IMAGES-2 · quitter pendant l’attente d’une œuvre libère la 3D', async () => {
    const { leaving, scene } = await openWaiting();
    expect(release).not.toHaveBeenCalled();
    leaving.abort();

    await expect(scene).rejects.toThrow();
    expect(pictures.drawn).toEqual([]);
    expect(release).toHaveBeenCalledOnce();
  });

  it('SITE-IMAGES-2 · visite déjà quittée : une œuvre en chargement n’est pas attendue', async () => {
    pictures.loaded.mockReturnValue(false);
    const stream = createStream({ signal: AbortSignal.abort() });

    await expect(stream.reuse(new Texture(), new Image())).rejects.toThrow();
  });

  it('SITE-IMAGES-2 · les tableaux voisins suivent la même voie, l’un d’eux peut manquer', async () => {
    const asked: string[] = [];
    pictures.decode.mockImplementation((source) => {
      if (!isNeighbour(source)) return Promise.resolve();
      asked.push(source);
      return asked.length === 1 ? Promise.reject(new Error('absent')) : Promise.resolve();
    });
    const { scene } = open();
    const { dispose } = await scene;
    await vi.waitFor(
      () => {
        expect(asked.length).toBeGreaterThan(1);
      },
      { timeout: 4_000 },
    );
    dispose();

    expect(fetched().filter(isNeighbour)).toEqual([]);
  });

  it('SITE-IMAGES-2 · aucun aperçu de 320 px ne reste sur le site', () => {
    const files = readdirSync(join(process.cwd(), 'public/images/oeuvres'));

    expect(files).toContain('night-watch-visite.webp');
    expect(files.filter((name) => name.endsWith('-apercu.webp'))).toEqual([]);
  });
});
