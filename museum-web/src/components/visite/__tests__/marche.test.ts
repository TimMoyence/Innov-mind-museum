import { describe, expect, it } from 'vitest';

import { EYE, type Pose, walk } from '@/components/visite/marche';
import { ROOM } from '@/components/visite/plafonds';
import { DOOR, sideOf } from '@/components/visite/salle';

const poses: Pose[] = [
  { x: -2, y: EYE, z: 34, turn: 0, shift: [260, -50], reach: 24 },
  ...[0, 1, 2, 3, 4, 5].map((index): Pose => {
    const side = sideOf(index);
    return {
      x: side * -0.5,
      y: 2.15,
      z: -(index + 0.5) * ROOM.length,
      turn: (side * Math.PI) / 2,
      shift: [-180, 10],
      reach: ROOM.length / 2,
    };
  }),
];

const path = Array.from({ length: 6_001 }, (_, step) => walk(poses, step / 1_000)).flatMap(
  (step) => step ?? [],
);

describe('SITE-VISITE-9 · la visite marche droit et s’arrête devant chaque tableau', () => {
  it('SITE-VISITE-9 · chaque arrêt est exactement face au tableau', () => {
    poses.forEach((pose, index) => {
      const { x, y, z, turn, shift } = walk(poses, index) ?? pose;

      expect([x, y, z, turn, ...shift].map((value) => Number(value.toFixed(6)))).toEqual(
        [pose.x, pose.y, pose.z, pose.turn, ...pose.shift].map((value) => Number(value.toFixed(6))),
      );
    });
  });

  it('SITE-VISITE-9 · on avance toujours, sans jamais reculer', () => {
    const backwards = path.filter(({ z }, index) => index > 0 && z > (path[index - 1]?.z ?? z));

    expect(path).toHaveLength(6_001);
    expect(backwards).toEqual([]);
  });

  it('SITE-VISITE-9 · les portes se passent en leur milieu, le regard devant soi', () => {
    for (let door = 0; door < 6; door += 1) {
      const passing = path.filter(({ z }) => Math.abs(z + door * ROOM.length) < 0.3);

      expect(passing.length).toBeGreaterThan(0);
      for (const { x, turn } of passing) {
        expect(Math.abs(x)).toBeLessThan(DOOR.width / 4);
        expect(Math.abs(turn)).toBeLessThan(0.2);
      }
    }
  });

  it('SITE-VISITE-9 · ni la position ni le regard ne sautent', () => {
    path.slice(1).forEach(({ x, turn, shift }, index) => {
      const before = path[index];
      if (!before) return;

      expect(Math.abs(x - before.x)).toBeLessThan(0.012);
      expect(Math.abs(turn - before.turn)).toBeLessThan(0.02);
      expect(Math.abs(shift[0] - before.shift[0])).toBeLessThan(2);
    });
  });

  it('SITE-VISITE-9 · le regard se lève vers la voûte au passage des portes, jamais devant une œuvre', () => {
    for (let index = 1; index < 6; index += 1) {
      expect(walk(poses, index)?.lift).toBeCloseTo(0);
      expect(walk(poses, index + 0.5)?.lift).toBeGreaterThan(0.1);
      expect(walk(poses, index + 0.5)?.lift).toBeLessThan(0.25);
    }
  });
});
