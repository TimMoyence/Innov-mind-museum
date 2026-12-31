import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Box3, InstancedMesh, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COLLECTIONS } from '@/components/visite/collections';
import { buildFacade, facadeMaterials } from '@/components/visite/facade';
import { createShade } from '@/components/visite/matieres';
import { createModels } from '@/components/visite/modeles';
import { buildRoom } from '@/components/visite/salle';
import { MUSEUMS, type MuseumId } from '@/content/artworks';

import { stubStream, useBlankPen } from './visite.fixtures';

const PUBLIC = join(process.cwd(), 'public');
const MUSEUM_IDS = Object.keys(MUSEUMS) as MuseumId[];

const furnish = (museum: MuseumId) => {
  const stream = stubStream();
  const photo = vi.spyOn(stream, 'photo');
  const materials = facadeMaterials(museum, stream);
  const shade = createShade();
  return { materials, shade, stream, photo, models: createModels(materials, shade, stream) };
};

const roomOf = async (museum: MuseumId) => {
  const { materials, shade, stream, photo, models } = furnish(museum);
  photo.mockClear();
  const { room } = await buildRoom(museum, 0, false, [3, 2], [], materials, models, shade, stream);
  return { room, models, photos: photo.mock.calls.map(([path]) => path) };
};

const statuesOf = (facade: Object3D) => {
  const found: InstancedMesh[] = [];
  facade.traverse((node) => {
    if (node instanceof InstancedMesh) found.push(node as InstancedMesh);
  });
  return found;
};

describe('SITE-VISITE-12 · chaque musée a son décor', () => {
  beforeEach(() => {
    useBlankPen();
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(function (
      this: GLTFLoader,
      url,
    ) {
      return this.parseAsync(new Uint8Array(readFileSync(join(PUBLIC, url))).buffer, '');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(MUSEUM_IDS)('%s : des statues numérisées habitent la façade', async (museum) => {
    const { materials, models } = furnish(museum);
    const facade = await buildFacade(museum, materials, models);
    await models.load();
    const statues = statuesOf(facade);

    expect(statues.length).toBeGreaterThan(0);
    for (const statue of statues) {
      const { max } = new Box3().setFromObject(statue);
      expect(statue.geometry.getAttribute('position').count).toBeGreaterThan(1_500);
      expect(max.y).toBeGreaterThan(2);
    }
  });

  it.each(MUSEUM_IDS)('%s : la place continue de part et d’autre du musée', async (museum) => {
    const { materials, models } = furnish(museum);
    const facade = await buildFacade(museum, materials, models);
    const town = facade.getObjectByName('ville');
    const { min, max } = new Box3().setFromObject(town ?? new Mesh());

    expect(min.x).toBeLessThan(-30);
    expect(max.x).toBeGreaterThan(30);
    expect(min.z).toBeLessThan(-30);
    expect(max.y).toBeGreaterThan(12);
  });

  it('deux musées n’ont jamais le même sol', () => {
    const floors = MUSEUM_IDS.map((museum) => COLLECTIONS[museum].floor.name);

    expect(new Set(floors).size).toBe(MUSEUM_IDS.length);
  });

  it.each(MUSEUM_IDS)('%s : ses matières et ses objets existent et se chargent', async (museum) => {
    const { room, models, photos } = await roomOf(museum);
    await models.load();
    const solids: Mesh[] = [];
    room.traverse((node) => {
      if (node instanceof Mesh && (node as Mesh).material instanceof MeshStandardMaterial)
        solids.push(node as Mesh);
    });

    expect(photos).toContain(`matieres/${COLLECTIONS[museum].floor.name}/couleur`);
    for (const path of photos)
      expect(existsSync(join(PUBLIC, `images/3d/${path}.webp`)), path).toBe(true);
    expect(solids.length).toBeGreaterThan(12);
  });

  it.each(MUSEUM_IDS)('%s : l’objet en vitrine tient sous le verre', async (museum) => {
    const { models } = furnish(museum);
    const { name, size, turn } = COLLECTIONS[museum].treasure;
    const object = models.place(name, [0, 0, 0], turn, size);
    await models.load();
    const { x, y, z } = new Box3().setFromObject(object, true).getSize(new Vector3());

    expect(Math.max(x, z)).toBeLessThan(0.77);
    expect(y).toBeLessThan(0.84);
  });
});
