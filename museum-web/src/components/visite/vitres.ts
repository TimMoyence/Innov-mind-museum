import { ShaderMaterial, UniformsLib, UniformsUtils } from 'three';

const ROOM = { wide: 3.4, tall: 3.3, deep: 4.4 };

export const createWindow = (light: number): ShaderMaterial =>
  new ShaderMaterial({
    fog: true,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), light: { value: light } },
    vertexShader: `
      varying vec3 world;
      varying vec3 facing;
      #include <fog_pars_vertex>
      void main() {
        world = (modelMatrix * vec4(position, 1.0)).xyz;
        facing = mat3(modelMatrix) * normal;
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float light;
      varying vec3 world;
      varying vec3 facing;
      #include <common>
      #include <fog_pars_fragment>

      const vec3 ROOM = vec3(${ROOM.wide.toFixed(2)}, ${ROOM.tall.toFixed(2)}, ${ROOM.deep.toFixed(2)});

      float draw(vec2 seed) {
        return fract(sin(dot(seed, vec2(41.3, 289.1))) * 45758.5453);
      }

      vec3 hung(vec2 at, vec2 middle, vec2 half_, vec3 wall, float seed) {
        vec2 away = abs(at - middle) - half_;
        float edge = max(away.x, away.y);
        if (edge > 0.09) return wall * (1.0 - 0.35 * smoothstep(0.3, 0.09, edge));
        if (edge > 0.0) return vec3(0.62, 0.4, 0.14);
        vec2 inside = (at - middle) / half_;
        vec3 sky = mix(vec3(0.36, 0.42, 0.44), vec3(0.62, 0.5, 0.34), seed);
        vec3 land = mix(vec3(0.1, 0.13, 0.07), vec3(0.22, 0.09, 0.05), fract(seed * 7.0));
        return mix(land, sky, smoothstep(-0.15, 0.2, inside.y + 0.25 * sin(inside.x * 4.0 + seed * 9.0)));
      }

      void main() {
        vec3 normal_ = normalize(facing);
        vec3 aside = abs(normal_.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(normal_.z, 0.0, -normal_.x));
        vec3 view = normalize(world - cameraPosition);
        vec3 ray = vec3(dot(view, aside), view.y, max(-dot(view, normal_), 0.02));
        ray.xy += vec2(lessThan(abs(ray.xy), vec2(1e-4))) * 1e-4;

        vec2 spot = vec2(dot(world, aside), world.y);
        vec2 cell = floor(spot / ROOM.xy);
        vec3 from = vec3(spot - cell * ROOM.xy, 0.0);
        float plane = floor(dot(world, normal_) + 0.5);
        float seed = draw(cell + plane);
        float other = draw(cell.yx + plane + 3.7);

        vec3 limit = (step(0.0, ray) * ROOM - from) / ray;
        float reach = min(limit.x, min(limit.y, limit.z));
        vec3 hit = from + ray * reach;

        vec3 paper = seed < 0.3 ? vec3(0.62, 0.5, 0.34)
          : seed < 0.55 ? vec3(0.42, 0.13, 0.1)
          : seed < 0.78 ? vec3(0.2, 0.3, 0.24)
          : vec3(0.52, 0.42, 0.36);
        paper *= 0.92 + 0.08 * step(0.5, fract(hit.x * 4.0 + hit.z * 4.0));
        vec3 skirting = vec3(0.68, 0.6, 0.48);
        vec3 surface;
        if (limit.y <= reach) {
          vec2 plank = hit.xz * vec2(5.0, 0.9);
          surface = ray.y > 0.0
            ? vec3(0.78, 0.71, 0.6)
            : vec3(0.3, 0.17, 0.08) * (0.75 + 0.4 * draw(floor(plank)));
        } else {
          surface = paper;
          vec2 at = limit.z <= reach ? hit.xy : hit.zy;
          vec2 middle = vec2(limit.z <= reach ? 1.7 : 2.2, 1.75);
          surface = hung(at, middle, vec2(0.42 + 0.4 * other, 0.36 + 0.26 * seed), surface, other);
          if (hit.y < 0.32 || hit.y > ROOM.y - 0.22) surface = skirting;
          if (limit.z <= reach && other > 0.55 && hit.y < 1.05 && abs(hit.x - 1.7) < 0.9)
            surface = vec3(0.13, 0.07, 0.035) * (1.0 + 0.6 * step(0.98, hit.y));
        }

        vec3 lamp = vec3(ROOM.x * 0.5, ROOM.y - 0.75, ROOM.z * 0.5);
        float gap = distance(hit, lamp);
        float corner = min(min(hit.x, ROOM.x - hit.x), min(hit.y, ROOM.y - hit.y));
        float shine = 2.6 / (1.0 + gap * gap * 0.55) * (0.62 + 0.38 * smoothstep(0.0, 0.5, corner));
        vec3 inside = surface * shine * vec3(1.25, 0.6, 0.22);
        float miss = length(cross(lamp - from, normalize(ray)));
        inside += vec3(1.0, 0.72, 0.4) * (smoothstep(0.17, 0.12, miss) * 2.4 + 0.12 / (0.12 + miss * miss * 5.0));

        vec2 near = from.xy + ray.xy / ray.z * 0.22;
        float folds = 0.72 + 0.28 * sin(near.x * 34.0 + 3.0 * sin(near.x * 5.0));
        float veil = step(0.62, fract(seed * 13.0)) * 0.55;
        inside = mix(inside, vec3(1.15, 0.52, 0.14) * folds, veil);

        vec3 bounce = reflect(view, normal_);
        vec3 dusk = mix(vec3(0.05, 0.06, 0.1), vec3(0.012, 0.035, 0.085), smoothstep(-0.05, 0.45, bounce.y));
        float ripple = draw(floor(spot / vec2(0.55, 0.62)));
        float fresnel = 0.3 + 0.7 * pow(1.0 - clamp(-dot(view, normal_), 0.0, 1.0), 5.0);
        vec3 color = inside * light + dusk * fresnel * (0.85 + 0.45 * ripple);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
