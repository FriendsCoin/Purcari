import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { HASH } from '../engine/glsl';
import { hash, SKY_NOISE } from './callSky';
import { type Senses, SENSES } from './senses';

/**
 * The oak in the glade, and what grows at its foot.
 *
 * Its boughs were drawn for whoever is to sit on them: long, nearly level, and
 * each clear of the one above. The leaves keep behind them and over them, so that
 * the tree is full and nobody in it is hidden.
 */

interface Bough {
  /** From the trunk out: x, y and z in the glade's own units. */
  line: [number, number, number][];
  /** Its thickness at the trunk and at the end. */
  thick: [number, number];
  /** Where on it somebody can sit: from this share of it on, this far apart. */
  seats?: { from: number; apart: number };
}

const TRUNK: Bough = {
  line: [
    [1.0, -0.15, -13],
    [0.92, 1.1, -13],
    [0.84, 2.4, -13],
    [1.02, 3.7, -13.1],
    [0.98, 5.4, -13.5],
    [0.55, 7.1, -13.8],
    [0.7, 9.2, -13.9],
  ],
  thick: [0.72, 0.1],
};

const BOUGHS: Bough[] = [
  {
    line: [
      [0.7, 2.25, -12.9],
      [-0.55, 2.98, -12.5],
      [-2.0, 3.08, -12.2],
      [-3.5, 3.6, -12.0],
      [-4.6, 3.75, -12.0],
    ],
    thick: [0.31, 0.06],
    seats: { from: 0.2, apart: 0.98 },
  },
  {
    line: [
      [0.85, 3.2, -13],
      [-0.6, 4.35, -13],
      [-2.5, 4.72, -12.9],
      [-4.6, 5.3, -12.7],
      [-6.4, 5.35, -12.6],
      [-8.6, 5.9, -12.6],
    ],
    thick: [0.33, 0.06],
    seats: { from: 0.12, apart: 1.02 },
  },
  {
    line: [
      [1.0, 3.9, -13.1],
      [-0.1, 5.7, -13.3],
      [-1.9, 6.35, -13.3],
      [-4.2, 6.85, -13.1],
      [-6.6, 7.0, -13],
      [-9.0, 7.5, -13],
    ],
    thick: [0.29, 0.05],
    seats: { from: 0.18, apart: 1.08 },
  },
  {
    line: [
      [1.2, 2.45, -12.9],
      [2.3, 3.2, -12.5],
      [3.6, 3.25, -12.2],
      [5.0, 3.75, -12.1],
      [6.6, 3.9, -12],
    ],
    thick: [0.29, 0.06],
    seats: { from: 0.2, apart: 0.98 },
  },
  {
    line: [
      [1.1, 3.35, -13.1],
      [2.3, 4.6, -13.1],
      [4.1, 4.85, -13],
      [6.2, 5.5, -12.9],
      [8.6, 5.6, -12.9],
    ],
    thick: [0.31, 0.06],
    seats: { from: 0.17, apart: 1.02 },
  },
  {
    line: [
      [1.0, 4.2, -13.2],
      [1.8, 5.9, -13.4],
      [3.4, 6.55, -13.4],
      [5.4, 7.2, -13.2],
      [8.0, 7.4, -13.2],
    ],
    thick: [0.27, 0.05],
    seats: { from: 0.24, apart: 1.08 },
  },
];

/** The stump, where whoever is called sits and sings. */
export const STUMP = { x: -0.42, z: -9.1, top: 0.95, r: 0.34 };

/** A place on a bough: under the feet, and the way the bough runs there. */
export interface Seat {
  at: Vector3;
  /** Which bough: from the lowest on the left up, then the same on the right. */
  bough: number;
}

/** Everywhere somebody can sit, nearest the trunk first on every bough. */
export function seats(): Seat[] {
  const found: Seat[] = [];
  BOUGHS.forEach((bough, i) => {
    if (!bough.seats) return;
    const curve = new CatmullRomCurve3(bough.line.map(p => new Vector3(...p)));
    const length = curve.getLength();
    for (let far = bough.seats.from * length; far < length * 0.97; far += bough.seats.apart) {
      const t = far / length;
      const at = curve.getPointAt(t);
      at.y += thickness(bough, t) * 0.92;
      at.z += 0.06;
      found.push({ at, bough: i });
    }
  });
  return found;
}

const thickness = (bough: Bough, t: number): number =>
  bough.thick[1] + (bough.thick[0] - bough.thick[1]) * (1 - t) ** 1.25;

export interface OakUniforms extends Senses {
  uTime: { value: number };
  uReveal: { value: number };
  uHalfHeight: { value: number };
  uNarrow: { value: number };
  uFoot: { value: number };
}

export function createOak(uniforms: OakUniforms): Group {
  const oak = new Group();
  const bark = new Mesh(
    wood(),
    new ShaderMaterial({ uniforms: { ...uniforms }, vertexShader: BARK, fragmentShader: BARKED })
  );
  bark.frustumCulled = false;
  const leaves = new Points(
    foliage(),
    new ShaderMaterial({ uniforms: { ...uniforms }, vertexShader: LEAF, fragmentShader: LEAVES })
  );
  leaves.frustumCulled = false;
  const grass = new Mesh(
    tufts(),
    new ShaderMaterial({
      uniforms: { ...uniforms },
      vertexShader: GRASS,
      fragmentShader: GRASSES,
      side: DoubleSide,
    })
  );
  grass.frustumCulled = false;
  oak.add(bark, leaves, grass);
  return oak;
}

// ---------------------------------------------------------------- the wood --

const SIDES = 14;

function wood(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const grain: number[] = [];
  const index: number[] = [];
  const tube = (
    curve: CatmullRomCurve3,
    radius: (t: number, a: number) => number,
    steps: number,
    seed: number
  ): void => {
    const frames = curve.computeFrenetFrames(steps, false);
    const length = curve.getLength();
    const first = position.length / 3;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const at = curve.getPointAt(t);
      const { [i]: n } = frames.normals;
      const { [i]: b } = frames.binormals;
      for (let k = 0; k <= SIDES; k += 1) {
        const a = (k / SIDES) * Math.PI * 2;
        const nx = n.x * Math.cos(a) + b.x * Math.sin(a);
        const ny = n.y * Math.cos(a) + b.y * Math.sin(a);
        const nz = n.z * Math.cos(a) + b.z * Math.sin(a);
        const r = radius(t, a);
        position.push(at.x + nx * r, at.y + ny * r, at.z + nz * r);
        normal.push(nx, ny, nz);
        grain.push((k / SIDES) * 6, t * length, seed, r);
        if (i < steps && k < SIDES) {
          const o = first + i * (SIDES + 1) + k;
          index.push(o, o + 1, o + SIDES + 1, o + 1, o + SIDES + 2, o + SIDES + 1);
        }
      }
    }
  };
  const curveOf = (line: [number, number, number][]): CatmullRomCurve3 =>
    new CatmullRomCurve3(line.map(p => new Vector3(...p)));

  // The trunk stands on its roots, and is not round.
  tube(
    curveOf(TRUNK.line),
    (t, a) => {
      const foot = Math.max(0, 1 - t * 9) ** 2.2;
      const lobes = 1 + 0.1 * Math.sin(a * 3 + t * 5) + 0.05 * Math.sin(a * 7 - t * 9);
      return thickness(TRUNK, t) * lobes * (1 + foot * (0.62 + 0.5 * Math.sin(a * 5 + 1)));
    },
    46,
    1
  );
  BOUGHS.forEach((bough, i) => {
    const curve = curveOf(bough.line);
    tube(
      curve,
      (t, a) => thickness(bough, t) * (1 + 0.09 * Math.sin(a * 3 + t * 14 + i)),
      34,
      i + 2
    );
    // Twigs, up into the leaves and a few hanging.
    for (let k = 0; k < 9; k += 1) {
      const t = 0.22 + k * 0.088;
      const from = curve.getPointAt(Math.min(1, t));
      const s = hash(i * 31.7 + k * 7.13);
      const out = Math.sign(bough.line[2][0]) || 1;
      const up = k % 4 === 2 ? -0.5 : 0.75 + s * 0.6;
      tube(
        curveOf([
          [from.x, from.y, from.z - 0.02],
          [from.x + out * (0.2 + s * 0.25), from.y + up * 0.42, from.z - 0.22],
          [from.x + out * (0.55 + s * 0.45), from.y + up * 0.85, from.z - 0.42 - s * 0.3],
        ]),
        u => 0.045 * (1 - u * 0.8) * (1 - t * 0.45),
        6,
        i * 9 + k + 20
      );
    }
  });
  // The stump, and the rings on its top.
  const { x, z, top, r } = STUMP;
  tube(
    curveOf([
      [x + 0.02, -0.1, z],
      [x, top * 0.5, z],
      [x, top, z],
    ]),
    (t, a) => r * (1 + 0.07 * Math.sin(a * 4) + (1 - t) ** 3 * (0.4 + 0.25 * Math.sin(a * 5))),
    12,
    77
  );
  const middle = position.length / 3;
  position.push(x, top, z);
  normal.push(0, 1, 0);
  grain.push(0, 0, -1, r);
  for (let k = 0; k <= 28; k += 1) {
    const a = (k / 28) * Math.PI * 2;
    const far = r * (1 + 0.07 * Math.sin(a * 4)) * 1.01;
    position.push(x + Math.cos(a) * far, top, z + Math.sin(a) * far);
    normal.push(0, 1, 0);
    grain.push(1, 0, -1, r);
    if (k < 28) index.push(middle, middle + k + 2, middle + k + 1);
  }
  return built({ position: [position, 3], normal: [normal, 3], aGrain: [grain, 4] }, index);
}

function built(attributes: Record<string, [number[], number]>, index?: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, [values, size]] of Object.entries(attributes))
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  if (index) geometry.setIndex(index);
  return geometry;
}

// -------------------------------------------------------------- the leaves --

function foliage(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const leaf: number[] = [];
  let n = 0;
  const cluster = (x: number, y: number, z: number, size: number, count: number): void => {
    n += 1;
    for (let k = 0; k < count; k += 1) {
      const a = hash(n * 3.17 + k * 1.93) * Math.PI * 2;
      const up = hash(n * 5.31 + k * 2.71) * 2 - 1;
      const far = hash(n * 7.77 + k * 3.37) ** 0.4;
      const flat = Math.sqrt(1 - up * up);
      const [dx, dy, dz] = [Math.cos(a) * flat, up, Math.sin(a) * flat];
      position.push(x + dx * far * size, y + dy * far * size * 0.62, z + dz * far * size * 0.5);
      normal.push(dx * 0.7, dy + 0.35, dz * 0.5 + 0.55);
      leaf.push(
        hash(n * 9.1 + k * 0.77),
        hash(n * 1.3 + k * 4.9),
        0.105 + 0.085 * hash(k * 6.1 + n)
      );
    }
  };
  BOUGHS.forEach((bough, i) => {
    const curve = new CatmullRomCurve3(bough.line.map(p => new Vector3(...p)));
    const steps = 15;
    for (let k = 0; k < steps; k += 1) {
      const t = 0.2 + (k / (steps - 1)) * 0.8;
      const at = curve.getPointAt(t);
      const s = hash(i * 17.3 + k * 5.9);
      // Behind whoever sits here, and just under the bough above.
      cluster(at.x + (s - 0.5) * 0.7, at.y + 0.72 + s * 0.4, at.z - 0.95 - s * 0.3, 0.72, 40);
      if (k % 3 === 1) cluster(at.x + 0.3, at.y - 0.3 - s * 0.12, at.z - 0.25, 0.34, 13);
    }
    const end = curve.getPointAt(1);
    cluster(end.x, end.y + 0.1, end.z, 0.8, 46);
  });
  // The crown, over the top of the frame and into it.
  for (let k = 0; k < 30; k += 1) {
    const x = -10 + (k / 29) * 20;
    const s = hash(k * 3.3 + 8);
    cluster(x, 8.15 + s * 0.7 - Math.max(0, Math.abs(x) - 5) * 0.12, -13.7 - s * 0.6, 1.05, 52);
  }
  return built({ position: [position, 3], normal: [normal, 3], aLeaf: [leaf, 3] });
}

// --------------------------------------------------------------- the grass --

function tufts(): BufferGeometry {
  const position: number[] = [];
  const blade: number[] = [];
  const index: number[] = [];
  const put = (x: number, z: number, tall: number, seed: number): void => {
    const lean = (hash(seed) - 0.5) * 0.6;
    const wide = 0.016 + 0.014 * hash(seed + 2.2);
    const first = position.length / 3;
    for (let k = 0; k < 4; k += 1) {
      const t = k / 3;
      for (const side of [-1, 1]) {
        position.push(x + lean * t * t * tall + side * wide * (1 - t * 0.92), tall * t, z);
        blade.push(t, hash(seed + 5.5), tall);
      }
      if (k < 3) {
        const o = first + k * 2;
        index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
  };
  let seed = 1;
  const patch = (x: number, z: number, size: number, count: number, tall: number): void => {
    for (let k = 0; k < count; k += 1) {
      seed += 1.37;
      const a = hash(seed * 1.1) * Math.PI * 2;
      const far = Math.sqrt(hash(seed * 2.3)) * size;
      const high = tall * (0.55 + 0.6 * hash(seed * 3.7)) * (1.1 - (far / size) * 0.5);
      put(x + Math.cos(a) * far, z + Math.sin(a) * far * 0.5, high, seed);
    }
  };
  // Round the feet of whatever stands here, and along the near edge.
  patch(0.95, -12.2, 1.5, 90, 0.5);
  patch(STUMP.x, STUMP.z + 0.1, 0.75, 70, 0.4);
  patch(-2.05, -10.4, 0.6, 46, 0.45);
  patch(3.45, -10.4, 0.6, 46, 0.45);
  for (let k = 0; k < 26; k += 1) {
    const x = -7.6 + k * 0.62;
    const s = hash(k * 2.9 + 1.1);
    patch(x, -8.1 - s * 1.1, 0.55, 26, 0.34 + 0.22 * s);
    patch(x * 1.3, -14.5 - s * 3.5, 0.9, 18, 0.5);
  }
  return built({ position: [position, 3], aBlade: [blade, 3] }, index);
}

// -------------------------------------------------------------- the shaders --

const COMMON = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uFoot;
/** The two sides of a wall and the lower half of a phone belong to the type. */
float clear(vec2 at){
  float wall = max(smoothstep(0.44, 0.62, at.x) * 0.93,
                   smoothstep(-0.22, -0.40, at.x) * smoothstep(0.55, 0.05, at.y) * 0.9);
  return 1.0 - mix(wall, smoothstep(uFoot, uFoot - 0.34, at.y) * 0.9, uNarrow);
}
/** A colour as the two of them have it: \`base\` is what it is by day. */
vec3 sensed(vec3 base, vec2 at, float lamp, float rim, float veil){
  vec2 s = vec2(at.x * uLine.w, at.y);
  float eye = eyeSide(s);
  float w = sounding(s), f = flashed(s);
  float lum = dot(base, vec3(0.3, 0.59, 0.11));
  vec3 ear = base * vec3(0.62, 0.44, 1.05) * (0.08 + 0.34 * lamp) + vec3(0.075, 0.040, 0.13) * rim * 0.35;
  ear += (base * vec3(1.9, 1.35, 0.7) + vec3(0.34, 0.19, 0.055) * lum) * w * (0.35 + 0.75 * lamp);
  vec3 plate = lum * vec3(0.66, 0.88, 1.0) * ((0.16 + 0.55 * lamp) + f * veil * (0.32 + 1.15 * lamp));
  plate += vec3(0.05, 0.07, 0.085) * rim * 0.4;
  return mix(ear, plate, eye) * clear(at) * uReveal;
}
`;

const BARK = /* glsl */ `
attribute vec4 aGrain;
varying vec4 vGrain;
varying vec3 vNormal;
varying vec3 vView;
varying vec4 vClip;
void main(){
  vGrain = aGrain;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
  vClip = gl_Position;
}
`;

const BARKED = /* glsl */ `
varying vec4 vGrain;
varying vec3 vNormal;
varying vec3 vView;
varying vec4 vClip;
${SENSES}
${COMMON}
${SKY_NOISE}
void main(){
  vec3 n = normalize(vNormal);
  vec3 e = normalize(vView);
  vec2 at = vClip.xy / vClip.w;
  vec3 base;
  if (vGrain.z < 0.0) {
    // The top of the stump: its years.
    float r = vGrain.x;
    float year = ring(vec2(r * 11.0, 3.0), 512.0) * 0.6 + 0.4 * abs(fract(r * 9.0) - 0.5);
    base = mix(vec3(0.50, 0.34, 0.19), vec3(0.26, 0.15, 0.08), year) * smoothstep(1.02, 0.86, r);
  } else {
    // Bark: long plates with dark between them, moss on the weather side.
    vec2 q = vec2(vGrain.x * (1.4 + vGrain.w * 3.0), vGrain.y * 1.35 + vGrain.z * 7.0);
    q.x += (ring(q * vec2(1.0, 1.6) + 20.0, 512.0) - 0.5) * 0.9;
    float plate = ring(vec2(q.x * 3.1 + 40.0, q.y * 0.9), 512.0);
    float fine = ring(vec2(q.x * 9.0 + 90.0, q.y * 3.4), 512.0);
    float crack = smoothstep(0.32, 0.62, plate * 0.7 + fine * 0.3);
    base = mix(vec3(0.050, 0.036, 0.030), vec3(0.34, 0.255, 0.185), crack) * (0.7 + 0.6 * fine);
    float moss = smoothstep(0.52, 0.80, ring(q * vec2(0.8, 0.5) + 70.0, 512.0) + n.y * 0.22);
    base = mix(base, vec3(0.15, 0.20, 0.065) * (0.5 + 0.9 * fine), moss * 0.7);
    n = normalize(n + vec3(fine - 0.5, plate - 0.5, 0.0) * 0.7);
  }
  float lamp = max(0.0, dot(n, normalize(vec3(-0.45, 0.72, 0.52))));
  float rim = pow(1.0 - clamp(dot(n, e), 0.0, 1.0), 3.0);
  gl_FragColor = vec4(sensed(base, at, lamp, rim, 1.0), 1.0);
}
`;

const LEAF = /* glsl */ `
uniform float uHalfHeight;
attribute vec3 aLeaf;
varying vec3 vColor;
varying vec4 vStroke;
${HASH}
${SENSES}
${COMMON}
void main(){
  vec3 p = position;
  float gust = sin(uTime * 0.9 + p.x * 0.55) + 0.5 * sin(uTime * 2.3 + p.x * 1.7 + aLeaf.x * 6.0);
  p.x += gust * 0.022;
  p.y += sin(uTime * 1.7 + aLeaf.y * 30.0) * 0.012;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * normalize(normal));
  gl_Position = projectionMatrix * mv;
  vec2 at = gl_Position.xy / gl_Position.w;
  float lamp = max(0.0, dot(n, normalize(vec3(-0.45, 0.72, 0.52))));
  vec3 base = mix(vec3(0.085, 0.17, 0.045), vec3(0.27, 0.36, 0.085), aLeaf.x) * (0.55 + 0.9 * aLeaf.y);
  if (aLeaf.x > 0.93) base = vec3(0.42, 0.26, 0.07);
  vColor = sensed(base, at, lamp * 0.95, 0.0, 0.55);
  float a = aLeaf.y * 6.28 + gust * 0.12;
  vStroke = vec4(cos(a), sin(a), 1.75, aLeaf.x * 40.0);
  gl_PointSize = clamp(aLeaf.z * 2.0 * projectionMatrix[1][1] * uHalfHeight / -mv.z, 1.0, 200.0);
}
`;

const LEAVES = /* glsl */ `
varying vec3 vColor;
varying vec4 vStroke;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float u = dot(q, vStroke.xy);
  float v = dot(q, vec2(-vStroke.y, vStroke.x)) * vStroke.z;
  float lobes = 0.16 * sin(u * 11.0 + vStroke.w);
  if (u * u + v * v + lobes * abs(v) > 0.92) discard;
  float rib = smoothstep(0.10, 0.0, abs(v)) * 0.35;
  gl_FragColor = vec4(vColor * (0.86 + rib + 0.22 * v), 1.0);
}
`;

const GRASS = /* glsl */ `
attribute vec3 aBlade;
varying vec3 vColor;
${SENSES}
${COMMON}
void main(){
  vec3 p = position;
  p.x += sin(uTime * 1.25 + p.x * 0.8 + aBlade.y * 2.0) * 0.07 * aBlade.x * aBlade.x * aBlade.z * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vec2 at = gl_Position.xy / gl_Position.w;
  vec3 base = mix(vec3(0.035, 0.065, 0.024), vec3(0.26, 0.36, 0.10), aBlade.x * (0.5 + 0.7 * aBlade.y));
  vColor = sensed(base, at, 0.15 + 0.75 * aBlade.x, 0.0, 0.8);
}
`;

const GRASSES = /* glsl */ `
varying vec3 vColor;
void main(){ gl_FragColor = vec4(vColor, 1.0); }
`;
