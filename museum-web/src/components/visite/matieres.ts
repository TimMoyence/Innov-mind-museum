import {
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  PlaneGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three';

import type { Stream } from './flux';
import type { COLLECTIONS } from './collections';
import type { Point } from './formes';
import { createWindow } from './vitres';

type Pen = CanvasRenderingContext2D;
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
};

export const pen = (width: number, height = width): Pen => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas 2d indisponible');
  return context;
};

export const createShade = () => {
  const context = pen(64);
  const dark = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  dark.addColorStop(0, 'rgb(0 0 0 / 0.75)');
  dark.addColorStop(0.45, 'rgb(0 0 0 / 0.35)');
  dark.addColorStop(1, 'rgb(0 0 0 / 0)');
  context.fillStyle = dark;
  context.fillRect(0, 0, 64, 64);
  const material = new MeshBasicMaterial({
    map: new CanvasTexture(context.canvas),
    transparent: true,
    depthWrite: false,
  });
  return (width: number, depth: number, [x, , z]: Point = [0, 0, 0]): Mesh => {
    const shade = new Mesh(new PlaneGeometry(width, depth), material);
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(x, 0.006, z);
    return shade;
  };
};

export const createLabel = (lines: readonly string[]): Mesh => {
  const context = pen(512, 336);
  context.fillStyle = '#efe9dc';
  context.fillRect(0, 0, 512, 336);
  context.fillStyle = '#25211b';
  let y = 66;
  lines.forEach((line, index) => {
    context.font = `${index ? 400 : 600} ${index ? 27 : 37}px Inter, sans-serif`;
    let row = '';
    for (const word of line.split(/\s+/)) {
      const longer = `${row} ${word}`.trim();
      if (context.measureText(longer).width > 432) {
        context.fillText(row, 40, y);
        y += index ? 34 : 43;
        row = word;
      } else row = longer;
    }
    context.fillText(row, 40, y);
    y += index ? 41 : 52;
  });
  const map = new CanvasTexture(context.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return new Mesh(new PlaneGeometry(0.3, 0.197), new MeshBasicMaterial({ map, color: 0xdcd6cb }));
};

export type PlaceShade = ReturnType<typeof createShade>;

export const PARQUET = 2.4;
export const PAVING = 2.4;

const ground = (
  name: string,
  metres: number,
  stream: Stream,
  options: MeshStandardMaterialParameters,
  { coloured = true, fine = false } = {},
) =>
  new MeshStandardMaterial({
    ...(coloured && {
      map: stream.photo(`matieres/${name}/couleur`, { colour: true, metres, fine }),
    }),
    normalMap: stream.photo(`matieres/${name}/relief`, { metres, fine }),
    roughnessMap: stream.photo(`matieres/${name}/grain`, { metres }),
    roughness: 1,
    ...options,
  });

interface Tints {
  wall: number;
  trim: number;
  brick?: boolean | undefined;
  paving?: string | undefined;
}

export const createMaterials = (
  { wall, trim, brick, paving = 'paves' }: Tints,
  stream: Stream,
) => ({
  stone: brick
    ? ground('brique', 1.5, stream, { color: new Color(wall).multiplyScalar(2.2) })
    : ground('pierre', 3, stream, { color: wall }),
  carved: ground(
    'platre',
    2,
    stream,
    {
      map: stream.photo('matieres/calcaire/couleur', { colour: true, metres: 5 }),
      color: trim,
    },
    { coloured: false },
  ),
  base: ground('socle', 2.6, stream, { color: trim }),
  slate: ground('ardoise', 2.4, stream, { color: 0x9aa8c4 }),
  paving: ground(paving, PAVING, stream, { color: 0x8d97ab }),
  parquet: ground('parquet', PARQUET, stream, { color: 0xc6bec0 }),
  marble: new MeshStandardMaterial({
    map: stream.photo('matieres/marbre/couleur', { colour: true, metres: 2.2, fine: true }),
    color: 0xe4e0da,
    roughness: 0.24,
  }),
  plaster: ground('platre', 2, stream, { color: 0xe9e3d6 }, { coloured: false }),
  gold: new MeshStandardMaterial({
    color: 0xd6a658,
    metalness: 0.62,
    roughness: 0.38,
    normalMap: stream.photo('matieres/platre/relief', { metres: 0.7 }),
    normalScale: new Vector2(0.4, 0.4),
  }),
  iron: new MeshStandardMaterial({ color: 0x23272f, metalness: 0.8, roughness: 0.42 }),
  leather: new MeshStandardMaterial({ color: 0x3b2218, roughness: 0.5 }),
  velvet: new MeshStandardMaterial({ color: 0x5a1220, roughness: 0.95 }),
  pane: createWindow(0.035),
  glass: new MeshStandardMaterial({
    color: 0xbcd4ff,
    metalness: 0.2,
    roughness: 0.04,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: DoubleSide,
  }),
  lit: createWindow(1.15),
  daylight: new MeshBasicMaterial({ color: new Color(0xfff3e0).multiplyScalar(1.35), fog: false }),
  lamp: new MeshBasicMaterial({ color: new Color(0xffe2b4).multiplyScalar(5) }),
  screen: new MeshBasicMaterial({ color: new Color(0x9cc4ff).multiplyScalar(2.6) }),
});

export type Materials = ReturnType<typeof createMaterials>;

const CLOTHS = {
  tissu: (stream: Stream) =>
    new MeshStandardMaterial({
      map: stream.photo('matieres/tissu/grain', { metres: 1.1 }),
      normalMap: stream.photo('matieres/tissu/relief', { metres: 1.1, fine: true }),
      normalScale: new Vector2(2, 2),
    }),
  brocart: (stream: Stream) =>
    new MeshStandardMaterial({
      map: stream.photo('matieres/brocart/couleur', { colour: true, metres: 1.5, fine: true }),
      normalMap: stream.photo('matieres/brocart/relief', { metres: 1.5, fine: true }),
      normalScale: new Vector2(1.4, 1.4),
    }),
  platre: (stream: Stream) =>
    new MeshStandardMaterial({
      normalMap: stream.photo('matieres/platre/relief', { metres: 2.6 }),
      normalScale: new Vector2(0.35, 0.35),
    }),
};
const BRIGHTEN = { tissu: 1, brocart: 9, platre: 0.72 };

export const createInterior = (
  { tint, cloth, floor, ceiling }: (typeof COLLECTIONS)[keyof typeof COLLECTIONS],
  stream: Stream,
) => {
  const fabric = CLOTHS[cloth](stream);
  fabric.color.set(tint).multiplyScalar(BRIGHTEN[cloth]);
  fabric.roughness = 0.92;
  return {
    fabric,
    floor: ground(floor.name, floor.metres, stream, { color: floor.color }, { fine: true }),
    panels:
      ceiling === 'wood'
        ? ground('caissons', 2.7, stream, { color: new Color(2.4, 2.2, 2) })
        : undefined,
  };
};
