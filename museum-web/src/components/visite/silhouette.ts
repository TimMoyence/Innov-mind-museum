import {
  Camera,
  LinearMipmapLinearFilter,
  Mesh,
  type Object3D,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
  type Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

const REACH = 1.7;
const WAIST = 0.8;
const PIXELS = 256;
const ABOVE_FLOOR = 0.009;

export const createSilhouette = (body: Object3D, lamp: Vector3) => {
  const target = new WebGLRenderTarget(PIXELS, PIXELS, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const middle = new Vector2();
  const feet = new Vector2();
  const flattened = new ShaderMaterial({
    depthTest: false,
    uniforms: { lamp: { value: lamp }, middle: { value: middle } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec3 lamp;
      uniform vec2 middle;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 spot = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec2 ground = lamp.xz + (spot.xz - lamp.xz) * lamp.y / (lamp.y - spot.y);
        gl_Position = vec4((ground - middle) / ${REACH.toFixed(2)}, 0.0, 1.0);
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  const stage = new Scene();
  body.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const { geometry, skeleton, bindMatrix } = node as SkinnedMesh;
    const double = new SkinnedMesh(geometry, flattened);
    double.bind(skeleton, bindMatrix);
    double.frustumCulled = false;
    stage.add(double);
  });
  const shadow = new Mesh(
    new PlaneGeometry(REACH * 2, REACH * 2).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        traced: { value: target.texture },
        middle: { value: middle },
        feet: { value: feet },
      },
      vertexShader: `
        varying vec2 at;
        void main() {
          at = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D traced;
        uniform vec2 middle;
        uniform vec2 feet;
        varying vec2 at;
        void main() {
          float away = distance(at + middle, feet);
          float haze = 1.0 + 2.4 * smoothstep(0.1, 1.6, away);
          float spread = 0.004 * haze;
          vec2 here = at / ${(REACH * 2).toFixed(2)} + 0.5;
          float dark = textureLod(traced, here, haze).r * 0.28;
          for (int turn = 0; turn < 6; turn++) {
            float angle = float(turn) * 1.0472;
            dark += textureLod(traced, here + vec2(cos(angle), sin(angle)) * spread, haze).r * 0.12;
          }
          float edge = 1.0 - smoothstep(0.42, 0.5, max(abs(here.x - 0.5), abs(here.y - 0.5)));
          gl_FragColor = vec4(vec3(0.0), dark * edge * mix(0.62, 0.3, smoothstep(0.0, 1.7, away)));
        }`,
    }),
  );
  shadow.name = 'ombre-portee';
  shadow.position.y = ABOVE_FLOOR;
  const camera = new Camera();

  return {
    shadow,
    stage,
    follow: ({ x, z }: Vector3) => {
      feet.set(x, z);
      const stretch = lamp.y / (lamp.y - WAIST);
      middle.set(lamp.x + (x - lamp.x) * stretch, lamp.z + (z - lamp.z) * stretch);
      shadow.position.x = middle.x;
      shadow.position.z = middle.y;
    },
    cast: (renderer: WebGLRenderer) => {
      renderer.setRenderTarget(target);
      renderer.render(stage, camera);
      renderer.setRenderTarget(null);
    },
    dispose: () => {
      target.dispose();
      flattened.dispose();
    },
  };
};

export type Silhouette = ReturnType<typeof createSilhouette>;
