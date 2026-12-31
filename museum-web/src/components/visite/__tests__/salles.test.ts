import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { Box3, type Intersection, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { facadeMaterials } from '@/components/visite/facade';
import { createShade } from '@/components/visite/matieres';
import { createModels } from '@/components/visite/modeles';
import { CEILINGS, ROOM } from '@/components/visite/plafonds';
import { buildRoom, sideOf } from '@/components/visite/salle';
import { MUSEUMS, type MuseumId } from '@/content/artworks';

import { stubStream, useBlankPen } from './visite.fixtures';

const MUSEUM_IDS = Object.keys(MUSEUMS) as MuseumId[];
const ACROSS = [0, 0.6, 1.5, 2.4, 3.3, 4.2, 5.1, 5.7];

const furnish = (museum: MuseumId) => {
  const stream = stubStream();
  const materials = facadeMaterials(museum, stream);
  const shade = createShade();
  return { materials, shade, stream, models: createModels(materials, shade, stream) };
};

const roomOf = async (museum: MuseumId) => {
  const { materials, shade, stream, models } = furnish(museum);
  const { room } = await buildRoom(museum, 1, false, [3, 2], [], materials, models, shade, stream);
  room.updateMatrixWorld(true);
  const walls: Object3D[] = [];
  room.traverse((node) => {
    if (node instanceof Mesh) walls.push(node);
  });
  return (from: Vector3, toward: Vector3, reach: number): Intersection[] =>
    new Raycaster(from, toward, 0, reach).intersectObjects(walls, false);
};

const [UP, AHEAD, BACK] = [new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(0, 0, 1)];
const FAR = -2 * ROOM.length;

describe('SITE-VISITE-14 · chaque musée a son architecture', () => {
  beforeEach(() => {
    useBlankPen();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('SITE-VISITE-14 · deux musées n’ont jamais la même voûte', () => {
    const outlines = MUSEUM_IDS.map((museum) =>
      ACROSS.map((away) => CEILINGS[museum].height(away).toFixed(1)).join(' '),
    );

    expect(new Set(outlines).size).toBe(MUSEUM_IDS.length);
  });

  it.each(MUSEUM_IDS)('SITE-VISITE-14 · %s : le plafond part des murs et reste sous 8 m', (id) => {
    const { height } = CEILINGS[id];

    expect(height(ROOM.width / 2)).toBeCloseTo(ROOM.height);
    for (const away of ACROSS) {
      expect(height(away)).toBeGreaterThan(ROOM.height);
      expect(height(away)).toBeLessThan(8);
    }
  });

  it.each(MUSEUM_IDS)('SITE-VISITE-14 · %s : aucun trou au-dessus du visiteur', async (museum) => {
    const look = await roomOf(museum);

    for (const x of ACROSS.flatMap((away) => [away + 0.03, -away - 0.03]))
      for (const along of [0.63, 2.71, 4.13, 7.37, 11.23, 13.13])
        expect(
          look(new Vector3(x, 4.4, FAR + along), UP, 5).length,
          `${String(x)} ${String(along)}`,
        ).toBeGreaterThan(0);
  });

  it.each(MUSEUM_IDS)(
    'SITE-VISITE-14 · %s : rien ne traverse le mur de la salle précédente',
    async (museum) => {
      const { materials, shade, stream, models } = furnish(museum);
      const { room } = await buildRoom(
        museum,
        1,
        false,
        [3, 2],
        [],
        materials,
        models,
        shade,
        stream,
      );
      const near = new Box3().setFromObject(room).max.z;

      expect(near).toBeLessThan(FAR + ROOM.length + 0.02);
    },
  );

  it.each(MUSEUM_IDS)(
    'SITE-VISITE-14 · %s : la porte se passe, le mur derrière soi est plein',
    async (museum) => {
      const look = await roomOf(museum);

      for (const x of [-0.9, 0, 0.9])
        for (const y of [0.4, 1.75, 2.6]) {
          expect(look(new Vector3(x, y, FAR + 2), AHEAD, 2.4)).toEqual([]);
          expect(look(new Vector3(x, y, FAR + ROOM.length - 2), BACK, 1.95)).toEqual([]);
        }
      expect(look(new Vector3(3.4, 2.5, FAR + ROOM.length - 2), BACK, 2.2).length).toBeGreaterThan(
        0,
      );
    },
  );
});

describe('SITE-VISITE-14 · rien ne traverse les tableaux', () => {
  beforeEach(() => {
    useBlankPen();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(MUSEUM_IDS)('SITE-VISITE-14 · %s : le mur reste derrière la toile', async (museum) => {
    const hit = await roomOf(museum);
    const outward = new Vector3(-sideOf(1), 0, 0);
    const gaps = Array.from({ length: 230 }, (_, step) => {
      const from = new Vector3(0, 0.9 + step / 100, FAR + ROOM.length / 2);
      return ROOM.width / 2 - (hit(from, outward, ROOM.width)[0]?.distance ?? 0);
    });

    expect(Math.max(...gaps)).toBeLessThan(0.04);
  });
});

describe('SITE-VISITE-14 · la lumière de chaque salle est calculée sur sa géométrie', () => {
  beforeEach(() => {
    useBlankPen();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(MUSEUM_IDS)(
    'SITE-VISITE-14 · %s : un grand écran reçoit une lumière deux fois plus fine',
    async (museum) => {
      const { materials, shade, stream, models } = furnish(museum);
      const photo = vi.spyOn(stream, 'photo');
      await buildRoom(museum, 1, false, [3, 2], [], materials, models, shade, stream);
      const [light, fine] = ['3d', 'fins'].map(
        (tier) =>
          statSync(join(process.cwd(), 'public/images', tier, 'lumieres', `${museum}.webp`)).size,
      );

      expect(photo).toHaveBeenCalledWith(
        `lumieres/${museum}`,
        expect.objectContaining({ fine: true }),
      );
      expect(fine).toBeGreaterThan(light ?? Infinity);
      expect(fine).toBeLessThan(120_000);
    },
  );
});

describe('SITE-VISITE-14 · un visiteur se promène', () => {
  const [HERE, AWAY] = [new Vector3(0, 1.7, -2), new Vector3(0, 1.7, 14)];

  beforeEach(() => {
    useBlankPen();
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(function (
      this: GLTFLoader,
      url,
    ) {
      return this.parseAsync(
        new Uint8Array(readFileSync(join(process.cwd(), 'public', url))).buffer,
        '',
      );
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const stroll = async (eye: Vector3) => {
    const { models } = furnish('louvre');
    const walker = models.wander('samuel', [-4, 3], [2.6, 0, -4]);
    await models.load();
    const [steps, legs]: [number[], string[]] = [[], []];
    for (let step = 0; step < 900; step += 1) {
      models.animate(1 / 30, eye);
      steps.push(walker.position.x);
      legs.push(walker.getObjectByName('Bip01_L_Thigh')?.quaternion.toArray().join() ?? '');
      expect(Math.abs(walker.position.z + 4)).toBeLessThan(1.4);
    }
    return { steps, legs };
  };

  it('SITE-VISITE-14 · il traverse la salle et revient, en marchant', async () => {
    const { steps, legs } = await stroll(AWAY);

    expect(Math.min(...steps)).toBeLessThan(-3);
    expect(Math.min(...steps)).toBeGreaterThan(-5);
    expect(Math.max(...steps)).toBeGreaterThan(2.4);
    expect(Math.max(...steps)).toBeLessThan(4);
    expect(new Set(legs).size).toBeGreaterThan(20);
    steps.slice(1).forEach((x, index) => {
      expect(Math.abs(x - (steps[index] ?? x))).toBeLessThan(0.05);
    });
  });

  it('SITE-VISITE-14 · il laisse le passage à la visite quand elle approche', async () => {
    const { steps } = await stroll(HERE);

    expect(Math.min(...steps)).toBeGreaterThan(0.8);
  });
});
