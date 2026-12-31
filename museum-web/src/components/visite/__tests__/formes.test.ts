import { Box3, BoxGeometry, type BufferGeometry, PlaneGeometry, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { span } from '@/components/visite/architecture';
import { COLLECTIONS } from '@/components/visite/collections';
import { fitFrame, metricUv, relief } from '@/components/visite/formes';
import { createInterior, createLabel } from '@/components/visite/matieres';

import { stubStream, useBlankPen } from './visite.fixtures';

const pairsOf = (geometry: BufferGeometry, key: string) => {
  const values = geometry.getAttribute(key);
  return Array.from({ length: values.count }, (_, index) => [
    values.getX(index),
    values.getY(index),
  ]);
};

const sizeOf = (geometry: BufferGeometry) =>
  new Box3()
    .setFromBufferAttribute(geometry.getAttribute('position') as never)
    .getSize(new Vector3());

describe('les formes du décor', () => {
  it('une aile s’étend du centre vers son côté, toujours de gauche à droite', () => {
    expect(span(1, 9, 25)).toEqual([9, 25]);
    expect(span(-1, 9, 25)).toEqual([-25, -9]);
  });

  it('la matière d’un mur garde son échelle en mètres, de face comme de côté', () => {
    const wall = new PlaneGeometry(6, 3);
    const aside = new PlaneGeometry(6, 3).rotateY(Math.PI / 2);
    metricUv(wall);
    metricUv(aside);
    const across = pairsOf(wall, 'uv').map(([u]) => u ?? 0);
    const along = pairsOf(aside, 'uv').map(([u]) => u ?? 0);

    expect(Math.max(...across) - Math.min(...across)).toBeCloseTo(6);
    expect(Math.max(...along) - Math.min(...along)).toBeCloseTo(6);
  });

  it('une façade s’éclaire de face et s’assombrit vers le ciel', () => {
    const [front, sky] = [new PlaneGeometry(1, 1), new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)];
    relief(front);
    relief(sky);

    expect(front.getAttribute('color').getX(0)).toBeCloseTo(0.82);
    expect(sky.getAttribute('color').getX(0)).toBeCloseTo(0.1);
  });

  it('le cadre suit la taille du tableau sans épaissir sa moulure', () => {
    const [small, large] = [
      sizeOf(fitFrame(new BoxGeometry(4, 4, 0.1), [2, 2])),
      sizeOf(fitFrame(new BoxGeometry(4, 4, 0.1), [4.5, 3])),
    ];

    expect(large.x - small.x).toBeCloseTo(2.5);
    expect(large.y - small.y).toBeCloseTo(1);
    expect(large.z).toBeCloseTo(small.z);
  });
});

describe('les matières d’une salle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('le cartel écrit chaque ligne et coupe celles qui dépassent', () => {
    const written: string[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () =>
        ({
          canvas: document.createElement('canvas'),
          fillRect: () => undefined,
          fillText: (text: string) => written.push(text),
          measureText: (text: string) => ({ width: text.length * 20 }),
        }) as unknown as RenderingContext,
    );
    createLabel(['La Ronde de nuit', 'Rembrandt van Rijn, peintre hollandais']);

    expect(written).toEqual(['La Ronde de nuit', 'Rembrandt van Rijn,', 'peintre hollandais']);
  });

  it('seule une salle à plafond de bois reçoit des caissons', () => {
    useBlankPen();
    const stream = stubStream();

    expect(createInterior(COLLECTIONS.uffizi, stream).panels).toBeDefined();
    expect(createInterior(COLLECTIONS.louvre, stream).panels).toBeUndefined();
  });
});
