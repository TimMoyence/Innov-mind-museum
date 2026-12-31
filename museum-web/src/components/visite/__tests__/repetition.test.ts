import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { describe, expect, it } from 'vitest';

import { createRehearsal } from '@/components/visite/repetition';

const open = (samples: number, shown = false) => {
  const world = new Scene();
  const light = new Group().add(new PointLight());
  world.add(light);
  const played: { names: string[]; samples: number | undefined; lit: boolean }[] = [];
  const ended: (() => void)[] = [];
  const cast: boolean[] = [];
  const shadowMap = { needsUpdate: true };
  const page = document.createElement('canvas');
  if (shown) document.body.append(page);
  const programs = new Map<unknown, { currentProgram: { id: number } }>();
  let stage: WebGLRenderTarget | null = null;
  const renderer = {
    domElement: page,
    shadowMap,
    setRenderTarget: (target: WebGLRenderTarget | null) => {
      stage = target;
    },
    compileAsync: () => Promise.resolve(),
    properties: {
      get: (material: MeshBasicMaterial) => {
        const known = programs.get(material.name) ?? { currentProgram: { id: programs.size } };
        programs.set(material.name, known);
        return known;
      },
    },
    render: (scene: Scene, camera: PerspectiveCamera) => {
      const names: string[] = [];
      let lit = false;
      scene.traverse((node) => {
        if (!node.layers.test(camera.layers)) return;
        if (node instanceof Mesh) names.push(node.name);
        if (node instanceof PointLight) lit = true;
      });
      cast.push(shadowMap.needsUpdate);
      shadowMap.needsUpdate = false;
      played.push({ names, samples: stage?.samples, lit });
    },
    readRenderTargetPixelsAsync: () =>
      new Promise<void>((resolve) => {
        ended.push(resolve);
      }),
  } as unknown as WebGLRenderer;
  const { rehearse } = createRehearsal(renderer, world, new PerspectiveCamera(), light, samples);
  return { cast, ended, page, played, rehearse, shadowMap, world };
};

const mesh = (name: string, material: string) => {
  const one = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  one.name = name;
  one.material.name = material;
  return one;
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('SITE-VISITE-15 · chaque matière est dessinée hors écran avant d’être montrée', () => {
  it('SITE-VISITE-15 · une matière à la fois, éclairée, puis la suivante quand la carte a fini', async () => {
    const { ended, played, rehearse, world } = open(0, true);
    const piece = new Group().add(mesh('vase', 'faience'), mesh('banc', 'chene'));
    const done = rehearse(piece);
    await settle();

    expect(played).toEqual([{ names: ['vase'], samples: 0, lit: true }]);
    expect(piece.parent).toBeNull();
    ended.shift()?.();
    await settle();

    expect(played.map(({ names }) => names)).toEqual([['vase'], ['banc']]);
    ended.shift()?.();
    await done;
    expect(world.children).not.toContain(piece);
  });

  it.each([
    ['grand écran', 4, true, [0, 4]],
    ['téléphone, avant l’affichage', 0, false, [0, undefined]],
    ['téléphone, visite affichée', 0, true, [0]],
  ])('SITE-VISITE-15 · %s : répétition sur %s', async (_name, samples, shown, wanted) => {
    const { ended, page, played, rehearse } = open(samples, shown);
    const done = rehearse(new Group().add(mesh('vase', 'faience'), mesh('jarre', 'faience')));
    for (let turn = 0; turn < 4; turn += 1) {
      await settle();
      ended.shift()?.();
    }
    await done;
    page.remove();

    expect(played.map((one) => one.samples)).toEqual(wanted);
    expect(played.every(({ names }) => names.join() === 'vase')).toBe(true);
  });

  it('SITE-VISITE-15 · l’ombre se répète une seule fois, puis la vraie carte d’ombres est refaite', async () => {
    const { cast, ended, page, rehearse, shadowMap } = open(0, true);
    shadowMap.needsUpdate = false;
    const piece = new Group().add(mesh('vase', 'faience'), mesh('banc', 'chene'));
    for (const one of piece.children) one.castShadow = true;
    const done = rehearse(piece);
    for (let turn = 0; turn < 2; turn += 1) {
      await settle();
      ended.shift()?.();
    }
    await done;
    page.remove();

    expect(cast).toEqual([true, false]);
    expect(shadowMap.needsUpdate).toBe(true);
  });

  it('SITE-VISITE-15 · une matière déjà répétée ne l’est pas deux fois', async () => {
    const { ended, page, played, rehearse } = open(0, true);
    const first = rehearse(mesh('vase', 'faience'));
    await settle();
    ended.shift()?.();
    await first;
    await rehearse(mesh('jarre', 'faience'));
    page.remove();

    expect(played).toHaveLength(1);
  });
});
