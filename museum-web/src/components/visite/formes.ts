import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { breathe } from './flux';

export type Point = readonly [number, number, number];
export type Profile = readonly (readonly [out: number, up: number])[];

export const metricUv = (geometry: BufferGeometry) => {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uv = new Float32Array(positions.count * 2);
  for (let index = 0; index < positions.count; index += 1) {
    const [x, y, z] = [positions.getX(index), positions.getY(index), positions.getZ(index)];
    const [sideways, upward] = [Math.abs(normals.getX(index)), Math.abs(normals.getY(index))];
    const flat = upward > 0.8;
    uv[index * 2] = !flat && sideways > 0.7 ? z : x;
    uv[index * 2 + 1] = flat ? z : y;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
};

export const relief = (geometry: BufferGeometry) => {
  const normals = geometry.getAttribute('normal');
  const shades = new Float32Array(normals.count * 3);
  for (let index = 0; index < normals.count; index += 1) {
    const [aside, up, ahead] = [normals.getX(index), normals.getY(index), normals.getZ(index)];
    const facing = Math.max(ahead, Math.abs(aside) * 0.45, 0);
    const shade = 0.1 + 0.9 * Math.min(1, Math.max(0, facing * 0.8 - up * 0.75));
    shades.fill(shade, index * 3, index * 3 + 3);
  }
  geometry.setAttribute('color', new BufferAttribute(shades, 3));
};

interface Piece {
  material: Material;
  shape: () => BufferGeometry;
  at: Point;
  placing: Matrix4 | undefined;
}

const cut = ({ shape, at, placing }: Piece): BufferGeometry => {
  const geometry = shape();
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.translate(...at);
  if (placing) flat.applyMatrix4(placing);
  metricUv(flat);
  return flat;
};

export class Workshop {
  private readonly pieces: Piece[] = [];
  private placing: Matrix4 | undefined;

  within(turn: number, at: Point, draw: () => void): void {
    this.placing = new Matrix4().makeRotationY(turn).setPosition(...at);
    draw();
    this.placing = undefined;
  }

  locate(at: Point): Matrix4 {
    const spot = new Matrix4().setPosition(...at);
    return this.placing ? spot.premultiply(this.placing) : spot;
  }

  add(material: Material, geometry: BufferGeometry, at: Point = [0, 0, 0]): this {
    this.pieces.push({ material, shape: () => geometry, at, placing: this.placing });
    return this;
  }

  box(material: Material, size: Point, at: Point): this {
    const shape = () => new BoxGeometry(...size);
    this.pieces.push({ material, shape, at, placing: this.placing });
    return this;
  }

  async build(prepare?: (geometry: BufferGeometry) => void): Promise<Group> {
    const group = new Group();
    const parts = new Map<Material, BufferGeometry[]>();
    for (const piece of this.pieces) {
      const known = parts.get(piece.material);
      if (known) known.push(cut(piece));
      else parts.set(piece.material, [cut(piece)]);
      await breathe();
    }
    for (const [material, geometries] of parts) {
      const merged = mergeGeometries(geometries);
      await breathe();
      prepare?.(merged);
      await breathe();
      const mesh = new Mesh(merged, material);
      const solid = material instanceof MeshStandardMaterial && !material.transparent;
      mesh.castShadow = solid;
      mesh.receiveShadow = solid;
      group.add(mesh);
    }
    return group;
  }
}

export const surround = (width: number, height: number, profile: Profile): BufferGeometry => {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const at = (corner: number, [out, up]: Profile[number]): Point => {
    const [x, y] = corners[corner % 4] ?? [0, 0];
    return [x * (width / 2 + out), y * (height / 2 + out), up];
  };
  const points: number[] = [];
  profile.slice(1).forEach((outer, index) => {
    const inner = profile[index];
    if (!inner) return;
    for (let corner = 0; corner < 4; corner += 1) {
      const [a, b] = [at(corner, inner), at(corner + 1, inner)];
      const [c, d] = [at(corner + 1, outer), at(corner, outer)];
      points.push(...a, ...d, ...c, ...a, ...c, ...b);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  geometry.computeVertexNormals();
  return geometry;
};

export const outline = (points: Profile): Shape =>
  new Shape(points.map(([x, y]) => new Vector2(x, y)));

export const moulding = (
  profile: Profile,
  length: number,
  facing: 'front' | 'left' | 'right' = 'front',
): BufferGeometry => {
  const geometry = new ExtrudeGeometry(outline(profile), { depth: length, bevelEnabled: false });
  geometry.translate(0, 0, -length / 2);
  if (facing === 'front') geometry.rotateY(-Math.PI / 2);
  if (facing === 'right') geometry.rotateY(Math.PI);
  return geometry;
};

export const turned = (profile: Profile, segments = 16): BufferGeometry =>
  new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    segments,
  );

const OPENING = [0.94, 1.2] as const;
const CARTOUCHE = [0.17, 0.2] as const;

const extend = (carved: BufferGeometry, axis: 0 | 1, extra: number): BufferGeometry => {
  const cut = CARTOUCHE[axis];
  const reach = cut + extra;
  const copies = Math.max(1, Math.round(reach / cut));
  const sources = ['position', 'normal', 'uv'].map((key) => carved.getAttribute(key));
  const drawn: number[][] = sources.map(() => []);
  const [position] = sources;
  if (!position) return carved;
  const emit = (corner: number, move: (along: number) => number) => {
    sources.forEach((source, order) => {
      for (let part = 0; part < source.itemSize; part += 1) {
        const value = source.getComponent(corner, part);
        drawn[order]?.push(order === 0 && part === axis ? move(value) : value);
      }
    });
  };
  for (let face = 0; face < position.count; face += 3) {
    const corners = [face, face + 1, face + 2];
    const middle =
      corners.reduce((sum, corner) => sum + position.getComponent(corner, axis), 0) / 3;
    if (Math.abs(middle) < cut) {
      for (let copy = 0; copy < copies; copy += 1) {
        const shift = ((2 * copy + 1 - copies) * reach) / copies;
        for (const corner of corners)
          emit(
            corner,
            (along) => (MathUtils.clamp(along, -cut, cut) * reach) / (copies * cut) + shift,
          );
      }
    } else {
      const side = Math.sign(middle);
      for (const corner of corners)
        emit(corner, (along) => side * (Math.max(along * side, cut) + extra));
    }
  }
  const geometry = new BufferGeometry();
  ['position', 'normal', 'uv'].forEach((key, order) => {
    const size = sources[order]?.itemSize ?? 3;
    geometry.setAttribute(key, new BufferAttribute(new Float32Array(drawn[order] ?? []), size));
  });
  return geometry;
};

export const fitFrame = (
  carved: BufferGeometry,
  [width, height]: readonly [number, number],
): BufferGeometry =>
  extend(extend(carved.toNonIndexed(), 0, (width - OPENING[0]) / 2), 1, (height - OPENING[1]) / 2);

const UP = new Vector3(0, 1, 0);

export const rod = (from: Vector3, to: Vector3, radius: number, sides = 5): BufferGeometry => {
  const axis = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, axis.length(), sides, 1, true);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.normalize()));
  const middle = from.clone().add(to).divideScalar(2);
  return geometry.translate(middle.x, middle.y, middle.z);
};
