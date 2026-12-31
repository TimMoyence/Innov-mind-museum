import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COLLECTIONS } from '@/components/visite/collections';
import { facadeMaterials } from '@/components/visite/facade';
import { createModels, PEOPLE } from '@/components/visite/modeles';

import { stubStream, useBlankPen } from './visite.fixtures';

const PUBLIC = join(process.cwd(), 'public');

const read = (path: string) => new Uint8Array(readFileSync(path)).buffer;

const weigh = (folder: string): number =>
  readdirSync(folder, { withFileTypes: true }).reduce((sum, entry) => {
    const path = join(folder, entry.name);
    return sum + (entry.isDirectory() ? weigh(path) : statSync(path).size);
  }, 0);

const furnish = () => {
  const stream = stubStream();
  return createModels(facadeMaterials('louvre', stream), () => new Mesh(), stream);
};

const EYE = new Vector3(0, 1.7, 3);

describe('SITE-VISITE-8 · de vrais modèles 3D habitent la visite', () => {
  beforeEach(() => {
    useBlankPen();
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(function (
      this: GLTFLoader,
      url,
    ) {
      return this.parseAsync(read(join(PUBLIC, url)), '');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(PEOPLE)('SITE-VISITE-8 · %s a taille humaine et les pieds au sol', async (name) => {
    const models = furnish();
    const person = models.place(name, [0, 0, 0], 0);
    await models.load();
    models.animate(0.5, EYE);
    person.updateMatrixWorld(true);
    const { min, max } = new Box3().setFromObject(person, true);

    expect(max.y).toBeGreaterThan(1.6);
    expect(max.y).toBeLessThan(1.95);
    expect(Math.abs(min.y)).toBeLessThan(0.06);
  });

  it('SITE-VISITE-8 · un visiteur proche respire, un visiteur lointain attend', async () => {
    const models = furnish();
    const [near, far] = [
      models.place('claire', [0, 0, 0], 0),
      models.place('claire', [0, 0, -60], 0),
    ];
    await models.load();
    const turnOf = (person: typeof near) =>
      person.getObjectByName('Bip01_Spine2')?.quaternion.toArray() ?? [];
    const before = [turnOf(near), turnOf(far)];
    models.animate(1.5, EYE);

    expect(turnOf(near)).not.toEqual(before[0]);
    expect(turnOf(far)).toEqual(before[1]);
  });

  it('SITE-VISITE-8 · le téléphone est tenu dans la main', async () => {
    const models = furnish();
    const person = models.place('adele', [0, 0, 0], 0);
    await models.load();
    person.updateMatrixWorld(true);
    const [hand, phone] = ['Bip01_R_Hand', 'telephone'].map((part) =>
      person.getObjectByName(part)?.getWorldPosition(new Vector3()),
    );

    expect(phone?.distanceTo(hand ?? new Vector3())).toBeLessThan(0.2);
  });

  it.each([
    [4.6, 3.5],
    [1.2, 2],
  ])(
    'SITE-VISITE-8 · un cadre sculpté entoure un tableau de %d sur %d m',
    async (width, height) => {
      const models = furnish();
      const frame = models.frame([width, height], [0, 0, 0]);
      await models.load();
      const { min, max } = new Box3().setFromObject(frame);
      const inside = new Box3(
        new Vector3(-width / 2 + 0.08, -height / 2 + 0.08, -1),
        new Vector3(width / 2 - 0.08, height / 2 - 0.08, 1),
      );
      const points: Vector3[] = [];
      frame.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const { position } = (node as Mesh).geometry.attributes;
        if (position)
          for (let index = 0; index < position.count; index += 1)
            points.push(new Vector3().fromBufferAttribute(position, index));
      });

      expect(points.length).toBeGreaterThan(1_000);
      expect(points.filter((point) => inside.containsPoint(point))).toEqual([]);
      for (const [size, wanted] of [
        [max.x - min.x, width],
        [max.y - min.y, height],
      ] as const) {
        expect(size).toBeGreaterThan(wanted + 0.4);
        expect(size).toBeLessThan(wanted + 0.9);
      }
    },
  );

  it('SITE-VISITE-8 · l’ombre d’un marcheur suit son corps et reste à ses pieds', async () => {
    const models = furnish();
    const room = new Group();
    const walker = models.wander('samuel', [-4, 3], [2.6, 0, -4]);
    room.add(walker);
    await models.load();
    const shadow = room.getObjectByName('ombre-portee');
    for (let step = 0; step < 300; step += 1) {
      models.animate(1 / 30, EYE);
      expect(shadow?.position.distanceTo(walker.position)).toBeLessThan(1);
    }

    expect(walker.position.x).toBeLessThan(1);
    expect(shadow?.position.y).toBeLessThan(0.02);
  });

  it('SITE-VISITE-8 · les matières les plus fines existent et restent sous 3,5 Mo', () => {
    const fine = join(PUBLIC, 'images/fins/matieres');
    const floors = Object.values(COLLECTIONS).map(({ floor }) => floor.name);

    for (const name of [...floors, 'marbre'])
      expect(statSync(join(fine, name, 'couleur.webp')).size).toBeGreaterThan(0);
    expect(weigh(fine)).toBeLessThan(3.5e6);
  });

  it('SITE-VISITE-8 · un modèle introuvable laisse la visite continuer', async () => {
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('absent'));
    const models = furnish();
    models.place('henri', [0, 0, 0], 0);

    await expect(models.load()).resolves.toBeUndefined();
  });

  it('SITE-VISITE-8 · la 3D reste sous 8,5 Mo et garde la licence des visiteurs', () => {
    expect(weigh(join(PUBLIC, 'images/3d'))).toBeLessThan(8.5e6);
    expect(readFileSync(join(PUBLIC, 'images/3d/LICENCE-visiteurs.md'), 'utf8')).toContain(
      'Copyright (c) 2020 Microsoft',
    );
  });
});
