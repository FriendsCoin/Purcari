import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  Points,
  RGBAFormat,
  ShaderMaterial,
} from 'three';
import { atlas, points } from '../data/atlas';
import { solarDay } from '../data/solar';
import { POINT_SIZE } from '../engine/glsl';
import { color, PALETTE } from '../engine/palette';
import { hash, SKY_NOISE } from './callSky';
import type { LandUniforms } from './chorusLand';
import { type Arrangement, bunchPlaces, GRAPE, GROUND, SAMPLES, SHOOTS } from './vineLayout';

/**
 * The vine of species, as things to be drawn: 119 shoots laid together into one
 * trunk, the leaves along them, and 2,665 grapes, one to a voice or a picture.
 *
 * Where a shoot runs is read from a texture that holds every arrangement of the
 * vine at once, so the whole plant regrows from one shape into another by a
 * single number per shoot. Leaves and grapes ask the same texture where their
 * shoot is, and so do the animals, on this side: see `VineState`.
 */

/** Rows of the state texture: see `STATE`. */
const ROWS = 3;

/** What each shoot is doing this frame. Written here, read by every shader. */
export class VineState {
  /**
   * Three texels to a shoot:
   *   0  how far its tip is pushed off its place, and how lit it is
   *   1  foot of the vine it is leaving, and of the one it is joining (x, z)
   *   2  how far along that journey, how far grown, how loud
   */
  private readonly data = new Float32Array(SHOOTS * ROWS * 4);
  readonly texture = new DataTexture(this.data, SHOOTS, ROWS, RGBAFormat, FloatType);

  constructor() {
    this.texture.minFilter = NearestFilter;
    this.texture.magFilter = NearestFilter;
  }

  push(shoot: number, x: number, y: number, z: number, lit: number): void {
    this.data.set([x, y, z, lit], shoot * 4);
  }

  feet(shoot: number, fromX: number, fromZ: number, toX: number, toZ: number): void {
    this.data.set([fromX, fromZ, toX, toZ], (SHOOTS + shoot) * 4);
  }

  growth(shoot: number, moved: number, grown: number, loud: number): void {
    this.data.set([moved, grown, loud, 0], (SHOOTS * 2 + shoot) * 4);
  }

  commit(): void {
    this.texture.needsUpdate = true;
  }
}

function pathTexture(arrangements: Arrangement[]): DataTexture {
  const all = new Float32Array(arrangements.length * SHOOTS * SAMPLES * 4);
  arrangements.forEach((a, i) => all.set(a.paths, i * SHOOTS * SAMPLES * 4));
  const texture = new DataTexture(
    all,
    SAMPLES,
    SHOOTS * arrangements.length,
    RGBAFormat,
    FloatType
  );
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createVineUniforms(
  land: LandUniforms,
  arrangements: Arrangement[],
  state: VineState
) {
  return {
    uTime: { value: 0 },
    uReveal: land.uReveal,
    uNarrow: land.uNarrow,
    uSunLight: land.uSunLight,
    uNight: land.uNight,
    uAir: { value: new Color(1, 1, 1) },
    uMist: { value: new Color() },
    uGold: { value: color(PALETTE.gold) },
    uPaths: { value: pathTexture(arrangements) },
    uState: { value: state.texture },
    /** The arrangements being left and being joined. */
    uFrom: { value: 0 },
    uTo: { value: 0 },
    /** How far each vine is turned about its own foot. */
    uTurn: { value: 0 },
    /** A bird has been picked out: how far the rest have stepped back. */
    uHeld: { value: 0 },
    uFoot: { value: -0.24 },
    uHalfHeight: { value: 540 },
  };
}

export type VineUniforms = ReturnType<typeof createVineUniforms>;

/** How far a point of a shoot has got, when its tip is `moved` of the way. */
export function arrived(moved: number, along: number): number {
  const e = Math.min(1, Math.max(0, moved * 1.4 - along * 0.4));
  return e * e * (3 - 2 * e);
}

/** The lift a shoot takes on its way, at the tip. */
export const lifted = (e: number): number => e * (1 - e) * 1.5;

const VINE = /* glsl */ `
uniform highp sampler2D uPaths;
uniform highp sampler2D uState;
uniform float uFrom;
uniform float uTo;
uniform float uTurn;

vec4 onPath(float set, float shoot, float s){
  float x = clamp(s, 0.0, 1.0) * ${(SAMPLES - 1).toFixed(1)};
  int i = int(min(floor(x), ${(SAMPLES - 2).toFixed(1)}));
  int row = int(set + 0.5) * ${SHOOTS} + int(shoot + 0.5);
  return mix(texelFetch(uPaths, ivec2(i, row), 0), texelFetch(uPaths, ivec2(i + 1, row), 0), x - float(i));
}
vec4 stateOf(float shoot, int row){ return texelFetch(uState, ivec2(int(shoot + 0.5), row), 0); }

vec3 turned(vec3 p){
  float c = cos(uTurn), n = sin(uTurn);
  return vec3(p.x * c + p.z * n, p.y, p.z * c - p.x * n);
}

/** A point of a shoot in the scene, and its thickness there. */
vec4 shootAt(float shoot, float s, vec4 push, vec4 feet, float moved){
  float e = clamp(moved * 1.4 - s * 0.4, 0.0, 1.0);
  e = e * e * (3.0 - 2.0 * e);
  vec4 to = onPath(uTo, shoot, s);
  vec3 p = turned(to.xyz) + vec3(feet.z, 0.0, feet.w);
  float wide = to.w;
  if (e < 0.999) {
    vec4 from = onPath(uFrom, shoot, s);
    p = mix(turned(from.xyz) + vec3(feet.x, 0.0, feet.y), p, e);
    p.y += e * (1.0 - e) * 1.5 * s;
    wide = mix(from.w, wide, e);
  }
  // It bends from the crown out; the trunk does not.
  float limb = smoothstep(0.42, 1.0, s);
  return vec4(p + push.xyz * limb * limb, wide);
}
`;

/** Nothing of the vine under the text, a trace of it under the chapter list. */
const CLEAR = /* glsl */ `
uniform float uFoot;
uniform float uNarrow;
float clear(vec2 screen){
  float wall = max(smoothstep(0.50, 0.66, screen.x) * 0.94,
                   smoothstep(-0.25, -0.36, screen.x) * smoothstep(0.55, 0.05, screen.y));
  return 1.0 - mix(wall, smoothstep(uFoot, uFoot - 0.32, screen.y), uNarrow);
}
`;

/** Half of the frame that may be under type, for what is placed from this side. */
export function besideVine(x: number, y: number, narrow: number, foot: number): number {
  const ramp = (v: number, a: number, b: number): number => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const wall = Math.max(ramp(x, 0.5, 0.66) * 0.94, ramp(x, -0.25, -0.36) * ramp(y, 0.55, 0.05));
  return 1 - wall - (ramp(y, foot, foot - 0.32) - wall) * narrow;
}

/** The light everything of the vine stands in; the animals stand in the same. */
const LIGHT = /* glsl */ `
uniform vec3 uAir;
uniform vec3 uMist;
uniform vec3 uSunLight;
const vec3 LAMP = vec3(-0.5139, 0.7116, 0.5139);
float haze(float depth){ return 0.42 * (1.0 - exp(-max(0.0, depth - 10.0) * 0.08)); }
`;

// ------------------------------------------------------------------ shoots --

/** The wood: a ribbon to a shoot, always broadside on and shaded as a rod. */
export function createShoots(uniforms: VineUniforms): Mesh {
  const steps = 40;
  const at = new Float32Array(SHOOTS * (steps + 1) * 2 * 3);
  const index: number[] = [];
  for (let shoot = 0; shoot < SHOOTS; shoot += 1) {
    const base = shoot * (steps + 1) * 2;
    for (let k = 0; k <= steps; k += 1) {
      const s = k / steps;
      at.set([shoot, s, -1, shoot, s, 1], (base + k * 2) * 3);
      if (k === steps) continue;
      const v = base + k * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setIndex(index);
  const shoots = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: SHOOT_VERTEX,
      fragmentShader: SHOOT_FRAGMENT,
      side: DoubleSide,
    })
  );
  shoots.frustumCulled = false;
  return shoots;
}

const SHOOT_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec3 vSide;
varying vec3 vOut;
varying float vLit;
varying float vHaze;
varying float vClear;
${VINE}
${CLEAR}
${LIGHT}
void main(){
  float shoot = position.x;
  float s = position.y;
  vec4 push = stateOf(shoot, 0);
  vec4 feet = stateOf(shoot, 1);
  vec4 grow = stateOf(shoot, 2);
  // It grows from the root: past its own end there is nothing of it yet.
  float t = min(s, grow.y);
  vec4 here = shootAt(shoot, t, push, feet, grow.x);
  vec3 ahead = shootAt(shoot, min(1.0, t + 0.012), push, feet, grow.x).xyz;
  vec3 behind = shootAt(shoot, max(0.0, t - 0.012), push, feet, grow.x).xyz;
  vec3 run = normalize(ahead - behind + vec3(0.0, 1e-5, 0.0));
  vec3 toEye = normalize(cameraPosition - here.xyz);
  vec3 side = normalize(cross(run, toEye) + vec3(1e-5, 0.0, 0.0));
  float wide = here.w * smoothstep(-0.02, 0.10, grow.y - t) * (1.0 + 0.45 * push.w);
  vec4 clip = projectionMatrix * viewMatrix * vec4(here.xyz, 1.0);
  // Toward the text it darkens first and only then thins out: a thin rod is dots.
  vClear = clear(clip.xy / clip.w);
  wide *= smoothstep(0.0, 0.3, vClear);
  vec3 world = here.xyz + side * position.z * wide;
  vAt = vec3(shoot, s, position.z);
  vSide = side;
  vOut = toEye;
  vLit = push.w;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vHaze = haze(-mv.z);
  gl_Position = projectionMatrix * mv;
  // The light of a shoot that has been called comes through the leaves over it.
  vec4 nearer = projectionMatrix * (mv + vec4(0.0, 0.0, 0.8 * push.w * step(1.0, -mv.z) * smoothstep(0.40, 0.54, s), 0.0));
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

const SHOOT_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uHeld;
varying vec3 vAt;
varying vec3 vSide;
varying vec3 vOut;
varying float vLit;
varying float vHaze;
varying float vClear;
${LIGHT}
${SKY_NOISE}
void main(){
  float v = clamp(vAt.z, -1.0, 1.0);
  vec3 n = normalize(vSide * v + vOut * sqrt(max(0.0, 1.0 - v * v)));
  // Old wood comes away in strips; a shoot of this year is smooth and still green.
  float strips = ring(vec2(vAt.x * 7.0 + v * 2.2 + 20.0, vAt.y * 26.0), 512.0);
  float fibre = ring(vec2(vAt.x * 13.0 + v * 6.0 + 60.0, vAt.y * 60.0), 512.0);
  float young = smoothstep(0.52, 0.94, vAt.y);
  vec3 bark = mix(vec3(0.050, 0.030, 0.022), vec3(0.34, 0.225, 0.15), strips * 0.65 + fibre * 0.35);
  bark *= 0.8 + 0.4 * hash21(vec2(vAt.x, 3.0));
  vec3 cane = mix(vec3(0.30, 0.13, 0.055), vec3(0.23, 0.27, 0.075), young) * (0.75 + 0.45 * fibre);
  vec3 wood = mix(bark, cane, smoothstep(0.36, 0.66, vAt.y));
  float lamp = max(0.0, dot(n, LAMP));
  float under = 0.5 + 0.5 * n.y;
  vec3 c = wood * (vec3(0.26, 0.23, 0.32) * (0.5 + 0.7 * under) + vec3(1.25, 1.08, 0.84) * lamp) * uAir;
  c += uSunLight * wood * pow(abs(v), 3.0) * 1.1;
  c = mix(c, uMist, vHaze);
  c *= (1.0 - 0.45 * uHeld * (1.0 - vLit)) * (0.2 + 0.8 * vClear);
  // Sap: light running up a shoot that has been called.
  float run = fract(vAt.y * 2.2 - uTime * 0.85 + vAt.x * 0.13);
  float bead = smoothstep(0.55, 0.97, run) * smoothstep(1.0, 0.97, run);
  float core = 1.0 - v * v;
  vec3 sap = mix(vec3(0.62, 0.30, 0.05), vec3(1.0, 0.78, 0.36), core * core);
  c += sap * vLit * (0.24 + 0.52 * bead) * (0.25 + 0.75 * core) * smoothstep(0.50, 0.74, vAt.y);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

// ------------------------------------------------------------------ leaves --

const LEAVES_EACH = 6;

/** Vine leaves, hung along the outer half of every shoot. */
export function createLeaves(uniforms: VineUniforms): Mesh {
  const card = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(card.getIndex());
  geometry.setAttribute('position', card.getAttribute('position'));
  const count = SHOOTS * LEAVES_EACH;
  const hung = new Float32Array(count * 4);
  const own = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const shoot = Math.floor(i / LEAVES_EACH);
    const k = i % LEAVES_EACH;
    hung.set(
      [
        shoot,
        0.56 + 0.43 * ((k + hash(i * 2.7)) / LEAVES_EACH),
        hash(i * 5.13) * Math.PI * 2,
        hash(i * 8.41),
      ],
      i * 4
    );
    own.set([hash(i * 1.19), hash(i * 3.37), hash(i * 6.71), hash(i * 9.03)], i * 4);
  }
  geometry.setAttribute('aHung', new InstancedBufferAttribute(hung, 4));
  geometry.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
  geometry.instanceCount = count;
  const leaves = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: LEAF_VERTEX,
      fragmentShader: LEAF_FRAGMENT,
      side: DoubleSide,
    })
  );
  leaves.frustumCulled = false;
  return leaves;
}

const LEAF_VERTEX = /* glsl */ `
uniform float uTime;
attribute vec4 aHung;
attribute vec4 aOwn;
varying vec2 vLeaf;
varying vec3 vNormal_;
varying vec4 vOwn;
varying float vHaze;
varying float vDeep;
varying float vLit;
${VINE}
${CLEAR}
${LIGHT}
void main(){
  vec4 push = stateOf(aHung.x, 0);
  vec4 feet = stateOf(aHung.x, 1);
  vec4 grow = stateOf(aHung.x, 2);
  float s = aHung.y;
  vec3 at = shootAt(aHung.x, s, push, feet, grow.x).xyz;
  vec3 foot = shootAt(aHung.x, 0.2, push, feet, grow.x).xyz;
  vec3 out_ = normalize(vec3(at.x - foot.x, 0.35, at.z - foot.z) + 1e-4);

  // Off to the side of the shoot and in behind it: the birds have the outside.
  vec3 off = vec3(cos(aHung.z), 0.0, sin(aHung.z));
  float away = 0.10 + 0.26 * aHung.w;
  at += off * away - out_ * 0.24 * smoothstep(0.7, 1.0, s) + vec3(0.0, (aOwn.x - 0.42) * 0.34, 0.0);

  // It faces up and outward, never quite, and shivers when there is air.
  float gust = 0.5 + 0.5 * sin(uTime * 0.7 + at.x * 0.8 + at.z * 0.6);
  float shiver = sin(uTime * (2.2 + aOwn.y * 2.4) + aOwn.z * 40.0) * (0.05 + 0.13 * gust);
  vec3 n = normalize(out_ * 0.85 + vec3(0.0, 0.55, 0.0) + (aOwn.xyz - 0.5) * 1.3 + shiver);
  vec3 hang = normalize(vec3(off.x * 0.5, -1.0, off.z * 0.5) + (aOwn.zxy - 0.5) * 0.8);
  hang = normalize(hang - n * dot(hang, n));
  vec3 wide = cross(hang, n);

  float size = (0.17 + 0.15 * aOwn.w) * smoothstep(0.0, 0.14, grow.y - s) * smoothstep(0.6, 0.75, grow.y);
  vec4 clip = projectionMatrix * viewMatrix * vec4(at, 1.0);
  size *= clear(clip.xy / clip.w);
  vec2 q = position.xy;
  // Cupped along the midrib.
  vec3 world = at + (wide * q.x - hang * (q.y - 0.75) + n * (q.x * q.x * 0.28 - 0.1)) * size;
  vLeaf = q;
  vNormal_ = normalize(n - wide * q.x * 0.45);
  vOwn = aOwn;
  vLit = push.w;
  vDeep = 1.0 - smoothstep(0.55, 0.95, s) * 0.55;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vHaze = haze(-mv.z);
  gl_Position = projectionMatrix * mv;
  if (size < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const LEAF_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uHeld;
varying vec2 vLeaf;
varying vec3 vNormal_;
varying vec4 vOwn;
varying float vHaze;
varying float vDeep;
varying float vLit;
${LIGHT}
${SKY_NOISE}
void main(){
  // A vine leaf: five lobes about the stalk, toothed, with a notch where it joins.
  vec2 p = vLeaf - vec2(0.0, 0.30);
  float a = atan(p.x, -p.y);
  float r = length(p);
  float turn = abs(a) / 3.14159;
  float lobes = 0.60 + 0.24 * pow(abs(cos(a * 2.5)), 0.7) + 0.12 * (1.0 - turn) - 0.62 * smoothstep(0.86, 1.0, turn);
  float teeth = abs(fract(a * 5.4 + 0.5) - 0.5) * 0.13;
  float edge = lobes - teeth - r;
  if (edge < 0.0) discard;

  float rib = abs(sin(a * 2.5)) * r;
  float vein = smoothstep(0.045, 0.012, rib) * smoothstep(0.92, 0.2, r);
  float small = smoothstep(0.80, 0.98, sin(r * 24.0 - rib * 26.0) * 0.5 + 0.5) * smoothstep(0.05, 0.12, rib) * 0.35;
  float blot = ring(p * 3.1 + vOwn.xy * 60.0 + 20.0, 512.0);
  float brush = ring(vec2(a * 3.0 + 30.0, r * 13.0 + vOwn.z * 40.0), 512.0);

  vec3 green = mix(vec3(0.030, 0.098, 0.030), vec3(0.150, 0.265, 0.050), vOwn.w * 0.6 + blot * 0.4);
  // August: here and there one has begun to turn, from the rim in.
  float old = smoothstep(0.80, 0.97, vOwn.y) * smoothstep(0.32, 0.02, edge + (blot - 0.5) * 0.3);
  green = mix(green, vec3(0.42, 0.20, 0.045), old * 0.8);
  green *= 0.74 + 0.5 * brush;
  green = mix(green, green * 1.5 + vec3(0.03, 0.045, 0.01), max(vein, small));

  vec3 n = normalize(vNormal_) * (gl_FrontFacing ? 1.0 : -1.0);
  float lamp = max(0.0, dot(n, LAMP));
  float under = 0.5 + 0.5 * n.y;
  vec3 c = green * (vec3(0.30, 0.30, 0.38) * (0.4 + 0.8 * under) + vec3(1.25, 1.10, 0.80) * lamp) * uAir * vDeep;
  // The low sun is on the far side of the vine and comes through.
  c += uSunLight * green * vec3(1.9, 1.7, 0.5) * (0.18 + 0.55 * (1.0 - lamp)) * (1.0 - 0.5 * vein) * vDeep;
  c = mix(c, uMist, vHaze);
  c *= 1.0 - 0.5 * uHeld * (1.0 - vLit);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

// ------------------------------------------------------------------ grapes --

/**
 * The grapes, one to a detection. In August a bunch is half turned: here the ones
 * sung in the dark have coloured, and the ones sung in the sun are still gold.
 */
export function createGrapes(uniforms: VineUniforms): Points {
  const suns = atlas.days.map(({ date }) =>
    solarDay(date, atlas.meta.origin.lat, atlas.meta.origin.lon)
  );
  const places = bunchPlaces(atlas.species[0].count);
  const hung = new Float32Array(points.count * 3);
  const about = new Float32Array(points.count * 4);
  const taken = new Array<number>(SHOOTS).fill(0);
  for (let i = 0; i < points.count; i += 1) {
    const shoot = points.species[i];
    const sun = suns[points.day[i]];
    const minute = points.minute[i];
    places[taken[shoot]].toArray(hung, i * 3);
    taken[shoot] += 1;
    const dark = minute < sun.sunrise || minute > sun.sunset ? 1 : 0;
    about.set([shoot, dark, hash(i * 1.71), hash(i * 4.93)], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(hung, 3));
  geometry.setAttribute('aAbout', new BufferAttribute(about, 4));
  const grapes = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: GRAPE_VERTEX,
      fragmentShader: GRAPE_FRAGMENT,
    })
  );
  grapes.frustumCulled = false;
  return grapes;
}

const GRAPE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uHalfHeight;
attribute vec4 aAbout;
varying vec4 vAbout;
varying float vHaze;
varying float vLoud;
varying float vLit;
varying float vShade;
${VINE}
${CLEAR}
${LIGHT}
${POINT_SIZE}
void main(){
  float shoot = aAbout.x;
  vec4 push = stateOf(shoot, 0);
  vec4 feet = stateOf(shoot, 1);
  vec4 grow = stateOf(shoot, 2);
  vec3 tip = shootAt(shoot, 1.0, push, feet, grow.x).xyz;
  // The bunch hangs from the shoot and comes along after it.
  float low = -position.y;
  float swing = sin(uTime * 0.9 + shoot * 1.7) * 0.05;
  vec3 hang = position + vec3(swing - push.x * 0.30, 0.0, swing * 0.7 - push.z * 0.30) * low * (1.0 - 0.6 * push.w);
  vec3 world = tip + hang - vec3(0.0, 0.055, 0.0);
  float swell = smoothstep(1.0, 1.22, grow.y - aAbout.z * 0.08);
  float size = ${GRAPE.toFixed(4)} * (0.88 + 0.24 * aAbout.w) * swell * (1.0 + 0.16 * grow.z);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  size *= clear(gl_Position.xy / gl_Position.w);
  gl_PointSize = pointSizeFor(size * 2.0, mv.z);
  vAbout = aAbout;
  vHaze = haze(-mv.z);
  vLoud = grow.z;
  vLit = push.w;
  // Deep in the bunch, and under it, there is less light.
  vShade = mix(0.55, 1.0, smoothstep(0.0, 0.16, length(position.xz))) * mix(1.0, 0.8, smoothstep(0.1, 0.9, low));
  if (size < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const GRAPE_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uHeld;
varying vec4 vAbout;
varying float vHaze;
varying float vLoud;
varying float vLit;
varying float vShade;
${LIGHT}
void main(){
  vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  float d = dot(q, q);
  if (d > 1.0) discard;
  vec3 n = vec3(q, sqrt(1.0 - d));
  float lamp = max(0.0, dot(n, LAMP));
  float rim = pow(1.0 - n.z, 2.0);
  vec3 dark = mix(vec3(0.075, 0.018, 0.090), vec3(0.030, 0.026, 0.115), vAbout.z);
  vec3 gold = mix(vec3(0.52, 0.335, 0.045), vec3(0.34, 0.40, 0.070), vAbout.z * vAbout.w);
  vec3 skin = mix(gold, dark, vAbout.y);
  vec3 c = skin * (vec3(0.34, 0.31, 0.42) * (0.55 + 0.45 * n.y) + vec3(1.30, 1.12, 0.84) * lamp) * uAir;
  // The wax on it: a blue breath that a thumb would take off.
  float wax = (0.35 + 0.65 * lamp) * (0.4 + 0.6 * rim) * mix(0.30, 1.0, vAbout.y);
  c += vec3(0.115, 0.135, 0.235) * wax * 0.55 * uAir;
  // The flesh is clear, and the low sun lights it from behind.
  float through = smoothstep(0.35, 1.0, d) * (0.6 + 0.4 * -n.y);
  c += uSunLight * skin * mix(vec3(0.95, 0.72, 0.30), vec3(3.4, 0.7, 1.1), vAbout.y) * through * 0.55;
  c *= vShade * (1.0 - 0.55 * smoothstep(0.72, 1.0, d));
  c += vec3(1.0, 0.93, 0.80) * pow(max(0.0, dot(n, normalize(LAMP + vec3(0.0, 0.0, 1.0)))), 48.0) * 0.6 * uAir;
  c = mix(c, uMist, vHaze);
  c *= 1.0 - 0.45 * uHeld * (1.0 - vLit);
  // At noon a gold bunch is bright, and still a bunch of grapes and not a lamp.
  float top = max(c.r, max(c.g, c.b));
  c *= top > 0.42 ? (0.42 + (top - 0.42) * 0.34) / top : 1.0;
  // A bunch lights from inside with its bird's own voice.
  vec3 glow = mix(vec3(1.0, 0.66, 0.20), vec3(0.62, 0.30, 1.0), vAbout.y);
  c += glow * vLoud * (0.12 + 0.50 * n.z * n.z) * (0.55 + 0.45 * vAbout.w);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

// ------------------------------------------------------------------ mounds --

/** One to every vine of the arrangement being left and of the one being joined. */
const MOUNDS = 12;

export interface Mounds {
  object: Mesh;
  place(i: number, x: number, z: number, size: number): void;
  commit(): void;
}

/** The knolls the vines stand on: turned soil, and grass where nobody treads. */
export function createMounds(uniforms: VineUniforms): Mounds {
  const rings = 14;
  const around = 40;
  const at: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r += 1) {
    for (let a = 0; a < around; a += 1) {
      const turn = (a / around) * Math.PI * 2;
      at.push((Math.sin(turn) * r) / rings, 0, (Math.cos(turn) * r) / rings);
      if (r === rings) continue;
      const v = r * around + a;
      const w = r * around + ((a + 1) % around);
      index.push(v, v + around, w, w, v + around, w + around);
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
  geometry.setIndex(index);
  geometry.instanceCount = MOUNDS;
  const place = new InstancedBufferAttribute(new Float32Array(MOUNDS * 3), 3);
  place.setUsage(DynamicDrawUsage);
  geometry.setAttribute('aPlace', place);
  const object = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: MOUND_VERTEX,
      fragmentShader: MOUND_FRAGMENT,
      transparent: true,
      side: DoubleSide,
    })
  );
  object.frustumCulled = false;
  object.renderOrder = -1;
  return {
    object,
    place: (i, x, z, size) => place.setXYZ(i, x, z, size),
    commit: () => {
      place.needsUpdate = true;
    },
  };
}

const MOUND_VERTEX = /* glsl */ `
attribute vec3 aPlace;
varying vec3 vWorld;
varying float vFar;
varying float vShow;
varying float vHaze;
${CLEAR}
${LIGHT}
void main(){
  float r = length(position.xz);
  vec3 world = vec3(position.x * aPlace.z + aPlace.x, 0.0, position.z * aPlace.z + aPlace.y);
  world.y = ${(GROUND + 0.2).toFixed(2)} - 0.62 * r * r
          + (sin(world.x * 3.1 + world.z * 1.7) + sin(world.z * 4.3 - world.x * 2.2)) * 0.022;
  vWorld = world;
  vFar = r;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vHaze = haze(-mv.z);
  gl_Position = projectionMatrix * mv;
  vShow = clear(gl_Position.xy / gl_Position.w) * step(0.01, aPlace.z);
}
`;

const MOUND_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uHeld;
varying vec3 vWorld;
varying float vFar;
varying float vShow;
varying float vHaze;
${LIGHT}
${SKY_NOISE}
void main(){
  vec2 p = vWorld.xz + 40.0;
  float clod = ring(p * 3.1, 512.0) * 0.6 + ring(p * 9.0, 512.0) * 0.4;
  // Tufts, with the light on the tips of the blades.
  float tuft = ring(p * 5.3 + 11.0, 512.0);
  float blade = ring(vec2(p.x * 31.0, p.y * 12.0), 512.0) * 0.6 + ring(vec2(p.x * 67.0 + p.y * 9.0, p.y * 23.0), 512.0) * 0.4;
  vec3 soil = mix(vec3(0.052, 0.032, 0.026), vec3(0.165, 0.105, 0.070), clod);
  vec3 grass = mix(vec3(0.016, 0.044, 0.018), vec3(0.135, 0.190, 0.050), blade * (0.45 + 0.75 * tuft));
  float green = smoothstep(0.26, 0.55, vFar + (clod - 0.5) * 0.6);
  vec3 c = mix(soil, grass, green);
  vec3 n = normalize(vec3((clod - 0.5) * 1.2, 1.0, (blade - 0.5) * 1.0));
  float lamp = max(0.0, dot(n, LAMP));
  c *= (vec3(0.30, 0.29, 0.38) + vec3(1.15, 1.0, 0.78) * lamp) * uAir;
  c += uSunLight * mix(soil, grass * vec3(1.6, 1.4, 0.5), green) * 0.35 * blade;
  // The vine's own shade, thickest at the trunk.
  c *= mix(0.42, 1.0, smoothstep(0.05, 0.75, vFar));
  c = mix(c, uMist, vHaze);
  c *= 1.0 - 0.45 * uHeld;
  // It runs out into the leaves of the rows, a tuft at a time.
  float a = smoothstep(1.0, 0.72, vFar + (blade - 0.5) * 0.34) * vShow * uReveal;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}
`;
