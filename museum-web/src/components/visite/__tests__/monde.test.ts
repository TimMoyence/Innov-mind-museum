import {
  Box3,
  type Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Raycaster,
  Vector3,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFacade, buildSky, facadeMaterials } from '@/components/visite/facade';
import { moulding, rod, surround, turned, Workshop } from '@/components/visite/formes';
import { ROOM } from '@/components/visite/plafonds';
import { createLights } from '@/components/visite/lumieres';
import { createShade, seeded } from '@/components/visite/matieres';
import { createModels } from '@/components/visite/modeles';
import { buildRoom, DOOR } from '@/components/visite/salle';
import { buildFloor, buildThread } from '@/components/visite/sol';
import { MUSEUMS, type MuseumId } from '@/content/artworks';

import { stubStream, useBlankPen } from './visite.fixtures';

const MUSEUM_IDS = Object.keys(MUSEUMS) as MuseumId[];

const solids = (group: Group): Object3D[] => {
  const found: Object3D[] = [];
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object as Mesh;
    if (material instanceof MeshStandardMaterial && !material.transparent) found.push(object);
  });
  return found;
};

const obstacles = (group: Group, from: Vector3, reach: number) =>
  new Raycaster(from, new Vector3(0, 0, -1), 0, reach).intersectObjects(solids(group), false);

const furnish = (museum: MuseumId) => {
  const stream = stubStream();
  const materials = facadeMaterials(museum, stream);
  const shade = createShade();
  return { materials, shade, stream, models: createModels(materials, shade, stream) };
};

describe('SITE-VISITE-1 · le décor laisse passer la visite', () => {
  beforeAll(() => {
    useBlankPen();
  });

  it.each(MUSEUM_IDS)(
    '%s : rien ne barre le chemin de la rue à la première salle',
    async (museum) => {
      const { materials, models } = furnish(museum);
      const facade = await buildFacade(museum, materials, models);

      for (const height of [0.4, 1.75])
        expect(obstacles(facade, new Vector3(0, height, 30), 30)).toEqual([]);
      expect(obstacles(facade, new Vector3(16, 1, 12), 12).length).toBeGreaterThan(0);
    },
  );

  it.each([0, 1])('salle %i : la porte est ouverte, le mur est plein à côté', async (index) => {
    const { materials, models, shade, stream } = furnish('prado');
    const { room, pictures } = await buildRoom(
      'prado',
      index,
      false,
      [3, 2],
      [{ id: 'las-meninas', ratio: 0.87 }],
      materials,
      models,
      shade,
      stream,
    );
    const far = -(index + 1) * ROOM.length;

    expect(obstacles(room, new Vector3(0, 1.75, far + 1.4), 1.9)).toEqual([]);
    expect(obstacles(room, new Vector3(DOOR.width, 3.4, far + 1.4), 1.9).length).toBeGreaterThan(0);
    expect(pictures.map(({ id }) => id)).toEqual(['las-meninas']);
  });

  it('le fil lumineux avance avec la visite', () => {
    const { ribbons, follow } = buildThread(6);
    const walked = ribbons[1];
    follow(-7);
    const early = walked?.scale.z ?? 0;
    follow(-49);

    expect(walked?.scale.z).toBeGreaterThan(early);
  });

  it('les lumières ne bougent que lorsqu’une salle change', () => {
    const lights = createLights(256);

    expect(lights.follow(0, 7)).toBe(true);
    expect(lights.follow(0.9, 7)).toBe(false);
    expect(lights.follow(1.1, 7)).toBe(true);
  });

  it('le sol couvre la rue et toutes les salles, sous un ciel plus grand', async () => {
    const { materials, models, shade, stream } = furnish('louvre');
    const street = new Box3().setFromObject(await buildFloor(materials));
    const { room } = await buildRoom(
      'louvre',
      1,
      true,
      [3, 2],
      [],
      materials,
      models,
      shade,
      stream,
    );
    const down = new Raycaster(new Vector3(1, 0.3, -20), new Vector3(0, -1, 0), 0, 0.4);
    const sky = new Box3().setFromObject(buildSky());

    expect(street.min.z).toBeCloseTo(0);
    expect(street.max.z).toBeGreaterThan(40);
    expect(down.intersectObjects(solids(room), false).length).toBeGreaterThan(0);
    expect(sky.max.y).toBeGreaterThan(100);
  });
});

describe('SITE-VISITE-1 · les formes', () => {
  const sizeOf = (geometry: { computeBoundingBox: () => void; boundingBox: Box3 | null }) => {
    geometry.computeBoundingBox();
    return (geometry.boundingBox ?? new Box3()).getSize(new Vector3());
  };

  it('un encadrement entoure l’ouverture et regarde vers la salle', () => {
    const frame = surround(2, 1, [
      [0, 0.1],
      [0.3, 0.1],
    ]);
    const { x, y } = sizeOf(frame);

    expect([x, y]).toEqual([expect.closeTo(2.6), expect.closeTo(1.6)]);
    expect(frame.getAttribute('normal').getZ(0)).toBeCloseTo(1);
  });

  it('une moulure suit la longueur du mur, une tige relie ses deux points', () => {
    const profile = [
      [0, 0],
      [0.2, 0],
      [0, 0.1],
    ] as const;

    expect(sizeOf(moulding(profile, 5)).x).toBeCloseTo(5);
    expect(sizeOf(moulding(profile, 5, 'left')).z).toBeCloseTo(5);
    expect(sizeOf(rod(new Vector3(0, 0, 0), new Vector3(0, 3, 0), 0.1)).y).toBeCloseTo(3);
    expect(
      sizeOf(
        turned([
          [0.5, 0],
          [0.5, 2],
        ]),
      ).y,
    ).toBeCloseTo(2);
  });

  it('un atelier réunit les pièces d’une même matière', async () => {
    const [wood, stone] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    const built = await new Workshop()
      .box(wood, [1, 1, 1], [0, 0, 0])
      .box(wood, [1, 1, 1], [3, 0, 0])
      .box(stone, [1, 1, 1], [6, 0, 0])
      .build();

    expect(built.children).toHaveLength(2);
  });

  it('un grand décor s’assemble par tranches, sans bloquer la page', async () => {
    const work = new Workshop();
    const stone = new MeshStandardMaterial();
    for (let x = 0; x < 6_000; x += 1) work.box(stone, [1, 1, 1], [x, 0, 0]);
    let turns = 0;
    const page = setInterval(() => {
      turns += 1;
    });
    const built = await work.build();
    clearInterval(page);

    expect(turns).toBeGreaterThan(1);
    expect(new Box3().setFromObject(built).max.x).toBe(5_999.5);
  });

  it('un tirage est identique d’une visite à l’autre', () => {
    const [first, second] = [seeded(4), seeded(4)];

    expect([first(), first()]).toEqual([second(), second()]);
  });
});
