import {
  type Camera,
  DepthTexture,
  HalfFloatType,
  InstancedMesh,
  type Material,
  Mesh,
  type Object3D,
  type Scene,
  SkinnedMesh,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const BACKSTAGE = 1;
const SIDE = 4;

const stageOf = (samples: number) =>
  new WebGLRenderTarget(SIDE, SIDE, {
    type: HalfFloatType,
    samples,
    ...(samples && { depthTexture: new DepthTexture(SIDE, SIDE) }),
  });

export const createRehearsal = (
  renderer: WebGLRenderer,
  world: Scene,
  camera: Camera,
  lights: Object3D,
  samples: number,
) => {
  const mirror = stageOf(0);
  const screen = samples ? stageOf(samples) : null;
  const known = new Set<string>();
  const watcher = camera.clone();
  watcher.layers.set(BACKSTAGE);
  lights.traverse((node) => {
    node.layers.enable(BACKSTAGE);
  });

  const finished = () =>
    renderer.readRenderTargetPixelsAsync(mirror, 0, 0, 1, 1, new Uint16Array(4));

  const casts = (mesh: Mesh) => {
    const key = ['ombre', mesh instanceof SkinnedMesh, mesh instanceof InstancedMesh].join();
    if (!mesh.castShadow || known.has(key)) return false;
    known.add(key);
    return true;
  };

  const play = (mesh: Mesh, piece: Object3D, stage: WebGLRenderTarget | null) => {
    const guest = piece !== world && !piece.parent;
    const shadows = renderer.shadowMap.needsUpdate;
    const casting = casts(mesh);
    const { frustumCulled } = mesh;
    if (guest) world.add(piece);
    renderer.shadowMap.needsUpdate = casting;
    mesh.frustumCulled = false;
    mesh.layers.enable(BACKSTAGE);
    renderer.setRenderTarget(stage);
    renderer.render(world, watcher);
    renderer.setRenderTarget(null);
    mesh.layers.disable(BACKSTAGE);
    mesh.frustumCulled = frustumCulled;
    renderer.shadowMap.needsUpdate = shadows || casting;
    if (guest) piece.removeFromParent();
  };

  const newcomers = (piece: Object3D, stage: WebGLRenderTarget | null) => {
    const found: Mesh[] = [];
    piece.traverse((node) => {
      if (!(node instanceof Mesh) || node instanceof Reflector) return;
      const mesh = node as Mesh<Mesh['geometry'], Material>;
      const { material } = mesh;
      const { currentProgram } = renderer.properties.get(material) as {
        currentProgram?: { id: number };
      };
      const key = [
        currentProgram?.id,
        material.side,
        material.transparent,
        stage?.samples ?? 'page',
      ].join();
      if (!currentProgram || known.has(key)) return;
      known.add(key);
      found.push(mesh);
    });
    return found;
  };

  const rehearse = async (piece: Object3D) => {
    for (const stage of [mirror, screen]) {
      renderer.setRenderTarget(stage);
      const compiled = renderer.compileAsync(piece, camera, world);
      renderer.setRenderTarget(null);
      await compiled;
      if (!stage && renderer.domElement.isConnected) return;
      for (const mesh of newcomers(piece, stage)) {
        play(mesh, piece, stage);
        await finished();
      }
    }
  };

  const dispose = () => {
    mirror.dispose();
    screen?.dispose();
  };

  return { rehearse, finished, dispose };
};
