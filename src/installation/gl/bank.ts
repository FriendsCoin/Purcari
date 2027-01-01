/**
 * The bank one stands on to look at the château: a dark rise of ground right under the eye,
 * with grass on it that has the lit house behind. It goes along with the eye nearly all the
 * way, so that however far round one swings there is still ground to stand on.
 */

import {
  BufferAttribute,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLETS, bankAt, isleAt, type Place, type Sitter } from '../herd';
import { mulberry32 } from '../layouts';
import { NIGHT, type Night } from './pelt';

/** What part of the ground there is to see: how near and how far, from the eye. */
const FIELD = { near: -3.05, far: -7.6 };
/** And how far to the left and to the right, against the distance. */
export type Sight = [left: number, right: number];

/** Bare earth with moss on it. A light behind it does not set it on fire as it does a coat. */
export const soil = (night: Night) =>
  new ShaderMaterial({
    uniforms: { ...night },
    vertexShader: /* glsl */ `
      varying vec3 vW, vN;
      varying vec2 vAt;
      void main(){
        vAt = position.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz));
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0], modelMatrix[0]), dot(modelMatrix[1], modelMatrix[1]), dot(modelMatrix[2], modelMatrix[2]))));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${NIGHT}
      varying vec3 vW, vN;
      varying vec2 vAt;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main(){
        float n = noise(vAt * 9.0) * 0.5 + noise(vAt * 31.0) * 0.5;
        vec3 tint = mix(vec3(0.009, 0.016, 0.007), vec3(0.028, 0.044, 0.016), n);
        vec3 v = normalize(cameraPosition - vW);
        gl_FragColor = vec4(nightOn(vW, normalize(vN), v, tint, -0.24) * uShow, 1.0);
      }`,
  });

function ground(night: Night): Mesh<PlaneGeometry, ShaderMaterial> {
  const g = new PlaneGeometry(22, 11, 150, 76);
  g.rotateX(-Math.PI / 2);
  g.translate(-1.6, 0, -6.6);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) p.setY(i, bankAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return new Mesh(g, soil(night));
}

/** One blade: where it stands, how tall, which way it bows, and whether it has gone to seed. */
type Blade = [x: number, y: number, z: number, tall: number, seed: boolean];

/** Grass of so many blades as `sow` has places for, `broad` times as broad as by the house. */
function sward(
  night: Night,
  many: number,
  rnd: () => number,
  sow: () => Blade,
  broad: number,
  dim = 1
): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const STEPS = 4;
  const g = new InstancedBufferGeometry();
  const along: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < STEPS; i += 1) {
    along.push(-1, i / STEPS, 1, i / STEPS);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  along.push(0, 1);
  index.push(STEPS * 2 - 2, STEPS * 2 - 1, STEPS * 2);
  g.setAttribute('position', new BufferAttribute(new Float32Array((STEPS * 2 + 1) * 3), 3));
  g.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 2));
  g.setIndex(index);
  const at = new Float32Array(many * 4);
  const lean = new Float32Array(many * 4);
  const tint = new Float32Array(many * 3);
  const [c, dry] = [new Color(), new Color(0.2, 0.155, 0.075)];
  for (let i = 0; i < many; i += 1) {
    const [x, y, z, tall, seed] = sow();
    at.set([x, y, z, tall], i * 4);
    const a = rnd() * Math.PI * 2;
    const bow = seed ? 0.12 : 0.2 + 0.7 * rnd();
    lean.set([Math.cos(a) * bow, Math.sin(a) * bow, rnd() * 6.283, seed ? 1 : 0], i * 4);
    c.setRGB(0.045, 0.092, 0.036).lerp(dry, seed ? 0.5 + 0.5 * rnd() : rnd() ** 3 * 0.8);
    c.multiplyScalar(dim).toArray(tint, i * 3);
  }
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4));
  g.setAttribute('aLean', new InstancedBufferAttribute(lean, 4));
  g.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
  g.instanceCount = many;
  return new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...night, uTall: { value: 900 }, uBroad: { value: broad } },
      vertexShader: /* glsl */ `
        attribute vec2 aAlong;
        attribute vec4 aAt, aLean;
        attribute vec3 aTint;
        uniform float uTime, uTall, uBroad;
        varying vec3 vW, vN, vTint;
        varying float vUp;
        void main(){
          float t = aAlong.y;
          // Wind goes through it in slow waves, and every blade shivers in its own time.
          float wave = sin(uTime * 0.9 + aAt.x * 1.9 - aAt.z * 1.1) * 0.5 + 0.5;
          vec2 bow = aLean.xy + vec2(0.16 * wave + 0.05 * sin(uTime * 3.1 + aLean.z), 0.04 * sin(uTime * 2.3 + aLean.z * 1.7));
          vec3 p = aAt.xyz + aAt.w * vec3(bow.x * t * t, t * (1.0 - 0.28 * t * dot(bow, bow)), bow.y * t * t);
          vec3 way = normalize(vec3(2.0 * bow.x * t, 1.0, 2.0 * bow.y * t));
          vec4 w = modelMatrix * vec4(p, 1.0);
          vec3 v = normalize(cameraPosition - w.xyz);
          vec3 up = normalize(mat3(modelMatrix) * way);
          vec3 side = normalize(cross(up, v));
          float broad = uBroad * mix(0.0044 * (1.0 - t * t), 0.0016 + 0.0052 * smoothstep(0.72, 0.8, t) * smoothstep(1.0, 0.9, t), aLean.w);
          float pixel = 2.0 * distance(cameraPosition, w.xyz) / (projectionMatrix[1][1] * uTall);
          w.xyz += side * aAlong.x * max(broad, 0.55 * pixel);
          vW = w.xyz;
          vN = normalize(v * 0.6 + side * aAlong.x * 0.8 + vec3(0.0, 0.5, 0.0));
          vTint = aTint;
          vUp = t;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${NIGHT}
        varying vec3 vW, vN, vTint;
        varying float vUp;
        void main(){
          vec3 v = normalize(cameraPosition - vW);
          vec3 c = nightOn(vW, normalize(vN), v, vTint * (0.32 + 0.68 * vUp), 0.0);
          // A blade lets light through: with the house behind it, it glows towards its end.
          float through = max(dot(-v, uBehind), 0.0);
          c += uFire * vTint * through * through * vUp * vUp * 2.4;
          gl_FragColor = vec4(c * uShow, 1.0);
        }`,
    })
  );
}

/** In tussocks, a few stalks gone to seed above the rest: how tall it is at a place. */
function growth(rnd: () => number, x: number, z: number, worn: (tall: number) => number) {
  const tuft = 0.5 + 0.5 * Math.sin(x * 4.1 + 1.7 * Math.sin(z * 3.3)) * Math.sin(z * 5.3 + x);
  const tall = worn(0.055 + 0.13 * rnd() ** 2 + 0.075 * tuft);
  const seed = rnd() < 0.035;
  return { tall: seed ? tall * 1.5 + 0.06 : tall, seed };
}

/** `many` blades of grass there are on a wide screen; a narrow one needs fewer. */
export function buildBank(night: Night, many: number, worn: Place[], sight: Sight) {
  const root = new Group();
  const [left, right] = sight;
  const rnd = mulberry32(5309);
  const sow = (): Blade => {
    // Thicker further off, where a stretch of it is seen edge-on.
    const z = FIELD.near + rnd() ** 0.72 * (FIELD.far - FIELD.near);
    const x = z * (left - rnd() * (left + right));
    // Trodden down where somebody has settled.
    const { tall, seed } = growth(rnd, x, z, full =>
      worn.reduce((t, w) => {
        const d = Math.hypot((x - w.x) * 0.8, z - w.z);
        return t * (0.55 + 0.45 * Math.min(1, Math.max(0, (d - 0.12) / 0.34)));
      }, full)
    );
    return [x, bankAt(x, z) - 0.006, z, tall, seed];
  };
  const grass = sward(night, Math.round((many * (left + right)) / 1.4), rnd, sow, 1);
  const earth = ground(night);
  earth.frustumCulled = false;
  grass.frustumCulled = false;
  root.add(earth, grass);
  return { root, grass };
}

/** How many times larger than life everything on the reed beds is. */
const LARGE = 3;

/** The reed beds before the choir: low ground out of the water with grass on it. */
export function buildIsles(night: Night, many: number, sitters: Sitter[]) {
  const root = new Group();
  const earth = mergeGeometries(
    ISLETS.map(([x, z, r]) => {
      const g = new PlaneGeometry(r * 6.4, r * 4.4, 72, 46);
      g.rotateX(-Math.PI / 2);
      g.translate(x, 0, z);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i += 1) p.setY(i, isleAt(p.getX(i), p.getZ(i)));
      g.computeVertexNormals();
      return g;
    })
  );
  root.add(new Mesh(earth, soil(night)));

  const rnd = mulberry32(6151);
  const wide = ISLETS.map(([, , r]) => r * r);
  const all = wide.reduce((a, b) => a + b, 0);
  const sow = (): Blade => {
    for (;;) {
      let pick = rnd() * all;
      const [bx, bz, r] =
        ISLETS[
          Math.max(
            0,
            wide.findIndex(w => (pick -= w) < 0)
          )
        ];
      const x = bx + (rnd() * 2 - 1) * r * 2.3;
      const z = bz + (rnd() * 2 - 1) * r * 1.5;
      const y = isleAt(x, z);
      if (y < 0.015) continue;
      const { tall, seed } = growth(rnd, x / LARGE, z / LARGE, full =>
        sitters.reduce((t, { at, size }) => {
          // Short where somebody is, and shorter still in front of them.
          const [dx, dz] = [(x - at.x) / size, (z - at.z) / size];
          const d = Math.hypot(dx * 0.95, dz > 0 ? dz * 0.5 : dz * 2.4);
          return t * (0.24 + 0.76 * Math.min(1, Math.max(0, (d - 0.24) / 0.3)));
        }, full)
      );
      return [x, y - 0.02, z, tall * LARGE, seed && tall > 0.09];
    }
  };
  // Farther from any lamp than the grass by the house.
  const grass = sward(night, many, rnd, sow, LARGE, 0.42);
  grass.frustumCulled = false;
  root.add(grass);
  return { root, grass };
}
