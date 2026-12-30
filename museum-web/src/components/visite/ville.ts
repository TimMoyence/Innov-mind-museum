import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  type Material,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

import type { MuseumId } from '@/content/artworks';

import { breathe } from './flux';
import { architect, type Opening, series } from './architecture';
import {
  moulding,
  outline,
  type Point,
  type Profile,
  relief,
  rod,
  turned,
  Workshop,
} from './formes';
import { type Materials, seeded } from './matieres';

interface Town {
  skins: readonly number[];
  roof: { shape: 'mansard' | 'stepped' | 'eaves'; color: number };
  wide: number;
  floors: number;
  storey: number;
  bays: number;
  arch?: boolean;
  balcony?: boolean;
  brick?: boolean;
  shutters?: number;
  landmark: (work: Workshop, look: Look) => void;
}

interface Look {
  stone: Material;
  roof: Material;
  light: Material;
}

const DEEP = 10;
const STREET = 7;
const ROW = { near: 14, far: -58 };
const BACK = -66;

const MANSARD: Profile = [
  [0.3, 0],
  [0.3, 0.2],
  [-0.9, 3],
  [-4.8, 3.9],
  [-9.4, 3],
  [-DEEP, 0],
];
const EAVES: Profile = [
  [0.9, 0],
  [0.9, 0.16],
  [-DEEP / 2, 2.1],
  [-DEEP, 0.16],
  [-DEEP, 0],
];

const spire = (radius: number, tall: number, sides = 8): BufferGeometry => {
  const cone = new ConeGeometry(radius, tall, sides);
  cone.translate(0, tall / 2, 0);
  cone.rotateY(Math.PI / sides);
  return cone;
};

const tower =
  ([x, y, z]: Point, wide: number, tall: number, top: number, sides = 8): Town['landmark'] =>
  (work, { stone, roof, light }) => {
    const half = wide / 2;
    work.box(stone, [wide, tall, wide], [x, y + tall / 2, z]);
    for (const share of [0.5, 0.7, 1])
      for (const [out, low] of [
        [0.5, 0],
        [0.9, 0.35],
      ] as const)
        work.box(stone, [wide + out, 0.35, wide + out], [x, y + tall * share + low, z]);
    for (const across of series(-half, half, 5))
      work.box(stone, [0.34, tall, 0.4], [x + across * 0.96, y + tall / 2, z + half]);
    for (const across of [-0.24, 0.24])
      for (const share of [0.57, 0.36])
        work.box(
          light,
          [wide * 0.17, tall * 0.09, 0.1],
          [x + across * wide, y + tall * share + 0.6, z + half + 0.06],
        );
    const dial = new CylinderGeometry(wide * 0.3, wide * 0.3, 0.14, 40);
    dial.rotateX(Math.PI / 2);
    work.add(light, dial, [x, y + tall * 0.85, z + half + 0.24]);
    const rim = new TorusGeometry(wide * 0.32, 0.13, 8, 40);
    work.add(stone, rim, [x, y + tall * 0.85, z + half + 0.3]);
    for (const [hour, long] of [
      [-0.9, 0.24],
      [0.7, 0.17],
    ] as const) {
      const tip = new Vector3(Math.sin(hour), Math.cos(hour), 0).multiplyScalar(wide * long);
      work.add(roof, rod(new Vector3(), tip, 0.07), [x, y + tall * 0.85, z + half + 0.34]);
    }
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        work.box(stone, [0.7, 1.5, 0.7], [x + dx * half, y + tall + 0.9, z + dz * half]);
        work.add(stone, spire(0.55, 2.2, 4), [x + dx * half, y + tall + 1.6, z + dz * half]);
      }
    const drum = wide * 0.42;
    const base = y + tall + 0.6;
    const belfry = new CylinderGeometry(drum, drum, top * 0.24, sides);
    belfry.translate(0, top * 0.12, 0);
    belfry.rotateY(Math.PI / sides);
    work.add(stone, belfry, [x, base, z]);
    for (const across of [-0.4, 0.4])
      work.box(
        light,
        [drum * 0.4, top * 0.14, 0.1],
        [x + across * drum, base + top * 0.12, z + drum * 0.98],
      );
    work.add(stone, spire(drum * 1.24, top * 0.12, sides), [x, base + top * 0.24, z]);
    work.add(roof, spire(drum, top * 0.7, sides), [x, base + top * 0.28, z]);
    work.add(light, new SphereGeometry(0.22, 10, 8), [x, base + top, z]);
  };

const eiffel: Town['landmark'] = (work, { light }) => {
  const [x, z, tall] = [-35, -50, 50];
  const half = (up: number) => 9.8 * (1 - up) ** 2.6 + 0.34;
  const levels = series(0, 1, 34);
  levels.slice(1).forEach((up, index) => {
    const low = levels[index] ?? 0;
    const corner = (at: number, side: number, front: number) =>
      new Vector3(x + side * half(at), at * tall, z + front * half(at));
    for (const [side, front] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      const [aside, ahead] = side === front ? [-side, front] : [side, -front];
      const thick = 0.05 + 0.14 * (1 - up);
      work.add(light, rod(corner(low, side, front), corner(up, side, front), thick, 4));
      if (low < 0.12) continue;
      work.add(light, rod(corner(low, side, front), corner(up, aside, ahead), thick * 0.4, 3));
      work.add(light, rod(corner(up, side, front), corner(low, aside, ahead), thick * 0.4, 3));
    }
  });
  for (const [up, out] of [
    [0.19, 1.2],
    [0.38, 0.8],
    [0.93, 0.5],
  ] as const)
    work.box(light, [half(up) * 2 + out, 0.5, half(up) * 2 + out], [x, up * tall, z]);
  work.add(light, rod(new Vector3(x, tall, z), new Vector3(x, tall + 5, z), 0.09));
};

const duomo: Town['landmark'] = (work, { stone, roof }) => {
  const [x, z] = [-30, -62];
  const drum = new CylinderGeometry(8.4, 8.4, 9, 8);
  work.add(stone, drum, [x, 15, z]);
  const shell: Profile = series(0, 1, 9).map((up) => [
    8.6 * Math.cos((up * Math.PI) / 2.25),
    10.5 * Math.sin((up * Math.PI) / 2.25),
  ]);
  work.add(roof, turned(shell, 8), [x, 19.5, z]);
  for (let edge = 0; edge < 8; edge += 1)
    shell.slice(1).forEach(([out, up], index) => {
      const [from = 0, low = 0] = shell[index] ?? [];
      const turn = (edge * Math.PI) / 4;
      const at = (reach: number, height: number) =>
        new Vector3(x + reach * Math.sin(turn), 19.5 + height, z + reach * Math.cos(turn));
      work.add(stone, rod(at(from, low), at(out, up), 0.24));
    });
  work.add(stone, new CylinderGeometry(1.3, 1.5, 3.4, 8), [x, 31, z]);
  work.add(stone, spire(1.5, 2.6), [x, 32.6, z]);
  work.add(stone, new SphereGeometry(0.42, 12, 8), [x, 35.4, z]);
};

const twins: Town['landmark'] = (work, look) => {
  const { stone } = look;
  for (const x of [32, 41]) tower([x, 0, -58], 4, 21, 9)(work, look);
  work.box(stone, [8, 15, 16], [36.5, 7.5, -64]);
  work.add(stone, spire(6, 5, 4), [36.5, 15, -57]);
};

const TOWNS: Record<MuseumId, Town> = {
  louvre: {
    skins: [0xd9cdb8, 0xcabda6],
    roof: { shape: 'mansard', color: 0x77839a },
    wide: 13,
    floors: 4,
    storey: 3.5,
    bays: 5,
    balcony: true,
    landmark: eiffel,
  },
  'national-gallery': {
    skins: [0xe2ddd0, 0xcfc8b8],
    roof: { shape: 'eaves', color: 0x6d7687 },
    wide: 12,
    floors: 4,
    storey: 3.5,
    bays: 4,
    balcony: true,
    landmark: tower([-37, 0, -62], 6, 33, 13, 4),
  },
  rijksmuseum: {
    skins: [0xe0a088, 0xb08070, 0xf0b89c],
    brick: true,
    roof: { shape: 'stepped', color: 0x7c4a3c },
    wide: 7.2,
    floors: 4,
    storey: 3.3,
    bays: 3,
    landmark: tower([-34, 0, -60], 5.4, 28, 12),
  },
  'hamburger-kunsthalle': {
    skins: [0xe8b494, 0xcfa890],
    brick: true,
    roof: { shape: 'mansard', color: 0x5f8378 },
    wide: 11,
    floors: 4,
    storey: 3.5,
    bays: 4,
    landmark: tower([-31, 0, -60], 7, 27, 15),
  },
  uffizi: {
    skins: [0xd9b27c, 0xcfa58a, 0xe0c89c],
    roof: { shape: 'eaves', color: 0xb06a48 },
    wide: 10,
    floors: 4,
    storey: 3.6,
    bays: 3,
    arch: true,
    shutters: 0x5f7a5c,
    landmark: duomo,
  },
  prado: {
    skins: [0xd8a884, 0xdcc49c, 0xc98f7a],
    roof: { shape: 'eaves', color: 0xa9654a },
    wide: 11,
    floors: 4,
    storey: 3.5,
    bays: 4,
    balcony: true,
    shutters: 0x6b5646,
    landmark: twins,
  },
};

export const buildTown = async (
  museum: MuseumId,
  materials: Materials,
  half: number,
): Promise<Group> => {
  const { skins, roof, wide, floors, storey, bays, arch, balcony, brick, shutters, landmark } =
    TOWNS[museum];
  const work = new Workshop();
  const paint = (source: MeshStandardMaterial, color: number, light: number) => {
    const own = source.clone();
    own.color.set(color);
    own.lightMapIntensity = light;
    return own;
  };
  const houses = skins.map((color) => {
    const own = {
      ...materials,
      stone: paint(brick ? materials.stone : materials.plaster, color, 1.2),
      carved: paint(materials.carved, new Color(color).lerp(new Color(0xffffff), 0.35).getHex(), 1),
    };
    return { own, plan: architect(work, own, seeded(color)) };
  });
  const covering = paint(materials.slate, roof.color, 1.4);
  covering.emissive.set(roof.color).multiplyScalar(0.07);
  const beacon = paint(materials.carved, 0xe9dcc4, 3);
  beacon.emissive.set(0x2a1f12);
  const light = new MeshBasicMaterial({ color: new Color(0xffb45c).multiplyScalar(1.5) });

  const blinds = shutters === undefined ? undefined : paint(materials.carved, shutters, 1.1);

  const dress = (
    { stone, carved }: Pick<Materials, 'stone' | 'carved'>,
    [from, to]: readonly [number, number],
    tall: number,
    openings: readonly Opening[],
    order: number,
  ) => {
    for (const [edge, inward] of [
      [from, 1],
      [to, -1],
    ] as const)
      for (let y = 0.3; y < tall - 0.3; y += 0.46) {
        const long = Math.round(y / 0.46) % 2 ? 0.62 : 0.4;
        work.box(carved, [long, 0.4, 0.09], [edge + (inward * long) / 2, y, 0.045]);
      }
    for (let floor = 2; floor < floors; floor += 1)
      work.box(carved, [to - from, 0.14, 0.12], [(from + to) / 2, floor * storey + 0.1, 0.06]);
    work.add(
      carved,
      rod(new Vector3(to - 0.75, 0, 0.12), new Vector3(to - 0.75, tall, 0.12), 0.045, 8),
    );
    openings.forEach(({ x, y, wide: span, tall: high }, index) => {
      if (y < 1) {
        if ((index + order) % 2) return;
        const awning = outline([
          [0, 0],
          [1.15, -0.55],
          [1.15, -0.78],
          [1.11, -0.78],
          [1.11, -0.58],
          [0, -0.06],
        ]);
        const cloth = new ExtrudeGeometry(awning, { depth: span + 0.5, bevelEnabled: false });
        cloth.rotateY(-Math.PI / 2);
        work.add(materials.velvet, cloth, [x + span / 2 + 0.25, y + high + 0.05, 0.1]);
        return;
      }
      if (blinds)
        for (const side of [-1, 1]) {
          const at = x + side * (span + 0.34);
          work.box(blinds, [0.56, high, 0.05], [at, y + high / 2, 0.13]);
          for (let slat = 0.12; slat < high; slat += 0.16)
            work.box(blinds, [0.46, 0.05, 0.05], [at, y + slat, 0.17]);
        }
    });
    if (roof.shape !== 'mansard') return;
    for (const [index, x] of series(from + 1.7, to - 1.7, bays - 1).entries()) {
      work.box(stone, [1.25, 1.7, 1.5], [x, tall + 1.75, -0.75]);
      work.box(
        (index + order) % 3 ? materials.pane : materials.lit,
        [0.8, 1.2, 0.04],
        [x, tall + 1.75, 0.02],
      );
      for (const [size, up] of [
        [[0.06, 1.2, 0.05], 1.75],
        [[0.8, 0.05, 0.05], 1.95],
        [[1.5, 0.12, 1.6], 2.65],
      ] as const)
        work.box(carved, size, [x, tall + up, size[2] > 1 ? -0.7 : 0.05]);
      const hood = outline([
        [-0.8, 0],
        [0.8, 0],
        [0, 0.5],
      ]);
      work.add(carved, new ExtrudeGeometry(hood, { depth: 1.6, bevelEnabled: false }), [
        x,
        tall + 2.7,
        -1.5,
      ]);
    }
  };

  const house = (x: number, order: number) => {
    const { own, plan } = houses[order % houses.length] ?? {};
    if (!own || !plan) return;
    const [from, to] = [x - wide / 2, x + wide / 2];
    const tall = floors * storey + (order % 3) * 0.7;
    const openings = Array.from({ length: floors }, (_, floor) =>
      series(from + wide / (bays * 2), to - wide / (bays * 2), bays).map(
        (at): Opening => ({
          x: at,
          y: floor * storey + (floor ? 0.75 : 0.5),
          wide: floor ? 1.05 : 1.5,
          tall: floor ? 1.95 : 2.4,
          ...((floor === 0 || arch) && { arch: true }),
          ...(floor === 1 && { hood: 'shelf' as const }),
          ...(balcony && floor === 1 && { balcony: true }),
        }),
      ),
    ).flat();
    plan.wall({ from, to, y: 0, tall, z: 0, deep: DEEP, openings });
    dress(own, [from, to], tall, openings, order);
    plan.cornice(from, to, storey, 0, 0.4, DEEP);
    plan.cornice(from, to, tall, 0, 0.62, DEEP);
    if (roof.shape === 'stepped') {
      for (let step = 0; step < 4; step += 1)
        work.box(
          own.stone,
          [wide * (1 - step * 0.24), 1, 0.4],
          [x, tall + 0.9 + step * 0.95, -0.2],
        );
      const prism = outline([
        [-wide / 2, 0],
        [wide / 2, 0],
        [0, 3.7],
      ]);
      work.add(covering, new ExtrudeGeometry(prism, { depth: DEEP - 0.5, bevelEnabled: false }), [
        x,
        tall + 0.5,
        -DEEP,
      ]);
    } else
      work.add(covering, moulding(roof.shape === 'mansard' ? MANSARD : EAVES, wide), [
        x,
        tall + 0.5,
        0,
      ]);
    work.box(own.stone, [0.8, 2.4, 1.6], [from + 0.6, tall + 3.2, -DEEP / 2]);
    work.box(own.carved, [0.95, 0.14, 1.75], [from + 0.6, tall + 4.4, -DEEP / 2]);
    for (const along of [-0.45, 0, 0.45])
      work.add(covering, new CylinderGeometry(0.13, 0.17, 0.55, 10), [
        from + 0.6,
        tall + 4.7,
        -DEEP / 2 + along,
      ]);
  };

  const reach = half + STREET;
  for (const way of [-1, 1]) {
    let order = way + 1;
    for (let { near: z } = ROW; z > ROW.far; z -= wide + 0.02) {
      order += 1;
      const [along, rank] = [way * z, order];
      work.within((way * -Math.PI) / 2, [way * reach, 0, 0], () => {
        house(along, rank);
      });
      await breathe();
    }
  }
  for (const way of [-1, 1])
    for (let step = 0; step < 3; step += 1) {
      work.within(0, [0, 0, BACK], () => {
        house(way * (reach - wide * 1.6 + step * (wide + 0.02)), step + 4);
      });
      await breathe();
    }
  landmark(work, { stone: beacon, roof: covering, light });

  const town = new Group();
  town.name = 'ville';
  return town.add(...(await work.build(relief)).children);
};
