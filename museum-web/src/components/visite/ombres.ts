import { Matrix4, type PerspectiveCamera, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const shader = {
  name: 'ombres-de-contact',
  uniforms: {
    tDiffuse: { value: null },
    depth: { value: null },
    toScreen: { value: new Matrix4() },
  },
  vertexShader: `
    varying vec2 at;
    void main() {
      at = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D depth;
    uniform mat4 toScreen;
    varying vec2 at;
    const int SAMPLES = 18;
    const float REACH = 0.55;
    vec3 seen(vec2 where) {
      vec3 screen = vec3(where, texture2D(depth, where).r) * 2.0 - 1.0;
      float away = toScreen[3][2] / (screen.z + toScreen[2][2]);
      return vec3((screen.xy + toScreen[2].xy) * away / vec2(toScreen[0][0], toScreen[1][1]), -away);
    }
    void main() {
      vec4 colour = texture2D(tDiffuse, at);
      vec3 here = seen(at);
      vec3 facing = normalize(cross(dFdx(here), dFdy(here)));
      vec2 spread = min(vec2(toScreen[0][0], toScreen[1][1]) * REACH / -here.z * 0.5, 0.14);
      float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float closed = 0.0;
      for (int index = 0; index < SAMPLES; index++) {
        float share = (float(index) + 0.5) / float(SAMPLES);
        float angle = turn + float(index) * 2.3999632;
        vec3 toward = seen(at + vec2(cos(angle), sin(angle)) * share * spread) - here;
        float far = dot(toward, toward);
        closed += max(0.0, dot(toward, facing) - 0.015 - 0.002 * -here.z)
          / sqrt(far + 0.0004) * (1.0 - smoothstep(REACH * 0.5, REACH * 1.6, sqrt(far)));
      }
      float shade = 1.0 - 0.85 * clamp(closed / float(SAMPLES) * 1.9, 0.0, 1.0);
      vec2 inPair = mod(floor(gl_FragCoord.xy), 2.0) - 0.5;
      shade -= dFdx(shade) * inPair.x;
      shade -= dFdy(shade) * inPair.y;
      float glow = smoothstep(0.9, 1.6, max(colour.r, max(colour.g, colour.b)));
      float haze = smoothstep(30.0, 60.0, -here.z);
      gl_FragColor = vec4(colour.rgb * mix(shade, 1.0, max(glow, haze)), colour.a);
    }`,
};

export class ContactShadows extends ShaderPass {
  constructor(private readonly camera: PerspectiveCamera) {
    super(shader);
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
    seconds: number,
    masked: boolean,
  ) {
    const { depth, toScreen } = this.uniforms;
    if (depth) depth.value = readBuffer.depthTexture;
    if (toScreen) toScreen.value = this.camera.projectionMatrix;
    super.render(renderer, writeBuffer, readBuffer, seconds, masked);
  }
}
