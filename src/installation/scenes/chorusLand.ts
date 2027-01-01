import {
  BufferAttribute,
  BufferGeometry,
  Color,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Mesh,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { DataTexture, IUniform, PerspectiveCamera } from 'three';
import { RIPPLE_UNIFORMS } from '../engine/glsl';
import { clamp } from './ChapterBase';
import { SKY_NOISE, skyAt, UNDER_TYPE } from './callSky';
import type { Mirror } from './mirror';

/**
 * The estate as the opening sees it: from among the vines, looking out over
 * them at the hills, the house on the ridge and a sky that runs through a whole
 * day in three quarters of a minute.
 *
 * It is one triangle over the whole screen. Everything in it is a direction, so
 * it can be painted per pixel; the vines alone have to be things with a near
 * side and a height, and those are walked into, a few steps to a ray.
 */

/** The land, in the scene's own units. The sparks at rest stand on this too. */
export const LAND = {
  /** Eye above the soil. */
  eye: 3,
  /** Soil to the top of the leaves. */
  vine: 1.3,
  /** Row to row. */
  row: 2.1,
  /** Bearing the rows run out along, in radians right of dead ahead. */
  lean: 0.11,
  /** Rows after which the land repeats itself. */
  wrap: 64,
} as const;

/** Where the sun comes up and goes down, in radians right of dead ahead. */
const SUNRISE = { hour: 5 + 49 / 60, bearing: -0.17 };
const SUNSET = { hour: 20 + 24 / 60, bearing: 0.27 };

const NOON_HIGH = new Color().setRGB(0.055, 0.17, 0.36);
const NOON_LOW = new Color().setRGB(0.36, 0.42, 0.42);

export function createLandUniforms() {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uNarrow: { value: 0 },
    /** Units flown past the rows, already wrapped. */
    uPassed: { value: 0 },
    /** Eye above the soil, for a chapter that stands higher than the opening. */
    uEye: { value: LAND.eye as number },
    /** How far to the side the visitor has stepped, for a chapter that looks past things. */
    uStand: { value: new Vector2() },
    /** How far the stars have wheeled round. */
    uWheel: { value: new Matrix3() },
    uAhead: { value: new Vector3(0, 0, -1) },
    uRight: { value: new Vector3(1, 0, 0) },
    uUp: { value: new Vector3(0, 1, 0) },
    /** Half the frame at unit distance: across, and up. */
    uHalf: { value: [1, 1] },
    /** The sky on the left of the frame and on the right, high and low. */
    uHigh: { value: [new Color(), new Color()] },
    uLow: { value: [new Color(), new Color()] },
    uSun: { value: new Vector3(0, 0, -1) },
    uSunLight: { value: new Color() },
    uMoon: { value: new Vector3(-0.13, 0.33, -0.93).normalize() },
    uNight: { value: 1 },
    /** High summer, for a chapter that stays in it: see `summer`. */
    uSummer: { value: 0 },
    uHouse: { value: 0.2 },
    /** How large the house is, beside what the opening has of it. */
    uBig: { value: 1 },
    /** 1 for a picture with no type over it, which nothing has to make room for. */
    uPlain: { value: 0 },
    /** Which way the visitor has turned, where that can be any way: see `round`. */
    uFacing: { value: 0 },
  };
}

export type LandUniforms = ReturnType<typeof createLandUniforms>;

/** Turns the whole picture to an hour of the day. */
export function setHour(u: LandUniforms, hour: number): void {
  const h = ((hour % 24) + 24) % 24;
  const at = (offset: number): number => (((h + offset) % 24) + 24) % 24;
  // East is on the left of the frame, west on the right: the morning comes in
  // from one side and the evening leaves by the other.
  const morning = h < 13;
  skyAt(at(morning ? 0.25 : 1.1), u.uHigh.value[0], u.uLow.value[0]);
  skyAt(at(morning ? -0.75 : 0.5), u.uHigh.value[1], u.uLow.value[1]);

  const day = (h - SUNRISE.hour) / (SUNSET.hour - SUNRISE.hour);
  const up = Math.sin(clamp(day, -0.08, 1.08) * Math.PI) * 1.15 - 0.008;
  const bearing = SUNRISE.bearing + (SUNSET.bearing - SUNRISE.bearing) * clamp(day, -0.1, 1.1);
  u.uSun.value.set(
    Math.sin(bearing) * Math.cos(up),
    Math.sin(up),
    -Math.cos(bearing) * Math.cos(up)
  );
  const lit = clamp((day + 0.035) / 0.05, 0, 1) * clamp((1.035 - day) / 0.05, 0, 1);
  const high = clamp(Math.min(day, 1 - day) * 5, 0, 1);
  u.uSunLight.value
    .setRGB(1.0, 0.42, 0.15)
    .lerp(new Color().setRGB(0.92, 0.78, 0.55), high)
    .multiplyScalar(lit);
  // A summer noon over the steppe is blue, and there is only a moment of it.
  for (const side of [0, 1]) {
    u.uHigh.value[side].lerp(NOON_HIGH, high * 0.72);
    u.uLow.value[side].lerp(NOON_LOW, high * 0.5);
  }
  u.uNight.value = 1 - clamp((Math.min(day, 1 - day) + 0.1) / 0.12, 0, 1);
}

/** Seconds against the hour, from one end of a day to the same hour of the next. */
export type Clock = [second: number, hour: number][];

/**
 * The hour at a second of such a day: through every key, and never backwards.
 * A day hurried through noon and midnight has more dawn and dusk in it.
 */
export function hourAt(clock: Clock, second: number): number {
  const last = clock.length - 1;
  let i = 0;
  while (i < last - 1 && clock[i + 1][0] <= second) i += 1;
  const rate = (a: number): number =>
    (clock[a + 1][1] - clock[a][1]) / (clock[a + 1][0] - clock[a][0]);
  const slope = (k: number): number => {
    // The day joins on to the next one, so its two ends share a speed.
    const before = rate(k === 0 ? last - 1 : k - 1);
    const after = rate(k === last ? 0 : k);
    return (2 * before * after) / (before + after);
  };
  const [t0, h0] = clock[i];
  const [t1, h1] = clock[i + 1];
  const span = t1 - t0;
  const x = (second - t0) / span;
  const x2 = x * x;
  const x3 = x2 * x;
  return (
    (2 * x3 - 3 * x2 + 1) * h0 +
    (x3 - 2 * x2 + x) * span * slope(i) +
    (3 * x2 - 2 * x3) * h1 +
    (x3 - x2) * span * slope(i + 1)
  );
}

const SUMMER_HIGH = new Color().setRGB(0.022, 0.13, 0.4);
const SUMMER_LOW = new Color().setRGB(0.2, 0.36, 0.52);

/**
 * The opening hurries through the middle of the day and paints it as a haze. A
 * chapter that stops there wants the thing itself: a deep sky, clouds with sun
 * on them, light in the leaves. Called after `setHour`, which it adds to.
 *
 * `from` is the share of the day it waits after sunrise, and ends before sunset:
 * a chapter that lingers there keeps the low sun's own gold by a longer wait.
 */
export function summer(u: LandUniforms, hour: number, from = 0.03): void {
  const day = (hour - SUNRISE.hour) / (SUNSET.hour - SUNRISE.hour);
  const x = clamp((Math.min(day, 1 - day) - from) / 0.17, 0, 1);
  const high = x * x * (3 - 2 * x);
  u.uSummer.value = high;
  for (const side of [0, 1]) {
    u.uHigh.value[side].lerp(SUMMER_HIGH, high * 0.85);
    u.uLow.value[side].lerp(SUMMER_LOW, high * 0.8);
  }
}

const GOLD_HIGH = new Color().setRGB(0.085, 0.085, 0.24);
const GOLD_LOW = new Color().setRGB(0.74, 0.3, 0.085);

/**
 * The hour after sunrise and the two before sunset, when the light lies flat and
 * everything it touches is gold. Called last, for a chapter that stops in them.
 */
export function gild(u: LandUniforms, hour: number): void {
  const day = (hour - SUNRISE.hour) / (SUNSET.hour - SUNRISE.hour);
  const edge = Math.min(day, 1 - day);
  const x = clamp((edge + 0.01) / 0.07, 0, 1) * clamp((0.24 - edge) / 0.12, 0, 1);
  const gold = x * x * (3 - 2 * x);
  for (const side of [0, 1]) {
    u.uHigh.value[side].lerp(GOLD_HIGH, gold * 0.75);
    u.uLow.value[side].lerp(GOLD_LOW, gold * 0.72);
  }
}

const NIGHT_AIR = new Color().setRGB(0.5, 0.58, 0.86);

/**
 * What the sky lends whatever stands in it: blue at night, rose at dawn, white
 * at noon. `mist` is what the far side of a thing fades into.
 */
export function lend(u: LandUniforms, air: Color, mist: Color): void {
  const sun = u.uSunLight.value;
  air
    .setRGB(0.8 + sun.r * 0.24, 0.78 + sun.g * 0.28, 0.84 + sun.b * 0.24)
    .lerp(NIGHT_AIR, u.uNight.value);
  mist.copy(u.uLow.value[0]).lerp(u.uLow.value[1], 0.5).multiplyScalar(0.5);
}

/**
 * Points the painting where the camera looks. Read off the lens itself, so one
 * that is shifted or cropped still has the land behind everything it draws.
 */
export function aim(u: LandUniforms, camera: PerspectiveCamera): void {
  camera.updateMatrixWorld();
  const lens = camera.projectionMatrix.elements;
  camera.matrixWorld.extractBasis(u.uRight.value, u.uUp.value, u.uAhead.value);
  u.uAhead.value
    .negate()
    .addScaledVector(u.uRight.value, lens[8] / lens[0])
    .addScaledVector(u.uUp.value, lens[9] / lens[5]);
  u.uHalf.value[0] = 1 / lens[0];
  u.uHalf.value[1] = 1 / lens[5];
}

/**
 * `scale` paints it on a smaller canvas and lets that out to the frame: for a
 * chapter with something standing close to the eye, which has the land behind it
 * a little out of focus, at a third of what every pixel of it would cost. `lit`
 * is how much of its light it keeps there, and can be turned as it plays.
 *
 * `road` cuts a way through the vines: see `Road`, which draws the map of it.
 * With `water` the way is a river instead, and the sky is in it, and the boats:
 * see `River` and `Mirror`. With `split` the way is the edge of the night, and
 * beside it lie two floors to dance on: see `Clearing`.
 *
 * `round` is for a chapter that can be looked at all the way about: behind the
 * visitor are the same hills as before them, without the house.
 */
export function createLand(
  uniforms: LandUniforms,
  scale = 1,
  lit = { value: 1 },
  road?: { map: DataTexture; scale: [number, number, number] },
  water?: Mirror,
  split?: Record<string, IUniform>,
  round = false
): Mesh {
  const land = wholeScreen(
    new ShaderMaterial({
      uniforms: road
        ? {
            ...uniforms,
            ...water?.uniforms,
            ...split,
            tRoad: { value: road.map },
            uRoad: { value: road.scale },
          }
        : uniforms,
      defines: {
        ...(road && { [water ? 'RIVER' : 'ROAD']: '', WAY: '', ...(split && { SPLIT: '' }) }),
        ...(round && { ROUND: '' }),
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
    })
  );
  if (scale >= 1) return land;

  const canvas = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  const studio = new Scene();
  studio.add(land);
  const hung = wholeScreen(
    new ShaderMaterial({
      uniforms: { tLand: { value: canvas.texture }, uLit: lit },
      vertexShader: VERTEX,
      fragmentShader: HUNG,
      depthTest: false,
      depthWrite: false,
    })
  );
  const size = new Vector2();
  hung.onBeforeRender = (renderer, _scene, camera) => {
    const frame = renderer.getRenderTarget();
    if (frame) size.set(frame.width, frame.height);
    else renderer.getDrawingBufferSize(size);
    canvas.setSize(
      Math.max(1, Math.round(size.x * scale)),
      Math.max(1, Math.round(size.y * scale))
    );
    water?.catch(renderer, camera as PerspectiveCamera);
    renderer.setRenderTarget(canvas);
    renderer.render(studio, camera);
    renderer.setRenderTarget(frame);
  };
  hung.material.addEventListener('dispose', () => {
    canvas.dispose();
    land.geometry.dispose();
    land.material.dispose();
  });
  return hung;
}

function wholeScreen(material: ShaderMaterial): Mesh<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

const HUNG = /* glsl */ `
uniform sampler2D tLand;
uniform float uLit;
varying vec2 vScreen;
void main(){
  vec3 c = texture2D(tLand, vScreen * 0.5 + 0.5).rgb;
  // Darker, and the richer for it: what stands in front is the picture.
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.0 + 0.9 * max(0.0, 1.0 - uLit)));
  gl_FragColor = vec4(c * uLit, 1.0);
}
`;

const VERTEX = /* glsl */ `
varying vec2 vScreen;
void main(){
  vScreen = position.xy;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

const n = (value: number): string => value.toFixed(4);

/**
 * The river's own weather, for the painting of it and for whatever is laid over
 * the painting. `uDrift` is how far the water has gone by.
 */
export const WAVES = /* glsl */ `
uniform float uDrift;
uniform sampler2D tMirror;
uniform vec4 uWakes[4];
${RIPPLE_UNIFORMS}
/** Which way \`ring\` slopes, from one look at it instead of three. */
vec2 slope(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 d = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0)), e = hash21(i + 1.0);
  float k = a - b - c + e;
  return d * vec2(b - a + k * u.y, c - a + k * u.x);
}
/** Which way the water leans here. Far off the waves are too small to be seen. */
vec2 waves(vec2 ground, float reach){
  vec2 q = ground - vec2(0.86, 0.5) * uDrift;
  vec2 a = q * vec2(0.42, 0.62) + vec2(uTime * 0.05, uTime * 0.21) + 40.0;
  vec2 b = q * vec2(1.5, 2.3) + vec2(-uTime * 0.17, uTime * 0.34) + 90.0;
  vec2 lean = slope(a) * 0.066 + slope(b) * 0.054;
  // Close by there is a finer grain on it, which breaks the sun into sparks.
  float near = smoothstep(34.0, 9.0, reach);
  if (near > 0.0) {
    vec2 c = vec2(q.x + q.y * 0.42, q.y - q.x * 0.21) * vec2(4.3, 7.4) + vec2(uTime * 0.4, -uTime * 0.7) + 150.0;
    lean += slope(c) * 0.105 * near;
  }
  lean /= 1.0 + reach * 0.055;
  // A boat pushes two long folds of water out behind its bow, and laps a little
  // even when it lies still.
  for (int i = 0; i < 4; i++) {
    vec4 b = uWakes[i];
    vec2 d = ground - b.xy;
    vec2 ahead = vec2(cos(b.z), -sin(b.z));
    vec2 beside = vec2(sin(b.z), cos(b.z));
    float behind = 3.6 - dot(d, ahead);
    float across = dot(d, beside);
    if (behind < 0.0 || behind > 26.0) continue;
    float arm = 0.35 + behind * 0.31;
    float wide = 0.13 + behind * 0.035;
    float fold = (abs(across) - arm) / wide;
    lean += beside * sign(across) * fold * exp(-fold * fold) * exp(-behind * 0.10) * b.w * 0.55;
  }
  // And a finger sends out rings.
  for (int i = 0; i < MAX_RIPPLES; i++) {
    if (i >= uRippleCount) break;
    vec4 r = uRipples[i];
    if (r.w > 5.0) continue;
    vec2 d = ground - r.xz;
    float far = max(1e-3, length(d));
    float front = (far - r.w * 1.7) / 0.42;
    lean += d / far * sin(front * 5.0) * exp(-front * front) * exp(-r.w * 0.75) * 0.5;
  }
  return lean;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uPlain;
uniform float uPassed;
uniform float uEye;
uniform vec2 uStand;
uniform mat3 uWheel;
uniform vec3 uAhead;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uHalf[2];
uniform vec3 uHigh[2];
uniform vec3 uLow[2];
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uMoon;
uniform float uNight;
uniform float uSummer;
uniform float uHouse;
uniform float uBig;
#ifdef ROUND
uniform float uFacing;
#endif
varying vec2 vScreen;
#ifdef SPLIT
// Night and day at once. What is one number everywhere else is here a question
// of where one is looking, and answered at the top of \`main\`.
uniform vec4 uFloors[2];
uniform vec4 uEdge;
uniform float uShare;
uniform float uLamps[2];
uniform vec3 uSunNow;
uniform float uSummers;
float nightHere;
float summerHere;
vec3 sunHere;
#define uNight nightHere
#define uSummer summerHere
#define uSunLight sunHere
// What the clouds have of the sun beside them, and how thick the haze lies.
#define LIT exp(-toSun * 9.0) * 0.24
#define HAZE 0.014
#else
#define LIT exp(-toSun * 2.6) * 0.55
#define HAZE 0.026
#endif

${UNDER_TYPE}
${SKY_NOISE}

const float VINE = ${n(LAND.vine)};
const float ROW = ${n(LAND.row)};
const float WRAP = ${n(LAND.wrap)};
const vec2 ALONG = vec2(${n(Math.sin(LAND.lean))}, ${n(-Math.cos(LAND.lean))});
const vec2 ACROSS = vec2(${n(Math.cos(LAND.lean))}, ${n(Math.sin(LAND.lean))});

#ifdef SPLIT
/** 0 where it is night, 1 where it is day: see \`Clearing.daylight\`. */
float daylight(vec3 dir){
  float d = dir.y < -0.0015 ? min(4000.0, uEye * -dir.z / -dir.y) : 4000.0;
  float x = dir.x / max(0.05, -dir.z) * d;
  float edge = mix(uEdge.x, uEdge.y, smoothstep(uEdge.z, uEdge.w, d)) + uShare * (0.95 * d + 2.0);
  return smoothstep(-1.0, 1.0, (x - edge) / (0.42 + 0.07 * max(0.0, d - 18.0)));
}
#endif

float box(vec2 p, vec2 c, vec2 h, float soft){
  vec2 d = abs(p - c) - h;
  return smoothstep(soft, -soft, max(d.x, d.y));
}

/** The house on the ridge. x: how much of it is here; y: how much is a window. */
vec2 house(vec2 p, float soft){
  float wall = box(p, vec2(0.05, 0.27), vec2(0.92, 0.27), soft);
  float eave = smoothstep(soft, -soft, max(abs(p.x - 0.05) - (0.99 - max(0.0, p.y - 0.54) * 0.95), max(0.54 - p.y, p.y - 0.90)));
  float keep = box(p, vec2(-0.62, 0.56), vec2(0.21, 0.56), soft);
  float cap = smoothstep(soft, -soft, max(abs(p.x + 0.62) - 0.27 * (1.0 - (p.y - 1.10) / 0.62), max(1.10 - p.y, p.y - 1.72)));
  float wing = box(p, vec2(1.22, 0.18), vec2(0.30, 0.18), soft);
  float shed = smoothstep(soft, -soft, max(abs(p.x - 1.22) - (0.36 - max(0.0, p.y - 0.36) * 1.1), max(0.36 - p.y, p.y - 0.56)));
  float stack = box(p, vec2(0.42, 0.95), vec2(0.045, 0.12), soft) + box(p, vec2(-0.12, 0.95), vec2(0.045, 0.12), soft);
  float solid = max(max(max(wall, eave), max(keep, cap)), max(max(wing, shed), min(1.0, stack)));

  vec2 g = vec2((p.x + 0.34) / 0.19, (p.y - 0.05) / 0.23);
  vec2 f = fract(g) - vec2(0.5, 0.42);
  float pane = smoothstep(0.26, 0.17, abs(f.x)) * smoothstep(0.36, 0.26, abs(f.y));
  float inWall = step(-0.36, p.x) * step(p.x, 0.92) * step(0.05, p.y) * step(p.y, 0.51);
  float awake = 0.45 + 0.55 * step(0.35, hash21(floor(g) + 11.0));
  float lit = pane * inWall * awake;
  lit = max(lit, box(p, vec2(-0.62, 0.78), vec2(0.05, 0.09), soft));
  lit = max(lit, box(p, vec2(-0.62, 0.36), vec2(0.05, 0.08), soft));
  return vec2(solid, lit);
}

#ifdef RIVER
${WAVES}
#endif
#ifdef WAY
uniform sampler2D tRoad;
uniform float uRoad[3];
/** x: how high a vine may stand here; y: how near the middle of the road. */
vec2 road(vec2 ground){
  float d = max(-ground.y, 0.2);
  return texture2D(tRoad, vec2(ground.x / d * uRoad[0] + 0.5, (log(d) - uRoad[1]) * uRoad[2])).rg;
}
#endif

/** Below zero inside the leaves. */
float vine(vec3 w){
  float a = (dot(w.xz, ACROSS) + uPassed) / ROW;
  float r = dot(w.xz, ALONG);
  float row = mod(floor(a), WRAP);
  float y = (w.y + uEye) / VINE;
#ifdef WAY
  float grown = road(w.xz).x;
  if (grown < 0.42) return 1.0;
  y /= grown;
#endif
  float across = fract(a) - 0.5;
  float clump = ring(vec2(r * 1.7 + row * 13.0, y * 2.0 - abs(across) * 4.0 + row * 3.0 + sign(across) * 7.0 + 20.0), 512.0);
  float fine = ring(vec2(r * 5.0 + row * 5.0, y * 6.0 - abs(across) * 13.0 + 30.0), 512.0);
  float wide = 0.25 * (0.60 + 0.60 * clump + 0.34 * (fine - 0.5)) * (1.0 - 0.55 * y * y);
  float under = smoothstep(0.30, 0.10, y) * 0.16;
  return max(abs(across) - wide + under, (y - 0.70 - 0.34 * clump) * 0.3);
}

#ifdef SPLIT
/**
 * The two floors: the head of a cask, wide enough to dance on. Oak staves in an
 * iron hoop, a crescent let into one of them and a sun into the other.
 */
vec3 floors(vec3 dir, vec3 land, vec3 low, float reach){
  for (int i = 0; i < 2; i++) {
    vec4 f = uFloors[i];
    vec2 on = dir.xz * (uEye - f.w) / -dir.y - f.xy;
    vec2 under = dir.xz * uEye / -dir.y - f.xy;
    float q = length(on) / f.z;
    float foot = length(under) / f.z;
    float soft = fwidth(q) * 0.8 + 0.001;
    float lamp = i == 0 ? uLamps[0] : uLamps[1];
    vec3 light = low * 0.62 + sunHere * vec3(0.46, 0.42, 0.34) + vec3(0.020, 0.026, 0.050) * nightHere
               + vec3(1.0, 0.52, 0.18) * lamp * (0.10 + 0.34 * exp(-q * q * 1.3));
    // Its shade in the grass, and what its lamps throw out there.
    land *= 1.0 - 0.55 * exp(-max(0.0, foot - 1.0) * f.z * 3.2) * step(1.0, foot);
    land += vec3(0.30, 0.16, 0.05) * lamp * exp(-max(0.0, foot - 1.0) * f.z * 0.9) * 0.16;
    if (foot > 1.02 && q > 1.02) continue;

    float turn = i == 0 ? 0.42 : -0.30;
    vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * on;
    float stave = p.x / 0.40 + 0.5;
    float which = floor(stave);
    float joint = abs(fract(stave) - 0.5) * 2.0;
    float grain = ring(vec2(p.y * 0.8 + which * 17.0 + 60.0, p.x * 15.0 + 200.0), 512.0) * 0.6
                + ring(vec2(p.y * 3.2 + which * 5.0 + 20.0, p.x * 44.0 + 90.0), 512.0) * 0.4;
    float age = hash21(vec2(which, 7.0 + float(i)));
    vec3 oak = mix(vec3(0.235, 0.118, 0.050), vec3(0.46, 0.285, 0.140), 0.2 + 0.45 * age + 0.5 * (grain - 0.35));
    // Worn pale where everybody treads.
    oak *= 0.84 + 0.40 * exp(-pow((q - 0.80) / 0.17, 2.0)) * (0.5 + 0.7 * grain);
    oak *= 1.0 - 0.62 * smoothstep(1.0 - 0.055 - fwidth(stave) * 1.5, 1.0, joint) * smoothstep(0.9, 0.2, fwidth(stave) * 2.0);

    // The inlay: night on one, day on the other.
    vec2 m = on / f.z;
    float s2 = soft * 1.4;
    float sign_;
    if (i == 0) {
      float moon = smoothstep(0.36 + s2, 0.36 - s2, length(m));
      sign_ = moon * smoothstep(0.31 - s2, 0.31 + s2, length(m - vec2(0.15, -0.07)));
    } else {
      float a = atan(m.y, m.x) * 12.0 / 6.28318;
      float ray = abs(fract(a) - 0.5) * 2.0;
      float tip = 0.245 + 0.20 * ray * (0.72 + 0.28 * step(0.5, fract(floor(a) * 0.5)));
      sign_ = max(smoothstep(0.205 + s2, 0.205 - s2, length(m)),
                  smoothstep(tip + s2, tip - s2, length(m)) * smoothstep(0.235 - s2, 0.235 + s2, length(m)));
    }
    vec3 inlay = i == 0 ? vec3(0.62, 0.60, 0.52) : vec3(0.86, 0.46, 0.10);
    oak = mix(oak, inlay * (0.62 + 0.5 * grain), sign_ * 0.82);
    float line = smoothstep(0.014 + s2, 0.004, abs(q - 0.55)) + smoothstep(0.014 + s2, 0.004, abs(q - 0.58));
    oak = mix(oak, vec3(0.20, 0.045, 0.05), min(1.0, line) * 0.75);

    vec3 iron = vec3(0.070, 0.066, 0.074) * (0.7 + 0.7 * grain);
    float hoop = smoothstep(0.945 - soft, 0.945 + soft, q);
    vec3 top = mix(oak, iron * 1.5, hoop) * light * 1.55;
    top += (sunHere * vec3(0.30, 0.24, 0.14) + vec3(0.045, 0.055, 0.09) * nightHere) * hoop * exp(-pow((q - 0.968) / 0.012, 2.0));
    // The side of it, where that is turned this way.
    float edge = smoothstep(1.0 + soft, 1.0 - soft, foot) * smoothstep(1.0 - soft, 1.0 + soft, q);
    vec3 wall = mix(oak * 0.55, iron, 0.55) * light * 0.75;
    land = mix(land, wall, edge);
    land = mix(land, top, smoothstep(1.0 + soft, 1.0 - soft, q));
  }
  return land;
}
#endif

void main(){
  vec3 dir = normalize(uAhead + uRight * vScreen.x * uHalf[0] + uUp * vScreen.y * uHalf[1]);
#ifdef RIVER
  // Where there is water one looks into the sky: the same ray, thrown up again.
  float wet = 0.0;
  float out_ = 0.0;
  vec2 pool = vec2(0.0);
  vec2 tilt = vec2(0.0);
  vec3 look = dir;
  if (look.y < -0.002) {
    pool = look.xz * uEye / -look.y;
    float reach = length(pool);
    out_ = (road(pool).y - 0.5) * 16.0 + (ring(pool * 0.9 + 30.0, 512.0) - 0.5) * 0.9;
    wet = step(0.0, out_);
    if (wet > 0.5) {
      tilt = waves(pool, reach);
      dir = reflect(look, normalize(vec3(tilt.x, 1.0, tilt.y)));
      dir.y = max(abs(dir.y), 0.0025);
      dir = normalize(dir);
    }
  }
#endif
  float az = atan(dir.x, -dir.z);
  float el = asin(clamp(dir.y, -1.0, 1.0));
#ifdef SPLIT
  float side = daylight(dir);
  nightHere = 1.0 - side;
  summerHere = uSummers * side;
  sunHere = uSunNow * side;
  float dawn = 4.0 * side * (1.0 - side);
#else
#ifdef ROUND
  // East stays on the left however far one has turned, and the hills run on
  // behind as they came.
  float side = smoothstep(-0.62, 0.62, mod(az - uFacing + 3.14159265, 6.2831853) - 3.14159265);
  float back = step(1.5707963, abs(az));
  az = mix(az, sign(az) * 3.14159265 - az, back);
#else
  float side = smoothstep(-0.62, 0.62, az);
#endif
#endif
  vec3 low = mix(uLow[0], uLow[1], side);
  vec3 high = mix(uHigh[0], uHigh[1], side);
#ifdef SPLIT
  // Where they meet it is always about to be morning.
  low += vec3(0.46, 0.13, 0.05) * dawn;
  high += vec3(0.16, 0.03, 0.10) * dawn;
#endif

  float toSun = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  vec3 mist = low * 0.62 + uSunLight * exp(-toSun * 3.0) * 0.16;
  // A pixel's own size, in radians: every edge below is softened by one.
  float px = fwidth(el) * 0.9 + 0.0004;
  float drift = uTime * 0.045;
  vec3 c = vec3(0.0);

  // The field hides all of this from a little under the horizon down.
  if (dir.y > -0.012) {
  // -- air ------------------------------------------------------------------
  float up = pow(max(0.0, sin(max(el, 0.0))), 0.62);
#ifdef SPLIT
  // Only the foot of the sky is in the picture here, and it has to do for all of it.
  c = mix(low, high, mix(clamp(up * 1.30, 0.0, 1.0), smoothstep(0.0, 0.115, el), side));
#else
  c = mix(low, high, clamp(up * 1.30, 0.0, 1.0));
#endif
  vec2 s = vec2(az * 11.0 + 40.0, el * 34.0);
  float stroke = ring(s, 512.0) * 0.6 + ring(vec2(az * 31.0 + 90.0, el * 120.0), 512.0) * 0.4;
  c *= 0.80 + 0.42 * stroke;
  float cloud = ring(vec2(az * 3.6 + 60.0 + drift, el * 15.0), 512.0) * 0.55
              + ring(vec2(az * 9.5 + 130.0 + drift * 2.0, el * 41.0 + 3.0), 512.0) * 0.30
              + ring(vec2(az * 24.0 + 210.0 + drift * 2.6, el * 110.0), 512.0) * 0.15;
  cloud = smoothstep(0.50, 0.74, cloud) * smoothstep(0.03, 0.14, el) * smoothstep(0.95, 0.30, el);
  cloud *= mix(1.0, smoothstep(0.40, 0.17, el), uSummer * 0.85);
  // Lit from below while the sun is on the horizon, which is when it matters.
  vec3 under = low * 0.95 + uSunLight * (LIT + 0.13 * uSummer * (0.25 + 1.10 * stroke));
  c = mix(c, mix(c * 0.72, under, smoothstep(0.62, 0.05, el)), cloud * 0.68);

  // -- lights ---------------------------------------------------------------
  float disc = smoothstep(0.050, 0.044, toSun);
  // Overhead it is only bright; it is near the ground that it burns.
  float low_ = mix(0.35, 1.0, smoothstep(0.55, 0.05, uSun.y));
#ifdef SPLIT
  low_ *= 0.3;
#endif
  c += uSunLight * (exp(-toSun * 7.5) * 0.30 + exp(-toSun * 1.9) * 0.10) * low_;
#ifdef SPLIT
  disc *= 0.6;
#endif
  c += uSunLight * vec3(1.0, 0.86, 0.60) * disc * 0.85;
  if (uNight > 0.004) {
  float far = acos(clamp(dot(dir, uMoon), -1.0, 1.0));
  float face = smoothstep(0.036, 0.033, far) * uNight;
  float seas = ring(vec2(az * 66.0 + 80.0, el * 66.0), 512.0) * 0.6 + ring(vec2(az * 140.0 + 9.0, el * 140.0), 512.0) * 0.4;
  c += vec3(0.46, 0.55, 0.80) * exp(-far * 9.0) * 0.15 * uNight;
  c = mix(c, vec3(0.88, 0.84, 0.70) * (0.52 + 0.42 * seas), face);
  vec3 q = uWheel * dir * 74.0;
  vec3 cell = floor(q);
  float h = hash21(cell.xy + cell.z * 17.3);
  vec3 off = fract(q) - 0.5 - (vec3(hash21(cell.yz), hash21(cell.zx + 3.1), h) - 0.5) * 0.5;
  float star = step(0.92, h) * smoothstep(0.13, 0.02, length(off));
  star *= 0.55 + 0.45 * sin(uTime * (0.8 + h * 2.0) + h * 80.0);
  c += vec3(0.62, 0.70, 0.95) * star * uNight * (1.0 - cloud) * (1.0 - face) * 0.7 * (0.35 + h);
  }

  // -- hills ----------------------------------------------------------------
  float slide = 0.05 * sin(uTime * 0.021);
  float a1 = az + slide * 0.4;
  float r1 = 0.052 + 0.020 * sin(a1 * 3.1 + 1.0) + 0.010 * sin(a1 * 7.3 + 0.4)
           + ring(vec2(a1 * 42.0 + 200.0, 1.0), 512.0) * 0.004;
  c = mix(c, mix(vec3(0.014, 0.018, 0.034), mist, 0.58) * (0.85 + 0.25 * stroke), smoothstep(r1 + px, r1 - px, el));

  float a2 = az + slide;
  float woods = ring(vec2(a2 * 60.0 + 300.0, 2.0), 512.0) * 0.010 + ring(vec2(a2 * 150.0 + 40.0, 5.0), 512.0) * 0.005;
  // The house has a level shoulder of the hill to stand on.
  float shelf = smoothstep(0.26, 0.10, abs(az - uHouse));
#ifdef ROUND
  shelf *= 1.0 - back;
#endif
  float r2 = mix(0.018 + 0.013 * sin(a2 * 2.3 + 2.2) + 0.007 * sin(a2 * 5.0) + woods, 0.026, shelf);
  vec3 near = mix(vec3(0.010, 0.013, 0.022), mist, 0.20);

  float big = mix(0.074, 0.060, uNarrow) * uBig;
  vec2 p = vec2(az - uHouse, el - 0.020) / big;
#ifdef ROUND
  p.y += back * 9.0;
#endif
  float soft = px / big;
  // Poplars either side, then the house itself.
  float trees = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float at = k < 3.0 ? -1.22 - k * 0.27 : 1.82 + (k - 3.0) * 0.25;
    float tall = 0.62 + 0.42 * hash21(vec2(k, 4.0));
    vec2 e = vec2((p.x - at) / 0.115, (p.y - tall * 0.5) / (tall * 0.55));
    trees = max(trees, smoothstep(1.12, 0.92, length(e) + (ring(p * 26.0 + 90.0, 512.0) - 0.5) * 0.34));
  }
  c = mix(c, near * 0.82, trees);
  vec2 home = house(p, soft * 1.3);
  // The wall that faces the morning takes a little of it.
  vec3 stone = near * 1.15 + (low * 0.20 + uSunLight * 0.07) * step(p.y, 0.54);
  c = mix(c, stone, home.x);
  float lamps = 0.10 + 0.90 * max(uNight, smoothstep(0.16, 0.0, uSun.y));
  c += vec3(1.0, 0.60, 0.22) * home.y * lamps * 0.95;
  c += vec3(1.0, 0.55, 0.20) * exp(-dot(p - vec2(0.1, 0.3), p - vec2(0.1, 0.3)) * 0.9) * 0.05 * lamps;
  c = mix(c, near * (0.80 + 0.3 * stroke), smoothstep(r2 + px, r2 - px, el));
  }

  // -- vines ----------------------------------------------------------------
  if (dir.y < -0.002) {
    float t0 = uEye / -dir.y;
    float t1 = (uEye - VINE) / -dir.y;
    vec3 stand = vec3(uStand.x, 0.0, uStand.y);
    vec2 flat_ = dir.xz * t0 + uStand;
    float reach = length(flat_);
    float runs = dot(flat_, ALONG);
    float wide = fwidth(dot(flat_, ACROSS) / ROW);
    vec3 warm = mix(vec3(0.02, 0.05, 0.03), low, 0.55);
    vec3 soil = vec3(0.030, 0.019, 0.020) + low * 0.060;
    // Wheel tracks down the middle of each lane.
    float lane = abs(fract((dot(flat_, ACROSS) + uPassed) / ROW) - 0.5);
    soil *= 0.72 + 0.5 * ring(vec2(runs * 2.4 + 400.0, floor((dot(flat_, ACROSS) + uPassed) / ROW * 6.0)), 512.0);
    soil *= 1.0 - 0.25 * smoothstep(0.10, 0.05, abs(lane - 0.30));

    // Walk down through the leaves, then close in on the one that was struck:
    // left at the step it was found on, every row would be a pile of boards.
    float hit = 0.0;
    float before = t1;
    float struck = t0;
    for (int i = 0; i < 7; i++) {
      float t = mix(t1, t0, (float(i) + 0.6) / 7.0);
      if (vine(dir * t + stand) < 0.0) { hit = 1.0; struck = t; break; }
      before = t;
    }
    if (hit > 0.5) {
      for (int i = 0; i < 4; i++) {
        float t = (before + struck) * 0.5;
        if (vine(dir * t + stand) < 0.0) struck = t; else before = t;
      }
    }
    vec3 w = dir * struck + stand;
    float tall = clamp((w.y + uEye) / VINE, 0.0, 1.0);
#ifdef WAY
    tall = clamp(tall / max(0.42, road(w.xz).x), 0.0, 1.0);
#endif
    vec2 bed = vec2(dot(w.xz, ALONG), dot(w.xz, ACROSS) + uPassed);
    float face_ = tall * 7.0 - abs(fract(bed.y / ROW) - 0.5) * 16.0;
    float leaf = ring(vec2(bed.x * 5.5 + 300.0, face_ + floor(bed.y / ROW) * 9.0 + 60.0), 512.0) * 0.5
               + ring(vec2(bed.x * 13.0 + 100.0, face_ * 2.4 + 90.0), 512.0) * 0.5;
    leaf = mix(leaf, 0.5, smoothstep(0.10, 0.40, wide));
    leaf = smoothstep(0.22, 0.80, leaf);
    vec3 leaves = vec3(0.009, 0.024, 0.016) + warm * vec3(0.72, 1.0, 0.52) * (0.05 + 0.34 * tall * tall) * (0.25 + 1.35 * leaf);
    // The low sun comes through the top of the leaves toward the visitor.
    leaves += uSunLight * vec3(0.56, 0.76, 0.24) * pow(tall, 2.4) * leaf * (0.14 + 0.42 * exp(-toSun * 2.0) + 0.30 * uSummer);
#ifdef SPLIT
    // And the moon lies on the top of them, on the side where there is one.
    leaves += vec3(0.055, 0.100, 0.150) * nightHere * pow(tall, 2.0) * leaf;
#endif
    vec3 land = mix(soil, leaves, hit);
    // Too far off to be rows: the field's own average.
    vec3 field = mix(soil, vec3(0.010, 0.026, 0.017) + warm * 0.13, 0.55);
    land = mix(land, field, smoothstep(0.28, 0.75, wide));
#ifdef WAY
    // The verge is grass, let grow; the road is the pale earth of the hill,
    // worn into two tracks, and by night it is the lightest thing on the ground.
    vec2 way = road(flat_);
    float tuft = ring(vec2(flat_.x * 2.6 + 200.0, flat_.y * 1.3 + 300.0), 512.0) * 0.5
               + ring(vec2(flat_.x * 9.0 + 60.0, flat_.y * 3.2 + 90.0), 512.0) * 0.5;
    float fine = ring(vec2(flat_.x * 23.0 + 10.0, flat_.y * 8.0 + 30.0), 512.0);
    float seen = smoothstep(26.0, 7.0, reach);
    tuft = mix(0.5, tuft, 0.35 + 0.65 * seen);
    vec3 grass = vec3(0.009, 0.020, 0.012) + warm * vec3(0.60, 0.92, 0.46) * (0.05 + 0.30 * tuft * tuft);
    grass += uSunLight * vec3(0.30, 0.40, 0.13) * tuft * tuft * (0.30 + 0.25 * uSummer);
#ifdef SPLIT
    grass += vec3(0.026, 0.050, 0.070) * nightHere * tuft * tuft;
#endif
    grass *= 0.75 + 0.5 * mix(0.5, fine, seen);
    // Poppies, in drifts: a few round dabs, not a pattern.
    vec2 bed_ = flat_ * vec2(13.0, 9.0);
    vec2 stem = floor(bed_);
    vec2 head = fract(bed_) - 0.5 - (vec2(hash21(stem + 3.7), hash21(stem + 9.1)) - 0.5) * 0.5;
    float bloom = step(0.80, hash21(stem + 40.0)) * smoothstep(0.24, 0.16, length(head));
    bloom *= smoothstep(0.58, 0.68, ring(flat_ * 0.7 + 70.0, 512.0)) * smoothstep(15.0, 6.0, reach) * smoothstep(3.0, 5.2, reach);
    grass = mix(grass, vec3(0.42, 0.035, 0.045) * (0.22 + 1.9 * dot(low, vec3(0.33)) + uSunLight.r * 0.7), bloom * 0.8);
    land = mix(land, grass, max(smoothstep(0.98, 0.60, way.x), 0.62 * seen) * (1.0 - hit));
#ifdef ROAD
    float edge_ = (1.0 - way.y) * 3.0 + (tuft - 0.5) * 0.55 * seen;
    float track = exp(-pow((edge_ - 0.52) / 0.17, 2.0));
    float crown = exp(-pow(edge_ / 0.22, 2.0));
    vec3 dust = vec3(0.040, 0.034, 0.036) + low * vec3(0.35, 0.29, 0.23) + uSunLight * vec3(0.23, 0.165, 0.095) + uNight * vec3(0.030, 0.036, 0.058);
    dust *= 0.72 + 0.42 * mix(0.5, fine, seen) + 0.16 * tuft;
    dust *= 1.0 - 0.26 * track * seen;
    dust = mix(dust, grass * 1.25, crown * 0.5 * seen * smoothstep(0.35, 0.7, tuft));
    land = mix(land, dust, smoothstep(1.12, 0.80, edge_) * (1.0 - hit));
#else
    // Reeds at the water's edge, and the wet foot of the bank under them.
    float reed = ring(vec2(flat_.x * 6.0 + 20.0, flat_.y * 0.9 + 50.0), 512.0);
    float brink = exp(-max(0.0, -out_) * 1.1);
    land = mix(land, grass * mix(0.45, 1.7, reed) + warm * vec3(0.10, 0.10, 0.03) * reed, brink * (1.0 - hit));
    land *= 1.0 - 0.6 * exp(-max(0.0, -out_) * 7.0);
#endif
#endif
#ifdef SPLIT
    land = floors(dir, land, low, reach);
#endif
    land = mix(land, mist * 0.55, 1.0 - exp(-max(0.0, reach - 9.0) * HAZE));
    c = mix(c, land, smoothstep(-0.002, -0.010, dir.y));
  }
#ifdef RIVER
  if (wet > 0.5) {
    float reach = length(pool);
    // The far bank stands on its head in the water before the sky does.
    vec2 on = dir.xz / max(1e-3, length(dir.xz));
    float rise = dir.y / max(1e-3, length(dir.xz));
    float bank = 0.0;
    for (int i = 0; i < 5; i++) {
      float t = 1.4 + float(i) * float(i) * 1.7;
      vec2 there = pool + on * t;
      float land_ = (0.5 - road(there).y) * 16.0;
      bank = max(bank, smoothstep(0.0, 1.0, land_) * smoothstep(0.25, -0.25, t * rise - 0.25 - 1.05 * road(there).x));
    }
    vec3 green = vec3(0.006, 0.013, 0.010) + mix(vec3(0.02, 0.05, 0.03), low, 0.55) * vec3(0.10, 0.13, 0.08) + uSunLight * vec3(0.03, 0.04, 0.012);
    c = mix(c, green, bank * 0.9);
    // Steeply down one sees into it, and it is deep.
    float glance = pow(1.0 + look.y, 2.2);
    vec3 deep = vec3(0.004, 0.012, 0.016) + low * vec3(0.05, 0.09, 0.10) + uSunLight * vec3(0.004, 0.012, 0.010);
    c = mix(deep, c * vec3(0.86, 0.93, 0.95), mix(0.34, 0.96, glance));
    // The brush goes along the water, whatever is in it.
    vec2 q = pool - vec2(0.86, 0.5) * uDrift;
    float wash = ring(vec2(q.x * 0.5 + 200.0, q.y * 2.6 + 70.0), 512.0) * 0.6 + ring(vec2(q.x * 1.6 + 20.0, q.y * 7.0 + 90.0), 512.0) * 0.4;
    c *= mix(1.0, 0.72 + 0.56 * wash, smoothstep(46.0, 8.0, reach));
    // Who floats on it. Three looks, one under another, as a brush would drag it.
    vec2 at = vScreen * 0.5 + 0.5 + tilt * vec2(0.10, 0.16) / (1.0 + reach * 0.05);
    vec4 afloat = texture2D(tMirror, at) * 0.5
                + texture2D(tMirror, at + vec2(tilt.x * 0.02, -0.007)) * 0.3
                + texture2D(tMirror, at + vec2(-tilt.y * 0.02, -0.016)) * 0.2;
    float shows = mix(0.62, 0.92, glance);
    c = c * (1.0 - min(1.0, afloat.a) * shows) + afloat.rgb * shows * vec3(0.80, 0.88, 0.92);
    // Shade under the bank, and a thread of light where it is wet.
    c *= 1.0 - 0.55 * exp(-out_ * 1.6);
    c += low * 0.16 * exp(-pow((out_ - 0.22) / 0.10, 2.0)) * smoothstep(40.0, 10.0, reach);
  }
#endif
  // Morning lies in the hollow between the vines and the hills.
  c = mix(c, mist * 0.95, exp(-pow((el + 0.012) / 0.020, 2.0)) * 0.34 * (0.6 + 0.6 * ring(vec2(az * 7.0 + 30.0 + drift * 1.5, el * 40.0), 512.0)));

  c *= mix(underType(vScreen, uNarrow), 1.0, uPlain);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;
