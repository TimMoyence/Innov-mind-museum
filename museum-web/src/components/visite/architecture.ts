import {
  type BufferGeometry,
  ExtrudeGeometry,
  type Material,
  Path,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type Matrix4,
} from 'three';

import { outline, type Point, type Profile, surround, turned, type Workshop } from './formes';
import type { Materials } from './matieres';

export interface Opening {
  x: number;
  y: number;
  wide: number;
  tall: number;
  arch?: boolean;
  hood?: 'gable' | 'arc' | 'shelf';
  fill?: 'window' | 'niche' | 'open';
  balcony?: boolean;
}

interface Wall {
  from: number;
  to: number;
  y: number;
  tall: number;
  z: number;
  deep?: number;
  openings?: readonly Opening[];
  skin?: Material;
}

const EAVES: Profile = [
  [0, 0],
  [0.1, 0],
  [0.12, 0.12],
  [0.3, 0.22],
  [0.32, 0.36],
  [0.62, 0.42],
  [0.62, 0.6],
  [0.74, 0.7],
  [0.74, 0.78],
  [-0.4, 0.86],
];
const STRING: Profile = [
  [0, 0],
  [0.14, 0.04],
  [0.2, 0.14],
  [0.2, 0.24],
  [-0.1, 0.3],
];
const EMBRASURE: Profile = [
  [0, -0.32],
  [0, 0.05],
  [0.05, 0.08],
  [0.09, 0.05],
  [0.17, 0.05],
  [0.19, 0.1],
  [0.24, 0.1],
  [0.25, 0],
];
const BALUSTER: Profile = [
  [0.09, 0],
  [0.045, 0.09],
  [0.095, 0.22],
  [0.04, 0.5],
  [0.09, 0.6],
];
export interface Figure {
  at: Matrix4;
  tall: number;
  niche: boolean;
}

const hollow = ({ x, y: foot, wide, tall, arch }: Opening): Path => {
  const [head, half] = [foot + tall, wide / 2];
  const hole = new Path();
  hole.moveTo(x - half, foot);
  if (arch) hole.lineTo(x - half, head - half).absarc(x, head - half, half, Math.PI, 0, true);
  else hole.lineTo(x - half, head).lineTo(x + half, head);
  hole.lineTo(x + half, foot);
  return hole;
};

const fluted = (radius: number, neck: number) => {
  const shaft = turned(
    [
      [radius * 1.36, radius * 0.4],
      [radius * 1.4, radius * 0.55],
      [radius * 1.14, radius * 0.7],
      [radius * 1.2, radius * 0.86],
      [radius, radius],
      [radius * 0.98, neck * 0.4],
      [radius * 0.84, neck],
    ],
    40,
  );
  const flutes = shaft.getAttribute('position');
  for (let index = 0; index < flutes.count; index += 1) {
    const height = flutes.getY(index);
    if (height < radius * 0.99 || Math.floor(index / 7) % 2) continue;
    flutes.setX(index, flutes.getX(index) * 0.92);
    flutes.setZ(index, flutes.getZ(index) * 0.92);
  }
  shaft.computeVertexNormals();
  return shaft;
};

const plainCapital = (radius: number, bell: number) =>
  turned(
    [
      [radius * 0.94, 0],
      [radius * 0.94, bell * 0.3],
      [radius * 1.22, bell * 0.9],
      [radius * 1.22, bell],
    ],
    32,
  );

const leafyCapital = (radius: number, bell: number) => {
  const head = turned(
    [
      [radius * 0.96, 0],
      [radius * 0.86, bell * 0.05],
      [radius * 1.16, bell * 0.36],
      [radius * 0.92, bell * 0.4],
      [radius * 1.3, bell * 0.7],
      [radius * 1.04, bell * 0.74],
      [radius * 1.42, bell],
    ],
    32,
  );
  const leaves = head.getAttribute('position');
  for (let index = 0; index < leaves.count; index += 1) {
    const [px, pz] = [leaves.getX(index), leaves.getZ(index)];
    const curl = 1 + 0.1 * Math.cos(Math.atan2(pz, px) * 8);
    leaves.setX(index, px * curl);
    leaves.setZ(index, pz * curl);
  }
  head.computeVertexNormals();
  return head;
};

export const span = (way: number, near: number, far: number): [number, number] =>
  way < 0 ? [-far, -near] : [near, far];

export const series = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count }, (_, index) => from + ((to - from) * index) / (count - 1));

export const mirrored = (values: readonly number[]): number[] =>
  values.flatMap((value) => [-value, value]);

export const architect = (work: Workshop, materials: Materials, random: () => number) => {
  const { stone, carved, base, slate, iron, lit, pane } = materials;

  const ring = (
    material: Material,
    [wide, deep]: readonly [number, number],
    [x, y, z]: Point,
    profile: Profile,
  ) => {
    const geometry = surround(wide, deep, [...profile].reverse());
    geometry.rotateX(-Math.PI / 2);
    work.add(material, geometry, [x, y, z - deep / 2]);
  };

  const cornice = (from: number, to: number, y: number, z: number, scale = 1, deep = 1.4) => {
    const profile = (scale > 0.5 ? EAVES : STRING).map(
      ([out, up]) => [out * (scale > 0.5 ? scale : 1), up * (scale > 0.5 ? scale : 1)] as const,
    );
    ring(carved, [to - from, deep], [(from + to) / 2, y, z], profile);
    if (scale <= 0.5) return;
    for (let x = from + 0.2; x < to; x += 0.46 * scale)
      work.box(
        carved,
        [0.2 * scale, 0.17 * scale, 0.24 * scale],
        [x, y + 0.31 * scale, z + 0.42 * scale],
      );
  };

  const figures: Figure[] = [];
  const statue = (at: Point, tall = 1.8, niche = false) => {
    figures.push({ at: work.locate(at), tall, niche });
  };

  const gable = (wide: number, rise: number, deep: number, [x, y, z]: Point) => {
    const face = outline([
      [-wide / 2, 0],
      [wide / 2, 0],
      [0, rise],
    ]);
    const slope = rise / (wide / 2);
    const edge = Math.min(0.42, wide * 0.05, rise * 0.2);
    const field = new Path();
    const inner = wide / 2 - (edge * 2.4) / slope;
    field
      .moveTo(-inner, edge)
      .lineTo(0, edge + inner * slope)
      .lineTo(inner, edge);
    face.holes.push(field);
    work.add(carved, new ExtrudeGeometry(face, { depth: deep, bevelEnabled: false }), [x, y, z]);
    const back = outline([
      [-inner, edge],
      [inner, edge],
      [0, edge + inner * slope],
    ]);
    work.add(stone, new ShapeGeometry(back), [x, y, z + deep * 0.55]);
  };

  const arched = (x: number, foot: number, wide: number, tall: number, z: number, deep: number) => {
    const radius = wide / 2;
    const spring = foot + tall - radius;
    for (const [inner, outer, out] of [
      [radius, radius + 0.15, 0.07],
      [radius + 0.12, radius + 0.26, 0.14],
    ] as const) {
      const band = new Shape();
      band.absarc(0, 0, outer, 0, Math.PI, false).absarc(0, 0, inner, Math.PI, 0, true);
      const depth = deep + out;
      const arch = new ExtrudeGeometry(band, { depth, bevelEnabled: false, curveSegments: 18 });
      work.add(carved, arch, [x, spring, z - deep]);
      for (const side of [-1, 1])
        work.box(
          carved,
          [outer - inner, spring - foot, depth],
          [x + (side * (inner + outer)) / 2, (foot + spring) / 2, z - deep + depth / 2],
        );
    }
    for (const side of [-1, 1])
      work.box(carved, [0.36, 0.12, 0.36], [x + side * (radius + 0.12), spring, z + 0.02]);
    work.box(carved, [0.24, 0.44, 0.3], [x, spring + radius + 0.12, z + 0.08]);
  };

  const glaze = ({ x, y, wide, tall }: Opening, z: number) => {
    const middle = y + tall / 2;
    work.box(random() < 0.34 ? lit : pane, [wide, tall, 0.04], [x, middle, z - 0.3]);
    const columns = Math.max(2, Math.round(wide / 0.55));
    for (let index = 1; index < columns; index += 1) {
      const thick = columns % 2 === 0 && index === columns / 2 ? 0.075 : 0.035;
      const at = x - wide / 2 + (wide * index) / columns;
      work.box(carved, [thick, tall, 0.06], [at, middle, z - 0.25]);
    }
    const rows = Math.max(2, Math.round(tall / 0.62));
    for (let index = 1; index < rows; index += 1)
      work.box(carved, [wide, 0.035, 0.05], [x, y + (tall * index) / rows, z - 0.25]);
  };

  const crown = ({ x, y, wide, tall, hood }: Opening, z: number) => {
    const top = y + tall + 0.24;
    const span = wide + 0.76;
    if (!hood) return;
    work.box(carved, [span, 0.13, 0.36], [x, top + 0.06, z + 0.16]);
    if (hood === 'gable') gable(span + 0.12, span * 0.24, 0.34, [x, top + 0.12, z]);
    if (hood === 'arc') {
      const [half, rise] = [span / 2 + 0.06, span * 0.2];
      const radius = (half * half + rise * rise) / (2 * rise);
      const angle = Math.asin(half / radius);
      const curve = new Shape();
      curve.absarc(0, rise - radius, radius, Math.PI / 2 - angle, Math.PI / 2 + angle, false);
      work.add(
        carved,
        new ExtrudeGeometry(curve, { depth: 0.32, bevelEnabled: false, curveSegments: 14 }),
        [x, top + 0.12, z],
      );
    }
    for (const side of [-1, 1])
      work.box(carved, [0.14, 0.34, 0.24], [x + side * (wide / 2 + 0.24), top - 0.15, z + 0.12]);
  };

  const balcony = ({ x, y, wide }: Opening, z: number) => {
    const span = wide + 0.7;
    work.box(carved, [span + 0.1, 0.14, 0.7], [x, y - 0.06, z + 0.35]);
    for (const up of [0.12, 0.95]) work.box(iron, [span, 0.05, 0.05], [x, y + up, z + 0.64]);
    for (let bar = -span / 2; bar <= span / 2 + 0.01; bar += 0.13)
      work.box(iron, [0.022, 0.86, 0.022], [x + bar, y + 0.52, z + 0.64]);
  };

  const dress = (opening: Opening, z: number) => {
    const { x, y: foot, wide, tall, arch, fill = 'window' } = opening;
    if (arch) arched(x, foot, wide, tall, z, fill === 'window' ? 0.32 : 0.6);
    else work.add(carved, surround(wide, tall, EMBRASURE), [x, foot + tall / 2, z]);
    if (fill === 'window') {
      glaze(opening, z);
      work.box(carved, [wide + 0.62, 0.12, 0.32], [x, foot - 0.3, z + 0.1]);
    }
    if (fill === 'niche') {
      work.box(base, [wide, tall, 0.04], [x, foot + tall / 2, z - 0.58]);
      work.box(carved, [wide * 0.8, 0.3, 0.5], [x, foot + 0.15, z - 0.28]);
      statue([x, foot + 0.3, z - 0.24], (tall - 0.3) * 0.86, true);
    }
    crown(opening, z);
    if (opening.balcony) balcony(opening, z);
  };

  const wall = ({ from, to, y, tall, z, deep = 0, openings = [], skin = stone }: Wall) => {
    const face = outline([
      [from, y],
      [to, y],
      [to, y + tall],
      [from, y + tall],
    ]);
    for (const opening of openings) {
      face.holes.push(hollow(opening));
      dress(opening, z);
    }
    work.add(skin, new ShapeGeometry(face, 18), [0, 0, z]);
    if (deep)
      for (const x of [from + 0.02, to - 0.02])
        work.box(skin, [0.04, tall, deep], [x, y + tall / 2, z - deep / 2]);
  };

  const pilaster = (x: number, y: number, tall: number, z: number, wide = 0.6) => {
    work.box(carved, [wide, tall, 0.2], [x, y + tall / 2, z + 0.08]);
    work.box(carved, [wide + 0.2, 0.42, 0.34], [x, y + 0.21, z + 0.1]);
    work.box(carved, [wide + 0.2, 0.13, 0.34], [x, y + tall - 0.07, z + 0.1]);
    work.box(carved, [wide + 0.1, 0.34, 0.28], [x, y + tall - 0.3, z + 0.1]);
  };

  const acanthus = ([x, y, z]: Point, radius: number, bell: number) => {
    for (const [ring, up, out] of [
      [0, 0.24, 1.1],
      [0.5, 0.56, 1.24],
    ] as const)
      for (let leaf = 0; leaf < 8; leaf += 1) {
        const blade = new SphereGeometry(1, 6, 5);
        blade.scale(radius * 0.13, bell * 0.2, radius * 0.34);
        blade.rotateZ(-0.32);
        blade.translate(radius * out, bell * up, 0);
        blade.rotateY(((leaf + ring) * Math.PI) / 4);
        work.add(carved, blade, [x, y, z]);
      }
  };

  const volutes = ([x, y, z]: Point, radius: number, bell: number) => {
    for (const side of [-1, 1]) {
      const scroll = turned(
        [
          [0, -radius],
          [radius * 0.42, -radius],
          [radius * 0.3, 0],
          [radius * 0.42, radius],
          [0, radius],
        ],
        16,
      );
      scroll.rotateX(Math.PI / 2);
      work.add(carved, scroll, [x + side * radius * 0.98, y + bell * 0.45, z]);
    }
  };

  const column = (
    [x, y, z]: Point,
    tall: number,
    radius: number,
    order: 'corinthian' | 'ionic' | 'doric' = 'corinthian',
  ) => {
    const leafy = order === 'corinthian';
    const bell = radius * (leafy ? 2.3 : 0.7);
    const neck = tall - bell - radius * 0.3;
    const top: Point = [x, y + neck, z];
    work.add(carved, fluted(radius, neck), [x, y, z]);
    work.box(carved, [radius * 2.9, radius * 0.4, radius * 2.9], [x, y + radius * 0.2, z]);
    if (leafy) acanthus(top, radius, bell);
    work.add(carved, (leafy ? leafyCapital : plainCapital)(radius, bell), top);
    if (order === 'ionic') volutes(top, radius, bell);
    work.box(carved, [radius * 2.7, radius * 0.3, radius * 2.7], [x, y + tall - radius * 0.15, z]);
  };

  const balustrade = (from: number, to: number, y: number, z: number, posts: readonly number[]) => {
    for (let x = from + 0.2; x < to; x += 0.32)
      work.add(carved, turned(BALUSTER, 6), [x, y + 0.1, z]);
    const [middle, span] = [(from + to) / 2, to - from];
    work.box(carved, [span, 0.1, 0.32], [middle, y + 0.05, z]);
    work.box(carved, [span, 0.12, 0.34], [middle, y + 0.76, z]);
    for (const x of posts) work.box(carved, [0.56, 0.95, 0.42], [x, y + 0.47, z]);
  };

  const roof = (from: number, to: number, y: number, z: number, deep: number, profile: Profile) => {
    ring(slate, [to - from, deep], [(from + to) / 2, y, z], profile);
  };

  const dome = (at: Point, radius: number, rise: number, skin: Material, ribs = 0) => {
    const curve = Array.from({ length: 15 }, (_, step): Profile[number] => {
      const angle = (step / 14) * (Math.PI / 2) * 0.94;
      return [radius * Math.cos(angle), rise * Math.sin(angle)];
    });
    const shell: BufferGeometry = turned(curve, ribs ? ribs * 4 : 48);
    if (ribs) {
      const points = shell.getAttribute('position');
      for (let index = 0; index < points.count; index += 1) {
        if (Math.floor(index / 15) % 4) continue;
        points.setX(index, points.getX(index) * 1.035);
        points.setZ(index, points.getZ(index) * 1.035);
      }
      shell.computeVertexNormals();
    }
    work.add(skin, shell, at);
  };

  const drum = ([x, y, z]: Point, radius: number, tall: number, windows: number) => {
    work.add(
      carved,
      turned(
        [
          [radius + 0.25, 0],
          [radius + 0.25, 0.3],
          [radius, 0.35],
          [radius, tall - 0.4],
          [radius + 0.3, tall - 0.2],
          [radius + 0.3, tall],
          [radius, tall],
        ],
        48,
      ),
      [x, y, z],
    );
    for (let index = 0; index < windows; index += 1) {
      const angle = (index / windows) * Math.PI * 2;
      const opening = surround(radius * 0.22, tall * 0.5, EMBRASURE);
      opening.rotateY(angle);
      const [out, along] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
      work.add(carved, opening, [x + out, y + tall * 0.52, z + along]);
      const window = surround(0.01, tall * 0.5 - radius * 0.22 + 0.01, [
        [0, 0.03],
        [radius * 0.11, 0.03],
      ]);
      window.rotateY(angle);
      work.add(index % 3 ? pane : lit, window, [x + out, y + tall * 0.52, z + along]);
    }
  };

  const steps = (from: number, to: number, z: number, count: number) => {
    for (let index = 0; index < count; index += 1)
      work.box(
        base,
        [to - from + (count - index) * 0.7, 0.05, 0.4 * (count - index)],
        [(from + to) / 2, 0.025 + index * 0.05, z + 0.2 * (count - index)],
      );
  };

  return {
    work,
    materials,
    ring,
    cornice,
    figures,
    statue,
    gable,
    arched,
    wall,
    pilaster,
    column,
    balustrade,
    roof,
    dome,
    drum,
    steps,
  };
};

export type Architect = ReturnType<typeof architect>;
