import {
  type AnimationClip,
  BufferAttribute,
  InstancedMesh,
  Matrix4,
  AnimationMixer,
  BoxGeometry,
  type BufferGeometry,
  DoubleSide,
  Group,
  LoopPingPong,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  type Object3D,
  ShaderChunk,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import { fitFrame, metricUv, type Point, type Profile, relief, surround } from './formes';
import type { Figure } from './architecture';
import { createWalker } from './flaneurs';
import { nextFrame, type Stream } from './flux';
import type { Materials, PlaceShade } from './matieres';
import { ROOM } from './plafonds';
import { createSilhouette, type Silhouette } from './silhouette';

export const PEOPLE = ['adele', 'nour', 'claire', 'henri', 'marc', 'samuel'] as const;
export const WALKERS = ['nour', 'henri', 'samuel'] as const;
export type ModelName =
  | (typeof PEOPLE)[number]
  | 'cadre'
  | 'reverbere'
  | 'buste'
  | 'vase'
  | 'cheval'
  | 'lanterne'
  | 'lustre'
  | 'console'
  | 'miroir'
  | 'cabinet'
  | 'pendule'
  | 'candelabre'
  | 'lion'
  | 'taureau'
  | 'coursier'
  | 'chat'
  | 'navire'
  | 'jumelles'
  | 'coquillage'
  | 'elephant'
  | (typeof FIGURES)[number]
  | 'aphrodite';

export const FIGURES = ['athena', 'zenobie', 'mars'] as const;

const RIM: Profile = [
  [0.085, 0],
  [0.085, 0.04],
  [0.1, 0.056],
  [0.112, 0.058],
  [0.12, 0.046],
  [0.132, 0.036],
  [0.155, 0.032],
  [0.18, 0.038],
  [0.205, 0.05],
  [0.225, 0.064],
  [0.235, 0],
];
const HUNG_LAMP = 4.9;
const FROM_LAMP = 2.9;
const READERS: readonly ModelName[] = ['adele', 'marc'];
const SIGHT = 22;

const ALIVE: Record<string, MeshPhysicalMaterialParameters> = {
  corps: { roughness: 0.82, sheen: 0.55, sheenRoughness: 0.45, sheenColor: 0x9a938a },
  tete: { roughness: 0.5, sheen: 0.5, sheenRoughness: 0.35, sheenColor: 0xc8705a },
};
const FINISH: Record<string, MeshPhysicalMaterialParameters> = {
  ...ALIVE,
  cheveux: { roughness: 0.6, transparent: true, alphaTest: 0.15, side: DoubleSide },
  dorure: { roughness: 0.4, metalness: 0.6 },
  fonte: { roughness: 0.5, metalness: 0.6 },
  bronze: { roughness: 0.45, metalness: 0.7 },
  marbre: { roughness: 0.35 },
  faience: { roughness: 0.18 },
  porcelaine: { roughness: 0.22 },
  laiton: { roughness: 0.34, metalness: 0.75 },
  ebene: { roughness: 0.4 },
  glace: { color: 0xd4d8dc, roughness: 0.02, metalness: 1 },
  chene: { roughness: 0.55 },
  acajou: { roughness: 0.35 },
  cuivre: { roughness: 0.3, metalness: 0.8 },
  patine: { roughness: 0.5, metalness: 0.5 },
  calcaire: { roughness: 0.8 },
  coque: { roughness: 0.7 },
  greement: { roughness: 0.85 },
  voiles: { roughness: 0.95, side: DoubleSide },
  cuir: { roughness: 0.55 },
  nacre: { roughness: 0.28 },
  noyer: { roughness: 0.5 },
};

const MIRROR = 'glace';
const WORLD_REFLECTION =
  'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );';

const reflectWalls: Material['onBeforeCompile'] = (shader) => {
  const vector = (values: readonly number[]) =>
    `vec3(${values.map((value) => value.toFixed(2)).join(', ')})`;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <envmap_physical_pars_fragment>',
    ShaderChunk.envmap_physical_pars_fragment.replace(
      WORLD_REFLECTION,
      `${WORLD_REFLECTION}
      vec3 size = ${vector([ROOM.width, ROOM.height, ROOM.length])};
      vec3 spot = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
      spot.z = mod(spot.z, size.z) - size.z * 0.5;
      vec3 low = vec3(-size.x * 0.5, 0.0, -size.z * 0.5);
      vec3 reach = max((low - spot) / reflectVec, (low + size - spot) / reflectVec);
      reflectVec = spot + reflectVec * min(reach.x, min(reach.y, reach.z)) - vec3(0.0, ${ROOM.eye.toFixed(2)}, 0.0);`,
    ),
  );
};

interface Model {
  scene: Group;
  animations: AnimationClip[];
}

type Prepare = (model: Object3D) => Promise<unknown>;

const loader = new GLTFLoader();

const loosen = (packed: BufferGeometry): BufferGeometry => {
  const geometry = packed.clone();
  for (const key of ['position', 'normal']) {
    const source = packed.getAttribute(key);
    const values = Float32Array.from({ length: source.count * 3 }, (_, index) =>
      source.getComponent(Math.floor(index / 3), index % 3),
    );
    geometry.setAttribute(key, new BufferAttribute(values, 3));
  }
  return geometry;
};

export const createModels = (
  { glass, lamp, iron, gold, screen, marble, carved }: Materials,
  shade: PlaceShade,
  stream: Stream,
) => {
  const dressed = new Set<MeshStandardMaterial>();
  const wanted = new Map<ModelName, ((model: Model, prepare: Prepare) => unknown)[]>();
  const living: { group: Group; move: (seconds: number, eye: Vector3) => unknown }[] = [];
  const silhouettes: { group: Group; silhouette: Silhouette }[] = [];
  const ours: Record<string, Material> = { verre: glass, ampoule: lamp };
  const antique = marble.clone();
  antique.color.set(0xf2ece2);
  antique.roughness = 0.42;
  dressed.add(antique);
  ours.taille = antique;

  const dress = (name: ModelName, part: string): Material => {
    const known = ours[part];
    if (known) return known;
    const material = new (ALIVE[part] ? MeshPhysicalMaterial : MeshStandardMaterial)({
      map: stream.photo(`${name}/${part}-couleur`, { colour: true }),
      ...(part !== 'cheveux' && { normalMap: stream.photo(`${name}/${part}-relief`) }),
      ...FINISH[part],
    });
    material.name = part;
    if (part === MIRROR) material.onBeforeCompile = reflectWalls;
    dressed.add(material);
    return material;
  };

  const fill = async (name: ModelName, prepare: Prepare) => {
    const waiting = wanted.get(name) ?? [];
    wanted.delete(name);
    const model: Model = await loader.loadAsync(`/images/3d/${name}/forme.glb`);
    stream.check();
    model.scene.updateMatrixWorld(true);
    model.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const mesh = node as Mesh<BufferGeometry, Material>;
      const part = mesh.material.name;
      mesh.material = dress(name, part);
      mesh.castShadow = part === 'taille' || !ours[part];
      mesh.receiveShadow = true;
      if (part !== 'taille') return;
      mesh.geometry = loosen(mesh.geometry).applyMatrix4(mesh.matrixWorld);
      mesh.scale.setScalar(1);
      metricUv(mesh.geometry);
    });
    await Promise.all([stream.sketched(), prepare(model.scene)]);
    for (const settle of waiting) {
      stream.check();
      await settle(model, prepare);
      await nextFrame();
    }
  };

  const ask = (name: ModelName, settle: (model: Model, prepare: Prepare) => unknown) => {
    wanted.set(name, [...(wanted.get(name) ?? []), settle]);
  };

  const hold = (body: Object3D) => {
    body.updateMatrixWorld(true);
    const [hand, finger, head] = ['Bip01_R_Hand', 'Bip01_R_Finger2', 'Bip01_Head'].map((bone) =>
      body.getObjectByName(bone),
    );
    if (!hand || !finger || !head) return;
    const phone = new Mesh(new BoxGeometry(0.076, 0.158, 0.009), iron);
    const display = new Mesh(new BoxGeometry(0.07, 0.148, 0.002), screen);
    phone.name = 'telephone';
    display.position.z = 0.005;
    phone.add(display);
    const eyes = head.getWorldPosition(new Vector3());
    finger.getWorldPosition(phone.position);
    phone.position.lerp(eyes, 0.12);
    phone.lookAt(eyes);
    hand.attach(phone);
  };

  const place = (name: ModelName, at: Point, facing = 0, size = 1): Group => {
    const group = new Group();
    group.position.set(...at);
    group.rotation.y = facing;
    group.scale.setScalar(size);
    ask(name, ({ scene, animations: [motion] }) => {
      const body = clone(scene);
      if (motion) {
        const mixer = new AnimationMixer(body);
        mixer.clipAction(motion).setLoop(LoopPingPong, Infinity).play();
        mixer.setTime((living.length * 1.7) % motion.duration);
        living.push({ group, move: (seconds) => mixer.update(seconds) });
        if (READERS.includes(name)) hold(body);
        group.add(shade(1, 0.85));
      }
      group.add(body);
    });
    return group;
  };

  const wander = (
    name: (typeof WALKERS)[number],
    range: readonly [number, number],
    at: Point,
  ): Group => {
    const group = new Group();
    group.position.set(...at);
    group.rotation.y = (Math.sign(at[0]) * Math.PI) / 2;
    ask(name, async ({ scene, animations: [idle, stride] }, prepare) => {
      if (!idle || !stride) return;
      const body = clone(scene);
      body.traverse((node) => {
        node.castShadow = false;
      });
      group.add(shade(0.7, 0.6), body);
      const silhouette = createSilhouette(body, new Vector3(0, HUNG_LAMP, at[2] + FROM_LAMP));
      silhouette.follow(group.position);
      await prepare(silhouette.stage);
      await prepare(silhouette.shadow);
      group.parent?.add(silhouette.shadow);
      silhouettes.push({ group, silhouette });
      const walk = createWalker(group, body, [idle, stride], range);
      living.push({
        group,
        move: (seconds, eye) => {
          walk(seconds, eye);
          silhouette.follow(group.position);
        },
      });
    });
    return group;
  };

  const frame = (size: readonly [number, number], at: Point): Group => {
    const group = new Group();
    group.position.set(...at);
    ask('cadre', ({ scene }) => {
      scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const { geometry, material } = node as Mesh;
        const carved = new Mesh(fitFrame(geometry, size), material);
        carved.castShadow = true;
        carved.receiveShadow = true;
        const rim = surround(...size, RIM);
        metricUv(rim);
        group.add(carved, new Mesh(rim, gold));
      });
    });
    return group;
  };

  const populate = (figures: readonly Figure[]): Group => {
    const group = new Group();
    const chosen = figures.map(({ niche }, index) =>
      niche ? FIGURES[(index % 2) * 2] : FIGURES[index % FIGURES.length],
    );
    for (const name of FIGURES) {
      const mine = figures.filter((_, index) => chosen[index] === name);
      if (!mine.length) continue;
      ask(name, async ({ scene }, prepare) => {
        const body = scene.getObjectByProperty('isMesh', true) as Mesh | undefined;
        if (!body) return;
        const geometry = body.geometry.clone();
        relief(geometry);
        const crowd = new InstancedMesh(geometry, carved, mine.length);
        mine.forEach(({ at, tall }, index) => {
          crowd.setMatrixAt(index, at.clone().multiply(new Matrix4().makeScale(tall, tall, tall)));
        });
        crowd.castShadow = true;
        crowd.receiveShadow = true;
        await prepare(crowd);
        group.add(crowd);
      });
    }
    return group;
  };

  const load = async (
    names: readonly ModelName[] = [...wanted.keys()],
    prepare: Prepare = () => Promise.resolve(),
  ): Promise<void> => {
    await Promise.allSettled(names.map((name) => fill(name, prepare)));
  };

  const spot = new Vector3();
  const animate = (seconds: number, eye: Vector3) => {
    for (const { group, move } of living)
      if (group.getWorldPosition(spot).distanceTo(eye) < SIGHT) move(seconds, eye);
  };

  const cast = (renderer: WebGLRenderer, eye: Vector3) => {
    for (const { group, silhouette } of silhouettes)
      if (group.getWorldPosition(spot).distanceTo(eye) < SIGHT) silhouette.cast(renderer);
  };

  const dispose = () => {
    for (const { silhouette } of silhouettes) silhouette.dispose();
  };

  const reflect = (surroundings: Texture | null, intensity: number) => {
    for (const material of dressed) {
      material.envMap = surroundings;
      material.envMapIntensity = intensity;
    }
  };

  const mirror = async (room: Object3D, surroundings: Texture, prepare: Prepare) => {
    const swaps: { mesh: Mesh; own: Material }[] = [];
    const rehearsal = new Group();
    const owned = new Map<Material, MeshStandardMaterial>();
    room.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const mesh = node as Mesh;
      const { material } = mesh;
      if (!(material instanceof MeshStandardMaterial)) return;
      const own = owned.get(material) ?? material.clone();
      if (own.name === MIRROR) own.onBeforeCompile = reflectWalls;
      own.envMap = surroundings;
      own.envMapIntensity = dressed.has(material) ? 1 : 0.3;
      owned.set(material, own);
      swaps.push({ mesh, own });
      const understudy = mesh.clone(false);
      understudy.material = own;
      rehearsal.add(understudy);
    });
    await prepare(rehearsal);
    for (const { mesh, own } of swaps) mesh.material = own;
  };

  return { place, wander, frame, populate, load, animate, cast, reflect, mirror, dispose };
};

export type Models = ReturnType<typeof createModels>;
