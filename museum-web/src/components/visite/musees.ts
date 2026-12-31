import { ConeGeometry, Vector3 } from 'three';

import type { MuseumId } from '@/content/artworks';

import { type Architect, mirrored, type Opening, series, span } from './architecture';
import { type Point, rod } from './formes';

interface Building {
  wall: number;
  trim: number;
  brick?: boolean;
  paving: string;
  glow: string;
  tiers: readonly number[];
  lanterns: readonly (readonly [number, number])[];
  door: number;
  draw: (architect: Architect) => void;
}

const FRONT = 0.3;

const each = (positions: readonly number[], opening: Omit<Opening, 'x'>): Opening[] =>
  positions.map((x) => ({ x, ...opening }));

const portal = (wide: number, tall: number, arch = true): Opening => ({
  x: 0,
  y: 0,
  wide,
  tall,
  arch,
  fill: 'open',
});

const PYRAMID = { half: 8, top: 6.6, base: 15, panes: 14 };
const ENTRY = { half: 1.75, tall: 2.9 };

const doorway = (from: Vector3, to: Vector3): [number, number] => {
  const [across, up] = [to.x - from.x, to.y - from.y];
  const edges = [(-ENTRY.half - from.x) / across, (ENTRY.half - from.x) / across];
  const [enter, leave] = [Math.min(...edges), Math.max(...edges)];
  return [Math.max(0, enter), Math.min(1, leave, (ENTRY.tall - from.y) / up)];
};

const onPyramid = (u: number, v: number, turn: number): Vector3 => {
  const reach = PYRAMID.half * (1 - v);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return new Vector3(
    u * reach * cos + reach * sin,
    v * PYRAMID.top,
    reach * cos - u * reach * sin + PYRAMID.base,
  );
};

const lattice = ({ work, materials: { iron } }: Architect, face: number) => {
  const { panes } = PYRAMID;
  const turn = (face * Math.PI) / 2;
  for (let pane = 0; pane <= panes; pane += 1) {
    const t = pane / panes;
    const radius = pane % panes ? 0.018 : 0.05;
    const foot = onPyramid(-1 + 2 * t, 0, turn);
    for (const tip of [onPyramid(-1, t, turn), onPyramid(1, 1 - t, turn)]) {
      if (foot.distanceTo(tip) < 0.01) continue;
      const along = (share: number) => foot.clone().lerp(tip, share);
      const [enter, leave] = face % 2 ? [1, 0] : doorway(foot, tip);
      const kept = enter < leave ? [[0, enter] as const, [leave, 1] as const] : [[0, 1] as const];
      for (const [from, to] of kept)
        if (to - from > 0.002) work.add(iron, rod(along(from), along(to), radius, 6));
    }
  }
  work.add(iron, rod(onPyramid(-1, 0, turn), onPyramid(-1, 1, turn), 0.07, 8));
};

const pyramid = (plan: Architect) => {
  const { work, materials } = plan;
  const { iron, glass, marble, lamp } = materials;
  const { half, top, base } = PYRAMID;
  for (let face = 0; face < 4; face += 1) lattice(plan, face);
  const reach = half * (1 - ENTRY.tall / top);
  for (const way of [-1, 1]) {
    const lintel = base + way * reach;
    const corner = (x: number) => new Vector3(x, ENTRY.tall, lintel);
    for (const x of [-ENTRY.half, ENTRY.half])
      work.add(iron, rod(new Vector3(x, 0, base + way * half), corner(x), 0.045, 8));
    work.add(iron, rod(corner(-ENTRY.half), corner(ENTRY.half), 0.045, 8));
  }
  const shell = new ConeGeometry(half * Math.SQRT2, top, 4, 1, true);
  shell.rotateY(Math.PI / 4);
  work.add(glass, shell, [0, top / 2, base]);
  const rim = half - 1.9;
  for (const side of [-1, 1]) {
    work.box(marble, [0.5, 0.24, half * 2 + 0.8], [side * (half + 0.2), 0.12, base]);
    work.box(lamp, [0.05, 0.05, half * 2 - 0.4], [side * (half - 0.15), 0.06, base]);
    for (const z of [base + half + 0.2, base - half - 0.2])
      work.box(marble, [rim, 0.24, 0.5], [(side * (half + 1.9)) / 2, 0.12, z]);
  }
};

const LOUVRE = { core: 6.4, hall: 1.5 };

const louvreWing = (plan: Architect, way: number) => {
  const { work, materials, wall, cornice, pilaster, statue, gable, balustrade, roof } = plan;
  const { core } = LOUVRE;
  const flank = 11.4;
  const [side, wing] = [0.9, FRONT];
  const [from, to] = span(way, core, flank);
  const middle = way * 8.9;
  wall({
    from,
    to,
    y: 0,
    tall: 5.6,
    z: side,
    deep: 0.8,
    openings: [{ x: middle, y: 0.8, wide: 2, tall: 3.9, arch: true }],
  });
  wall({
    from,
    to,
    y: 5.6,
    tall: 4.9,
    z: side,
    deep: 0.8,
    openings: [{ x: middle, y: 6.5, wide: 1.25, tall: 2.5, hood: 'gable' }],
  });
  wall({
    from,
    to,
    y: 10.5,
    tall: 1.9,
    z: side,
    deep: 3,
    openings: [{ x: middle, y: 10.9, wide: 0.85, tall: 1.2, arch: true }],
  });
  for (const x of [from + 0.55, to - 0.55]) {
    pilaster(x, 0, 5.1, side);
    pilaster(x, 5.95, 4.1, side);
  }
  for (const [y, scale] of [
    [5.05, 0.6],
    [10.05, 0.4],
    [12.15, 0.8],
  ] as const)
    cornice(from, to, y, side, scale, 1.2);
  balustrade(from, to, 12.85, side - 0.1, [from + 0.4, to - 0.4]);
  statue([way * 10.8, 13.8, side - 0.1], 2.1);

  const [start, end] = span(way, flank, 38);
  const bays = series(way * 13.4, way * 36.4, 9);
  wall({
    from: start,
    to: end,
    y: 0,
    tall: 5.6,
    z: wing,
    openings: each(bays, { y: 0.8, wide: 1.6, tall: 3.7, arch: true }),
  });
  wall({
    from: start,
    to: end,
    y: 5.6,
    tall: 5,
    z: wing,
    openings: bays.map((x, index) => ({
      x,
      y: 6.5,
      wide: 1.2,
      tall: 2.5,
      hood: index % 2 ? 'arc' : 'gable',
    })),
  });
  const piers = bays.map((x) => x + way * 1.44);
  for (const x of piers) {
    pilaster(x, 0, 5.1, wing);
    pilaster(x, 5.95, 4.2, wing);
    statue([x, 11.95, wing - 0.1], 1.7);
  }
  cornice(start, end, 5.05, wing, 0.6);
  cornice(start, end, 10.15, wing, 0.95);
  balustrade(start, end, 11, wing - 0.1, piers);
  roof(start, end, 11, wing - 1, 8, [
    [0, 0],
    [-0.9, 2.5],
    [-3.6, 3.3],
  ]);
  for (const x of bays) {
    wall({
      from: x - 0.8,
      to: x + 0.8,
      y: 11.3,
      tall: 1.9,
      z: wing - 0.9,
      deep: 1.5,
      openings: [{ x, y: 11.8, wide: 0.75, tall: 1.05, arch: true }],
    });
    gable(1.9, 0.55, 1.4, [x, 13.2, wing - 2.2]);
  }
  work.box(materials.base, [end - start, 0.7, 0.3], [(start + end) / 2, 0.35, wing + 0.06]);
};

const louvre = (plan: Architect) => {
  const { work, wall, cornice, column, statue, gable, roof } = plan;
  const { carved, gold, daylight, slate } = plan.materials;
  const { core, hall } = LOUVRE;

  wall({
    from: -core,
    to: core,
    y: 0,
    tall: 5.6,
    z: hall,
    deep: 1.4,
    openings: [
      portal(2.7, 4.6),
      ...each([-3.75, 3.75], { y: 0.5, wide: 1.05, tall: 2.1, hood: 'shelf' }),
      ...each([-3.75, 3.75], { y: 3.55, wide: 0.9, tall: 0.9, arch: true }),
    ],
  });
  wall({
    from: -core,
    to: core,
    y: 5.6,
    tall: 4.9,
    z: hall,
    deep: 1.4,
    openings: [
      { x: 0, y: 6.35, wide: 1.9, tall: 3.3, arch: true },
      ...each([-3.75, 3.75], { y: 6.5, wide: 1.1, tall: 2.4, hood: 'shelf' }),
    ],
  });
  wall({
    from: -core,
    to: core,
    y: 10.5,
    tall: 1.9,
    z: hall,
    deep: 3,
    openings: each([-3.75, 3.75], { y: 10.9, wide: 0.8, tall: 1.15, arch: true }),
  });
  wall({
    from: -core,
    to: core,
    y: 12.9,
    tall: 4.1,
    z: hall - 0.5,
    deep: 6,
    openings: each([-3.5, 0, 3.5], { y: 13.4, wide: 1.25, tall: 2.6, arch: true }),
  });
  for (const x of mirrored([1.85, 5.05, 5.9])) {
    column([x, 0, hall + 0.42], 5, 0.27);
    column([x, 5.95, hall + 0.42], 4.1, 0.24);
  }
  for (const x of mirrored([1.75, 5.05, 5.9])) statue([x, 13.1, hall - 0.12], 2.6);
  for (const [y, scale] of [
    [5.05, 0.75],
    [10.05, 0.6],
    [12.15, 0.95],
    [16.3, 0.95],
  ] as const)
    cornice(-core, core, y, hall + (y < 11 ? 0.72 : 0), scale, 2);
  const dial = new ConeGeometry(0.62, 0.12, 40);
  dial.rotateX(Math.PI / 2);
  work.add(gold, dial, [0, 11.5, hall + 0.06]);
  const face = new ConeGeometry(0.5, 0.14, 40);
  face.rotateX(Math.PI / 2);
  work.add(daylight, face, [0, 11.5, hall + 0.08]);
  gable(core * 2 + 1, 2.1, 1.4, [0, 17.05, hall - 1]);
  for (const [x, tall] of [
    [0, 1.45],
    [-1.1, 1.05],
    [1.1, 1.05],
    [-2.2, 0.75],
    [2.2, 0.75],
  ] as const)
    statue([x, 17.25, hall + 0.1], tall);
  roof(-core + 0.4, core - 0.4, 17, hall - 1.4, 7, [
    [0, 0],
    [-0.1, 1.2],
    [-0.5, 2.5],
    [-1.2, 3.5],
    [-2.1, 4],
    [-3.4, 4.1],
  ]);
  plan.ring(
    carved,
    [6.6, 2.4],
    [0, 21, hall - 3.6],
    [
      [0, 0],
      [0.15, 0.1],
      [0, 0.25],
      [0, 0.7],
      [0.2, 0.9],
      [-1, 0.95],
    ],
  );
  for (const x of [-core + 0.5, core - 0.5]) work.box(carved, [1, 3.4, 1.4], [x, 19.2, hall - 5]);

  for (const way of [-1, 1]) louvreWing(plan, way);
  work.box(slate, [0.09, 4, 0.09], [0, 23.6, hall - 4.8]);
  pyramid(plan);
};

const nationalGallery = (plan: Architect) => {
  const { work, materials, wall, cornice, column, pilaster, gable, balustrade, dome, drum } = plan;
  const { carved, slate, velvet, base } = materials;
  const porch = 4.6;
  const shafts = mirrored([1.95, 3.85, 5.75, 7.65]);

  wall({
    from: -9,
    to: 9,
    y: 0,
    tall: 10.4,
    z: FRONT,
    openings: [
      portal(2.8, 4.8, false),
      ...each([-4.8, 4.8], { y: 0.4, wide: 1.5, tall: 3.9, hood: 'shelf' }),
      ...each([-4.8, 0, 4.8], { y: 6.6, wide: 1.6, tall: 1.8 }),
    ],
  });
  for (const x of shafts) column([x, 0.2, porch], 8.8, 0.5);
  for (const x of [-7.65, 7.65]) column([x, 0.2, porch - 2.1], 8.8, 0.5);
  for (const x of shafts) pilaster(x, 0.2, 8.8, FRONT, 0.8);
  work.box(carved, [17, 0.75, porch + 0.4], [0, 9.35, (porch + 0.4) / 2 + 0.25]);
  cornice(-8.5, 8.5, 9.7, porch + 0.65, 1, porch);
  gable(18.4, 2.7, porch + 0.4, [0, 10.45, 0.7]);
  for (const x of [-4.8, 4.8]) work.box(velvet, [0.9, 4.2, 0.04], [x, 6.3, porch - 0.5]);
  for (const way of [-1, 1]) {
    work.box(base, [5.6, 0.2, porch + 0.6], [way * 5.6, 0.1, porch / 2 + 0.3]);
    for (let step = 0; step < 4; step += 1)
      work.box(
        base,
        [5.6, 0.05 * (4 - step), 0.36],
        [way * 5.6, 0.025 * (4 - step), porch + 0.78 + step * 0.36],
      );
  }
  drum([0, 11, -5.5], 3.9, 3.6, 16);
  dome([0, 14.6, -5.5], 3.85, 3.7, slate, 20);
  drum([0, 18.2, -5.5], 0.75, 1.5, 8);
  dome([0, 19.7, -5.5], 0.75, 1, slate);

  for (const way of [-1, 1]) {
    const [from, to] = span(way, 9, 25);
    const bays = series(way * 10.9, way * 23.3, 5);
    wall({
      from,
      to,
      y: 0,
      tall: 8,
      z: FRONT,
      openings: [
        ...each(bays, { y: 0.9, wide: 1.05, tall: 1.6 }),
        ...bays.map(
          (x, index): Opening =>
            index % 2
              ? { x, y: 3.7, wide: 1.2, tall: 2.7, arch: true, fill: 'niche' }
              : { x, y: 3.7, wide: 1.25, tall: 2.6, hood: 'gable' },
        ),
      ],
    });
    const piers = bays.map((x) => x + way * 1.55);
    for (const x of piers) pilaster(x, 3, 4.7, FRONT);
    cornice(from, to, 2.75, FRONT, 0.4);
    cornice(from, to, 7.7, FRONT, 0.9);
    balustrade(from, to, 8.5, FRONT - 0.1, piers);

    const pavilion = way * 29;
    const [left, right] = [pavilion - 4, pavilion + 4];
    wall({
      from: left,
      to: right,
      y: 0,
      tall: 8.4,
      z: FRONT + 1.6,
      deep: 5,
      openings: [
        ...each([pavilion - 2.4, pavilion, pavilion + 2.4], { y: 0.9, wide: 1, tall: 1.5 }),
        ...each([pavilion - 2.4, pavilion, pavilion + 2.4], {
          y: 3.7,
          wide: 1.1,
          tall: 2.8,
          hood: 'shelf',
        }),
      ],
    });
    for (const x of [-3.5, -1.2, 1.2, 3.5]) column([pavilion + x, 3, FRONT + 2], 4.9, 0.3);
    cornice(left, right, 2.75, FRONT + 1.9, 0.6);
    cornice(left, right, 8, FRONT + 2.1, 0.95, 5);
    balustrade(left, right, 8.8, FRONT + 1.9, [left + 0.3, pavilion, right - 0.3]);
    drum([way * 22, 8.6, -4], 1.25, 2.4, 8);
    dome([way * 22, 11, -4], 1.3, 1.6, slate, 8);
    drum([way * 22, 12.5, -4], 0.28, 0.6, 0);
  }
};

const bands = (
  { work, materials: { carved } }: Architect,
  [from, to]: readonly [number, number],
  y: number,
  tall: number,
  z: number,
) => {
  for (let up = y + 1.1; up < y + tall - 0.2; up += 1.25)
    work.box(carved, [to - from, 0.2, 0.06], [(from + to) / 2, up, z + 0.01]);
};

const spire = (plan: Architect, [x, y, z]: Point, half: number, tall: number) => {
  const { work, wall, gable } = plan;
  const { slate, gold } = plan.materials;
  plan.ring(
    slate,
    [half * 2, half * 2],
    [x, y, z + half],
    [
      [0.25, 0],
      [-0.25, tall * 0.12],
      [-half * 0.96, tall],
    ],
  );
  work.box(gold, [0.09, 1.3, 0.09], [x, y + tall + 0.5, z]);
  for (const side of [-1, 1]) {
    wall({
      from: x + side * half * 0.36 - 0.36,
      to: x + side * half * 0.36 + 0.36,
      y: y + 0.4,
      tall: 1.1,
      z: z + half - 0.05,
      deep: 0.8,
      openings: [{ x: x + side * half * 0.36, y: y + 0.6, wide: 0.34, tall: 0.65 }],
    });
    gable(0.9, 0.6, 0.8, [x + side * half * 0.36, y + 1.5, z + half - 0.8]);
  }
};

const rijksTower = (plan: Architect, tower: number) => {
  const { work, wall, cornice, statue } = plan;
  const { carved } = plan.materials;
  const [left, right] = [tower - 2.2, tower + 2.2];
  for (const [y, tall, openings] of [
    [0, 5.8, each([tower], { y: 0.9, wide: 1.5, tall: 3.2, arch: true })],
    [5.8, 5, each([tower - 0.8, tower + 0.8], { y: 6.8, wide: 0.85, tall: 2.7, arch: true })],
    [
      10.8,
      5.4,
      each(
        [-1.25, 0, 1.25].map((x) => tower + x),
        { y: 11.8, wide: 0.7, tall: 3 },
      ),
    ],
  ] as const) {
    wall({ from: left, to: right, y, tall, z: FRONT + 1.4, deep: 4.4, openings });
    bands(plan, [left, right], y, tall, FRONT + 1.4);
    for (const x of [left + 0.22, right - 0.22])
      work.box(carved, [0.44, tall, 0.16], [x, y + tall / 2, FRONT + 1.44]);
    cornice(left, right, y + tall - 0.35, FRONT + 1.4, y > 8 ? 0.8 : 0.4, 4.4);
  }
  statue([tower, 9.9, FRONT + 1.6], 1.3);
  spire(plan, [tower, 16.4, FRONT - 0.8], 2.2, 6.6);
};

const rijksmuseum = (plan: Architect) => {
  const { work, materials, wall, cornice, pilaster, statue, gable, roof } = plan;
  const { carved, gold, stone } = materials;

  wall({
    from: -4.6,
    to: 4.6,
    y: 0,
    tall: 5.8,
    z: FRONT + 0.3,
    openings: [
      portal(2.8, 4.8),
      ...each([-3.1, 3.1], { y: 0.4, wide: 1.7, tall: 3.9, arch: true }),
    ],
  });
  wall({
    from: -4.6,
    to: 4.6,
    y: 5.8,
    tall: 7.6,
    z: FRONT + 0.3,
    openings: [
      { x: 0, y: 7, wide: 2.5, tall: 4.7, arch: true },
      ...each([-3, 3], { y: 7, wide: 1.6, tall: 4.1, arch: true }),
    ],
  });
  bands(plan, [-4.6, 4.6], 5.8, 7.4, FRONT + 0.3);
  for (const x of mirrored([1.75, 4.2])) pilaster(x, 6.2, 7, FRONT + 0.3, 0.42);
  for (const [y, scale] of [
    [5.5, 0.7],
    [13, 0.8],
  ] as const)
    cornice(-4.6, 4.6, y, FRONT + 0.3, scale);
  gable(7.8, 5, 0.7, [0, 13.6, FRONT - 0.4]);
  for (const [x, y] of [
    [-2.9, 14.6],
    [2.9, 14.6],
    [-1.6, 16.2],
    [1.6, 16.2],
    [0, 18.3],
  ] as const) {
    work.box(carved, [0.5, 1.2, 0.8], [x, y, FRONT]);
    work.box(gold, [0.12, 0.7, 0.12], [x, y + 0.9, FRONT]);
  }
  for (const x of [-1.1, 0, 1.1]) statue([x, 13.95, FRONT + 0.25], x ? 1.5 : 2.1);
  roof(-4.6, 4.6, 13.4, FRONT - 0.4, 12, [
    [0, 0],
    [-4.4, 5],
  ]);

  for (const way of [-1, 1]) {
    rijksTower(plan, way * 6.9);

    const [start, end] = span(way, 9.1, 24);
    const bays = series(way * 10.9, way * 22.4, 5);
    const trio = bays.flatMap((x) => [x - 0.62, x + 0.62]);
    wall({
      from: start,
      to: end,
      y: 0,
      tall: 9.6,
      z: FRONT,
      openings: [
        ...each(trio, { y: 1.1, wide: 0.8, tall: 2.6, arch: true }),
        ...each(trio, { y: 5.6, wide: 0.8, tall: 2.9, arch: true }),
      ],
    });
    bands(plan, [start, end], 0, 9.6, FRONT);
    for (const x of bays) pilaster(x + way * 1.44, 0, 9.3, FRONT, 0.5);
    cornice(start, end, 4.5, FRONT, 0.4);
    cornice(start, end, 9.3, FRONT, 0.85);
    roof(start, end, 10, FRONT - 0.3, 9, [
      [0, 0],
      [-2.9, 4.2],
      [-4.4, 4.5],
    ]);
    for (const x of bays) {
      wall({
        from: x - 0.75,
        to: x + 0.75,
        y: 10,
        tall: 2,
        z: FRONT - 0.2,
        deep: 2,
        openings: [{ x, y: 10.4, wide: 0.7, tall: 1.15 }],
      });
      gable(1.7, 1.3, 2, [x, 12, FRONT - 2.1]);
    }
    const pavilion = way * 27.4;
    wall({
      from: pavilion - 3.4,
      to: pavilion + 3.4,
      y: 0,
      tall: 11.4,
      z: FRONT + 1.2,
      deep: 6,
      openings: [-1.9, 0, 1.9].flatMap((x) => [
        { x: pavilion + x, y: 1.1, wide: 1, tall: 2.7, arch: true },
        { x: pavilion + x, y: 5.6, wide: 1, tall: 3.8, arch: true },
      ]),
    });
    bands(plan, [pavilion - 3.4, pavilion + 3.4], 0, 11.2, FRONT + 1.2);
    cornice(pavilion - 3.4, pavilion + 3.4, 4.5, FRONT + 1.2, 0.4);
    cornice(pavilion - 3.4, pavilion + 3.4, 11.1, FRONT + 1.2, 0.85, 6);
    spire(plan, [pavilion, 11.7, FRONT - 1.8], 3, 6.2);
  }
  for (const x of [-1.8, 1.8]) work.box(stone, [0.7, 1, 0.7], [x, 0.5, FRONT + 1.1]);
};

const kunsthalle = (plan: Architect) => {
  const { work, materials, wall, cornice, pilaster, statue, balustrade, column } = plan;
  const { carved, base, stone } = materials;
  const medallion = (x: number, y: number, z: number, radius: number) => {
    for (const [share, out] of [
      [1, 0.05],
      [0.8, 0.12],
      [0.5, 0.2],
    ] as const) {
      const disc = new ConeGeometry(radius * share, out * 2, 28);
      disc.rotateX(Math.PI / 2);
      work.add(carved, disc, [x, y, z + out / 2]);
    }
  };
  const frieze = (from: number, to: number, y: number, z: number) => {
    work.box(carved, [to - from, 0.62, 0.08], [(from + to) / 2, y, z + 0.03]);
    for (let x = from + 0.4; x < to - 0.2; x += 0.62) medallion(x, y, z + 0.07, 0.22);
  };
  const pier = (x: number, z: number, tall: number) => {
    work.box(stone, [1.5, tall, 0.5], [x, tall / 2, z + 0.1]);
    for (const [y, size] of [
      [2.2, 0.42],
      [5.4, 0.42],
    ] as const)
      medallion(x, y, z + 0.36, size);
    work.box(carved, [0.95, 2, 0.06], [x, 3.8, z + 0.37]);
    for (const y of [3.2, 3.8, 4.4]) medallion(x, y, z + 0.4, 0.26);
    wall({
      from: x - 0.75,
      to: x + 0.75,
      y: 6.4,
      tall: 3,
      z: z + 0.62,
      openings: [{ x, y: 6.8, wide: 0.85, tall: 2.2, arch: true, fill: 'niche' }],
    });
  };
  const hall = FRONT + 1.1;
  const arches = [-6.4, -3.3, 3.3, 6.4];

  wall({
    from: -8.6,
    to: 8.6,
    y: 0,
    tall: 5.6,
    z: hall,
    deep: 1,
    openings: [portal(2.8, 4.7), ...each(arches, { y: 0.7, wide: 1.9, tall: 3.8, arch: true })],
  });
  wall({
    from: -8.6,
    to: 8.6,
    y: 5.6,
    tall: 5.2,
    z: hall,
    deep: 1,
    openings: each([...arches, 0], { y: 6.5, wide: 1.9, tall: 3.4, arch: true }),
  });
  for (const x of mirrored([1.72, 4.85, 7.95])) {
    pilaster(x, 0, 5.1, hall, 0.5);
    column([x, 6.1, hall + 0.3], 4.1, 0.22);
  }
  frieze(-8.6, 8.6, 5.55, hall);
  cornice(-8.6, 8.6, 5.85, hall + 0.3, 0.4);
  cornice(-8.6, 8.6, 10.3, hall + 0.35, 1.1, 5);
  balustrade(-8.6, 8.6, 11.2, hall, mirrored([1.72, 4.85, 8.3]));
  for (const x of mirrored([1.72, 4.85, 8.3])) statue([x, 12.15, hall], 1.8);

  for (const way of [-1, 1]) {
    const [from, to] = span(way, 8.6, 26);
    const niches = series(way * 12.6, way * 22.2, 3);
    wall({
      from,
      to,
      y: 0,
      tall: 9.8,
      z: FRONT,
      deep: 4,
      openings: [
        ...each(niches, {
          y: 2.4,
          wide: 1.3,
          tall: 3.1,
          arch: true,
          fill: 'niche',
        }),
        ...each(
          [10.2, 15, 19.8].map((x) => way * x),
          { y: 2.3, wide: 1.4, tall: 3.3, arch: true },
        ),
      ],
    });
    for (const x of niches) {
      for (const side of [-1, 1]) pilaster(x + side * 1.12, 1.9, 4, FRONT, 0.3);
      work.box(carved, [2.9, 0.5, 0.42], [x, 1.7, FRONT + 0.14]);
      plan.gable(3.1, 0.75, 0.5, [x, 5.9, FRONT]);
      work.box(carved, [2.2, 0.62, 0.12], [x, 8.5, FRONT + 0.04]);
      work.box(base, [1.9, 0.36, 0.14], [x, 8.5, FRONT + 0.05]);
    }
    frieze(from, to, 7.4, FRONT);
    cornice(from, to, 7.7, FRONT, 0.4);
    cornice(from, to, 1.1, FRONT + 0.1, 0.4);
    cornice(from, to, 9.4, FRONT, 1, 4);
    for (const x of series(from + 1.4, to - 1.4, 7)) {
      work.box(stone, [0.9, 0.9, 0.5], [x, 10.7, FRONT]);
      medallion(x, 11.3, FRONT + 0.1, 0.4);
    }
    work.box(stone, [to - from, 0.5, 0.4], [(from + to) / 2, 10.5, FRONT - 0.05]);
    pier(way * 25.2, FRONT + 0.2, 9.4);
    pier(way * 9.5, FRONT, 9.4);
  }
};

const uffizi = (plan: Architect) => {
  const { work, materials, wall, cornice, column, statue } = plan;
  const { carved, base, slate, lit, lamp, plaster, iron, pane } = materials;
  const reach = 8.6;
  const loggia = (from: number, to: number, y: number, z: number) => {
    const span = to - from;
    const middle = (from + to) / 2;
    work.box(plaster, [span, 0.8, 0.2], [middle, y + 0.4, z - 0.1]);
    work.box(carved, [span, 0.14, 0.34], [middle, y + 0.84, z]);
    const count = Math.round(span / 2.6);
    for (let index = 0; index < count; index += 1) {
      const x = from + ((index + 0.5) * span) / count;
      const wide = span / count - 0.42;
      work.box(index % 3 === 1 ? lit : pane, [wide, 1.8, 0.04], [x, y + 1.8, z - 0.16]);
      for (const bar of [-wide / 4, 0, wide / 4])
        work.box(carved, [0.05, 1.8, 0.08], [x + bar, y + 1.8, z - 0.1]);
      work.box(carved, [wide, 0.05, 0.08], [x, y + 2.1, z - 0.1]);
    }
    for (let index = 0; index <= count; index += 1)
      work.box(carved, [0.42, 2.7, 0.3], [from + (index * span) / count, y + 1.35, z]);
    work.box(carved, [span, 0.3, 0.4], [middle, y + 2.85, z]);
  };
  const eaves = (from: number, to: number, y: number, z: number) => {
    work.box(slate, [to - from, 0.16, 2.4], [(from + to) / 2, y + 0.1, z + 0.4]);
    for (let x = from + 0.2; x < to; x += 0.62)
      work.box(iron, [0.14, 0.2, 1.5], [x, y - 0.08, z + 0.75]);
  };
  const storeys = (from: number, to: number, z: number, bays: readonly number[]) => {
    wall({
      from,
      to,
      y: 5.6,
      tall: 1.8,
      z,
      skin: plaster,
      openings: each(bays, { y: 6.1, wide: 0.8, tall: 0.75 }),
    });
    wall({
      from,
      to,
      y: 7.4,
      tall: 4.4,
      z,
      skin: plaster,
      openings: bays.map((x, index) => ({
        x,
        y: 8.2,
        wide: 1.05,
        tall: 2.3,
        hood: index % 2 ? 'arc' : 'gable',
        balcony: false,
      })),
    });
    for (const x of bays) {
      const pier = x + 1.3;
      if (pier > to) continue;
      work.box(carved, [0.34, 1.6, 0.3], [pier, 6.5, z + 0.1]);
      work.box(carved, [0.3, 4.2, 0.1], [pier, 9.6, z + 0.04]);
    }
    cornice(from, to, 7.3, z, 0.4);
    cornice(from, to, 11.5, z, 0.7);
    loggia(from, to, 12.1, z);
    eaves(from, to, 15.1, z);
  };

  wall({
    from: -20,
    to: 20,
    y: 0,
    tall: 6.6,
    z: FRONT,
    openings: [
      portal(3, 5.4),
      ...each([-4.6, 4.6], { y: 0, wide: 2.2, tall: 3.6, fill: 'window' }),
    ],
  });
  for (const x of mirrored([2.1, 3.1, 6.1, 7.1])) column([x, 0, FRONT + 0.5], 3.75, 0.26, 'doric');
  for (const way of [-1, 1]) {
    const beam = way * 4.6;
    work.box(carved, [5.6, 0.5, 1], [beam, 4, FRONT + 0.3]);
    cornice(beam - 2.8, beam + 2.8, 4.2, FRONT + 0.85, 0.4, 0.8);
  }
  wall({
    from: -20,
    to: 20,
    y: 6.6,
    tall: 5.2,
    z: FRONT,
    skin: plaster,
    openings: each([-5.4, 0, 5.4], { y: 7.6, wide: 1.9, tall: 3.2, arch: true }),
  });
  for (const x of mirrored([1.6, 3.9, 6.9])) plan.pilaster(x, 6.9, 4.4, FRONT, 0.42);
  for (const x of [-2.7, 2.7]) statue([x, 7.2, FRONT + 0.4], 2);
  cornice(-20, 20, 6.4, FRONT, 0.75);
  cornice(-20, 20, 11.5, FRONT, 0.7);
  loggia(-20, 20, 12.1, FRONT);
  eaves(-20, 20, 15.1, FRONT);

  const long = 33;
  const bays = Array.from({ length: 12 }, (_, index) => 1.7 + index * 2.6);
  for (const way of [-1, 1])
    work.within((way * -Math.PI) / 2, [way * reach, 0, way > 0 ? FRONT : long + FRONT], () => {
      storeys(0, long, 0, bays);
      work.box(carved, [long, 0.6, 3.4], [long / 2, 5.3, -1.6]);
      work.box(base, [long, 5, 0.1], [long / 2, 2.5, -3.2]);
      work.box(base, [long, 0.12, 3.8], [long / 2, 0.06, -1.5]);
      for (const x of bays) {
        work.box(lamp, [0.5, 0.06, 0.3], [x, 4.96, -1.7]);
      }
      bays.forEach((x, index) => {
        work.box(index % 3 === 1 ? lit : pane, [1.3, 3, 0.05], [x, 1.7, -3.1]);
        for (const [wide, tall, up] of [
          [0.07, 3, 1.7],
          [1.3, 0.07, 2.3],
          [1.3, 0.07, 1.1],
        ] as const)
          work.box(carved, [wide, tall, 0.06], [x, up, -3.06]);
        const at = x + 1.3;
        if (at > long) return;
        if (index % 3 === 2) {
          work.box(carved, [1.1, 5, 0.2], [at, 2.5, -0.74]);
          wall({
            from: at - 0.55,
            to: at + 0.55,
            y: 0,
            tall: 5,
            z: 0.02,
            deep: 0.8,
            openings: [{ x: at, y: 1.3, wide: 0.7, tall: 2.3, arch: true, fill: 'niche' }],
          });
        } else column([at, 0.12, -0.35], 4.9, 0.27, 'doric');
      });
    });
};

const pradoPavilion = (plan: Architect, pavilion: number) => {
  const { work, wall, cornice } = plan;
  const { carved, stone } = plan.materials;
  const [left, right] = [pavilion - 5, pavilion + 5];
  const front = FRONT + 4;
  for (const [y, tall, openings] of [
    [0, 3.4, each([pavilion], { y: 0.7, wide: 1.4, tall: 2 })],
    [3.4, 5.6, each([pavilion], { y: 4.5, wide: 1.5, tall: 3.1, hood: 'shelf', balcony: true })],
    [10.2, 2.4, each([pavilion], { y: 10.8, wide: 1.4, tall: 1.1 })],
  ] as const) {
    const inset = y > 9 ? 0.7 : 0;
    wall({
      from: left + inset,
      to: right - inset,
      y,
      tall,
      z: front - inset,
      deep: 9,
      skin: carved,
      openings,
    });
    for (const side of [-1, 1])
      work.box(stone, [2, tall - 1.3, 0.1], [pavilion + side * 2.7, y + tall / 2, front - inset]);
  }
  cornice(left, right, 3.1, front, 0.4, 9);
  cornice(left, right, 8.8, front, 1.3, 9);
  cornice(left + 0.7, right - 0.7, 12.3, front - 0.7, 0.8, 8);
};

const prado = (plan: Architect) => {
  const { work, materials, wall, cornice, column, pilaster, statue } = plan;
  const { carved, base, iron, velvet } = materials;
  const porch = 4;
  const shafts = mirrored([2, 4.5, 7]);

  wall({
    from: -8.4,
    to: 8.4,
    y: 0,
    tall: 9.6,
    z: FRONT,
    skin: carved,
    openings: [
      portal(2.8, 4.9, false),
      ...each([-4.6, 4.6], { y: 0.5, wide: 1.6, tall: 3.8, hood: 'shelf' }),
      ...each([-4.6, 0, 4.6], { y: 6.2, wide: 1.6, tall: 2 }),
    ],
  });
  for (const x of shafts) {
    column([x, 0.15, porch], 9, 0.58, 'doric');
    pilaster(x, 0.15, 9, FRONT, 0.9);
  }
  work.box(carved, [16.4, 0.9, porch + 0.5], [0, 9.6, (porch + 0.5) / 2 + 0.3]);
  cornice(-8.2, 8.2, 9.95, porch + 0.8, 1.15, porch);
  work.box(carved, [13, 2.6, 1.2], [0, 12.1, porch - 0.6]);
  work.box(base, [12, 2, 0.1], [0, 12.1, porch + 0.02]);
  series(-5.2, 5.2, 11).forEach((x, index) => {
    statue([x, 11.2, porch + 0.16], 1.5 + (index % 3) * 0.14);
  });
  cornice(-6.5, 6.5, 13.35, porch, 0.6, 1.2);
  for (const x of [-4.6, 4.6]) work.box(velvet, [1.1, 4.6, 0.04], [x, 6.4, porch - 0.7]);
  for (const way of [-1, 1]) {
    work.box(base, [6.4, 0.15, porch + 0.6], [way * 5.1, 0.075, porch / 2 + 0.3]);

    const [from, to] = span(way, 8.4, 23);
    const bays = series(way * 10, way * 21.4, 6);
    const wing = FRONT + 0.6;
    wall({
      from,
      to,
      y: 0,
      tall: 5.2,
      z: wing,
      openings: bays.map((x, index) =>
        index % 2
          ? { x, y: 0.9, wide: 1.2, tall: 3.2, fill: 'niche' as const }
          : { x, y: 0.7, wide: 1.5, tall: 3.5, arch: true },
      ),
    });
    for (const x of [...bays.map((bay) => bay - way * 1.14), ...(way > 0 ? [to] : [])])
      work.box(carved, [0.5, 4.9, 0.12], [x, 2.45, wing + 0.04]);
    cornice(from, to, 4.9, wing, 0.7);
    wall({
      from,
      to,
      y: 5.4,
      tall: 4,
      z: wing - 1.6,
      openings: each(bays, { y: 5.8, wide: 1.1, tall: 2.6 }),
    });
    for (const x of bays) column([x + way * 1.14, 5.6, wing - 0.3], 3.5, 0.24, 'ionic');
    work.box(carved, [to - from, 0.45, 2], [(from + to) / 2, 9.25, wing - 0.9]);
    cornice(from, to, 9.3, wing + 0.1, 0.95, 2);
    for (const y of [5.75, 6.5])
      work.box(iron, [to - from, 0.05, 0.05], [(from + to) / 2, y, wing]);
    for (let x = from; x < to; x += 0.16) work.box(iron, [0.022, 0.8, 0.022], [x, 6.1, wing]);

    pradoPavilion(plan, way * 28);
  }
};

export const BUILDINGS: Record<MuseumId, Building> = {
  louvre: {
    paving: 'paves',
    wall: 0xeee6d6,
    trim: 0xe2d8c6,
    glow: '255 205 142',
    tiers: [0, 5.7, 12.6],
    lanterns: [
      [-10, 12],
      [10, 12],
      [-15, 21],
      [14, 21],
    ],
    door: 4.6,
    draw: louvre,
  },
  'national-gallery': {
    paving: 'boutisses',
    wall: 0xe4e2da,
    trim: 0xdcdad2,
    glow: '255 226 184',
    tiers: [0, 3, 10.6],
    lanterns: [
      [-11, 11],
      [11, 11],
      [-17, 20],
      [14, 20],
    ],
    door: 4.8,
    draw: nationalGallery,
  },
  rijksmuseum: {
    paving: 'boutisses',
    wall: 0xe8bca8,
    trim: 0xdcd2be,
    brick: true,
    glow: '255 208 150',
    tiers: [0, 5.8, 11],
    lanterns: [
      [-9, 11],
      [9, 11],
      [-15, 20],
      [13, 20],
    ],
    door: 4.8,
    draw: rijksmuseum,
  },
  'hamburger-kunsthalle': {
    paving: 'boutisses',
    wall: 0xf2cc98,
    trim: 0xc8a084,
    brick: true,
    glow: '255 214 160',
    tiers: [0, 6, 10.6],
    lanterns: [
      [-10, 11],
      [10, 11],
      [-16, 20],
      [14, 20],
    ],
    door: 4.7,
    draw: kunsthalle,
  },
  uffizi: {
    paving: 'opus',
    wall: 0xd2cec6,
    trim: 0xb6b2a8,
    glow: '255 212 156',
    tiers: [0, 5.6, 11.8],
    lanterns: [],
    door: 5.4,
    draw: uffizi,
  },
  prado: {
    paving: 'paves',
    wall: 0xf4b498,
    trim: 0xcfccc4,
    brick: true,
    glow: '255 216 166',
    tiers: [0, 5.3, 10.6],
    lanterns: [
      [-11, 12],
      [11, 12],
      [-17, 21],
      [14, 21],
    ],
    door: 4.9,
    draw: prado,
  },
};
