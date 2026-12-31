import {
  BufferAttribute,
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  MathUtils,
  type MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { MuseumId } from '@/content/artworks';

import { COLLECTIONS, type Exhibit } from './collections';
import { moulding, type Point, type Profile, surround, turned, Workshop } from './formes';
import type { Stream } from './flux';
import { createInterior, type Materials, type PlaceShade } from './matieres';
import { type Models, PEOPLE, WALKERS } from './modeles';
import { CEILINGS, ROOM } from './plafonds';
import { DOOR, doorway, type Dressing, gable, HALLS, threshold, vaulting } from './voutes';

export { DOOR };
export const HANG = 2.15;

const PLINTH_HEIGHT = 0.36;
const PARTITION = 0.03;
const GLOW = 15;

export const sideOf = (index: number) => (index % 2 ? -1 : 1);

const PICTURE_RAIL: Profile = [
  [0, 0],
  [0.03, 0.01],
  [0.05, 0.04],
  [0.03, 0.07],
  [0, 0.08],
];
const DADO_RAIL = PICTURE_RAIL.map(([out, up]) => [out * 0.65, up] as const);
const PLINTH: Profile = [
  [0, 0],
  [0.09, 0],
  [0.09, 0.3],
  [0.07, 0.34],
  [0.04, 0.37],
  [0.03, 0.42],
  [0, 0.42],
];
const FILLET: Profile = [
  [0, 0],
  [0.008, 0.025],
  [0.035, 0.025],
  [0.045, 0],
];
const POST: Profile = [
  [0, 0],
  [0.15, 0],
  [0.152, 0.008],
  [0.146, 0.018],
  [0.12, 0.026],
  [0.07, 0.036],
  [0.036, 0.052],
  [0.024, 0.076],
  [0.028, 0.086],
  [0.019, 0.096],
  [0.017, 0.44],
  [0.028, 0.448],
  [0.03, 0.458],
  [0.02, 0.468],
  [0.02, 0.482],
  [0.032, 0.49],
  [0.041, 0.506],
  [0.044, 0.524],
  [0.041, 0.542],
  [0.032, 0.558],
  [0.016, 0.568],
  [0, 0.571],
];

const barrier = (
  work: Workshop,
  { gold, velvet }: Materials,
  wide: number,
  [x, , middle]: Point,
) => {
  const posts = [-1, -1 / 3, 1 / 3, 1].map((share) => middle + (share * wide) / 2);
  posts.forEach((z, index) => {
    work.add(gold, turned(POST, 24), [x, 0, z]);
    const next = posts[index + 1];
    if (next === undefined) return;
    const rope = new CatmullRomCurve3([
      new Vector3(x, 0.475, z + 0.03),
      new Vector3(x, 0.4, z + (next - z) * 0.22),
      new Vector3(x, 0.35, (z + next) / 2),
      new Vector3(x, 0.4, next - (next - z) * 0.22),
      new Vector3(x, 0.475, next - 0.03),
    ]);
    work.add(velvet, new TubeGeometry(rope, 28, 0.019, 10));
  });
};

const bench = (work: Workshop, { leather, iron }: Materials, [x, , z]: Point) => {
  for (const cushion of [-0.62, 0, 0.62])
    work.add(leather, new RoundedBoxGeometry(0.62, 0.13, 0.6, 4, 0.045), [x, 0.42, z + cushion]);
  work.box(iron, [0.5, 0.04, 1.86], [x, 0.335, z]);
  for (const foot of [-0.8, 0.8])
    for (const side of [-0.2, 0.2]) work.box(iron, [0.05, 0.33, 0.05], [x + side, 0.165, z + foot]);
};

const spotlights = (
  work: Workshop,
  { iron, lamp }: Materials,
  [track, hung, middle]: Point,
  side: number,
) => {
  work.box(iron, [0.05, 0.05, 6], [track, hung, middle]);
  for (const along of [-2.2, -0.75, 0.75, 2.2]) {
    const [head, lens] = [
      new CylinderGeometry(0.06, 0.075, 0.26, 20),
      new CylinderGeometry(0.056, 0.056, 0.01, 20),
    ];
    lens.translate(0, -0.131, 0);
    for (const piece of [head, lens]) piece.rotateZ(side * 0.85);
    const at: Point = [track, hung - 0.2, middle + along];
    work.add(iron, head, at).add(lamp, lens, at);
    work.box(iron, [0.025, 0.2, 0.025], [track, at[1] + 0.1, middle + along]);
  }
};

const egg = (long: number, tall: number, deep: number) =>
  new SphereGeometry(1, 6, 5).scale(long, tall, deep);

const ENRICHMENT = [
  { every: 0.17, out: 0.135, down: 0.345, carve: () => new BoxGeometry(0.09, 0.075, 0.07) },
  { every: 0.13, out: 0.165, down: 0.262, carve: () => egg(0.046, 0.05, 0.05) },
  { every: 0.34, out: 0.265, down: 0.135, carve: () => new BoxGeometry(0.12, 0.05, 0.11) },
  { every: 0.34, out: 0.225, down: 0.165, carve: () => egg(0.05, 0.035, 0.05) },
];

const enrich = (work: Workshop, skin: MeshStandardMaterial, far: number) => {
  const { width, height, length } = ROOM;
  for (const { every, out, down, carve } of ENRICHMENT) {
    for (let z = 0.8; z < length - 0.7; z += every)
      for (const flank of [-1, 1])
        work.add(skin, carve().rotateY(Math.PI / 2), [
          flank * (width / 2 - out),
          height - down,
          far + z,
        ]);
    for (let x = 0.5 - width / 2; x < width / 2 - 0.45; x += every)
      work.add(skin, carve(), [x, height - down, far + out]);
  }
};

const showcase = (
  work: Workshop,
  { gold, iron, plaster, glass, lamp }: Materials,
  [x, , z]: Point,
) => {
  work.box(iron, [0.72, 0.08, 0.72], [x, 0.04, z]);
  work.box(plaster, [0.8, 0.84, 0.8], [x, 0.5, z]);
  work.box(gold, [0.83, 0.02, 0.83], [x, 0.93, z]);
  work.box(glass, [0.78, 0.86, 0.78], [x, 1.37, z]);
  work.box(gold, [0.8, 0.03, 0.8], [x, 1.815, z]);
  work.box(lamp, [0.6, 0.006, 0.6], [x, 1.794, z]);
  for (const [dx, dz] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const)
    work.box(gold, [0.01, 0.87, 0.01], [x + dx * 0.39, 1.37, z + dz * 0.39]);
};

const FACE = { left: 0, right: 1, far: 2, near: 3, floor: 4, ceiling: 5 };
const CROWN = 8;

const faceOf = (x: number, y: number, z: number, side: number) => {
  if (Math.abs(y) > Math.max(Math.abs(x), Math.abs(z))) return y > 0 ? FACE.floor : FACE.ceiling;
  if (Math.abs(x) > Math.abs(z)) return x * side > 0 ? FACE.left : FACE.right;
  return z > 0 ? FACE.far : FACE.near;
};

const bakedUv = (side: number, middle: number) => (geometry: BufferGeometry) => {
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const uv = new Float32Array(position.count * 2);
  for (let corner = 0; corner < position.count; corner += 3) {
    const facing = (axis: number) =>
      [0, 1, 2].reduce((total, next) => total + normal.getComponent(corner + next, axis), 0);
    const face = faceOf(facing(0), facing(1), facing(2), side);
    for (let next = corner; next < corner + 3; next += 1) {
      const wide = (position.getX(next) * side) / ROOM.width + 0.5;
      const deep = (position.getZ(next) - middle) / ROOM.length + 0.5;
      const u = face < FACE.far ? deep : wide;
      const v = face < FACE.floor ? position.getY(next) / CROWN : deep;
      uv[next * 2] = ((face % 3) + 0.02 + 0.96 * MathUtils.clamp(u, 0, 1)) / 3;
      uv[next * 2 + 1] = (Math.floor(face / 3) + 0.02 + 0.96 * MathUtils.clamp(v, 0, 1)) / 2;
    }
  }
  geometry.setAttribute('uv1', new BufferAttribute(uv, 2));
};

const pedestal = (work: Workshop, { marble }: Materials, [x, , z]: Point) => {
  work.box(marble, [0.52, 1, 0.52], [x, 0.5, z]);
  work.box(marble, [0.62, 0.08, 0.62], [x, 1.04, z]);
  work.box(marble, [0.62, 0.12, 0.62], [x, 0.06, z]);
};

const tinted = (material: MeshStandardMaterial, color: number) => {
  const copy = material.clone();
  copy.color.set(color);
  return copy;
};

const besideDoor = (museum: MuseumId) => ROOM.width / 2 - DOOR.width / 2 - HALLS[museum].casing;

const lining = (
  work: Workshop,
  museum: MuseumId,
  look: Dressing,
  fabric: MeshStandardMaterial,
  far: number,
) => {
  const { width, height, length } = ROOM;
  const { classical, cornice, dado, panel } = HALLS[museum];
  const { plaster, marble, gold, accent, trim } = look;
  const [front, middle] = [far + PARTITION, far + length / 2];
  const beside = besideDoor(museum);
  const ledge = height - Math.max(...cornice.profile.map(([, up]) => up));
  const crown = look[cornice.skin];
  const skirt = (long: number, at: Point, facing?: 'left' | 'right') => {
    work.add(marble, moulding(PLINTH, long, facing), at);
    if (!dado) return;
    const [x, , z] = at;
    work.box(accent, facing ? [0.04, 0.62, long] : [long, 0.62, 0.04], [x, 0.7, z]);
    work.add(trim, moulding(DADO_RAIL, long, facing), [x, 1, z]);
  };
  for (const flank of [-1, 1]) {
    const facing = flank < 0 ? 'left' : 'right';
    const edge = (flank * width) / 2;
    const flat = new PlaneGeometry(length, height);
    flat.rotateY((-flank * Math.PI) / 2);
    work.add(fabric, flat, [edge, height / 2, middle]);
    work.add(crown, moulding(cornice.profile, length, facing), [edge, ledge, middle]);
    skirt(length, [edge, 0, middle], facing);
    skirt(beside, [(flank * (width - beside)) / 2, 0, front]);
    if (panel) {
      const tall = height - 1.65;
      work.add(gold, surround(panel.wide, tall, FILLET), [flank * panel.at, 0.7 + tall / 2, front]);
    }
    if (!classical) continue;
    work.add(gold, moulding(PICTURE_RAIL, length, facing), [edge, height - 0.75, middle]);
    for (const z of [0.35, length - 0.72]) {
      work.box(plaster, [0.14, height - 0.9, 0.62], [edge - flank * 0.07, height / 2, far + z]);
      work.box(gold, [0.2, 0.09, 0.74], [edge - flank * 0.1, height - 0.56, far + z]);
      work.box(plaster, [0.2, 0.2, 0.7], [edge - flank * 0.1, height - 0.7, far + z]);
      work.box(marble, [0.22, 0.46, 0.76], [edge - flank * 0.11, 0.23, far + z]);
    }
  }
  work.add(crown, moulding(cornice.profile, width), [0, ledge, front]);
  if (classical) {
    enrich(work, crown, far);
    work.add(gold, moulding(PICTURE_RAIL, width), [0, height - 0.75, front]);
  }
};

const chain = (work: Workshop, museum: MuseumId, { gold }: Dressing, far: number) => {
  const { lustre } = HALLS[museum];
  const { height: ceiling, glass } = CEILINGS[museum];
  if (!lustre) return;
  const top = ceiling(0) + (glass.between ? 1.4 : 0);
  work.box(gold, [0.03, top - lustre + 0.2, 0.03], [0, (top + lustre) / 2, far + 3.6]);
};

const inlay = (work: Workshop, floor: MeshStandardMaterial, middle: number) => {
  const { width, length } = ROOM;
  const strip = floor.clone();
  strip.color.multiplyScalar(0.42);
  for (const [margin, thick] of [
    [0.5, 0.09],
    [0.68, 0.03],
  ] as const) {
    for (const flank of [-1, 1])
      work.box(
        strip,
        [thick, 0.004, length - margin * 2],
        [flank * (width / 2 - margin), 0, middle],
      );
    for (const end of [-1, 1])
      work.box(
        strip,
        [width - margin * 2, 0.004, thick],
        [0, 0, middle + end * (length / 2 - margin)],
      );
  }
};

const enclose = (
  work: Workshop,
  museum: MuseumId,
  look: Dressing,
  [floor, fabric, vault]: readonly [
    MeshStandardMaterial,
    MeshStandardMaterial,
    MeshStandardMaterial,
  ],
  far: number,
  isLast: boolean,
) => {
  const { width, length } = ROOM;
  const { classical, cornice } = HALLS[museum];
  const [front, middle] = [far + PARTITION, far + length / 2];
  const ground = new PlaneGeometry(width, length);
  ground.rotateX(-Math.PI / 2);
  work.add(floor, ground, [0, 0, middle]);
  work.add(fabric, gable(museum, !isLast), [0, 0, front]);
  threshold(work, museum, look, fabric, far + length);
  if (!isLast || cornice.skin !== 'plaster' || classical) doorway(work, museum, look, front);
  vaulting(work, museum, vault, look, far);
  lining(work, museum, look, fabric, far);
  chain(work, museum, look, far);
  inlay(work, floor, middle);
  if (isLast)
    work.add(look.marble, moulding(PLINTH, width - besideDoor(museum) * 2), [0, 0, front]);
  else work.box(look.marble, [DOOR.width, 0.012, 0.5], [0, 0.004, far - 0.25]);
};

const pick = <Name>(names: readonly [Name, ...Name[]], index: number): Name =>
  names[index % names.length] ?? names[0];

export interface SidePicture {
  id: string;
  size: [number, number];
  at: Point;
  turn: number;
}

export const buildRoom = async (
  museum: MuseumId,
  index: number,
  isLast: boolean,
  painting: [number, number],
  neighbours: readonly { id: string; ratio: number }[],
  materials: Materials,
  models: Models,
  shade: PlaceShade,
  stream: Stream,
): Promise<{ room: Group; furniture: Group; pictures: SidePicture[] }> => {
  const { width, length } = ROOM;
  const far = -(index + 1) * length;
  const middle = far + length / 2;
  const side = sideOf(index);
  const baked = stream.photo(`lumieres/${museum}`, {
    colour: true,
    flipped: true,
    fine: true,
  });
  baked.channel = 1;
  const lit = (material: MeshStandardMaterial, matte = false) => {
    const own = material.clone();
    own.lightMap = baked;
    own.lightMapIntensity = GLOW;
    own.vertexColors = false;
    if (matte) {
      own.normalScale.setScalar(0.25);
      own.roughnessMap = null;
      own.roughness = 0.92;
    }
    return own;
  };
  const { walls, stands, treasure } = COLLECTIONS[museum];
  const { classical, lustre, panel } = HALLS[museum];
  const { height: ceiling, glass } = CEILINGS[museum];
  const interior = createInterior(COLLECTIONS[museum], stream);
  const [plaster, marble, gold] = [
    lit(materials.plaster, true),
    lit(materials.marble),
    lit(materials.gold),
  ];
  const [floor, fabric] = [lit(interior.floor), lit(interior.fabric)];
  const own: Dressing = {
    ...materials,
    plaster,
    marble,
    gold,
    trim: tinted(plaster, HALLS[museum].trim),
    accent: tinted(classical ? marble : plaster, HALLS[museum].accent),
    timber: tinted(plaster, 0x4d3b2f),
  };
  const work = new Workshop();

  const vault = interior.panels ? lit(interior.panels) : plaster;
  enclose(work, museum, own, [floor, fabric, vault], far, isLast);
  const seat: Point = [-side * 2.9, 0, middle + 4.4];
  barrier(work, own, Math.min(painting[0] + 0.8, 5), [side * (width / 2 - 0.95), 0, middle]);
  bench(work, own, seat);
  const track = Math.min(glass.to, 2.9);
  spotlights(work, own, [side * track, ceiling(track) - 0.26, middle], side);

  const pictures = neighbours.slice(0, 2).map(({ id, ratio }, order): SidePicture => {
    const tall = Math.min(1.9, 2.2 / ratio);
    return {
      id,
      size: [tall * ratio, tall],
      at: [(-side * width) / 2, HANG, middle + (order ? 2.9 : -2.9)],
      turn: (side * Math.PI) / 2,
    };
  });
  const sculptures = [-1, 1].map((flank): Point => [flank * (width / 2 - 0.75), 0, far + 0.75]);
  if (isLast) sculptures.push([0, 0, far + 0.75]);
  for (const at of sculptures) pedestal(work, own, at);
  const display: Point = [side * 4.7, 0, middle + 5.8];
  showcase(work, own, display);
  const show = (
    {
      name,
      plinth,
      up = plinth ? PLINTH_HEIGHT : 0,
      out = 0,
      aside = 0,
      turn = 0,
      size = 1,
    }: Exhibit,
    at: Point,
  ) => models.place(name, [at[0] + aside, at[1] + up, at[2] + out], turn, size);
  const alcoves = walls.flatMap((exhibits, order) => {
    const x = (order ? 1 : -1) * (panel?.at ?? 3.7);
    for (const { plinth, out = 0 } of exhibits)
      if (plinth)
        for (const [wide, tall] of [
          [1.3, PLINTH_HEIGHT],
          [1.42, 0.1],
        ] as const)
          work.box(marble, [wide, tall, wide], [x, tall / 2, far + out]);
    return exhibits.map((exhibit) => show(exhibit, [x, 0, far]));
  });

  const room = await work.build(bakedUv(side, middle));
  const furniture = new Group();
  room.add(furniture);
  const hang = (size: [number, number], at: Point, turn: number) => {
    const frame = models.frame(size, at);
    frame.rotation.y = turn;
    furniture.add(frame);
  };
  hang(painting, [(side * width) / 2, HANG, middle], (-side * Math.PI) / 2);
  for (const { size, at, turn } of pictures) hang(size, at, turn);
  const watching = pick(PEOPLE, index * 2 + 2);
  const strolling = pick(WALKERS, index);
  const viewer = middle - side * (painting[0] / 2 + 1.9);
  furniture.add(
    ...sculptures.flatMap(([x, , z], order) => {
      const stand = stands[order];
      return stand ? [show({ ...stand, turn: Math.atan2(-x, 3) }, [x, 1.08, z])] : [];
    }),
    ...alcoves,
    ...(lustre ? [models.place('lustre', [0, lustre, far + 3.6], 0)] : []),
    models.place(treasure.name, [display[0], 0.94, display[2]], treasure.turn, treasure.size),
    models.wander(strolling, [-side * 4.2, side * 2.6], [-side * 4.2, 0, middle - 2.9]),
    models.place(watching, [side * 4.2, 0, viewer], (side * Math.PI) / 2),
    shade(1.2, 2.5, seat),
  );
  return { room, furniture, pictures };
};
