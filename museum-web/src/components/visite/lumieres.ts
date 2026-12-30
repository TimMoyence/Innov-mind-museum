import {
  type Color,
  CubeCamera,
  Group,
  HalfFloatType,
  HemisphereLight,
  type Object3D,
  type PerspectiveCamera,
  PMREMGenerator,
  type Scene,
  SpotLight,
  type Texture,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

import { nextFrame } from './flux';
import type { Point } from './formes';
import { ROOM } from './plafonds';
import { sideOf } from './salle';

const SLOTS = 2;
const DAYLIGHT = 5;

const panoramas = new HDRLoader();

export const reflectionsOf = async (
  renderer: WebGLRenderer,
  place: 'rue' | 'musee',
): Promise<Texture> => {
  const panorama = await panoramas.loadAsync(`/images/3d/lumieres/${place}.hdr`);
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromEquirectangular(panorama);
  panorama.dispose();
  generator.dispose();
  return texture;
};

const staged = (shown: readonly Object3D[], hidden: readonly Object3D[]) => {
  const before = [...shown, ...hidden].map((object) => [object, object.visible] as const);
  for (const object of shown) object.visible = true;
  for (const object of hidden) object.visible = false;
  return () => {
    for (const [object, visible] of before) object.visible = visible;
  };
};

export const captureRoom = async (
  renderer: WebGLRenderer,
  world: Scene,
  at: Point,
  size: number,
  {
    shown,
    hidden,
    sky,
    halt = nextFrame,
  }: {
    shown: readonly Object3D[];
    hidden: readonly Object3D[];
    sky?: Color;
    halt?: () => Promise<unknown>;
  },
): Promise<Texture> => {
  const target = new WebGLCubeRenderTarget(size, { type: HalfFloatType });
  const eye = new CubeCamera(0.1, 60, target);
  eye.position.set(...at);
  eye.coordinateSystem = renderer.coordinateSystem;
  eye.updateCoordinateSystem();
  eye.updateMatrixWorld();
  for (const [face, camera] of eye.children.entries()) {
    await halt();
    const restore = staged(shown, hidden);
    const shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    sky?.multiplyScalar(DAYLIGHT);
    renderer.setRenderTarget(target, face);
    renderer.render(world, camera as PerspectiveCamera);
    renderer.setRenderTarget(null);
    sky?.multiplyScalar(1 / DAYLIGHT);
    renderer.shadowMap.needsUpdate = shadows;
    restore();
  }
  await halt();
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromCubemap(target.texture);
  generator.dispose();
  target.dispose();
  return texture;
};

export const createLights = (shadowSize: number) => {
  const group = new Group();
  group.add(new HemisphereLight(0xa9bce6, 0x4a3a30, 0.4));
  const slots = Array.from({ length: SLOTS }, () => {
    const beam = new SpotLight(0xffffff, 0, 0, 0.6, 0.85, 2);
    beam.castShadow = true;
    beam.shadow.mapSize.setScalar(shadowSize);
    beam.shadow.bias = -0.0006;
    beam.shadow.radius = 5;
    group.add(beam, beam.target);
    return { beam, stage: -1 };
  });

  const light = (slot: (typeof slots)[number], stage: number, stages: number) => {
    const { beam } = slot;
    slot.stage = stage;
    if (stage === 0) {
      beam.color.set(0xa9c1ff);
      beam.position.set(-24, 17, 34);
      beam.target.position.set(4, 3, 0);
      beam.angle = 0.75;
      beam.intensity = 2_900;
      beam.shadow.normalBias = 0.2;
      beam.shadow.camera.near = 5;
      beam.shadow.camera.far = 80;
    } else {
      const middle = -(stage - 0.5) * ROOM.length;
      const side = sideOf(stage - 1);
      beam.color.set(0xfff0dc);
      beam.position.set(side * 1.7, 5, middle);
      beam.target.position.set(side * (ROOM.width / 2), 1.9, middle);
      beam.angle = 0.68;
      beam.intensity = stage < stages ? 62 : 0;
      beam.shadow.normalBias = 0.06;
      beam.shadow.camera.near = 0.5;
      beam.shadow.camera.far = 14;
    }
    beam.shadow.camera.updateProjectionMatrix();
  };

  return {
    group,
    follow: (progress: number, stages: number): boolean => {
      const first = Math.floor(progress);
      let moved = false;
      for (let stage = first; stage < first + SLOTS; stage += 1) {
        const slot = slots[stage % SLOTS];
        if (!slot || slot.stage === stage) continue;
        light(slot, stage, stages);
        moved = true;
      }
      return moved;
    },
  };
};
