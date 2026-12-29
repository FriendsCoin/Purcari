/**
 * Fair-weather cloud. Over the model it is a handful of small cumulus one could
 * blow away; over the valley only its shadow is seen, crossing the hills.
 */

import { CircleGeometry, Group, Mesh, ShaderMaterial, Vector2, type BufferGeometry } from 'three';
import { MODEL } from '../layouts';
import { underSky, type World } from '../world';
import { drift } from './haze';

/** Height of the cloud base over the model's middle, valley units. */
const BASE = 6.4;

/**
 * Needs `uSun`. `cover` is how thick the cloud is over a point of the valley, 0–1;
 * `shade` what is left of the sun under it.
 */
export const COVER = /* glsl */ `
  uniform float uBlown, uOvercast;
  float coverHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float coverNoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(coverHash(i), coverHash(i + vec2(1, 0)), f.x), mix(coverHash(i + vec2(0, 1)), coverHash(i + vec2(1, 1)), f.x), f.y);
  }
  float cover(vec2 at){
    vec2 p = at * 0.085 + vec2(-uBlown * 0.021, uBlown * 0.007);
    float n = coverNoise(p) * 0.6 + coverNoise(p * 2.3 + 7.0) * 0.26 + coverNoise(p * 5.3 + 3.0) * 0.14;
    return smoothstep(0.6, 0.86, n);
  }
  float shade(vec2 at){
    vec2 lean = uSun.xz / max(uSun.y, 0.45) * ${BASE.toFixed(1)};
    return 1.0 - uOvercast * smoothstep(0.0, 0.45, cover(at + lean));
  }
`;

/** Shared by everything the shadow falls on. */
export const overcast = { value: 0 };
export const coverUniforms = { uBlown: drift, uOvercast: overcast };

/** How high they are heaped, and how much of the light one of the nine rough slices stops. */
const HEAP = 0.88;
const SLICES = 9;
const STOPS = 0.42;

export function buildClouds(world: World, detail: number) {
  // Thin enough, the slices are not told apart from the side.
  const slices = detail > 0.5 ? 18 : SLICES;
  const stops = 1 - (1 - STOPS) ** (SLICES / slices);
  const group = new Group();
  const k = MODEL.scale;
  const disc: BufferGeometry = new CircleGeometry(MODEL.radius * k, 72);
  disc.rotateX(-Math.PI / 2);
  const shared = {
    ...coverUniforms,
    uSun: { value: world.sun },
    uLight: { value: world.sky.light },
    uMid: { value: world.sky.mid },
    /** Direct and scattered light. */
    uPower: { value: new Vector2() },
    uLevel: { value: 0 },
  };
  for (let i = 0; i < slices; i += 1) {
    const mesh = new Mesh(
      disc,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: 2,
        uniforms: { ...shared, uSlice: { value: i / (slices - 1) } },
        vertexShader: /* glsl */ `
          varying vec2 vAt;
          varying float vOut;
          void main(){
            vAt = position.xz / ${k.toFixed(4)} + vec2(${MODEL.x.toFixed(1)}, ${MODEL.z.toFixed(1)});
            vOut = length(position.xz) / ${(MODEL.radius * k).toFixed(4)};
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSun, uLight, uMid;
          uniform vec2 uPower;
          uniform float uLevel, uSlice;
          varying vec2 vAt;
          varying float vOut;
          ${COVER}
          void main(){
            float c = cover(vAt);
            // Flat underneath, heaped on top: each slice is what still stands that high.
            float puff = coverNoise(vAt * 0.9 + uBlown * 0.03) * 0.5 + coverNoise(vAt * 2.1) * 0.32 + coverNoise(vAt * 4.7 - uBlown * 0.05) * 0.18;
            float a = smoothstep(uSlice * 0.92, uSlice * 0.92 + 0.22, c * (0.72 + 0.56 * puff)) * smoothstep(1.0, 0.82, vOut);
            if (a < 0.01) discard;
            // Sunward cloud shades the cloud behind it.
            vec2 to = normalize(uSun.xz + vec2(1e-4)) * 1.6;
            float lee = clamp((cover(vAt + to) - c) * 1.6 + 0.25, 0.0, 1.0);
            vec3 lit = uLight * uPower.x * mix(1.0, 0.3, lee) * (0.45 + 0.55 * uSlice) + uMid * uPower.y * (0.55 + 0.45 * uSlice);
            gl_FragColor = vec4(lit, a * uLevel * ${stops.toFixed(4)});
          }`,
      })
    );
    mesh.position.y = (BASE - MODEL.level) * k + 1.05 + (i / (slices - 1)) * HEAP;
    mesh.renderOrder = 2 + i * 0.005;
    group.add(mesh);
  }
  return {
    group,
    step() {
      const model = world.stage === 'model';
      // At night there is a wisp or two; most of it goes with the sun's warmth.
      const day = 1 - world.night;
      overcast.value = (model ? 0.62 * world.aloft + 0.4 * (1 - world.aloft) : 0.4) * day;
      const level = model ? world.aloft * (1 - world.flood) * (0.3 + 0.7 * day) : 0;
      group.visible = level > 0.01;
      group.position.y = -world.sunk;
      shared.uLevel.value = level;
      const under = underSky(world);
      shared.uPower.value.set(
        world.sky.power * 0.5 * under.key,
        world.sky.ambient * 1.5 * under.fill
      );
    },
  };
}
