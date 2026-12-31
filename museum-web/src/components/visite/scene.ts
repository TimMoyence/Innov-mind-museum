import {
  DepthTexture,
  FogExp2,
  HalfFloatType,
  MathUtils,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as World,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { ARTWORKS, MUSEUMS, type MuseumId } from '@/content/artworks';

import type { Focus } from './Arret';
import { buildFacade, buildSky, facadeMaterials } from './facade';
import { breathe, createStream, nextFrame } from './flux';
import { placeOf } from './lieu';
import { captureRoom, createLights, reflectionsOf } from './lumieres';
import { EYE, type Pose, walk } from './marche';
import { createLabel, createShade } from './matieres';
import { createModels, type ModelName } from './modeles';
import { ContactShadows } from './ombres';
import { ROOM } from './plafonds';
import { createRehearsal } from './repetition';
import { buildRoom, HANG, sideOf } from './salle';
import { buildFloor, buildGloss, buildThread } from './sol';

const NIGHT = 0x0b1220;
const LARGEST = { width: 4.6, height: 3 };
const MAX_RATIO = 1.75;
const SMOOTHING = 4;
const MAX_PIXELS = 3_000_000;
const FASTEST_SCREEN_MS = 8.4;
const LATE = 1.25;
const FARTHEST = 10.6;
const APPROACH = 0.9;
const REST_MS = 450;
const IN_THE_STREET: readonly ModelName[] = [
  'cadre',
  'reverbere',
  'lanterne',
  'adele',
  'claire',
  'samuel',
  'marc',
];
const SCULPTURES = ['venus-de-milo'];
type Grade = 'visite' | 'detail';

export interface Scene {
  focus: (artworkId: string, focus: Focus | undefined) => void;
  dispose: () => void;
}

interface SceneOptions {
  root: HTMLElement;
  museum: MuseumId;
  leaving: AbortController;
  onLost: () => void;
}

interface Hanging {
  id: string;
  section: HTMLElement;
  stage: HTMLElement;
  image: HTMLImageElement;
  size: [number, number];
  side: number;
  middle: number;
  canvas: Texture;
  grade?: Grade;
}

const painting = (canvas: Texture, size: [number, number]) => {
  canvas.flipY = false;
  canvas.colorSpace = SRGBColorSpace;
  canvas.anisotropy = 16;
  return new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ map: canvas, fog: false }));
};

const cartel = (artworkId: string, museum: MuseumId): Mesh => {
  const locale = document.documentElement.lang === 'en' ? 'en' : 'fr';
  const work = ARTWORKS.find(({ id }) => id === artworkId);
  if (!work) return createLabel([]);
  const { name, city } = MUSEUMS[museum];
  const place = placeOf({ museum: { name: name[locale], city: city[locale] } });
  return createLabel([work.title[locale], work.artist[locale], work.date[locale], place]);
};

const free = (object: Object3D) => {
  if (!('geometry' in object)) return;
  const { geometry, material } = object as Mesh;
  geometry.dispose();
  for (const one of [material].flat()) {
    for (const value of Object.values(one) as unknown[])
      if (value instanceof Texture) value.dispose();
    one.dispose();
  }
};

const createOptics = (renderer: WebGLRenderer, world: World, camera: PerspectiveCamera) => {
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples: SMOOTHING,
      depthTexture: new DepthTexture(1, 1),
    }),
  );
  const contact = new ContactShadows(camera);
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.2, 0.6, 2.3);
  for (const pass of [new RenderPass(world, camera), contact, bloom, new OutputPass()])
    composer.addPass(pass);
  const lenses = new Group();
  for (const lens of [
    contact.material,
    bloom.materialHighPassFilter,
    ...bloom.separableBlurMaterials,
    bloom.compositeMaterial,
    bloom.blendMaterial,
  ])
    lenses.add(new Mesh(new PlaneGeometry(), lens));
  return {
    lenses,
    render: () => {
      composer.render();
    },
    resize: (width: number, height: number, ratio: number) => {
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
      bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
    },
    dispose: () => {
      contact.dispose();
      composer.dispose();
      bloom.dispose();
    },
  };
};

const assemble = async (
  { root, museum, leaving: { signal }, onLost }: SceneOptions,
  onDispose: (release: () => void) => void,
): Promise<Pick<Scene, 'focus'>> => {
  const museums = Object.keys(MUSEUMS) as MuseumId[];
  const start = museums.indexOf(museum);
  const [street, ...rest] = root.querySelectorAll<HTMLElement>('[data-etape]');
  const exit = rest.pop();
  if (!street || !exit) throw new Error('parcours incomplet');

  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new WebGLRenderer({ antialias: small, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  onDispose(() => {
    renderer.dispose();
    canvas.remove();
    root.removeAttribute('data-face');
  });
  canvas.className = 'visite-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const lost = (event: Event) => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener('webglcontextlost', lost, { once: true });
  onDispose(() => {
    canvas.removeEventListener('webglcontextlost', lost);
  });
  renderer.setClearColor(NIGHT);

  const world = new World();
  world.fog = new FogExp2(NIGHT, 0.007);
  let [outside, inside]: Texture[] = [];
  const reflections: Texture[] = [];
  onDispose(() => {
    world.traverse(free);
    for (const texture of [outside, inside, ...reflections]) texture?.dispose();
  });
  const camera = new PerspectiveCamera(42, 1, 0.1, 160);

  const stream = createStream({ fine: !small, signal });
  const materials = facadeMaterials(museum, stream);
  const shade = createShade();
  const models = createModels(materials, shade, stream);
  onDispose(models.dispose);
  const neighbours: { canvas: Texture; source: string }[] = [];
  await breathe();
  stream.check();
  const facade = await buildFacade(museum, materials, models);
  const rooms: Pick<Awaited<ReturnType<typeof buildRoom>>, 'room' | 'furniture'>[] = [];
  world.add(facade);
  const hang = async (section: HTMLElement, index: number): Promise<Hanging[]> => {
    const image = section.querySelector('img');
    const stage = section.querySelector<HTMLElement>('.visite-scene');
    const room = museums[(start + index) % museums.length];
    if (!image || !stage || !room) return [];
    const ratio = image.width / image.height;
    const width = Math.min(LARGEST.width, LARGEST.height * ratio);
    const size: [number, number] = [width, width / ratio];
    const side = sideOf(index);
    const middle = -(index + 0.5) * ROOM.length;
    const wall = side * (ROOM.width / 2);
    const canvas = new Texture();
    const hung = painting(canvas, size);
    hung.position.set(wall - side * 0.05, HANG, middle);
    hung.rotation.y = (-side * Math.PI) / 2;
    const others = ARTWORKS.filter(
      (work) => work.museum === room && work.id !== section.id && !SCULPTURES.includes(work.id),
    ).map((work) => ({ id: work.id, ratio: work.size[0] / work.size[1] }));
    const last = index === rest.length - 1;
    const built = await buildRoom(
      room,
      index,
      last,
      size,
      others,
      materials,
      models,
      shade,
      stream,
    );
    for (const picture of built.pictures) {
      const surface = new Texture();
      const small = painting(surface, picture.size);
      small.rotation.y = picture.turn;
      small.position.set(...picture.at);
      small.translateZ(0.05);
      small.visible = false;
      surface.onUpdate = () => {
        small.visible = true;
      };
      built.furniture.add(small);
      neighbours.push({
        canvas: surface,
        source: `/_next/image?url=${encodeURIComponent(`/images/oeuvres/${picture.id}.webp`)}&w=828&q=75`,
      });
    }
    const label = cartel(section.id, room);
    label.position.set(wall - side * 0.03, 1.35, middle - side * (width / 2 + 0.62));
    label.rotation.y = (-side * Math.PI) / 2;
    built.furniture.add(hung, label);
    rooms.push(built);
    world.add(built.room);
    return [{ id: section.id, section, stage, image, size, side, middle, canvas }];
  };
  const hangings: Hanging[] = [];
  for (const [index, section] of rest.entries()) {
    stream.check();
    hangings.push(...(await hang(section, index)));
  }
  stream.check();
  const gloss = buildGloss(hangings.length, materials);
  onDispose(() => {
    gloss.dispose();
  });
  const thread = buildThread(hangings.length);
  const lights = createLights(small ? 1024 : 2048);
  const sky = buildSky();
  world.add(await buildFloor(materials), gloss, ...thread.ribbons, sky, lights.group);

  const optics = small ? undefined : createOptics(renderer, world, camera);
  onDispose(() => {
    optics?.dispose();
  });
  let entered = Number.NaN;
  const enter = () => {
    const inside = Math.max(-1, Math.floor(-(camera.position.z + 1) / ROOM.length));
    if (inside === entered) return;
    entered = inside;
    facade.visible = inside < 0;
    rooms.forEach(({ room, furniture }, index) => {
      room.visible = index >= inside;
      furniture.visible = index <= inside + 1;
    });
    renderer.shadowMap.needsUpdate = true;
  };
  const surround = () => {
    const indoors = camera.position.z < 1;
    const surroundings = (indoors ? inside : outside) ?? null;
    world.environment = surroundings;
    world.environmentIntensity = indoors ? 0.12 : 0.14;
    models.reflect(surroundings, indoors ? 0.6 : 0.3);
  };
  const {
    rehearse: prepare,
    finished,
    dispose: closeRehearsal,
  } = createRehearsal(renderer, world, camera, lights.group, small ? 0 : SMOOTHING);
  onDispose(closeRehearsal);
  const render = () => {
    enter();
    if (lights.follow(progress, poses.length)) renderer.shadowMap.needsUpdate = true;
    thread.follow(camera.position.z);
    surround();
    sky.position.copy(camera.position);
    models.cast(renderer, camera.position);
    gloss.trace(renderer, world, camera);
    if (optics) optics.render();
    else renderer.render(world, camera);
  };

  const show = async (hanging: Hanging, grade: Grade) => {
    if (hanging.grade === grade) return;
    hanging.grade = grade;
    await stream.paint(hanging.canvas, `/images/oeuvres/${hanging.id}-${grade}.webp`, true);
  };
  const sharpen = () => {
    hangings.forEach((hanging, index) => {
      const away = Math.abs(index + 1 - here);
      const wanted = away === 0 && resting && !small ? 'detail' : 'visite';
      if (away <= 1) show(hanging, wanted).catch(() => undefined);
      else if (hanging.grade === 'detail') show(hanging, 'visite').catch(() => undefined);
    });
  };

  let poses: Pose[] = [];
  let walks: number[] = [];
  const measure = () => {
    const { innerWidth: width, innerHeight: height } = window;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    optics?.resize(width, height, ratio);
    const mirror = small ? 0.6 : 0.42;
    gloss.getRenderTarget().setSize(Math.round(width * mirror), Math.round(height * mirror));
    camera.fov = width < height ? 56 : 42;
    const view = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2));
    const narrow = width < 1024;
    walks = hangings.map(
      ({ section }) => Number.parseFloat(getComputedStyle(section).paddingTop) || 0,
    );
    poses = [
      {
        x: narrow ? 0 : -2,
        y: EYE,
        z: narrow ? 47 : 41,
        turn: 0,
        shift: narrow ? [0, -height * 0.03] : [width * 0.19, height * 0.17],
        reach: 26,
      },
      ...hangings.map(({ image, stage, size, side, middle }): Pose => {
        const [seen, around] = [
          (image.offsetParent ?? stage).getBoundingClientRect(),
          stage.getBoundingClientRect(),
        ];
        const distance = Math.min((size[1] * height) / (image.offsetHeight * view), FARTHEST);
        return {
          x: side * (ROOM.width / 2 - distance),
          y: HANG,
          z: middle,
          turn: (side * Math.PI) / 2,
          shift: [
            seen.left + image.offsetLeft + image.offsetWidth / 2 - width / 2,
            seen.top - around.top + image.offsetTop + image.offsetHeight / 2 - height / 2,
          ],
          reach: ROOM.length / 2,
        };
      }),
    ];
  };

  const focused = new Map<string, Focus>();
  const pointer = { x: 0, y: 0 };
  const look = new Vector3();
  let progress = 0;
  let here = -1;
  let resting = false;
  let scrolled = { at: 0, since: 0 };
  let ratio = Math.min(
    window.devicePixelRatio,
    MAX_RATIO,
    Math.max(1, Math.sqrt(MAX_PIXELS / (window.innerWidth * window.innerHeight))),
  );
  let closeness = 0;
  let aim: Focus = { x: 0.5, y: 0.5, zoom: 1 };

  const readProgress = () => {
    const before = window.innerHeight * APPROACH;
    return hangings.reduce(
      (sum, { section }, index) =>
        sum +
        MathUtils.clamp(
          (before - section.getBoundingClientRect().top) / (before + (walks[index] ?? 0)),
          0,
          1,
        ),
      0,
    );
  };

  const place = () => {
    const { innerWidth: width, innerHeight: height } = window;
    const step = walk(poses, progress);
    if (!step) return;
    camera.position.set(step.x, step.y, step.z);
    const hanging = hangings[Math.round(progress) - 1];
    if (hanging && closeness > 0.001) {
      const { side, size } = hanging;
      const wall = side * (ROOM.width / 2);
      const zoom = 1 + (aim.zoom - 1) * closeness;
      camera.position.x = wall + (step.x - wall) / zoom;
      camera.position.y -= (aim.y - 0.5) * size[1] * closeness;
      camera.position.z += (aim.x - 0.5) * size[0] * closeness * side;
    }
    const free = Math.min(1, Math.abs(progress - Math.max(1, Math.round(progress))) * 4);
    const turn = step.turn + pointer.x * 0.025 * free;
    look.set(Math.sin(turn), step.lift - pointer.y * 0.015 * free, -Math.cos(turn));
    camera.lookAt(look.add(camera.position));
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -step.shift[0], -step.shift[1], width, height);
  };

  let frame = 0;
  let last = performance.now();
  let average = 16;
  let pace = 16;
  let loaded = false;
  const mouse = { x: 0, y: 0 };
  const keepPace = (elapsed: number) => {
    if (loaded) average = MathUtils.lerp(average, elapsed, 0.03);
    pace = Math.max(FASTEST_SCREEN_MS, Math.min(pace, average));
    if (average <= pace * LATE || ratio <= 1) return;
    ratio = Math.max(1, ratio - 0.15);
    average = pace;
    measure();
  };
  const settle = (now: number, nearest: number) => {
    if (scrolled.at !== window.scrollY) scrolled = { at: window.scrollY, since: now };
    const settled = now - scrolled.since > REST_MS && Math.abs(progress - nearest) < 0.02;
    if (nearest === here && settled === resting) return;
    here = nearest;
    resting = settled;
    sharpen();
  };
  const approach = (wanted: Focus | undefined, seconds: number) => {
    if (wanted)
      aim = {
        x: MathUtils.damp(aim.x, wanted.x, 3, seconds),
        y: MathUtils.damp(aim.y, wanted.y, 3, seconds),
        zoom: MathUtils.damp(aim.zoom, wanted.zoom, 3, seconds),
      };
    closeness = MathUtils.damp(closeness, wanted ? 1 : 0, 3, seconds);
  };
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const elapsed = Math.min(now - last, 100);
    last = now;
    if (exit.getBoundingClientRect().top <= 0) return;
    keepPace(elapsed);
    const seconds = elapsed / 1000;
    progress = MathUtils.damp(progress, readProgress(), 7, seconds);
    const nearest = Math.round(progress);
    root.toggleAttribute('data-face', nearest > 0 && Math.abs(progress - nearest) < 0.015);
    settle(now, nearest);
    approach(focused.get(hangings[nearest - 1]?.id ?? ''), seconds);
    pointer.x = MathUtils.damp(pointer.x, mouse.x, 2.5, seconds);
    pointer.y = MathUtils.damp(pointer.y, mouse.y, 2.5, seconds);
    place();
    models.animate(seconds, camera.position);
    render();
  };

  const follow = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  const resized = new ResizeObserver(measure);

  onDispose(() => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    window.removeEventListener('pointermove', follow);
  });

  const halt = async () => {
    do await nextFrame();
    while (!resting && !signal.aborted);
    stream.check();
  };
  const stream3d = async () => {
    await models.load(IN_THE_STREET, prepare);
    stream.check();
    renderer.shadowMap.needsUpdate = true;
    await stream.refine(renderer);
    stream.check();
    sharpen();
    await models.load(undefined, prepare);
    stream.check();
    renderer.shadowMap.needsUpdate = true;
    await stream.refine(renderer);
    for (const { canvas: surface, source } of neighbours)
      await stream.hang(surface, source).catch(() => undefined);
    await stream.polish();
  };
  const mirrorRooms = async () => {
    for (const [index, { room }] of rooms.entries()) {
      stream.check();
      const near = rooms.slice(Math.max(0, index - 1), index + 2);
      const texture = await captureRoom(
        renderer,
        world,
        [0, ROOM.eye, -(index + 0.5) * ROOM.length],
        small ? 128 : 512,
        {
          shown: near.flatMap((one) => [one.room, one.furniture]),
          hidden: [gloss, facade, ...thread.ribbons],
          sky: materials.daylight.color,
          halt,
        },
      );
      reflections.push(texture);
      await models.mirror(room, texture, prepare);
    }
  };
  [outside, inside] = await Promise.all([
    reflectionsOf(renderer, 'rue'),
    reflectionsOf(renderer, 'musee'),
    stream.sketched(),
    ...hangings.map(({ canvas, image }) => stream.reuse(canvas, image)),
  ]);
  stream.check();
  measure();
  progress = readProgress();
  place();
  lights.follow(progress, poses.length);
  surround();
  await prepare(world);
  stream.check();
  await prepare(optics?.lenses ?? new Group());
  stream.check();
  renderer.shadowMap.needsUpdate = true;
  render();
  await finished();
  stream.check();
  root.prepend(canvas);
  resized.observe(root);
  window.addEventListener('pointermove', follow, { passive: true });
  frame = requestAnimationFrame(draw);
  stream3d()
    .catch(() => undefined)
    .then(() => {
      loaded = true;
      return mirrorRooms();
    })
    .catch(() => undefined);

  return {
    focus: (artworkId, focus) => {
      if (focus) focused.set(artworkId, focus);
      else focused.delete(artworkId);
    },
  };
};

export const createScene = async (options: SceneOptions): Promise<Scene> => {
  const releases: (() => void)[] = [];
  const dispose = () => {
    options.leaving.abort();
    for (const release of releases.splice(0).reverse()) release();
  };
  try {
    const { focus } = await assemble(options, (release) => {
      releases.push(release);
    });
    return { focus, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
};
