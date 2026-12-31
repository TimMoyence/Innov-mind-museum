import {
  Color,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Texture,
  WebGLCoordinateSystem,
  type WebGLRenderer,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { captureRoom } from '@/components/visite/lumieres';
import { createMaterials } from '@/components/visite/matieres';
import { createModels } from '@/components/visite/modeles';
import { buildGloss } from '@/components/visite/sol';

import { stubStream } from './visite.fixtures';

const room = new Texture();

describe('SITE-VISITE-16 · le reflet du sol est tracé avant l’image, jamais pendant', () => {
  const open = () => {
    const gloss = buildGloss(1, createMaterials({ wall: 0xffffff, trim: 0xffffff }, stubStream()));
    gloss.updateMatrixWorld();
    const camera = new PerspectiveCamera();
    camera.position.set(0, 2, 5);
    const traced: unknown[] = [];
    let target: unknown = null;
    const renderer = {
      xr: { enabled: false },
      shadowMap: { autoUpdate: false },
      state: { buffers: { depth: { setMask: vi.fn() } }, viewport: vi.fn() },
      autoClear: true,
      getRenderTarget: () => target,
      setRenderTarget: (next: unknown) => {
        target = next;
      },
      render: (_world: Scene, eye: PerspectiveCamera) => {
        traced.push(target, eye.position.y);
      },
    } as unknown as WebGLRenderer;
    return { camera, gloss, renderer, traced };
  };

  it('SITE-VISITE-16 · dessiner le sol ne relance aucun rendu', () => {
    const { camera, gloss, renderer, traced } = open();
    gloss.onBeforeRender(
      renderer,
      new Scene(),
      camera,
      gloss.geometry,
      [gloss.material].flat()[0] as Material,
      new Group(),
    );

    expect(traced).toEqual([]);
  });

  it('SITE-VISITE-16 · le tracé suit la caméra de l’image à venir', () => {
    const { camera, gloss, renderer, traced } = open();
    gloss.trace(renderer, new Scene(), camera);

    expect(traced[0]).toBe(gloss.getRenderTarget());
    expect(traced[1]).toBeLessThan(-1.9);
  });
});

describe('SITE-VISITE-13 · les reflets montrent la salle', () => {
  const frames: (() => void)[] = [];
  const faces: { frame: number; hidden: boolean; shown: boolean; shadows: boolean }[] = [];
  const [floor, furniture] = [new Object3D(), new Object3D()];
  let frame = 0;
  const shadowMap = { needsUpdate: true };
  const renderer = {
    coordinateSystem: WebGLCoordinateSystem,
    shadowMap,
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render: () => {
      faces.push({
        frame,
        hidden: !floor.visible,
        shown: furniture.visible,
        shadows: shadowMap.needsUpdate,
      });
    },
  } as unknown as WebGLRenderer;

  beforeEach(() => {
    faces.length = 0;
    frame = 0;
    furniture.visible = false;
    vi.stubGlobal('requestAnimationFrame', (next: () => void) => {
      frame += 1;
      frames.push(next);
      queueMicrotask(next);
      return frame;
    });
    vi.spyOn(PMREMGenerator.prototype, 'fromCubemap').mockReturnValue({ texture: room } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('SITE-VISITE-13 · une salle est captée face par face, meublée et sans le reflet du sol', async () => {
    const captured = await captureRoom(renderer, new Scene(), [0, 2, -7], 64, {
      shown: [furniture],
      hidden: [floor],
    });

    expect(captured).toBe(room);
    expect(faces).toHaveLength(6);
    expect(new Set(faces.map((face) => face.frame)).size).toBe(6);
    expect(faces.every(({ hidden, shown, shadows }) => hidden && shown && !shadows)).toBe(true);
  });

  it('SITE-VISITE-13 · la verrière éclaire les reflets plus fort que l’image, puis reprend sa teinte', async () => {
    const sky = new Color(0.5, 0.5, 0.5);
    const seen: number[] = [];
    vi.spyOn(renderer, 'render').mockImplementation(() => {
      seen.push(sky.r);
    });
    await captureRoom(renderer, new Scene(), [0, 2, -7], 64, { shown: [], hidden: [], sky });

    expect(Math.min(...seen)).toBeGreaterThan(2);
    expect(sky.r).toBeCloseTo(0.5);
  });

  it('SITE-VISITE-13 · un visiteur en marche suspend la capture', async () => {
    const arrivals: (() => void)[] = [];
    const walking = new Promise((resolve) => {
      arrivals.push(() => {
        resolve(undefined);
      });
    });
    let halts = 0;
    const captured = captureRoom(renderer, new Scene(), [0, 2, -7], 64, {
      shown: [furniture],
      hidden: [floor],
      halt: () => {
        halts += 1;
        return halts > 2 ? walking : Promise.resolve();
      },
    });
    await new Promise((resolve) => setTimeout(resolve));

    expect(faces).toHaveLength(2);
    for (const arrive of arrivals) arrive();
    await captured;
    expect(faces).toHaveLength(6);
  });

  it('SITE-VISITE-13 · la visite retrouve son état après chaque face', async () => {
    await captureRoom(renderer, new Scene(), [0, 2, -7], 64, {
      shown: [furniture],
      hidden: [floor],
    });

    expect([floor.visible, furniture.visible, shadowMap.needsUpdate]).toEqual([true, false, true]);
  });

  it('SITE-VISITE-13 · chaque salle garde ses reflets, même pour une matière partagée', async () => {
    const stream = stubStream();
    const materials = createMaterials({ wall: 0xffffff, trim: 0xffffff }, stream);
    const models = createModels(materials, () => new Mesh(), stream);
    const [red, green] = [new Texture(), new Texture()];
    const mirrored = async (reflections: Texture) => {
      const [first, second] = [
        new Mesh(undefined, materials.marble),
        new Mesh(undefined, materials.marble),
      ];
      await models.mirror(new Group().add(first, second), reflections, () => Promise.resolve());
      return [first.material, second.material];
    };
    const rooms = [await mirrored(red), await mirrored(green)];

    expect(rooms.flat().map((material) => material.envMap)).toEqual([red, red, green, green]);
    expect(rooms[0]?.[0]).toBe(rooms[0]?.[1]);
    expect(materials.marble.envMap).toBeNull();
    expect(rooms.flat().every((material) => material instanceof MeshStandardMaterial)).toBe(true);
  });

  it('SITE-VISITE-13 · les matières d’une salle sont prêtes avant d’être montrées', async () => {
    const stream = stubStream();
    const materials = createMaterials({ wall: 0xffffff, trim: 0xffffff }, stream);
    const models = createModels(materials, () => new Mesh(), stream);
    const vase = new Mesh(undefined, materials.marble);
    const seen: unknown[] = [];

    await models.mirror(new Group().add(vase), room, (group) => {
      seen.push(vase.material);
      group.traverse((node) => {
        if (node instanceof Mesh) seen.push((node.material as MeshStandardMaterial).envMap);
      });
      return Promise.resolve();
    });

    expect(seen).toEqual([materials.marble, room]);
    expect(vase.material.envMap).toBe(room);
  });

  it('SITE-VISITE-13 · les fenêtres donnent sur des pièces, éclairées ou éteintes', () => {
    const { lit, pane } = createMaterials({ wall: 0xffffff, trim: 0xffffff }, stubStream());

    expect(lit.uniforms.light?.value).toBeGreaterThan(1);
    expect(pane.uniforms.light?.value).toBeLessThan(0.2);
  });
});
