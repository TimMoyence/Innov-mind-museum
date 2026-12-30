import {
  AdditiveBlending,
  BackSide,
  Box3,
  Color,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  type Group,
  Group as Assembly,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';

import type { MuseumId } from '@/content/artworks';

import { architect } from './architecture';
import { breathe, type Stream } from './flux';
import { type Point, relief, Workshop } from './formes';
import { createMaterials, type Materials, pen, seeded } from './matieres';
import type { Models } from './modeles';
import { BUILDINGS } from './musees';
import { buildTown } from './ville';

const TILE = { width: 12, height: 24 };

const halo = () => {
  const context = pen(128);
  const light = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, 'rgb(255 214 150 / 1)');
  light.addColorStop(0.08, 'rgb(255 200 124 / 0.4)');
  light.addColorStop(0.25, 'rgb(255 190 110 / 0.09)');
  light.addColorStop(0.55, 'rgb(255 180 100 / 0.015)');
  light.addColorStop(1, 'rgb(255 170 90 / 0)');
  context.fillStyle = light;
  context.fillRect(0, 0, 128, 128);
  return new CanvasTexture(context.canvas);
};

const glow = (map: CanvasTexture, size: number, at: Point, opacity: number): Sprite => {
  const sprite = new Sprite(
    new SpriteMaterial({
      map,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sprite.scale.setScalar(size);
  sprite.position.set(...at);
  return sprite;
};

export const buildSky = (): Group => {
  const random = seeded(7);
  const points = Array.from({ length: 700 }, () => {
    const [turn, lift] = [random() * Math.PI * 2, 0.08 + random() * 1.4];
    const reach = 110;
    return [
      reach * Math.cos(turn) * Math.cos(lift),
      reach * Math.sin(lift),
      reach * Math.sin(turn) * Math.cos(lift),
    ];
  }).flat();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  const sky = new Assembly();
  const dusk = new SphereGeometry(118, 48, 64);
  const heights = dusk.getAttribute('position');
  const [ground, low, middle, high] = [
    new Color(0x120d10),
    new Color(0xb97a5c),
    new Color(0x35447a),
    new Color(0x040a18),
  ];
  const shades = Array.from({ length: heights.count }, (_, index) => {
    const lift = heights.getY(index) / 118;
    if (lift < -0.001) return ground.toArray();
    const shade = low.clone().lerp(middle, Math.min(1, lift / 0.3) ** 0.75);
    return shade.lerp(high, Math.min(1, lift / 0.62) ** 0.85).toArray();
  }).flat();
  dusk.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
  sky.add(
    new Mesh(
      dusk,
      new MeshBasicMaterial({
        vertexColors: true,
        side: BackSide,
        dithering: true,
        depthWrite: false,
        fog: false,
      }),
    ),
    new Points(
      geometry,
      new PointsMaterial({
        color: 0xdfe8ff,
        size: 1.6,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  return sky;
};

const washes = (glow: string, tiers: readonly number[]) => {
  const [across, up] = [768, 1024];
  const context = pen(across, up);
  const [sx, sy] = [across / TILE.width, up / TILE.height];
  context.fillStyle = `rgb(${glow} / 0.05)`;
  context.fillRect(0, 0, across, up);
  context.globalCompositeOperation = 'lighter';
  tiers.forEach((tier, index) => {
    const tall = ((tiers[index + 1] ?? tier + 8) - tier) * 1.5;
    const flood = context.createLinearGradient(0, up - tier * sy, 0, up - (tier + tall) * sy);
    flood.addColorStop(0, `rgb(${glow} / 0.08)`);
    flood.addColorStop(1, `rgb(${glow} / 0)`);
    context.fillStyle = flood;
    context.fillRect(0, up - (tier + tall) * sy, across, tall * sy);
    for (let beam = -1; beam <= 5; beam += 1) {
      context.save();
      context.translate(beam * 3 * sx, up - tier * sy);
      context.scale(1.7 * sx, tall * sy);
      const cone = context.createRadialGradient(0, 0, 0, 0, 0, 1);
      cone.addColorStop(0, `rgb(${glow} / ${index ? 0.7 : 0.85})`);
      cone.addColorStop(0.35, `rgb(${glow} / 0.22)`);
      cone.addColorStop(1, `rgb(${glow} / 0)`);
      context.fillStyle = cone;
      context.fillRect(-1, -1, 2, 1);
      context.restore();
    }
  });
  const map = new CanvasTexture(context.canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.repeat.set(1 / TILE.width, 1 / TILE.height);
  return map;
};

export const facadeMaterials = (museum: MuseumId, stream: Stream): Materials => {
  const { wall, trim, brick, paving, glow, tiers } = BUILDINGS[museum];
  const materials = createMaterials({ wall, trim, brick, paving }, stream);
  const wash = washes(glow, tiers);
  const lighting = new Map([
    [materials.slate, 0.5],
    [materials.plaster, 2],
  ]);
  for (const material of [
    materials.stone,
    materials.carved,
    materials.base,
    materials.slate,
    materials.plaster,
  ]) {
    material.lightMap = wash;
    material.lightMapIntensity = lighting.get(material) ?? 4;
    material.vertexColors = true;
  }
  return materials;
};

export const buildFacade = async (
  museum: MuseumId,
  materials: Materials,
  models: Models,
): Promise<Group> => {
  const { draw, door, lanterns } = BUILDINGS[museum];
  const work = new Workshop();
  const plan = architect(work, materials, seeded(door * 100));
  draw(plan);
  work.box(materials.marble, [3.4, 0.03, 1.9], [0, 0.015, 0.95]);
  await breathe();
  const building = await work.build(relief);
  const { min, max } = new Box3().setFromObject(building);
  building.add(
    models.populate(plan.figures),
    await buildTown(museum, materials, Math.max(-min.x, max.x)),
  );
  const map = halo();
  building.add(
    ...lanterns.flatMap(([x, z]) => [
      models.place('reverbere', [x, 0, z], Math.PI / 4),
      glow(map, 5, [x, 3.66, z + 0.1], 0.6),
    ]),
    glow(map, 11, [0, 2.4, 1.4], 0.12),
    models.place('lanterne', [0, door, 0]),
    glow(map, 2.6, [0, door - 0.8, 0.3], 0.5),
    models.place('adele', [1.3, 0, 26.4], Math.PI * 1.42),
    models.place('samuel', [-2.7, 0, 25.4], Math.PI * 0.95),
    models.place('claire', [-3.4, 0, 25.7], Math.PI * 0.97),
    models.place('marc', [6.4, 0, 27], -Math.PI * 0.55),
  );
  return building;
};
