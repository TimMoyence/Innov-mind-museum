import { cleanup } from '@testing-library/react';
import { ImageBitmapLoader, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createScene } from '@/components/visite/scene';

import {
  installIntersections,
  renderVisite,
  stubStream,
  useReducedMotion,
} from './visite.fixtures';

const { compile, readBack, release } = vi.hoisted(() => ({
  compile: vi.fn<(canvas: HTMLCanvasElement) => Promise<void>>(),
  readBack: vi.fn<() => Promise<void>>(),
  release: vi.fn(),
}));

vi.mock(import('three'), async (original) => ({
  ...(await original()),
  WebGLRenderer: class {
    domElement = document.createElement('canvas');
    shadowMap = {};
    setClearColor = vi.fn();
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    render = vi.fn();
    initTexture = vi.fn();
    setRenderTarget = vi.fn();
    debug = { checkShaderErrors: true };
    properties = { get: () => ({}) };
    readRenderTargetPixelsAsync = readBack;
    compileAsync = () => compile(this.domElement);
    dispose = release;
  } as never,
}));

vi.mock(import('@/components/visite/lumieres'), async (original) => ({
  ...(await original()),
  reflectionsOf: () => Promise.resolve(new Texture()),
}));

const written: string[] = [];
let penBroken = false;

const blankPen = () =>
  new Proxy(
    { canvas: document.createElement('canvas') },
    {
      get: (target, key) =>
        key === 'canvas'
          ? target.canvas
          : (text: unknown) => {
              if (key === 'fillText' && penBroken) throw new Error('cartel');
              if (key === 'fillText') written.push(String(text));
              return { addColorStop: () => undefined };
            },
      set: () => true,
    },
  );

const requests = () =>
  [
    vi.spyOn(GLTFLoader.prototype, 'loadAsync'),
    vi.spyOn(ImageBitmapLoader.prototype, 'loadAsync'),
  ].map(({ mock }) => mock.calls.length);

const load = () => {
  const root = document.querySelector<HTMLElement>('[data-visite]');
  if (!root) throw new Error('visite absente');
  const onLost = vi.fn();
  const leaving = new AbortController();
  return {
    leaving,
    onLost,
    root,
    scene: createScene({ root, museum: 'louvre', leaving, onLost }),
  };
};

describe('SITE-VISITE-7 · la 3D échoue pendant son chargement', () => {
  beforeEach(() => {
    vi.stubGlobal('innerWidth', 375);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    installIntersections();
    useReducedMotion(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => blankPen() as unknown as RenderingContext,
    );
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    stubStream();
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('modèle absent'));
    release.mockClear();
    readBack.mockResolvedValue(undefined);
    compile.mockResolvedValue(undefined);
    penBroken = false;
    written.length = 0;
    renderVisite();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('SITE-VISITE-7 · chaque cartel nomme l’œuvre, son artiste, sa date et son musée', async () => {
    (await load().scene).dispose();

    expect(written.slice(0, 4)).toEqual([
      'La Liberté guidant le peuple',
      'Eugène Delacroix',
      '1830',
      'Musée du Louvre, Paris',
    ]);
    expect(written).not.toContain('Assistant IA');
  });

  it('SITE-VISITE-7 · contexte perdu avant la première image : la visite est prévenue', async () => {
    compile.mockImplementation((canvas) => {
      canvas.dispatchEvent(new Event('webglcontextlost'));
      return Promise.resolve();
    });

    const { onLost, scene } = load();
    (await scene).dispose();

    expect(onLost).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'première image absente',
      () => {
        vi.spyOn(ImageBitmapLoader.prototype, 'loadAsync').mockRejectedValue(new Error('image'));
      },
    ],
    [
      'compilation refusée',
      () => {
        compile.mockRejectedValue(new Error('shader'));
      },
    ],
    [
      'lecture de la carte graphique refusée',
      () => {
        readBack.mockRejectedValue(new Error('contexte perdu'));
      },
    ],
    [
      'salle impossible à construire',
      () => {
        penBroken = true;
      },
    ],
  ])('SITE-VISITE-7 · %s : rien ne reste en mémoire ni à l’écran', async (_name, fail) => {
    fail();

    const { root, scene } = load();

    await expect(scene).rejects.toThrow();
    expect(release).toHaveBeenCalledOnce();
    expect(root.querySelector('canvas')).toBeNull();
  });

  it('SITE-VISITE-7 · quitter pendant la construction l’interrompt et la libère', async () => {
    const { leaving, scene } = load();
    leaving.abort();

    await expect(scene).rejects.toThrow();
    expect(written).toHaveLength(0);
    expect(release).toHaveBeenCalledOnce();
    expect(requests()[0]).toBe(0);
  });

  it('SITE-VISITE-7 · une fois la visite quittée, plus rien n’est demandé', async () => {
    const { scene } = load();
    (await scene).dispose();
    const before = requests();
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(requests()).toEqual(before);
  });
});
