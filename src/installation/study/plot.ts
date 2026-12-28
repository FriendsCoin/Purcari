/**
 * A piece cut out of the vineyard: two vines on their wires, the grass between them and
 * the earth under it, open to the reader on its front side. Everything is in metres.
 */

import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Sky } from '../world';
import type { Glow } from './coat';
import { ink, mottle, over, step } from './ink';
import { sculpt, type P3, type Piece } from './sculpt';

/** Half the length of the piece, its front, its back, how deep it is cut. */
export const PLOT = { half: 2.35, front: 0.62, back: -1.15, deep: 0.92 };
/** Where the row stands: the cut goes just in front of it, or it is behind. */
export type Lie = 'root' | 'open' | 'shore';
export const rowOf = (lie: Lie) => (lie === 'root' ? 0.46 : -0.72);
const VINES = [-1.32, 1.36];
const WATER = -0.075;

export interface Bore {
  from: [number, number];
  to: [number, number];
  r: number;
}
export interface PlotPlan {
  lie: Lie;
  /** Burrows in the open side of the earth. */
  bores?: Bore[];
  /** Height of the grass, m. */
  sward?: number;
  stones?: [number, number];
  /** Seed heads among the grass. */
  seeds?: boolean;
  /** Fallen leaves. */
  litter?: boolean;
  /** Bushes along the back. */
  hedge?: boolean;
  /** Fewer of everything. */
  sparse: number;
}

/** What a play may change in it. */
export interface Living {
  time: { value: number };
  /** Grass eaten: where, how far round, how high it is left. */
  bite: { value: Vector4 };
  /** Earth turned over: from, to, along which z, how wide. */
  furrow: { value: Vector4 };
  /** Who stands in the grass: x, z, radius. */
  tread: { value: Vector4[] };
  /** How badly the roots are hurt, 0–1, and how lively they are. */
  hurt: { value: number };
  /** Share of the light that comes through the leaves: little of it at night. */
  leaf: { value: number };
  /** Vines greener and fuller, 0–1. */
  thrive: { value: number };
}
export const alive = (): Living => ({
  time: { value: 0 },
  bite: { value: new Vector4(0, 0, 0, 1) },
  furrow: { value: new Vector4(0, 0, 0, 0) },
  tread: { value: [0, 1, 2, 3].map(() => new Vector4(0, -9, 0.01, 0)) },
  hurt: { value: 0 },
  leaf: { value: 1 },
  thrive: { value: 0 },
});

/** Always the same row of chances. */
export function chances(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Height of the ground. */
export function ground(lie: Lie, x: number, z: number): number {
  const row = rowOf(lie);
  let y = 0.018 * mottle(x * 1.7, 3, z * 1.7) + 0.007 * mottle(x * 7, 9, z * 7);
  y += 0.055 * Math.exp(-(((z - row) / 0.24) ** 2));
  if (lie === 'shore') y -= 0.36 * step(-0.35, 1.05, x + 0.12 * mottle(x * 1.2, 1, z * 1.6));
  return y;
}

const GLSL_NOISE = /* glsl */ `
  float h1(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fb(vec3 p){ return 0.5 * n3(p) + 0.27 * n3(p * 2.1 + 7.0) + 0.15 * n3(p * 4.3 + 3.0) + 0.08 * n3(p * 9.1); }
  /** Stones in the earth: how near the middle of one, and which. */
  vec3 pebble(vec2 p){
    vec2 i = floor(p), f = fract(p); vec3 best = vec3(9.0, 0.0, 0.0);
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      vec2 c = vec2(float(a), float(b));
      float d1 = h1(vec3(i + c, 1.0)), d2 = h1(vec3(i + c, 2.0)), d3 = h1(vec3(i + c, 3.0));
      vec2 o = c + vec2(0.2 + 0.6 * d1, 0.2 + 0.6 * d2) - f;
      o.x *= 0.6 + 0.35 * d3;
      float r = length(o) / (0.12 + 0.24 * d3 * d3);
      if (r < best.x) best = vec3(r, d3, d1);
    }
    return best;
  }`;

/** Adds lines to a standard material without losing its light and shadow. */
function laced(
  m: MeshStandardMaterial,
  key: string,
  uniforms: Record<string, { value: unknown }>,
  parts: {
    head?: string;
    vertex?: string;
    normal?: string;
    fragHead?: string;
    colour?: string;
    bump?: string;
    end?: string;
  }
) {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace(
      '#include <common>',
      `#include <common>\n${parts.head ?? ''}`
    );
    if (parts.normal)
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', parts.normal);
    if (parts.vertex)
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', parts.vertex);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${parts.fragHead ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${parts.colour ?? ''}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${parts.bump ?? ''}`
      )
      .replace('#include <opaque_fragment>', `${parts.end ?? ''}\n#include <opaque_fragment>`);
  };
  return m;
}

const EARTH = /* glsl */ `
  ${GLSL_NOISE}
  vec3 earth(vec2 p, float deep, out float rough){
    float wave = 0.09 * (fb(vec3(p * 1.6, 4.0)) - 0.5) + 0.03 * (n3(vec3(p * 9.0, 2.0)) - 0.5);
    float d = deep + wave;
    vec3 humus = vec3(0.078, 0.047, 0.028), loam = vec3(0.2, 0.115, 0.058), marl = vec3(0.4, 0.3, 0.175);
    vec3 c = mix(humus, loam, smoothstep(0.1, 0.27, d));
    c = mix(c, marl, smoothstep(0.5, 0.72, d) * (0.6 + 0.4 * n3(vec3(p * 5.0, 8.0))));
    c *= 0.55 + 0.9 * fb(vec3(p * 15.0, 1.0));
    // Clods, and hair roots hanging from the turf.
    mat2 askew = mat2(0.8, -0.6, 0.6, 0.8);
    c *= 0.72 + 0.56 * smoothstep(0.32, 0.66, fb(vec3(askew * p * 27.0, 6.0)));
    float hairs = abs(n3(vec3(p.x * 130.0 + 9.0 * n3(vec3(p * 17.0, 2.0)), p.y * 11.0, 9.0)) - 0.5);
    c += vec3(0.13, 0.095, 0.052) * smoothstep(0.03, 0.0, hairs) * smoothstep(0.16, 0.0, d) * smoothstep(0.4, 0.7, n3(vec3(p * 21.0, 5.0)));
    c *= 0.86 + 0.28 * h1(floor(vec3(p * 420.0, 3.0)));
    rough = 1.0;
    return c;
  }`;

/** The cut earth in front, with the burrows opened by the cut. */
function face(plan: PlotPlan, live: Living): Mesh {
  const { half, front, deep } = PLOT;
  const [nx, ny] = [160, 36];
  const g = new PlaneGeometry(half * 2, 1, nx, ny);
  const at = g.getAttribute('position');
  const down = new Float32Array(at.count);
  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i);
    const t = (0.5 - at.getY(i)) ** 1.25;
    down[i] = t * deep;
    // The edge of the turf hangs over a little.
    at.setXYZ(
      i,
      x,
      ground(plan.lie, x, front) - down[i],
      front + 0.012 * Math.exp(-t * 30) + 0.008 * mottle(x * 6, t * 9, 1)
    );
  }
  g.setAttribute('aDown', new BufferAttribute(down, 1));
  g.computeVertexNormals();
  const bores = (plan.bores ?? []).slice(0, 24);
  const lines = Array.from({ length: 24 }, (_, i) => {
    const b = bores[i];
    return b ? new Vector4(...b.from, ...b.to) : new Vector4();
  });
  const wide = Array.from({ length: 24 }, (_, i) => bores[i]?.r ?? 0);
  const m = new MeshStandardMaterial({ roughness: 1, color: '#ffffff' });
  laced(
    m,
    'study-face',
    {
      uBore: { value: lines },
      uWide: { value: wide },
      uBores: { value: bores.length },
      uWet: { value: plan.lie === 'shore' ? 1 : 0 },
      uTime: live.time,
    },
    {
      head: 'attribute float aDown; varying float vDown; varying vec3 vAt;',
      vertex: 'vec3 transformed = position; vDown = aDown; vAt = position;',
      fragHead: `${EARTH}
        uniform vec4 uBore[24]; uniform float uWide[24]; uniform int uBores; uniform float uWet;
        varying float vDown; varying vec3 vAt;
        vec3 dent;`,
      colour: /* glsl */ `
        float rough0;
        vec2 p = vAt.xy;
        vec3 soil = earth(p, vDown, rough0);
        dent = vec3(0.0);
        // Stones, more of them the deeper it is.
        vec3 stone = pebble(p * vec2(7.5, 9.5));
        float many = smoothstep(0.12, 0.8, vDown) * 0.75;
        float rock = smoothstep(1.0, 0.86, stone.x) * step(1.0 - many, stone.z);
        soil = mix(soil, mix(vec3(0.42, 0.36, 0.27), vec3(0.2, 0.18, 0.16), stone.y) * (0.75 + 0.4 * n3(vec3(p * 60.0, 1.0))), rock);
        soil *= 1.0 - 0.5 * smoothstep(1.35, 1.0, stone.x) * (1.0 - rock) * step(1.0 - many, stone.z);
        // Burrows: half of a pipe, seen into.
        float near = 9.0; vec2 off = vec2(0.0); float r = 1.0;
        for (int i = 0; i < 24; i++) {
          if (i >= uBores) break;
          vec4 b = uBore[i];
          vec2 ab = b.zw - b.xy, ap = p - b.xy;
          float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
          vec2 q = ap - ab * t;
          float w = uWide[i] * (1.0 + 0.16 * (n3(vec3(p * 24.0, float(i))) - 0.5));
          float d = length(q) - w;
          // Pipes run into one another without a corner.
          float join = clamp(0.5 + 0.5 * (near - d) / 0.03, 0.0, 1.0);
          off = mix(off, q / w, join); r = 1.0;
          near = mix(near, d, join) - 0.03 * join * (1.0 - join);
        }
        float hole = smoothstep(0.002, -0.002, near);
        float inward = sqrt(max(1.0 - dot(off, off) / (r * r), 0.0));
        dent = vec3(-off / r, inward - 1.0) * hole;
        vec3 wall = (soil * 0.8 + vec3(0.03, 0.017, 0.008)) * (0.92 - 0.6 * inward) * (0.62 + 0.75 * smoothstep(0.35, -0.95, off.y / r));
        soil = mix(soil, wall, hole);
        // Its brim catches the light.
        soil += vec3(0.16, 0.1, 0.05) * smoothstep(0.012, 0.0, abs(near)) * smoothstep(0.5, -0.3, off.y / r);
        soil *= mix(1.0, 0.5, uWet * smoothstep(0.02, 0.2, vAt.x));
        // It ends in the dark, not in an edge.
        soil *= smoothstep(${PLOT.deep.toFixed(2)}, ${(PLOT.deep * 0.5).toFixed(2)}, vDown + 0.08 * n3(vec3(p * 5.0, 3.0)));
        diffuseColor.rgb = soil;`,
      bump: /* glsl */ `
        vec2 e = vec2(0.004, 0.0);
        float h0 = fb(vec3(vAt.xy * 26.0, 5.0));
        vec3 grain = vec3(h0 - fb(vec3((vAt.xy + e.xy) * 26.0, 5.0)), h0 - fb(vec3((vAt.xy + e.yx) * 26.0, 5.0)), 0.0) * 2.6;
        normal = normalize(normal + mat3(viewMatrix) * (dent + grain));`,
    }
  );
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

/** The sides and the back, plain earth. */
function flanks(plan: PlotPlan): Mesh {
  const { half, front, back, deep } = PLOT;
  const at: number[] = [];
  const down: number[] = [];
  const index: number[] = [];
  const N = 24;
  const wall = (from: Vector2, to: Vector2) => {
    const first = at.length / 3;
    for (let i = 0; i <= N; i += 1) {
      const x = from.x + ((to.x - from.x) * i) / N;
      const z = from.y + ((to.y - from.y) * i) / N;
      const top = ground(plan.lie, x, z);
      for (const d of [0, 0.3, deep]) {
        at.push(x, top - d, z);
        down.push(d);
      }
      if (i < N)
        for (const k of [0, 1]) {
          const n = first + i * 3 + k;
          index.push(n, n + 1, n + 3, n + 1, n + 4, n + 3);
        }
    }
  };
  wall(new Vector2(-half, back), new Vector2(-half, front));
  wall(new Vector2(half, front), new Vector2(half, back));
  wall(new Vector2(half, back), new Vector2(-half, back));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aDown', new BufferAttribute(new Float32Array(down), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = laced(
    new MeshStandardMaterial({ roughness: 1 }),
    'study-flank',
    {},
    {
      head: 'attribute float aDown; varying float vDown; varying vec3 vAt;',
      vertex: 'vec3 transformed = position; vDown = aDown; vAt = position;',
      fragHead: `${EARTH} varying float vDown; varying vec3 vAt;`,
      colour: /* glsl */ `float rough0; diffuseColor.rgb = earth(vec2(vAt.x + vAt.z, vAt.y), vDown, rough0) * smoothstep(${deep.toFixed(2)}, ${(deep * 0.45).toFixed(2)}, vDown);`,
    }
  );
  return new Mesh(g, m);
}

/** The ground itself. */
function turf(plan: PlotPlan, live: Living): Mesh {
  const { half, front, back } = PLOT;
  const g = new PlaneGeometry(half * 2, front - back, 150, 60);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, (front + back) / 2);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i += 1) at.setY(i, ground(plan.lie, at.getX(i), at.getZ(i)));
  g.computeVertexNormals();
  const m = laced(
    new MeshStandardMaterial({ roughness: 1 }),
    'study-turf',
    {
      uFurrow: live.furrow,
      uRow: { value: rowOf(plan.lie) },
      uShore: { value: plan.lie === 'shore' ? 1 : 0 },
    },
    {
      head: `${GLSL_NOISE} uniform vec4 uFurrow; varying vec3 vAt; varying float vFresh;`,
      vertex: /* glsl */ `
        vec3 transformed = position;
        float ragged = 0.05 * (n3(position * 9.0) - 0.5);
        float fx = smoothstep(uFurrow.x - 0.06, uFurrow.x + 0.05, position.x + ragged) * smoothstep(uFurrow.y + 0.06, uFurrow.y - 0.04, position.x + ragged);
        float across = (position.z - uFurrow.z + ragged) / max(uFurrow.w, 1e-3);
        vFresh = uFurrow.w > 0.001 ? fx * smoothstep(1.35, 0.7, abs(across)) : 0.0;
        // Dug out in the middle, thrown up at the sides.
        transformed.y += vFresh * (0.055 * smoothstep(0.55, 1.0, abs(across)) - 0.075 * smoothstep(0.75, 0.2, abs(across)) + 0.04 * (n3(position * 31.0) - 0.5));
        vAt = position;`,
      fragHead: `${GLSL_NOISE} uniform float uRow, uShore; varying vec3 vAt; varying float vFresh;`,
      colour: /* glsl */ `
        float f = fb(vAt * 6.0), g1 = fb(vAt * 31.0 + 4.0);
        vec3 dry = vec3(0.17, 0.115, 0.066), damp = vec3(0.075, 0.048, 0.028), moss = vec3(0.06, 0.085, 0.026);
        vec3 c = mix(dry, damp, smoothstep(0.35, 0.65, f));
        c = mix(c, moss, smoothstep(0.42, 0.62, fb(vAt * 3.1 + 9.0)) * 0.8 * smoothstep(0.1, 0.36, abs(vAt.z - uRow)));
        c = mix(c, vec3(0.06, 0.036, 0.02), vFresh);
        c *= 0.62 + 0.85 * g1;
        c = mix(c, vec3(0.05, 0.042, 0.03) * (0.6 + g1), uShore * smoothstep(-0.02, -0.12, vAt.y));
        diffuseColor.rgb = c;`,
      bump: /* glsl */ `
        vec2 e = vec2(0.006, 0.0);
        float b0 = fb(vAt * 23.0);
        normal = normalize(normal + mat3(viewMatrix) * vec3(b0 - fb((vAt + e.xyy) * 23.0), 0.0, b0 - fb((vAt + e.yyx) * 23.0)) * (2.2 + 3.0 * vFresh));`,
    }
  );
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

/** Blades of grass, and what is made the same way: reeds, stalks with seeds. */
function blades(
  plan: PlotPlan,
  live: Living,
  glow: Glow,
  many: number,
  at: (
    r: () => number
  ) => { x: number; z: number; h: number; w: number; stiff: number; hue: Color } | null,
  key: string,
  shadow = false
): Mesh {
  const r = chances(key.length * 77 + 5);
  const g = new InstancedBufferGeometry();
  const STEPS = 5;
  const [p, idx]: [number[], number[]] = [[], []];
  for (let i = 0; i <= STEPS; i += 1) {
    const t = i / STEPS;
    for (const s of [-1, 1]) p.push(s, t, 0);
    if (i < STEPS) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(idx);
  const [foot, make, tint]: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < many; i += 1) {
    const b = at(r);
    if (!b) continue;
    foot.push(b.x, ground(plan.lie, b.x, b.z) - 0.004, b.z, r() * Math.PI * 2);
    make.push(b.h, b.w, b.stiff, r());
    tint.push(b.hue.r, b.hue.g, b.hue.b);
  }
  g.setAttribute('aFoot', new InstancedBufferAttribute(new Float32Array(foot), 4));
  g.setAttribute('aMake', new InstancedBufferAttribute(new Float32Array(make), 4));
  g.setAttribute('aHue', new InstancedBufferAttribute(new Float32Array(tint), 3));
  g.instanceCount = foot.length / 4;
  const bent = /* glsl */ `
    float t = position.y;
    float tall = aMake.x;
    float bitten = uBite.z > 0.001 ? 1.0 - smoothstep(uBite.z * 0.72, uBite.z, distance(aFoot.xz, uBite.xy) + 0.05 * sin(aFoot.w * 7.0)) : 0.0;
    tall = mix(tall, min(tall, uBite.w * (0.75 + 0.5 * aMake.w)), bitten);
    float fur = uFurrow.w > 0.001 ? smoothstep(uFurrow.x - 0.05, uFurrow.x, aFoot.x) * smoothstep(uFurrow.y + 0.05, uFurrow.y, aFoot.x) * smoothstep(1.25, 0.85, abs(aFoot.z - uFurrow.z) / uFurrow.w) : 0.0;
    tall *= 1.0 - fur;
    vec2 lean = vec2(cos(aFoot.w), sin(aFoot.w));
    float sway = (0.10 + 0.22 * (1.0 - aMake.z)) * tall;
    vec2 wind = vec2(sin(uTime * 1.3 + aFoot.x * 2.1 + aFoot.z * 1.3), sin(uTime * 0.9 + aFoot.z * 2.7)) * 0.05 * tall * (1.2 - aMake.z);
    vec2 out2 = lean * sway + wind;
    float low = 1.0;
    for (int i = 0; i < 4; i++) {
      vec2 to = aFoot.xz - uTread[i].xy;
      float d = length(to);
      float k = uTread[i].w * smoothstep(uTread[i].z, uTread[i].z * 0.35, d);
      out2 += to / max(d, 0.02) * k * tall * 0.75;
      low = min(low, 1.0 - 0.62 * k);
    }
    float curve = t * t;
    vec2 across = vec2(-lean.y, lean.x) * position.x * aMake.y * (1.0 - t * t * 0.92);`;
  const m = laced(
    new MeshStandardMaterial({ side: DoubleSide, roughness: 0.62 }),
    'study-blade',
    {
      uTime: live.time,
      uBite: live.bite,
      uFurrow: live.furrow,
      uTread: live.tread,
      uFrom: glow.from,
      uTone: glow.tone,
    },
    {
      head: /* glsl */ `attribute vec4 aFoot, aMake; attribute vec3 aHue; uniform float uTime; uniform vec4 uBite, uFurrow; uniform vec4 uTread[4]; varying vec3 vHue; varying float vUp;`,
      normal: /* glsl */ `${bent}
        vec3 objectNormal = normalize(vec3(lean.x, 0.75, lean.y) + 0.4 * position.x * vec3(-lean.y, 0.0, lean.x));`,
      vertex: /* glsl */ `
        vec3 transformed = vec3(aFoot.x + across.x + out2.x * curve, aFoot.y + t * tall * low * (1.0 - 0.18 * curve), aFoot.z + across.y + out2.y * curve);
        // A blade that was bitten ends where it was bitten.
        vHue = aHue * mix(1.0, 1.25, bitten * smoothstep(0.7, 1.0, t)); vUp = t;`,
      fragHead: 'varying vec3 vHue; varying float vUp; uniform vec3 uFrom, uTone;',
      colour: 'diffuseColor.rgb = vHue * (0.22 + 0.95 * vUp);',
      end: /* glsl */ `
        vec3 toward = normalize((viewMatrix * vec4(uFrom, 0.0)).xyz);
        float through = clamp(0.5 - 0.6 * dot(toward, normalize(vViewPosition)), 0.0, 1.0);
        outgoingLight += uTone * vHue * vUp * vUp * through * 1.15;`,
    }
  );
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  void shadow;
  return mesh;
}

// ------------------------------------------------------------------ the vine
/** A leaf of a vine: five lobes, toothed, a little cupped. */
export function leafShape(teeth = 7): BufferGeometry {
  // The outline of a vine leaf: how far the edge is at each turn from the tip.
  const EDGE: Array<[number, number]> = [
    [0, 1],
    [0.5, 0.72],
    [0.98, 0.93],
    [1.5, 0.66],
    [2.02, 0.79],
    [2.62, 0.6],
    [3.0, 0.42],
    [Math.PI, 0.1],
  ];
  const edge = (a: number) => {
    const x = Math.min(Math.PI, Math.abs(a));
    let i = 0;
    while (i < EDGE.length - 2 && x > EDGE[i + 1][0]) i += 1;
    const [p, q] = [EDGE[i], EDGE[i + 1]];
    const t = (x - p[0]) / (q[0] - p[0]);
    // Lobes come to a point, the bays between them are round.
    const s = p[1] > q[1] ? t ** 0.78 : 1 - (1 - t) ** 0.78;
    return p[1] + (q[1] - p[1]) * (0.55 * t + 0.45 * s * s * (3 - 2 * s));
  };
  const N = 5 * teeth * 2;
  const at: number[] = [0, 0, 0];
  const index: number[] = [];
  const RINGS = 3;
  for (let k = 1; k <= RINGS; k += 1)
    for (let i = 0; i < N; i += 1) {
      const a = ((i / (N - 1)) * 2 - 1) * Math.PI * 0.99;
      const r = edge(a) * (1 - (k === RINGS ? (0.07 + 0.03 * Math.sin(i * 2.7)) * (i % 2) : 0));
      const q = (r * k) / RINGS;
      // Up from the stalk at 0, 0; the blade is folded along its ribs.
      const fold = 0.09 * Math.cos(a * 3.1) * q - 0.12 * q * q;
      at.push(Math.sin(a) * q * 0.98, Math.cos(a) * q + 0.1, fold);
    }
  for (let i = 0; i < N - 1; i += 1) {
    index.push(0, 2 + i, 1 + i);
    for (let k = 0; k < RINGS - 1; k += 1) {
      const [a, b] = [1 + k * N + i, 1 + (k + 1) * N + i];
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Green of a leaf with its ribs, and the light that comes through it. */
export function leafMaterial(
  live: Living,
  glow: Glow,
  own: { uEaten?: { value: number }; instanced?: boolean; leaf?: { value: number } } = {}
): MeshStandardMaterial {
  const eaten = own.uEaten ?? { value: 0 };
  return laced(
    new MeshStandardMaterial({ side: DoubleSide, roughness: 0.55 }),
    `study-leaf${own.instanced ? 'i' : ''}${own.uEaten ? 'e' : ''}`,
    {
      uTime: live.time,
      uFrom: glow.from,
      uTone: glow.tone,
      uEaten: eaten,
      uThrive: live.thrive,
      uLeaf: own.leaf ?? live.leaf,
    },
    {
      head: `uniform float uTime; varying vec3 vLeaf; varying float vOwn;`,
      vertex: /* glsl */ `
        vec3 transformed = position; vLeaf = position;
        ${
          own.instanced
            ? 'vec3 seat = instanceMatrix[3].xyz; vOwn = fract(dot(seat, vec3(13.7, 31.1, 7.9)));'
            : 'vec3 seat = vec3(0.0); vOwn = 0.42;'
        }
        transformed.z += 0.09 * position.y * sin(uTime * (1.1 + vOwn) + seat.x * 4.0 + vOwn * 6.0);
        transformed.x += 0.03 * position.y * sin(uTime * 1.7 + vOwn * 9.0);`,
      fragHead: `${GLSL_NOISE} uniform vec3 uFrom, uTone; uniform float uEaten, uThrive, uLeaf; varying vec3 vLeaf; varying float vOwn; float rib;`,
      colour: /* glsl */ `
        vec2 q = vLeaf.xy - vec2(0.0, 0.1);
        float a = atan(q.x, q.y + 1e-5), r = length(q);
        rib = 9.0;
        for (int i = 0; i < 5; i++) {
          float to = i == 0 ? 0.0 : (i < 3 ? 0.98 : 2.02) * (mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0);
          float d = abs(a - to);
          rib = min(rib, d * r / (0.012 + 0.012 * (1.0 - r)) + smoothstep(0.75, 1.0, r) * 4.0);
          // Side ribs, slanting off each of the great ones.
          float along = r * cos(min(d, 1.5)), off = r * sin(min(d, 1.5));
          rib = min(rib, 1.2 + abs(fract((along - off * 0.8) * 7.0) - 0.5) * -14.0 + 7.6 + step(0.62, d) * 9.0);
        }
        ${
          own.uEaten
            ? /* glsl */ `
        // Holes with brown edges where it has been eaten, more and more of them.
        vec2 c = floor(q * 5.2), f = fract(q * 5.2) - 0.5;
        float dice = h1(vec3(c, 4.0));
        float gap = length(f + 0.24 * vec2(h1(vec3(c, 1.0)) - 0.5, h1(vec3(c, 2.0)) - 0.5)) - (0.2 + 0.24 * h1(vec3(c, 3.0))) * smoothstep(dice, dice + 0.2, uEaten * 0.9 + 0.1 * step(0.7, r)) - 0.05 * n3(vec3(q * 40.0, 1.0));
        gap = max(gap, 0.06 - (rib > 1.6 ? 1.0 : 0.0));
        if (gap < 0.0) discard;`
            : 'float gap = 1.0;'
        }
        vec3 young = vec3(0.19, 0.29, 0.05), old = vec3(0.045, 0.115, 0.022);
        vec3 c0 = mix(old, young, smoothstep(0.35, 1.0, vOwn + 0.25 * uThrive));
        c0 = mix(c0, vec3(0.32, 0.23, 0.05), 0.55 * smoothstep(0.86, 1.0, fract(vOwn * 7.3)) * smoothstep(0.3, 0.9, r) * (1.0 - uThrive));
        c0 *= 0.78 + 0.45 * n3(vec3(vLeaf.xy * 7.0, vOwn * 9.0));
        c0 = mix(c0, vec3(0.34, 0.42, 0.16), 0.6 * smoothstep(1.5, 0.5, rib));
        c0 = mix(vec3(0.14, 0.075, 0.03), c0, smoothstep(0.0, 0.09, gap));
        diffuseColor.rgb = c0;`,
      end: /* glsl */ `
        vec3 toward = normalize((viewMatrix * vec4(uFrom, 0.0)).xyz);
        float lit = clamp(-dot(normal, toward) * 0.8 + 0.25, 0.0, 1.0) * clamp(0.62 - 0.5 * dot(toward, normalize(vViewPosition)), 0.0, 1.0);
        outgoingLight += uTone * diffuseColor.rgb * vec3(1.5, 1.7, 0.7) * lit * 1.9 * uLeaf * (1.0 - 0.35 * smoothstep(1.5, 0.4, rib));`,
    }
  );
}

/** Old wood: long plates with dark cracks between them, near enough to be looked at. */
export const barkMaterial = (glow: Glow): MeshStandardMaterial =>
  laced(
    new MeshStandardMaterial({ roughness: 0.95 }),
    'study-bark',
    { uFrom: glow.from, uTone: glow.tone },
    {
      head: 'attribute vec3 aTint; varying vec3 vTint, vAt;',
      vertex: 'vec3 transformed = position; vTint = aTint; vAt = position;',
      fragHead: `${GLSL_NOISE} uniform vec3 uFrom, uTone; varying vec3 vTint, vAt;
      float plates(vec3 p){
        vec3 q = p * vec3(62.0, 11.0, 62.0) + 1.6 * n3(p * vec3(30.0, 16.0, 30.0));
        float a = abs(n3(q) - 0.5) * 2.0, b = abs(n3(q * 2.3 + 4.0) - 0.5) * 2.0;
        return smoothstep(0.0, 0.42, a) * (0.7 + 0.3 * smoothstep(0.0, 0.5, b)) + 0.12 * n3(p * 420.0);
      }`,
      colour:
        'float plate = plates(vAt); diffuseColor.rgb = vTint * (0.28 + 0.95 * plate) * (0.85 + 0.3 * n3(vAt * vec3(240.0, 60.0, 240.0)));',
      bump: /* glsl */ `
      float e1 = 0.0009;
      vec3 cut = vec3(plates(vAt + vec3(e1, 0.0, 0.0)), plates(vAt + vec3(0.0, e1, 0.0)), plates(vAt + vec3(0.0, 0.0, e1))) - plate;
      normal = normalize(normal - mat3(viewMatrix) * cut * 3.4);`,
      end: /* glsl */ `
      vec3 toward = normalize((viewMatrix * vec4(uFrom, 0.0)).xyz), eye = normalize(vViewPosition);
      float brink = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
      outgoingLight += uTone * vTint * brink * brink * clamp(dot(normal, toward) + 0.35, 0.0, 1.0) * 1.1;`,
    }
  );

/** The same vines stand on every stage: each is carved once. */
const carved = new Map<string, BufferGeometry>();
function trunk(x: number, z: number, lie: Lie, glow: Glow): Mesh {
  const id = `${lie} ${x}`;
  const geometry = carved.get(id) ?? carve(x, z, lie);
  carved.set(id, geometry);
  const mesh = new Mesh(geometry, barkMaterial(glow));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function carve(x: number, z: number, lie: Lie): BufferGeometry {
  const r = chances(41 + Math.round(x * 10));
  const foot = ground(lie, x, z);
  const pieces: Piece[] = [];
  let [px, pz] = [x, z];
  let py = foot - 0.12;
  const knots = [];
  for (let i = 0; i < 7; i += 1) {
    const top: P3 = [px + (r() - 0.5) * 0.07, py + 0.13 + 0.02 * r(), pz + (r() - 0.5) * 0.045];
    const [a, b] = [0.052 - 0.0035 * i, 0.049 - 0.0035 * i].map(q => q * (0.88 + 0.25 * r()));
    pieces.push({ bone: 0, a: [px, py, pz], b: top, ra: a, rb: b, part: 0 });
    knots.push(top);
    // Old bark lies in strands that wind up the stem.
    for (let k = 0; k < 4; k += 1) {
      const t = k * 1.57 + i * 0.55 + r();
      pieces.push({
        bone: 0,
        a: [px + Math.cos(t) * a * 0.85, py, pz + Math.sin(t) * a * 0.85],
        b: [top[0] + Math.cos(t + 0.5) * b * 0.9, top[1], top[2] + Math.sin(t + 0.5) * b * 0.9],
        ra: 0.013,
        rb: 0.011,
        part: 1,
        soft: 0.008,
      });
    }
    [px, py, pz] = top;
  }
  // The head, and two arms along the wire.
  pieces.push({
    bone: 0,
    a: [px, py - 0.02, pz],
    b: [px, py + 0.02, pz],
    ra: 0.05,
    rb: 0.042,
    part: 0,
  });
  for (const s of [-1, 1]) {
    let [ax, ay] = [px, py];
    for (let i = 0; i < 4; i += 1) {
      const to: P3 = [
        ax + s * 0.13,
        py + 0.035 + 0.02 * (r() - 0.5) + 0.01 * i,
        pz + 0.012 * (r() - 0.5),
      ];
      pieces.push({
        bone: 0,
        a: [ax, ay, pz],
        b: to,
        ra: 0.03 - 0.004 * i,
        rb: 0.026 - 0.004 * i,
        part: 0,
        soft: 0.02,
      });
      [ax, ay] = to;
    }
  }
  const [dark, pale, moss] = [ink('#2c211a'), ink('#8a7560'), ink('#5b6a35')];
  const clay = sculpt(pieces, 0.0085, 0.022, (p, o) => {
    const strand =
      mottle(p.x * 90, p.y * 9, p.z * 90) * 0.6 + mottle(p.x * 190, p.y * 16, p.z * 190) * 0.4;
    [o.r, o.g, o.b] = [dark.r, dark.g, dark.b];
    over(o, pale, step(-0.35, 0.75, strand + p.of[1] * 0.35));
    over(
      o,
      moss,
      0.5 * step(0.2, 0.7, mottle(p.x * 14, p.y * 14, p.z * 14)) * step(foot + 0.4, foot, p.y)
    );
  });
  return clay.geometry;
}

export interface Cane {
  /** Points along it, from the arm up. */
  line: Vector3[];
}

interface Vines {
  group: Group;
  canes: Cane[];
}

function* vines(plan: PlotPlan, live: Living, glow: Glow): Generator<void, Vines> {
  const group = new Group();
  const r = chances(41);
  const z = rowOf(plan.lie);
  const canes: Cane[] = [];
  const leaves: Array<{ at: Vector3; way: Vector3; big: number }> = [];
  const bunches: Vector3[] = [];
  const wood = new MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.8 });
  for (const x of plan.lie === 'shore' ? VINES.slice(0, 1) : VINES) {
    group.add(trunk(x, z, plan.lie, glow));
    yield;
    const head = ground(plan.lie, x, z) + 0.86;
    for (let i = 0; i < 11; i += 1) {
      const from = new Vector3(x + (i / 10 - 0.5) * 1.12, head, z);
      const line = [from];
      // Those at the ends lean out over the gap.
      const out = ((i / 10 - 0.5) * 2) ** 3;
      const lean = (r() - 0.5) * 0.5 + out * (0.45 + 0.4 * r());
      const tall = (0.75 + 0.35 * r()) * (1 - 0.22 * Math.abs(out) * r());
      for (let k = 1; k <= 5; k += 1) {
        const t = k / 5;
        line.push(
          new Vector3(
            from.x + lean * t * 0.6 + 0.03 * (r() - 0.5),
            from.y + tall * t * (1 - 0.12 * t),
            z +
              0.07 * Math.sin(k * 1.9 + i) * t +
              (r() - 0.5) * 0.05 +
              0.12 * (r() - 0.45) * Math.max(0, t - 0.6)
          )
        );
      }
      canes.push({ line });
      const curve = new CatmullRomCurve3(line);
      const tube = new Mesh(new TubeGeometry(curve, 14, 0.0052, 6), wood);
      tube.castShadow = true;
      group.add(tube);
      const n = Math.round(15 * plan.sparse);
      for (let k = 0; k < n; k += 1) {
        const at = curve.getPoint((k + 0.6 * r()) / n);
        const side = (k % 2 ? 1 : -1) * (0.5 + r());
        leaves.push({
          at,
          way: new Vector3(side * 0.75, 0.1 + 0.7 * r(), (r() - 0.32) * 1.5),
          big: 0.06 + 0.028 * r(),
        });
      }
      if (i % 2 === 0)
        bunches.push(
          new Vector3(
            from.x + 0.03 * (r() - 0.5),
            from.y - 0.02 + 0.05 * r(),
            z + 0.07 * (r() - 0.2)
          )
        );
    }
  }
  const mesh = new InstancedMesh(
    leafShape(3),
    leafMaterial(live, glow, { instanced: true }),
    leaves.length
  );
  const [m, turn, up, face_, size] = [
    new Matrix4(),
    new Quaternion(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  leaves.forEach((l, i) => {
    // Its tip hangs out and down, its face is held up to the light.
    const out = l.way.clone().normalize();
    up.copy(out)
      .multiplyScalar(0.75)
      .add(new Vector3(0, -0.62, 0))
      .normalize();
    face_.set(out.x * 0.35, 0.62, Math.abs(out.z) * 0.6 + 0.5).normalize();
    const x = new Vector3().crossVectors(up, face_).normalize();
    face_.crossVectors(x, up).normalize();
    turn.setFromRotationMatrix(m.makeBasis(x, up, face_));
    // On a stalk of its own.
    const seat = l.at.clone().addScaledVector(out, 0.05);
    mesh.setMatrixAt(i, m.compose(seat, turn, size.setScalar(l.big * 1.05)));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  // Bunches, some of them already turning.
  const berries: Array<{ at: Vector3; ripe: number; r: number }> = [];
  for (const b of bunches) {
    const ripe = r();
    for (let k = 0; k < 46; k += 1) {
      const t = k / 46;
      const w = 0.036 * Math.sqrt(Math.max(0, 1 - t)) * (0.55 + 0.45 * Math.min(1, t * 6 + 0.3));
      const a = k * 2.4;
      berries.push({
        at: new Vector3(b.x + Math.cos(a) * w, b.y - 0.02 - t * 0.135, b.z + Math.sin(a) * w),
        ripe: ripe * 0.7 + 0.45 * r(),
        r: 0.0078 + 0.0016 * r(),
      });
    }
  }
  const grapes = new InstancedMesh(
    new IcosahedronGeometry(1, 2),
    laced(
      new MeshStandardMaterial({ roughness: 0.42 }),
      'study-grape',
      { uFrom: glow.from, uTone: glow.tone },
      {
        fragHead: 'uniform vec3 uFrom, uTone;',
        end: /* glsl */ `
        vec3 toward = normalize((viewMatrix * vec4(uFrom, 0.0)).xyz), eye = normalize(vViewPosition);
        float brink = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
        // Bloom on the skin, and light held inside the berry.
        outgoingLight += vec3(0.12, 0.15, 0.21) * (0.25 + 0.75 * brink * brink) * 0.28;
        float held = clamp(0.62 - 0.5 * dot(normalize(normal - eye * 0.7), toward), 0.0, 1.0);
        outgoingLight += uTone * diffuseColor.rgb * (0.35 + 0.5 * brink * brink) * held;`,
      }
    ),
    berries.length
  );
  const [green, wine, c] = [new Color('#93a845'), new Color('#3a1838'), new Color()];
  berries.forEach((b, i) => {
    grapes.setMatrixAt(i, m.compose(b.at, turn.identity(), size.setScalar(b.r)));
    grapes.setColorAt(i, c.lerpColors(green, wine, step(0.35, 0.75, b.ripe)));
  });
  grapes.castShadow = true;
  group.add(grapes);

  // Posts and wires.
  const post = new MeshStandardMaterial({ color: '#6d5b48', roughness: 0.95 });
  const wire = new MeshStandardMaterial({ color: '#9aa0a4', roughness: 0.35, metalness: 0.8 });
  for (const x of plan.lie === 'shore' ? [-2.15] : [-2.15, 2.18]) {
    const p = new Mesh(new CylinderGeometry(0.032, 0.036, 2.2, 9), post);
    p.position.set(x, 0.88, z);
    p.rotation.z = 0.02;
    p.castShadow = true;
    group.add(p);
  }
  if (plan.lie !== 'shore')
    for (const y of [0.87, 1.25, 1.62]) {
      const w = new Mesh(new CylinderGeometry(0.0014, 0.0014, 4.4, 5), wire);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, y + ground(plan.lie, 0, z), z);
      group.add(w);
    }
  return { group, canes };
}

/** Roots of the two vines, half of them in the open side of the earth. */
function roots(plan: PlotPlan, live: Living, glow: Glow): Mesh {
  const r = chances(7);
  const at: number[] = [];
  const nor: number[] = [];
  const own: number[] = [];
  const index: number[] = [];
  const grow = (from: Vector3, way: number, long: number, thick: number, depth: number) => {
    const line = [from.clone()];
    let a = way;
    const p = from.clone();
    const n = Math.max(4, Math.round(long / 0.06));
    for (let i = 0; i < n; i += 1) {
      a += (r() - 0.5) * 0.75 + (-Math.PI / 2 - a) * 0.05;
      p.add(new Vector3(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0));
      p.z += (PLOT.front + 0.004 - p.z) * 0.45;
      if (p.y < -PLOT.deep * 0.86) break;
      // They stay under the turf.
      const roof = ground(plan.lie, p.x, PLOT.front) - 0.05 - 0.03 * depth;
      if (p.y > roof - 0.06) {
        const along = Math.cos(a) > 0 ? -0.12 : -Math.PI + 0.12;
        a += (along - Math.atan2(Math.sin(a), Math.cos(a))) * (Math.sin(a) > 0 ? 0 : 0.6);
        if (Math.sin(a) > 0) a = along;
        p.y = Math.min(p.y, roof);
      }
      line.push(p.clone());
      if (depth < 3 && i > 1 && r() < 0.42)
        grow(
          p.clone(),
          a + (r() < 0.5 ? -1 : 1) * (0.5 + 0.6 * r()),
          long * (0.35 + 0.3 * r()),
          thick * (0.42 * (1 - i / n) + 0.16),
          depth + 1
        );
    }
    if (line.length < 3) return;
    const curve = new CatmullRomCurve3(line);
    const S = line.length * 3;
    const f = curve.computeFrenetFrames(S, false);
    const first = at.length / 3;
    const SIDES = 8;
    for (let i = 0; i <= S; i += 1) {
      const t = i / S;
      const c = curve.getPointAt(t);
      const w = Math.max(0.0011, thick * (1 - t) ** 0.8) * (0.9 + 0.2 * mottle(i * 0.7, depth, 3));
      for (let k = 0; k < SIDES; k += 1) {
        const b = (k / SIDES) * Math.PI * 2;
        const v = f.normals[i]
          .clone()
          .multiplyScalar(Math.cos(b))
          .addScaledVector(f.binormals[i], Math.sin(b));
        at.push(c.x + v.x * w, c.y + v.y * w, c.z + v.z * w);
        nor.push(v.x, v.y, v.z);
        own.push(depth / 3 + t * 0.3);
        if (i < S) {
          const [q, s] = [first + i * SIDES + k, first + i * SIDES + ((k + 1) % SIDES)];
          index.push(q, s, q + SIDES, s, s + SIDES, q + SIDES);
        }
      }
    }
  };
  for (const x of VINES) {
    const from = new Vector3(
      x,
      ground(plan.lie, x, rowOf(plan.lie)) - 0.06,
      rowOf(plan.lie) + 0.05
    );
    for (const a of [-0.35, -0.85, -1.4, -1.9, -2.5, -2.85])
      grow(from.clone(), a, 0.8 + 0.5 * r(), 0.017, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aOwn', new BufferAttribute(new Float32Array(own), 1));
  g.setIndex(index);
  const m = laced(
    new MeshStandardMaterial({ roughness: 0.75 }),
    'study-root',
    { uTime: live.time, uHurt: live.hurt, uThrive: live.thrive, uTone: glow.tone },
    {
      head: 'attribute float aOwn; varying float vOwn; varying vec3 vAt;',
      vertex: 'vec3 transformed = position; vOwn = aOwn; vAt = position;',
      fragHead: `${GLSL_NOISE} uniform float uTime, uHurt, uThrive; varying float vOwn; varying vec3 vAt;`,
      colour:
        'diffuseColor.rgb = mix(vec3(0.13, 0.07, 0.038), vec3(0.34, 0.23, 0.13), clamp(vOwn, 0.0, 1.0)) * (0.5 + 0.8 * n3(vAt * vec3(150.0, 150.0, 60.0)));',
      end: /* glsl */ `
      // Where it is gnawed it aches; healthy, the sap can be seen going up.
      float brink = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      vec2 from = (vAt.xy - vec2(0.9, -0.27)) * vec2(0.62, 1.0);
      float gone = length(from);
      float sore = exp(-gone * gone * 26.0);
      float beat = 0.72 + 0.28 * sin(uTime * 4.2 - gone * 14.0);
      outgoingLight += vec3(1.0, 0.13, 0.05) * uHurt * sore * beat * (0.05 + 0.9 * brink * brink);
      float sap = exp(-6.0 * pow(abs(fract(vAt.y * 2.2 - uTime * 0.21 + 0.35 * vAt.x + 0.12 * n3(vAt * 9.0)) - 0.5) * 2.0, 2.0));
      outgoingLight += vec3(1.0, 0.72, 0.24) * uThrive * sap * (0.05 + 0.5 * brink) * (0.4 + 0.6 * vOwn);`,
    }
  );
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ what lies about
const lumps = new Map<string, BufferGeometry>();
export function lump(seed: number, rough = 0.32): BufferGeometry {
  const key = `${seed}/${rough}`;
  const had = lumps.get(key);
  if (had) return had;
  const g = new IcosahedronGeometry(1, 5);
  const at = g.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < at.count; i += 1) {
    v.fromBufferAttribute(at, i);
    // Broken along planes, then worn.
    let k =
      1 +
      rough * mottle(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) +
      0.06 * mottle(v.x * 6 + seed, v.y * 6, v.z * 6);
    for (const [x, y, z, d] of [
      [0.7, 0.6, 0.2, 0.78],
      [-0.5, 0.7, 0.45, 0.8],
      [0.1, -0.4, 0.9, 0.82],
      [-0.8, -0.1, -0.5, 0.8],
    ])
      k = Math.min(k, d / Math.max(0.2, v.x * x + v.y * y + v.z * z));
    at.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
  }
  g.computeVertexNormals();
  lumps.set(key, g);
  return g;
}
export const stoneMaterial = () =>
  laced(
    new MeshStandardMaterial({ roughness: 0.95 }),
    'study-stone',
    {},
    {
      head: 'varying vec3 vAt; varying vec3 vUpward;',
      vertex: 'vec3 transformed = position; vAt = position; vUpward = normal;',
      fragHead: `${GLSL_NOISE} varying vec3 vAt; varying vec3 vUpward;`,
      colour: /* glsl */ `
      float f = fb(vAt * 3.0), g1 = fb(vAt * 14.0);
      vec3 c = mix(vec3(0.33, 0.29, 0.22), vec3(0.17, 0.15, 0.125), smoothstep(0.35, 0.7, f)) * (0.6 + 0.8 * g1);
      c = mix(c, vec3(0.16, 0.18, 0.06), smoothstep(0.5, 0.68, fb(vAt * 5.0 + 3.0)) * smoothstep(-0.1, 0.7, vUpward.y) * 0.8);
      c = mix(c, vec3(0.5, 0.45, 0.3), 0.5 * smoothstep(0.62, 0.7, fb(vAt * 7.0 + 8.0)));
      diffuseColor.rgb = c;`,
    }
  );

export function stonePile(x: number, z: number, lie: Lie, big = 1): Group {
  const group = new Group();
  const m = stoneMaterial();
  const r = chances(19);
  const spots: Array<[number, number, number, number]> = [
    [-0.27, 0, 0.02, 0.17],
    [0.02, 0, 0.1, 0.19],
    [0.3, 0, 0, 0.16],
    [-0.1, 0, -0.18, 0.18],
    [0.2, 0, -0.2, 0.17],
    [-0.42, 0, -0.12, 0.11],
    [0.47, 0, -0.1, 0.1],
    [-0.13, 0.17, -0.02, 0.15],
    [0.16, 0.17, -0.06, 0.145],
    [0.03, 0.3, -0.05, 0.12],
    [-0.34, 0.12, -0.12, 0.09],
  ];
  spots.forEach(([dx, dy, dz, s], i) => {
    const mesh = new Mesh(lump(i), m);
    mesh.position.set(
      x + dx * big,
      ground(lie, x + dx * big, z + dz * big) + (dy + s * 0.42) * big,
      z + dz * big
    );
    mesh.scale.setScalar(s * big);
    mesh.rotation.set(r() * 0.5, r() * 6, r() * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

/** Leaves that have fallen, flat on the ground. */
function litter(plan: PlotPlan, live: Living, glow: Glow): InstancedMesh {
  const r = chances(3);
  const n = Math.round(260 * plan.sparse);
  const m = laced(
    new MeshStandardMaterial({ side: DoubleSide, roughness: 0.9 }),
    'study-litter',
    { uFurrow: live.furrow, uTone: glow.tone },
    {
      head: 'uniform vec4 uFurrow; varying vec3 vAt;',
      vertex: /* glsl */ `
      vec3 transformed = position; vAt = position;
      vec3 seat = instanceMatrix[3].xyz;
      // Turned under where the earth has been.
      float gone = uFurrow.w > 0.001 ? smoothstep(uFurrow.x, uFurrow.x + 0.03, seat.x) * smoothstep(uFurrow.y + 0.02, uFurrow.y - 0.02, seat.x) * step(abs(seat.z - uFurrow.z), uFurrow.w) : 0.0;
      transformed *= 1.0 - gone;`,
      fragHead: 'varying vec3 vAt;',
      colour: 'diffuseColor.rgb *= 0.7 + 0.4 * smoothstep(0.03, 0.0, abs(vAt.x)) + 0.3 * vAt.y;',
    }
  );
  const mesh = new InstancedMesh(leafShape(2), m, n);
  const [mat, q, s, c] = [new Matrix4(), new Quaternion(), new Vector3(), new Color()];
  const hues = ['#7a4a1f', '#9a6a2a', '#5b3a1e', '#8a3f1c', '#a88a3c'];
  for (let i = 0; i < n; i += 1) {
    const x = (r() * 2 - 1) * PLOT.half * 0.96;
    const z = PLOT.back + r() * (PLOT.front - PLOT.back) * 0.98;
    q.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + (r() - 0.5) * 0.7).premultiply(
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), r() * 6.3)
    );
    mesh.setMatrixAt(
      i,
      mat.compose(
        new Vector3(x, ground(plan.lie, x, z) + 0.014 + 0.01 * r(), z),
        q,
        s.setScalar(0.035 + 0.025 * r())
      )
    );
    mesh.setColorAt(i, c.set(hues[Math.floor(r() * hues.length)]));
  }
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** A hedge: a cloud of small leaves on stems. */
export function hedge(
  plan: PlotPlan,
  live: Living,
  glow: Glow,
  from: number,
  to: number,
  z: number,
  tall = 1.25
): Group {
  const r = chances(29);
  const group = new Group();
  const n = Math.round((to - from) * 1500 * plan.sparse);
  const g = new PlaneGeometry(1, 1, 2, 2);
  g.translate(0, 0.5, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (y > 0.4 && y < 0.6 ? 0.68 : y < 0.4 ? 0.12 : 0.05));
    p.setZ(i, -0.2 * y * y + 0.12 * Math.abs(p.getX(i)));
  }
  g.computeVertexNormals();
  const mesh = new InstancedMesh(
    g,
    leafMaterial(live, glow, { instanced: true, leaf: { value: live.leaf.value * 0.4 } }),
    n
  );
  const [mat, q, s] = [new Matrix4(), new Quaternion(), new Vector3()];
  for (let i = 0; i < n; i += 1) {
    const x = from + r() * (to - from);
    const top = tall * (0.78 + 0.2 * mottle(x * 2.1, 5, 2) + 0.1 * mottle(x * 6, 1, 8));
    const y = 0.06 + top * Math.sqrt(r());
    const deep = 0.27 * Math.sqrt(Math.max(0.05, 1 - (y / top - 0.45) ** 2 * 2.6));
    const a = r() * Math.PI * 2;
    const at = new Vector3(x, ground(plan.lie, x, z) + y, z + Math.cos(a) * deep);
    q.setFromUnitVectors(
      new Vector3(0, 1, 0),
      new Vector3(
        (r() - 0.5) * 1.4,
        0.35 + r() * 0.8,
        Math.cos(a) * 0.9 + (r() - 0.5) * 0.6
      ).normalize()
    );
    mesh.setMatrixAt(i, mat.compose(at, q, s.setScalar(0.034 + 0.024 * r())));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  // Hips and haws.
  const hips = new InstancedMesh(
    new SphereGeometry(1, 10, 8),
    new MeshStandardMaterial({ color: '#a8261a', roughness: 0.35 }),
    Math.round((to - from) * 46)
  );
  for (let i = 0; i < hips.count; i += 1) {
    const x = from + r() * (to - from);
    const y = 0.25 + tall * 0.68 * r();
    hips.setMatrixAt(
      i,
      mat.compose(
        new Vector3(x, ground(plan.lie, x, z) + y, z + 0.27 - 0.1 * r()),
        q.identity(),
        s.setScalar(0.0062 + 0.003 * r())
      )
    );
  }
  hips.castShadow = true;
  group.add(hips);
  const wood = new MeshStandardMaterial({ color: '#4a382a', roughness: 0.95 });
  for (let x = from + 0.1; x < to; x += 0.2) {
    const line = [0, 1, 2, 3].map(
      k =>
        new Vector3(
          x + 0.12 * (r() - 0.5) * k,
          ground(plan.lie, x, z) + k * tall * 0.26,
          z + 0.1 * (r() - 0.5) * k
        )
    );
    const tube = new Mesh(new TubeGeometry(new CatmullRomCurve3(line), 8, 0.008, 5), wood);
    tube.castShadow = true;
    group.add(tube);
  }
  return group;
}

/** Water with the sky in it, and its cut side. */
function water(live: Living, sky: Sky, glow: Glow): Group {
  const group = new Group();
  const { half, front, back } = PLOT;
  const head = /* glsl */ `
    varying vec3 vAt; varying vec3 vSeen;
    void main(){ vAt = position; vec4 w = modelMatrix * vec4(position, 1.0); vSeen = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const uniforms = {
    uTime: live.time,
    uHigh: { value: sky.mid.clone() },
    uLow: { value: sky.horizon.clone() },
    uFrom: glow.from,
    uTone: glow.tone,
    uTread: live.tread,
  };
  const from = -0.75;
  const top = new PlaneGeometry(half - from, front - back, 1, 1);
  top.rotateX(-Math.PI / 2);
  top.translate((half + from) / 2, WATER, (front + back) / 2);
  const surface = new ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: head,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      uniform float uTime; uniform vec3 uHigh, uLow, uFrom, uTone; uniform vec4 uTread[4];
      varying vec3 vAt; varying vec3 vSeen;
      float wave(vec2 p){
        float h = 0.32 * n3(vec3(p * vec2(4.0, 9.0), uTime * 0.4)) + 0.14 * n3(vec3(p * vec2(11.0, 24.0) + 4.0, uTime * 0.8));
        for (int i = 0; i < 4; i++) { float d = length(p - uTread[i].xy); h += uTread[i].w * 0.35 * sin(d * 46.0 - uTime * 5.0) * exp(-d * 5.0); }
        return h;
      }
      void main(){
        vec2 p = vAt.xz; float e = 0.01, h = wave(p);
        vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.0))) * 1.3, 0.18, (h - wave(p + vec2(0.0, e))) * 1.3));
        vec3 eye = normalize(vSeen);
        float up = clamp(dot(n, eye), 0.0, 1.0);
        float f = 0.03 + 0.97 * pow(1.0 - min(up, 1.0), 5.0);
        vec3 r = reflect(-eye, n);
        vec3 sky = mix(uLow, uHigh, smoothstep(0.0, 0.7, r.y));
        vec3 c = mix(vec3(0.008, 0.024, 0.026), sky * 0.75, clamp(f * 1.3 + 0.08, 0.0, 1.0));
        float glint = clamp(dot(r, normalize(uFrom)), 0.0, 1.0);
        c += uTone * pow(max(glint, 0.0), 90.0) * 2.4;
        gl_FragColor = vec4(c, 0.66 + 0.32 * f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  group.add(new Mesh(top, surface));
  const N = 60;
  const [at, idx]: [number[], number[]] = [[], []];
  for (let i = 0; i <= N; i += 1) {
    const x = from + ((half - from) * i) / N;
    const bed = Math.min(WATER, ground('shore', x, front));
    at.push(x, WATER, front + 0.002, x, bed, front + 0.002);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(idx);
  const side = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    uniforms,
    vertexShader: head,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      uniform float uTime; uniform vec3 uHigh, uLow; varying vec3 vAt; varying vec3 vSeen;
      void main(){
        float d = ${WATER.toFixed(3)} - vAt.y;
        float rays = n3(vec3(vAt.x * 14.0 + vAt.y * 5.0, uTime * 0.4, 1.0));
        vec3 c = mix(vec3(0.012, 0.038, 0.034) + 0.06 * uLow, vec3(0.003, 0.012, 0.014), smoothstep(0.0, 0.26, d)) + 0.05 * (uLow + 0.03) * rays * exp(-d * 11.0);
        c += (uLow + 0.08) * 0.45 * smoothstep(0.006, 0.0, d);
        gl_FragColor = vec4(c, 0.55 + 0.3 * smoothstep(0.0, 0.25, d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  group.add(new Mesh(g, side));
  return group;
}

/** The air behind: the sky of the hour, sinking into the dark under the piece. */
export function backdrop(sky: Sky, live: Living, glow: Glow, night: number): Mesh {
  const m = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      uTime: live.time,
      uHigh: { value: sky.zenith },
      uMid: { value: sky.mid },
      uLow: { value: sky.horizon },
      uGlow: { value: sky.glow },
      uFrom: glow.from,
      uNight: { value: night },
    },
    vertexShader:
      'varying vec3 vWay; void main(){ vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      uniform vec3 uHigh, uMid, uLow, uGlow, uFrom; uniform float uTime, uNight; varying vec3 vWay;
      void main(){
        vec3 w = normalize(vWay);
        float y = w.y;
vec3 high = uHigh + vec3(0.012, 0.022, 0.05) * uNight, mid = uMid + vec3(0.03, 0.05, 0.1) * uNight, low = uLow + vec3(0.07, 0.1, 0.16) * uNight;
        vec3 c = mix(low, mid, smoothstep(0.0, 0.26, y));
        c = mix(c, high, smoothstep(0.2, 0.75, y));
        float ahead = clamp(dot(normalize(w.xz + 1e-5), normalize(uFrom.xz + 1e-5)), 0.0, 1.0);
        vec3 shine = uGlow * (1.0 - uNight) + vec3(0.16, 0.22, 0.34) * uNight;
        c += shine * (0.25 + 0.75 * ahead * ahead) * 0.5 * exp(-abs(y - 0.03) * 7.0);
        // Low sun, somewhere out on the left.
        float warm = (1.0 - uNight) * (0.35 + 0.65 * clamp(0.5 - 0.55 * w.x, 0.0, 1.0));
        c = mix(c, c * vec3(1.18, 0.95, 0.72) + vec3(0.3, 0.15, 0.045) * exp(-abs(y - 0.02) * 6.0), warm);
        c += shine * 0.1 * fb(vec3(w.xy * vec2(2.0, 7.0) + uTime * 0.004, 3.0)) * smoothstep(0.03, 0.25, y);
        c = mix(c, c * vec3(0.72, 0.8, 0.86), (1.0 - uNight) * smoothstep(0.08, 0.5, y));
        // Hills one behind another, each with the mist of the valley at its foot.
        float a = atan(w.x, -w.z + 1e-6);
        for (int i = 0; i < 4; i++) {
          float k = float(i);
          float ridge = 0.105 - 0.036 * k + 0.055 * (n3(vec3(a * (1.7 + 0.8 * k) + k * 3.0, k * 7.0, 2.0)) - 0.5) + 0.005 * n3(vec3(a * (40.0 + 30.0 * k), k, 5.0));
          float body = smoothstep(0.0035, -0.0035, y - ridge);
          vec3 slope = mix(mix(low, mid, 0.4), high * 0.8 + vec3(0.01, 0.022, 0.008), 0.2 + 0.2 * k) * (0.86 - 0.13 * k);
          float mist = exp(-max(0.0, ridge - y) * (15.0 - 2.0 * k));
          slope = mix(low * 0.8 + shine * (0.1 + 0.22 * ahead) + vec3(0.2, 0.095, 0.03) * warm, slope, 0.35 + 0.65 * mist);
          c = mix(c, slope, body * 0.94);
        }
        // The rows of the vineyard running away from us, and the haze lying over them.
        float fall = max(0.012 - y, 1e-3);
        if (y < 0.012) {
          float far = 0.16 / fall;
          float lane = (w.x / max(-w.z, 0.2)) * far * 9.0 + 0.9 * far;
          float soft = clamp(fwidth(lane) * 1.4, 0.18, 1.0);
          float rowed = mix(smoothstep(-0.55, 0.75, sin(lane)), 0.5, smoothstep(0.3, 1.0, soft));
          vec3 field = mix(vec3(0.05, 0.043, 0.028), vec3(0.045, 0.072, 0.022), rowed) * (0.35 + 1.5 * dot(mid + low, vec3(0.3)));
          field += shine * 0.05 * rowed;
          // The mist of the farthest valley comes down over the near end of them.
          c = mix(field, c, exp(-fall * 8.0));
        }
        // Stars where it is dark enough.
        vec3 g = w * 90.0; vec3 cell = floor(g);
        float star = step(0.985, h1(cell)) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * smoothstep(0.1, 0.4, y);
        c += vec3(0.8, 0.88, 1.0) * star * uNight * 0.8;
        // It is a stage: the light is behind the piece and gives out round it.
        vec2 off = w.xy * vec2(1.0, 1.15) - vec2(-0.05, 0.05);
        c *= mix(0.55, 0.62, uNight) * exp(-dot(off, off) * 3.2) + 0.045;
        c *= smoothstep(-0.52, -0.02, y) * 0.95 + 0.05;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(30, 48, 32), m);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export interface Plot {
  group: Group;
  canes: Cane[];
  height(x: number, z: number): number;
}
/** Steps of making it, so that no frame has to wait for all of them. */
export function* makePlot(
  plan: PlotPlan,
  live: Living,
  glow: Glow,
  sky: Sky
): Generator<void, Plot> {
  const group = new Group();
  const { half, front, back } = PLOT;
  const { lie, sparse } = plan;
  const row = rowOf(lie);
  group.add(face(plan, live), flanks(plan));
  yield;
  group.add(turf(plan, live));
  yield;
  const tall = plan.sward ?? 0.13;
  const [fresh, dry, deep] = [new Color('#6d8a34'), new Color('#a89550'), new Color('#34521f')];
  group.add(
    blades(
      plan,
      live,
      glow,
      Math.round(15000 * sparse),
      r => {
        const x = (r() * 2 - 1) * half;
        const z = back + r() * (front - back);
        const bare = Math.exp(-(((z - row) / 0.17) ** 2));
        const thick = 0.5 + 0.5 * mottle(x * 2.6, 2, z * 2.6);
        if (r() < bare * 0.93 || r() > 0.45 + thick * 0.7) return null;
        if (lie === 'shore' && ground(lie, x, z) < WATER + 0.004) return null;
        const h = tall * (0.45 + 0.75 * r() * r() + 0.35 * thick) * (1 - 0.4 * bare);
        const hue = new Color().lerpColors(deep, fresh, r()).lerp(dry, r() < 0.2 ? 0.75 : 0.1);
        return { x, z, h, w: 0.0016 + 0.0016 * r(), stiff: r(), hue };
      },
      'grass'
    )
  );
  yield;
  // A thin wall of turf along the cut, so that the section begins under grass.
  group.add(
    blades(
      plan,
      live,
      glow,
      Math.round(2600 * sparse),
      r => {
        const x = (r() * 2 - 1) * half;
        if (lie === 'shore' && ground(lie, x, front) < WATER + 0.004) return null;
        return {
          x,
          z: front - 0.02 * r(),
          h: tall * (0.35 + 0.6 * r()),
          w: 0.0017 + 0.0012 * r(),
          stiff: r(),
          hue: new Color().lerpColors(deep, fresh, r()),
        };
      },
      'edge'
    )
  );
  yield;
  const set = yield* vines(plan, live, glow);
  group.add(set.group);
  yield;
  if (lie === 'root') group.add(roots(plan, live, glow));
  if (plan.stones) group.add(stonePile(plan.stones[0], plan.stones[1], lie));
  if (plan.litter) group.add(litter(plan, live, glow));
  if (plan.hedge) group.add(hedge(plan, live, glow, -half + 0.1, half - 0.1, back + 0.3));
  yield;
  if (lie === 'shore') {
    group.add(water(live, sky, glow));
    const reed = new Color('#8a8a4a');
    group.add(
      blades(
        plan,
        live,
        glow,
        Math.round(260 * sparse),
        r => {
          const x = 0.15 + r() * (half - 0.2);
          const z = back + 0.05 + r() * r() * 0.62;
          return {
            x,
            z,
            h: 0.9 + 0.75 * r(),
            w: 0.006 + 0.004 * r(),
            stiff: 0.6 + 0.4 * r(),
            hue: new Color().lerpColors(reed, fresh, r() * 0.8),
          };
        },
        'reeds'
      )
    );
  }
  if (plan.seeds) {
    const gold = new Color('#c9a354');
    group.add(
      blades(
        plan,
        live,
        glow,
        Math.round(240 * sparse),
        r => {
          const x = (r() * 2 - 1) * half;
          const z = back + r() * (front - back) * 0.7;
          return { x, z, h: 0.22 + 0.2 * r(), w: 0.0036, stiff: 0.7 + 0.3 * r(), hue: gold };
        },
        'stalks'
      )
    );
  }
  return { group, canes: set.canes, height: (x, z) => ground(lie, x, z) };
}

export const box = (w: number, h: number, d: number, colour: string): Mesh => {
  const m = new Mesh(
    new BoxGeometry(w, h, d),
    new MeshStandardMaterial({ color: colour, roughness: 0.9 })
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
/** Lets go of all that hangs under it. */
export const shed = (
  o: { traverse(each: (c: unknown) => void): unknown },
  /** Materials to be let be. */
  spare: Set<unknown> = new Set()
) =>
  o.traverse(c => {
    const m = c as Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : [])
      if (!spare.has(x)) x.dispose();
  });
