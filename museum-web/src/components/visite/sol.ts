import {
  AdditiveBlending,
  type Camera,
  Color,
  Group,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type Scene,
  type ShaderMaterial,
  type WebGLRenderer,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

import { Workshop } from './formes';
import { ROOM } from './plafonds';
import { type Materials, PARQUET, PAVING } from './matieres';

const STREET = 60;

export const buildFloor = ({ paving }: Materials): Promise<Group> => {
  const outside = new PlaneGeometry(120, STREET);
  outside.rotateX(-Math.PI / 2);
  return new Workshop().add(paving, outside, [0, 0, STREET / 2]).build();
};

interface Gloss extends Reflector {
  trace: (renderer: WebGLRenderer, world: Scene, camera: Camera) => void;
}

export const buildGloss = (rooms: number, { parquet, paving }: Materials): Gloss => {
  const depth = rooms * ROOM.length + STREET;
  const gloss = new Reflector(new PlaneGeometry(120, depth), {
    multisample: 0,
    shader: {
      name: 'gloss',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        wood: { value: null },
        wet: { value: null },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirrored;
        varying vec3 ground;
        void main() {
          mirrored = textureMatrix * vec4(position, 1.0);
          ground = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D wood;
        uniform sampler2D wet;
        varying vec4 mirrored;
        varying vec3 ground;
        void main() {
          vec3 view = cameraPosition - ground;
          float away = length(view);
          float fresnel = pow(1.0 - clamp(view.y / away, 0.0, 1.0), 4.0);
          bool street = ground.z > 0.0;
          float grain = street
            ? texture2D(wet, ground.xz / ${PAVING.toFixed(1)}).g * 2.5
            : texture2D(wood, ground.xz / ${PARQUET.toFixed(1)}).r * 3.0;
          float puddle = street
            ? smoothstep(0.35, 0.75, texture2D(wet, ground.xz / 23.0).g * 1.6
              + 0.5 * sin(ground.x * 0.55 + sin(ground.z * 0.4) * 2.0) * sin(ground.z * 0.33) + 0.2)
            : 1.0;
          vec2 at = mirrored.xy / mirrored.w;
          at += (grain - 0.6) * (street ? 0.02 * (1.0 - puddle * 0.8) : 0.006);
          float blur = street ? mix(3.4, 0.8, puddle) : 2.2;
          float reach = 0.0035 * blur;
          vec3 seen = textureLod(tDiffuse, at, blur).rgb * 0.3;
          seen += textureLod(tDiffuse, at + vec2(0.0, reach), blur).rgb * 0.2;
          seen += textureLod(tDiffuse, at - vec2(0.0, reach), blur).rgb * 0.2;
          seen += textureLod(tDiffuse, at + vec2(reach * 0.6, 0.0), blur).rgb * 0.15;
          seen += textureLod(tDiffuse, at - vec2(reach * 0.6, 0.0), blur).rgb * 0.15;
          float strength = street ? mix(0.12, 0.55, puddle) : 0.3 * (0.7 + 0.3 * smoothstep(0.3, 0.8, grain));
          seen = min(seen, vec3(3.0));
          gl_FragColor = vec4(seen * strength * (0.25 + 0.75 * fresnel), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  const { material } = gloss;
  if (!Array.isArray(material)) {
    const { wood, wet } = (material as ShaderMaterial).uniforms;
    if (wood) wood.value = parquet.map;
    if (wet) wet.value = paving.map;
    material.transparent = true;
    material.depthWrite = false;
    material.blending = AdditiveBlending;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
  }
  const { texture } = gloss.getRenderTarget();
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  gloss.rotation.x = -Math.PI / 2;
  gloss.position.set(0, 0.003, STREET - depth / 2);
  const reflect = gloss.onBeforeRender.bind(gloss);
  gloss.onBeforeRender = () => undefined;
  const group = new Group();
  return Object.assign(gloss, {
    trace: (renderer: WebGLRenderer, world: Scene, camera: Camera) => {
      camera.updateMatrixWorld();
      reflect(renderer, world, camera, gloss.geometry, material as ShaderMaterial, group);
    },
  });
};

const BLUE = new Color(0x5b9dff);
const START = 30;

export const buildThread = (rooms: number) => {
  const ribbon = (strength: number) => {
    const geometry = new PlaneGeometry(0.044, 1);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0.034, -0.5);
    const mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color: BLUE.clone().multiplyScalar(strength),
        transparent: true,
        opacity: strength > 1 ? 1 : 0.5,
        depthWrite: false,
      }),
    );
    mesh.position.z = START;
    return mesh;
  };
  const [ahead, walked] = [ribbon(0.5), ribbon(2.6)];
  ahead.scale.z = START + (rooms - 0.5) * ROOM.length;
  const rings = Array.from({ length: rooms }, (_, index) => {
    const ring = new Mesh(
      new RingGeometry(0.42, 0.455, 64),
      new MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(2.2), depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.035, -(index + 0.5) * ROOM.length);
    return ring;
  });
  return {
    ribbons: [ahead, walked, ...rings],
    follow: (z: number) => {
      walked.scale.z = MathUtils.clamp(START - z + 1.2, 0.01, ahead.scale.z);
    },
  };
};
