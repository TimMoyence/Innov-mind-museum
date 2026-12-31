import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  type Material,
  type MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { MuseumId } from '@/content/artworks';

import { type Architect, architect, mirrored, series } from './architecture';
import {
  moulding,
  outline,
  type Point,
  type Profile,
  surround,
  turned,
  type Workshop,
} from './formes';
import type { Materials } from './matieres';
import { CEILINGS, ROOM } from './plafonds';

export const DOOR = { width: 2.4, height: 3.8 };
const REVEAL = 0.36;
const HALF = ROOM.width / 2;

export interface Dressing extends Materials {
  trim: MeshStandardMaterial;
  accent: MeshStandardMaterial;
  timber: MeshStandardMaterial;
}

const GRAND: Profile = [
  [0, 0],
  [0.05, 0],
  [0.05, 0.08],
  [0.09, 0.12],
  [0.11, 0.2],
  [0.2, 0.26],
  [0.22, 0.34],
  [0.32, 0.38],
  [0.32, 0.46],
  [0.36, 0.5],
  [0, 0.5],
];
const MODEST: Profile = [
  [0, 0],
  [0.05, 0.01],
  [0.07, 0.09],
  [0.15, 0.15],
  [0.17, 0.26],
  [0, 0.26],
];
const LINE: Profile = [
  [0, 0],
  [0.03, 0],
  [0.03, 0.07],
  [0, 0.07],
];

interface Hall {
  arch?: boolean;
  trim: number;
  accent: number;
  casing: number;
  cornice: { profile: Profile; skin: 'plaster' | 'trim' | 'timber' };
  panel?: { wide: number; at: number };
  classical?: boolean;
  dado?: boolean;
  lustre?: number;
}

export const HALLS: Record<MuseumId, Hall> = {
  louvre: {
    trim: 0xe9e3d6,
    accent: 0x7c4a42,
    casing: 0.32,
    cornice: { profile: GRAND, skin: 'plaster' },
    panel: { wide: 3, at: 3.85 },
    classical: true,
    lustre: 6.1,
  },
  'national-gallery': {
    arch: true,
    trim: 0xe9e3d6,
    accent: 0x9ba5a4,
    casing: 0.26,
    cornice: { profile: GRAND, skin: 'plaster' },
    panel: { wide: 3.1, at: 3.8 },
    classical: true,
    lustre: 5.9,
  },
  rijksmuseum: {
    arch: true,
    trim: 0xc9bb9c,
    accent: 0x74503f,
    casing: 0.5,
    cornice: { profile: MODEST, skin: 'trim' },
    dado: true,
  },
  'hamburger-kunsthalle': {
    trim: 0xf1efe9,
    accent: 0xf1efe9,
    casing: 0.06,
    cornice: { profile: LINE, skin: 'plaster' },
  },
  uffizi: {
    trim: 0x8d9290,
    accent: 0x7d8281,
    casing: 0.32,
    cornice: { profile: MODEST, skin: 'timber' },
  },
  prado: {
    arch: true,
    trim: 0xe6dac4,
    accent: 0xa8a48e,
    casing: 0.26,
    cornice: { profile: GRAND, skin: 'trim' },
    classical: true,
    dado: true,
    lustre: 6.5,
  },
};

const CASING: Profile = [
  [0, -0.02],
  [0, 0.06],
  [0.05, 0.1],
  [0.1, 0.1],
  [0.13, 0.07],
  [0.2, 0.07],
  [0.24, 0.12],
  [0.3, 0.13],
  [0.32, 0],
];
const SHELF: Profile = [
  [0, 0],
  [0.05, 0.02],
  [0.08, 0.1],
  [0.2, 0.14],
  [0.22, 0.2],
  [0, 0.2],
];
const COFFER: Profile = [
  [0, 0.012],
  [0.05, 0.012],
  [0.07, 0.05],
  [0.13, 0.05],
  [0.16, 0.1],
  [0.22, 0.1],
];
const BOSS: Profile = [
  [0, -0.1],
  [0.14, -0.08],
  [0.24, 0],
  [0.24, 0.08],
];

const opening = (arch: boolean, grow = 0): [number, number][] => {
  const half = DOOR.width / 2 + grow;
  const top = DOOR.height + grow;
  if (!arch)
    return [
      [-half, 0],
      [-half, top],
      [half, top],
      [half, 0],
    ];
  const spring = DOOR.height - DOOR.width / 2;
  return [
    [-half, 0],
    ...series(Math.PI, 0, 25).map((angle): [number, number] => [
      half * Math.cos(angle),
      spring + half * Math.sin(angle),
    ]),
    [half, 0],
  ];
};

const pierced = (points: readonly [number, number][], hole?: readonly [number, number][]) => {
  const shape = outline(points);
  if (hole) shape.holes.push(new Path(outline(hole).getPoints()));
  return shape;
};

export const gable = (museum: MuseumId, open: boolean): ShapeGeometry => {
  const { height } = CEILINGS[museum];
  const top = series(HALF, -HALF, 49).map((x): [number, number] => [x, height(Math.abs(x))]);
  return new ShapeGeometry(
    pierced(
      [[-HALF, 0], [HALF, 0], ...top],
      open ? opening(HALLS[museum].arch === true) : undefined,
    ),
  );
};

export const threshold = (
  work: Workshop,
  museum: MuseumId,
  { trim }: Dressing,
  fabric: Material,
  near: number,
) => {
  const arch = HALLS[museum].arch === true;
  const behind = gable(museum, true);
  behind.rotateY(Math.PI);
  work.add(fabric, behind, [0, 0, near - REVEAL]);
  const jamb = pierced(opening(false, 0.16), opening(arch));
  work.add(trim, new ExtrudeGeometry(jamb, { depth: REVEAL - 0.01, bevelEnabled: false }), [
    0,
    0,
    near - REVEAL,
  ]);
};

const quoins = (work: Workshop, [first, second]: readonly [Material, Material], z: number) => {
  const [half, spring] = [DOOR.width / 2, DOOR.height - DOOR.width / 2];
  const blocks = 13;
  const angle = (at: number) => Math.PI - (at / blocks) * Math.PI;
  for (let block = 0; block < blocks; block += 1) {
    const [from, to] = [angle(block), angle(block + 1)];
    const reach = block % 2 ? 0.36 : 0.5;
    const wedge = new Shape();
    wedge.absarc(0, 0, half + reach, from, to, true);
    wedge.absarc(0, 0, half, to, from, false);
    work.add(
      block % 2 ? second : first,
      new ExtrudeGeometry(wedge, {
        depth: 0.085,
        bevelSize: 0.014,
        bevelOffset: -0.014,
        bevelThickness: 0.015,
        bevelSegments: 2,
        curveSegments: 4,
      }),
      [0, spring, z],
    );
  }
  for (const side of [-1, 1])
    for (let course = 0; course < 7; course += 1) {
      const [wide, tall] = [course % 2 ? 0.36 : 0.5, spring / 7];
      work.add(course % 2 ? second : first, new RoundedBoxGeometry(wide, tall, 0.1, 2, 0.014), [
        side * (half + wide / 2),
        (course + 0.5) * tall,
        z + 0.05,
      ]);
    }
};

const portal = (work: Workshop, { trim }: Dressing, z: number) => {
  work.add(trim, surround(DOOR.width, DOOR.height * 2, CASING), [0, 0, z]);
  work.box(trim, [DOOR.width + 0.64, 0.12, 0.1], [0, DOOR.height + 0.36, z + 0.05]);
  work.add(trim, moulding(SHELF, DOOR.width + 0.9), [0, DOOR.height + 0.4, z]);
};

const DOORWAYS: Record<MuseumId, (plan: Architect, look: Dressing, z: number) => void> = {
  louvre: ({ work, column, gable: pediment }, look, z) => {
    portal(work, look, z);
    for (const x of mirrored([1.82])) column([x, 0, z + 0.4], 3.9, 0.17);
    work.box(look.plaster, [4.3, 0.2, 0.62], [0, 4, z + 0.32]);
    work.box(look.gold, [4.36, 0.04, 0.66], [0, 4.12, z + 0.32]);
    pediment(4.5, 0.62, 0.5, [0, 4.14, z + 0.06]);
  },
  'national-gallery': ({ work, column, arched }, { trim }, z) => {
    arched(0, 0, DOOR.width, DOOR.height, z, 0.02);
    for (const x of mirrored([1.78])) {
      column([x, 0, z + 0.26], 2.54, 0.15, 'doric');
      work.box(trim, [0.98, 0.24, 0.52], [x - Math.sign(x) * 0.12, 2.66, z + 0.26]);
      work.box(trim, [1.06, 0.06, 0.6], [x - Math.sign(x) * 0.12, 2.81, z + 0.28]);
    }
  },
  rijksmuseum: ({ work, column }, { accent, trim }, z) => {
    quoins(work, [trim, accent], z);
    for (const x of mirrored([5.66])) column([x, 0, z + 0.36], ROOM.height - 0.4, 0.2);
  },
  'hamburger-kunsthalle': ({ work }, { iron }, z) => {
    for (const side of [-1, 1])
      work.box(iron, [0.05, DOOR.height, 0.16], [side * (DOOR.width / 2 + 0.02), 1.9, z + 0.04]);
    work.box(iron, [DOOR.width + 0.09, 0.05, 0.16], [0, DOOR.height + 0.02, z + 0.04]);
  },
  uffizi: ({ work }, look, z) => {
    portal(work, look, z);
    work.add(look.trim, moulding(SHELF, DOOR.width + 1.3), [0, DOOR.height + 0.62, z]);
    for (const side of [-1, 1])
      work.box(look.trim, [0.18, 0.5, 0.22], [side * (DOOR.width / 2 + 0.44), 4.02, z + 0.1]);
  },
  prado: ({ work, column, arched }, { accent, trim }, z) => {
    arched(0, 0, DOOR.width, DOOR.height, z, 0.02);
    for (const x of mirrored([1.98])) {
      column([x, 0, z + 0.38], 3.5, 0.2, 'ionic');
      work.box(accent, [0.6, 0.52, 0.64], [x, 3.76, z + 0.34]);
    }
    work.box(trim, [4.8, 0.2, 0.72], [0, 4.12, z + 0.36]);
    work.box(trim, [4.96, 0.08, 0.84], [0, 4.26, z + 0.42]);
  },
};

export const doorway = (work: Workshop, museum: MuseumId, look: Dressing, z: number) => {
  const plan = (carved: MeshStandardMaterial) =>
    architect(work, { ...look, stone: look.plaster, carved }, () => 0);
  DOORWAYS[museum]({ ...plan(look.trim), column: plan(look.accent).column }, look, z);
};

const sheet = (
  height: (away: number) => number,
  [from, to]: readonly [number, number],
  [start, end]: readonly [number, number],
  lift = 0,
): BufferGeometry => {
  const geometry = new PlaneGeometry(to - from, end - start, 16, 1);
  geometry.rotateX(Math.PI / 2);
  geometry.translate((from + to) / 2, 0, (start + end) / 2);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index += 1)
    positions.setY(index, height(Math.min(HALF, Math.abs(positions.getX(index)))) + lift);
  geometry.computeVertexNormals();
  return geometry;
};

const rib = (height: (away: number) => number, drop: number, depth: number): BufferGeometry => {
  const steps = series(-HALF, HALF, 41);
  const above = steps.map((x): [number, number] => [x, height(Math.abs(x))]);
  const below = steps.toReversed().map((x): [number, number] => [x, height(Math.abs(x)) - drop]);
  return new ExtrudeGeometry(outline([...above, ...below]), { depth, bevelEnabled: false });
};

const rosette = (): BufferGeometry[] => [
  new SphereGeometry(0.045, 8, 6),
  ...Array.from({ length: 8 }, (_, petal) => {
    const leaf = new SphereGeometry(0.06, 6, 4);
    leaf.scale(1.35, 0.42, 0.72);
    leaf.translate(0.115, 0, 0);
    leaf.rotateY((petal * Math.PI) / 4);
    return leaf;
  }),
];

const bars = (
  work: Workshop,
  material: Material,
  height: (away: number) => number,
  { across, along, thick }: { across: readonly number[]; along: number; thick: number },
  [start, end]: readonly [number, number],
) => {
  const reach = Math.max(...across.map(Math.abs));
  for (const x of across)
    work.box(material, [thick, 0.09, end - start], [x, height(Math.abs(x)), (start + end) / 2]);
  for (let z = start + along; z < end - 0.1; z += along)
    work.box(material, [reach * 2, 0.07, thick], [0, height(reach) + 0.01, z]);
};

const VAULTS: Record<MuseumId, (work: Workshop, look: Dressing, far: number) => void> = {
  louvre: (work, { plaster, gold, iron }, far) => {
    const { height, glass } = CEILINGS.louvre;
    const end = far + ROOM.length;
    bars(work, iron, height, { across: series(-1.95, 1.95, 5), along: 1, thick: 0.035 }, [
      far,
      end,
    ]);
    for (const side of [-1, 1]) {
      const edge = side * glass.to;
      work.box(plaster, [0.34, 0.3, ROOM.length], [edge, height(0) - 0.08, far + 7]);
      work.box(gold, [0.12, 0.07, ROOM.length], [edge - side * 0.16, height(0) - 0.24, far + 7]);
      work.box(gold, [0.06, 0.06, ROOM.length], [edge + side * 0.2, height(0) - 0.2, far + 7]);
    }
    for (let z = 0; z < ROOM.length; z += 2)
      work.add(plaster, rib(height, 0.12, 0.22), [0, 0, far + z]);
    coffers(work, height, [gold, gold], { rows: [4.55], wide: 1.3, long: 1.3, every: 2 }, far);
  },
  'national-gallery': (work, { plaster, gold, daylight, trim }, far) => {
    const { height, glass } = CEILINGS['national-gallery'];
    const [start = 0, end = 0] = glass.between ?? [];
    const [middle, top, radius] = [far + (start + end) / 2, height(0), glass.to];
    const corners = (reach: number) =>
      Array.from({ length: 8 }, (_, corner): [number, number] => {
        const angle = ((corner + 0.5) * Math.PI) / 4;
        const out = reach / Math.cos(Math.PI / 8);
        return [out * Math.cos(angle), out * Math.sin(angle)];
      });
    const lap = radius + 0.05;
    const square: [number, number][] = [
      [-lap, -lap],
      [lap, -lap],
      [lap, lap],
      [-lap, lap],
    ];
    const spandrels = new ShapeGeometry(pierced(square, corners(radius - 0.12)));
    spandrels.rotateX(Math.PI / 2);
    work.add(trim, spandrels, [0, top - 0.01, middle]);
    for (let face = 0; face < 8; face += 1) {
      const turn = (face * Math.PI) / 4;
      const long = 2 * radius * Math.tan(Math.PI / 8);
      const put = (material: Material, size: Point, out: number, up: number, aside = 0) => {
        const piece = new BoxGeometry(...size);
        piece.translate(aside, up, out);
        piece.rotateY(turn);
        work.add(material, piece, [0, top, middle]);
      };
      put(daylight, [long, 1, 0.03], radius, 0.75);
      put(trim, [long + 0.1, 0.3, 0.2], radius, 0.12);
      put(trim, [long + 0.1, 0.26, 0.24], radius, 1.32);
      put(gold, [long, 0.05, 0.05], radius - 0.12, 0.27);
      for (const aside of [-long / 2, 0, long / 2]) put(trim, [0.1, 1.2, 0.14], radius, 0.7, aside);
    }
    const lid = new ShapeGeometry(outline(corners(radius + 0.1)));
    lid.rotateX(Math.PI / 2);
    work.add(plaster, lid, [0, top + 1.45, middle]);
    for (const x of mirrored([3.4]))
      for (const z of [2.4, 7, 11.6]) {
        const field = surround(2.2, 3.4, COFFER);
        field.rotateX(Math.PI / 2);
        work.add(plaster, field, [x, top - 0.015, far + z]);
      }
    for (const z of [7.4, 11.6]) {
      const field = surround(3.2, 3.2, COFFER);
      field.rotateX(Math.PI / 2);
      work.add(plaster, field, [0, top - 0.015, far + z]);
    }
  },
  rijksmuseum: (work, { gold, trim, accent, iron }, far) => {
    const { height, glass } = CEILINGS.rijksmuseum;
    const bay = ROOM.length / 3;
    bars(work, iron, height, { across: [-0.55, 0, 0.55], along: 0.78, thick: 0.04 }, [
      far,
      far + 14,
    ]);
    for (const side of [-1, 1])
      work.box(trim, [0.16, 0.22, 14], [side * glass.to, height(glass.to) - 0.05, far + 7]);
    const blocks = series(-HALF, HALF, 27);
    for (let order = 0; order < 4; order += 1) {
      const z = far + Math.min(order * bay, ROOM.length - 0.42);
      blocks.slice(1).forEach((to, index) => {
        const from = blocks[index] ?? to;
        const wedge = outline([
          [from, height(Math.abs(from))],
          [to, height(Math.abs(to))],
          [to, height(Math.abs(to)) - 0.24],
          [from, height(Math.abs(from)) - 0.24],
        ]);
        const block = new ExtrudeGeometry(wedge, { depth: 0.42, bevelEnabled: false });
        work.add(index % 2 ? trim : accent, block, [0, 0, z]);
      });
      if (order > 2) continue;
      for (const lean of [-1, 1]) {
        const line = series(-HALF, HALF, 33).map(
          (x) =>
            new Vector3(
              x,
              height(Math.abs(x)) - 0.06,
              far + bay * (order + 0.5) + (lean * x * (bay - 0.24)) / ROOM.width,
            ),
        );
        work.add(trim, new TubeGeometry(new CatmullRomCurve3(line), 36, 0.085, 6));
      }
      work.add(gold, turned(BOSS, 12), [0, height(0) - 0.12, far + bay * (order + 0.5)]);
    }
  },
  'hamburger-kunsthalle': (work, { plaster }, far) => {
    const { height, glass } = CEILINGS['hamburger-kunsthalle'];
    const across = series(-glass.to, glass.to, 9);
    bars(work, plaster, height, { across, along: 1.1, thick: 0.05 }, [far, far + ROOM.length]);
    for (const side of [-1, 1])
      work.box(plaster, [0.2, 0.16, 14], [side * (glass.to + 0.06), height(0) - 0.04, far + 7]);
  },
  uffizi: (work, { timber, iron }, far) => {
    const { height } = CEILINGS.uffizi;
    for (let z = 0.3; z < ROOM.length - 0.1; z += 0.62)
      work.add(timber, rib(height, 0.11, 0.09), [0, 0, far + z]);
    for (const x of mirrored([1.2, 2.8, 4.4]))
      work.box(timber, [0.17, 0.2, ROOM.length], [x, height(Math.abs(x)) - 0.2, far + 7]);
    work.box(timber, [0.2, 0.3, ROOM.length], [0, height(0) - 0.2, far + 7]);
    for (const z of [2.2, 5.4, 8.6, 11.8]) {
      const under = (away: number) => height(away) - 0.28;
      work.add(timber, rib(under, 0.26, 0.24), [0, 0, far + z]);
      work.box(timber, [ROOM.width, 0.3, 0.26], [0, ROOM.height + 0.06, far + z + 0.12]);
      work.box(timber, [0.24, 1.7, 0.24], [0, ROOM.height + 1.05, far + z + 0.12]);
      for (const up of [-0.05, 0.3])
        work.box(iron, [0.27, 0.05, 0.29], [0, ROOM.height + up, far + z + 0.12]);
      for (const side of [-1, 1]) {
        const strut = new BoxGeometry(2.5, 0.17, 0.18);
        strut.rotateZ(side * 0.42);
        work.add(timber, strut, [side * 1.25, ROOM.height + 0.86, far + z + 0.12]);
        const corbel = new BoxGeometry(0.75, 0.22, 0.22);
        work.add(timber, corbel, [side * 5.66, ROOM.height - 0.18, far + z + 0.12]);
      }
    }
  },
  prado: (work, { plaster, gold, trim, iron }, far) => {
    const { height, glass } = CEILINGS.prado;
    bars(work, iron, height, { across: [-0.6, 0, 0.6], along: 0.7, thick: 0.035 }, [far, far + 14]);
    for (const side of [-1, 1])
      work.box(trim, [0.2, 0.24, 14], [side * (glass.to + 0.04), height(glass.to) - 0.06, far + 7]);
    for (const z of [0, 4.55, 9.1, 13.55]) work.add(trim, rib(height, 0.16, 0.45), [0, 0, far + z]);
    const rows = { rows: [1.95, 3.1, 4.15, 5], wide: 0.72, long: 0.78, every: 1.14 };
    coffers(work, height, [plaster, gold], rows, far);
  },
};

function coffers(
  work: Workshop,
  height: (away: number) => number,
  [frame, leaf]: readonly [Material, Material],
  { rows, wide, long, every }: { rows: number[]; wide: number; long: number; every: number },
  far: number,
) {
  for (const x of mirrored(rows)) {
    const away = Math.abs(x);
    const lean = Math.sign(x) * Math.atan((height(away + 0.05) - height(away - 0.05)) / 0.1);
    for (let z = every / 2 + 0.11; z < ROOM.length; z += every) {
      const field = surround(wide, long, COFFER);
      field.rotateX(Math.PI / 2);
      const flowers = away === rows[Math.min(1, rows.length - 1)] ? rosette() : [];
      for (const [material, piece] of [
        [frame, field],
        ...flowers.map((petal) => [leaf, petal] as const),
      ] as const) {
        piece.rotateZ(lean);
        work.add(material, piece, [x, height(away) - 0.015, far + z]);
      }
    }
  }
}

export const vaulting = (
  work: Workshop,
  museum: MuseumId,
  skin: Material,
  look: Dressing,
  far: number,
) => {
  const { height, glass } = CEILINGS[museum];
  const { from, to } = glass;
  const whole = [far, far + ROOM.length] as const;
  const [start, end] = glass.between ?? [0, ROOM.length];
  for (const side of [-1, 1]) {
    const span = (low: number, high: number) =>
      side < 0 ? ([-high, -low] as const) : ([low, high] as const);
    work.add(skin, sheet(height, span(to, HALF), whole));
    if (from) work.add(skin, sheet(height, span(0, from), whole));
    if (!glass.between) work.add(look.daylight, sheet(height, span(from, to), whole, 0.02));
  }
  if (glass.between) {
    if (start) work.add(skin, sheet(height, [-to, to], [far, far + start]));
    if (end < ROOM.length) work.add(skin, sheet(height, [-to, to], [far + end, whole[1]]));
  }
  VAULTS[museum](work, look, far);
};
