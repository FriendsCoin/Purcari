import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type IUniform,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { clamp } from './ChapterBase';

/**
 * The sky of the call: a day laid out all the way round the visitor.
 *
 * Bearing is the hour. It is not a clock face, though — two birds in three of an
 * estate sing mostly between sunrise and early afternoon, and a true clock would
 * pile them on one another and leave the rest of the horizon empty. So the day
 * is stretched where there is more to hear, and the colour of the sky, which is
 * laid through the same mapping, is what tells the hour.
 */
export interface Bearing {
  yaw: number;
  pitch: number;
}

const TAU = Math.PI * 2;
/** Steps the day is measured in. */
const STEPS = 240;

const LOWEST = -0.05;
const HIGHEST = 1.0;

/** Unit vector for a compass bearing and a height above the horizon. */
export function toward(yaw: number, pitch: number, out = new Vector3()): Vector3 {
  return out.set(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
}

export class Day {
  /** Bearing at the start of every step, from 0 to a full turn. */
  private readonly bearing = new Float32Array(STEPS + 1);

  constructor(hours: number[]) {
    const crowd = new Float32Array(STEPS);
    for (let i = 0; i < STEPS; i += 1) {
      const hour = (i / STEPS) * 24;
      for (const other of hours) {
        let off = Math.abs(hour - other) % 24;
        if (off > 12) off = 24 - off;
        crowd[i] += Math.exp(-((off / 0.9) ** 2));
      }
    }
    const total = crowd.reduce((sum, v) => sum + v, 0) || 1;
    for (let i = 0; i < STEPS; i += 1)
      this.bearing[i + 1] = this.bearing[i] + TAU * (0.4 / STEPS + (0.6 * crowd[i]) / total);
  }

  /** Which way to turn to face an hour. */
  yawOf(hour: number): number {
    const at = ((((hour % 24) + 24) % 24) / 24) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(at));
    return this.bearing[i] + (this.bearing[i + 1] - this.bearing[i]) * (at - i);
  }

  /** The hour on the horizon that way. */
  hourAt(yaw: number): number {
    const at = ((yaw % TAU) + TAU) % TAU;
    let i = 0;
    while (i < STEPS - 1 && this.bearing[i + 1] <= at) i += 1;
    const span = this.bearing[i + 1] - this.bearing[i] || 1;
    return ((i + clamp((at - this.bearing[i]) / span, 0, 1)) / STEPS) * 24;
  }

  /**
   * A place in the sky for each bird: at its hour, the night birds higher, and
   * then eased apart until any one of them can be aimed at without its
   * neighbour answering. A pinned bird keeps the height it is given.
   */
  settle(birds: { hour: number; night: number; pin?: number }[], apart = 0.36): Bearing[] {
    const order = birds.map((b, i) => ({ i, night: b.night })).sort((a, b) => a.night - b.night);
    const lift = new Float32Array(birds.length);
    order.forEach(({ i }, rank) => {
      // Every third bird starts higher, or the whole day would sing off the
      // ground and the easing would have to do all the work.
      const t = (((rank * 0.618) % 1) * 0.65 + (rank / birds.length) * 0.35) ** 1.15;
      lift[i] = LOWEST + t * (HIGHEST - LOWEST);
    });
    const home = birds.map((b, i) => ({ yaw: this.yawOf(b.hour), pitch: b.pin ?? lift[i] }));
    const spots = home.map(h => ({ ...h }));
    const a = new Vector3();
    const b = new Vector3();
    for (let pass = 0; pass < 420; pass += 1) {
      const pull = 0.05 * (1 - pass / 420);
      for (let i = 0; i < spots.length; i += 1) {
        for (let j = i + 1; j < spots.length; j += 1) {
          toward(spots[i].yaw, spots[i].pitch, a);
          toward(spots[j].yaw, spots[j].pitch, b);
          const gap = Math.acos(clamp(a.dot(b), -1, 1));
          if (gap >= apart) continue;
          let dx = spots[j].yaw - spots[i].yaw;
          if (dx > Math.PI) dx -= TAU;
          if (dx < -Math.PI) dx += TAU;
          const across = Math.cos((spots[i].pitch + spots[j].pitch) / 2);
          const x = dx * across || (hash(i * 7.1 + j) - 0.5) * 0.01;
          const y = spots[j].pitch - spots[i].pitch || (hash(i + j * 3.7) - 0.5) * 0.01;
          const push = ((apart - gap) * 0.32) / (Math.hypot(x, y) || 1);
          spots[i].yaw -= (x * push) / across;
          spots[j].yaw += (x * push) / across;
          spots[i].pitch = clamp(spots[i].pitch - y * push, LOWEST, HIGHEST);
          spots[j].pitch = clamp(spots[j].pitch + y * push, LOWEST, HIGHEST);
        }
      }
      spots.forEach((spot, i) => {
        spot.yaw += (home[i].yaw - spot.yaw) * pull * 0.9;
        spot.pitch += (home[i].pitch - spot.pitch) * (birds[i].pin === undefined ? pull * 0.06 : 1);
      });
    }
    return spots;
  }
}

export function hash(n: number): number {
  const s = Math.sin(n) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * How much of itself a light keeps where the type is: the two sides of a wall,
 * the lower half of a phone. Shared by the sky and everything hung in it.
 */
export const UNDER_TYPE = /* glsl */ `
float underType(vec2 screen, float narrow){
  float wall = max(smoothstep(0.42, 0.78, screen.x) * 0.8,
                   smoothstep(-0.22, -0.72, screen.x) * smoothstep(0.75, -0.1, screen.y));
  return 1.0 - 0.80 * mix(wall, smoothstep(-0.18, -0.56, screen.y), narrow);
}
`;

/**
 * Hour, overhead, at the horizon — linear light, and dark enough to set type
 * on. Sunrise at 05:49 and sunset at 20:24, as in the circadian chapter.
 */
const HOURS: [number, [number, number, number], [number, number, number]][] = [
  [0, [0.006, 0.01, 0.036], [0.022, 0.034, 0.085]],
  [3.4, [0.008, 0.012, 0.042], [0.035, 0.036, 0.095]],
  [4.7, [0.02, 0.02, 0.074], [0.24, 0.08, 0.125]],
  [5.82, [0.036, 0.042, 0.104], [0.55, 0.21, 0.1]],
  [7.2, [0.03, 0.076, 0.132], [0.42, 0.28, 0.14]],
  [9.5, [0.014, 0.088, 0.142], [0.16, 0.25, 0.225]],
  [14.5, [0.014, 0.082, 0.136], [0.17, 0.24, 0.2]],
  [18, [0.032, 0.06, 0.112], [0.38, 0.23, 0.105]],
  [20.4, [0.036, 0.024, 0.084], [0.5, 0.1, 0.07]],
  [21.6, [0.014, 0.014, 0.052], [0.13, 0.04, 0.08]],
  [24, [0.006, 0.01, 0.036], [0.022, 0.034, 0.085]],
];

export function skyAt(hour: number, high: Color, low: Color): void {
  let i = 0;
  while (i < HOURS.length - 2 && HOURS[i + 1][0] <= hour) i += 1;
  const [from, highA, lowA] = HOURS[i];
  const [to, highB, lowB] = HOURS[i + 1];
  const t = clamp((hour - from) / (to - from), 0, 1);
  const s = t * t * (3 - 2 * t);
  high.setRGB(...highA).lerp(new Color().setRGB(...highB), s);
  low.setRGB(...lowA).lerp(new Color().setRGB(...lowB), s);
}

const ACROSS = 288;
const RUNGS = [
  -90, -45, -22, -12, -6, -3, -1.5, 0, 1.5, 3, 5, 7.5, 10.5, 14, 18, 23, 29, 36, 45, 56, 70, 90,
];

/**
 * The dome: the colours of a day painted on the inside of a sphere, the hills
 * of the estate round its rim and its vines running up to the visitor's feet.
 *
 * The colours sit on the vertices, so the shader is left with only what has to
 * be sharp — the strokes, the ridges, the rows, the stars.
 */
export function createDome(day: Day, uniforms: Record<string, IUniform>): Mesh {
  const position: number[] = [];
  const sky: number[] = [];
  const glow: number[] = [];
  const night: number[] = [];
  const index: number[] = [];
  const high = new Color();
  const low = new Color();
  const dir = new Vector3();

  for (let x = 0; x <= ACROSS; x += 1) {
    const yaw = (x / ACROSS) * TAU;
    const hour = day.hourAt(yaw === TAU ? 0 : yaw);
    skyAt(hour, high, low);
    const dark = clamp(Math.min(Math.abs(hour), Math.abs(24 - hour)) / 5.4, 0, 1);
    RUNGS.forEach((degrees, y) => {
      const pitch = (degrees / 180) * Math.PI;
      toward(yaw, pitch, dir).multiplyScalar(200).toArray(position, position.length);
      const up = Math.sin(Math.max(0, pitch)) ** 0.62;
      const c = low.clone().lerp(high, clamp(up * 1.18, 0, 1));
      sky.push(c.r, c.g, c.b);
      glow.push(low.r, low.g, low.b);
      night.push(1 - dark * dark);
      if (x === ACROSS || y === RUNGS.length - 1) return;
      const a = x * RUNGS.length + y;
      const b = a + RUNGS.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    });
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setAttribute('aSky', new BufferAttribute(Float32Array.from(sky), 3));
  geometry.setAttribute('aGlow', new BufferAttribute(Float32Array.from(glow), 3));
  geometry.setAttribute('aNight', new BufferAttribute(Float32Array.from(night), 1));
  geometry.setIndex(index);

  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: {
        ...uniforms,
        uSunrise: { value: toward(day.yawOf(5 + 49 / 60), 0.05) },
        uSunset: { value: toward(day.yawOf(20 + 24 / 60), 0.045) },
        uMoon: { value: toward(day.yawOf(0.6), 0.62) },
      },
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      side: DoubleSide,
      depthWrite: false,
      depthTest: false,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

const DOME_VERTEX = /* glsl */ `
attribute vec3 aSky;
attribute vec3 aGlow;
attribute float aNight;
varying vec3 vDir;
varying vec3 vSky;
varying vec3 vGlow;
varying float vNight;
varying vec3 vScreen;

void main(){
  vDir = position;
  vSky = aSky;
  vGlow = aGlow;
  vNight = aNight;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vScreen = gl_Position.xyw;
}
`;

/** Shared with the opening chapter, which is painted with the same brush. */
export const SKY_NOISE = /* glsl */ `
float hash21(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
/** Noise that closes on itself after \`period\` cells: the horizon has no seam. */
float ring(vec2 p, float period){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, period), x1 = mod(i.x + 1.0, period);
  return mix(mix(hash21(vec2(x0, i.y)), hash21(vec2(x1, i.y)), f.x),
             mix(hash21(vec2(x0, i.y + 1.0)), hash21(vec2(x1, i.y + 1.0)), f.x), f.y);
}
`;

const DOME_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uHush;
uniform float uNarrow;
uniform vec3 uSunrise;
uniform vec3 uSunset;
uniform vec3 uMoon;
varying vec3 vDir;
varying vec3 vSky;
varying vec3 vGlow;
varying float vNight;
varying vec3 vScreen;

${UNDER_TYPE}
const float TAU = 6.2831853;

${SKY_NOISE}
void main(){
  vec3 dir = normalize(vDir);
  float turn = atan(dir.x, -dir.z) / TAU + 0.5;
  float el = asin(clamp(dir.y, -1.0, 1.0));

  // -- air ------------------------------------------------------------------
  // Long flat strokes, the way a sky is laid in with a wide brush.
  float stroke = ring(vec2(turn * 70.0, el * 34.0), 70.0) * 0.6
               + ring(vec2(turn * 190.0 + 7.0, el * 120.0), 190.0) * 0.4;
  vec3 c = vSky * (0.80 + 0.42 * stroke);
  float drift = uTime * 0.004;
  float cloud = ring(vec2(turn * 22.0 + drift * 22.0, el * 15.0), 22.0) * 0.55
              + ring(vec2(turn * 57.0 + drift * 57.0, el * 41.0 + 3.0), 57.0) * 0.3
              + ring(vec2(turn * 140.0, el * 110.0), 140.0) * 0.15;
  float band = smoothstep(0.03, 0.16, el) * smoothstep(0.85, 0.25, el);
  cloud = smoothstep(0.50, 0.74, cloud) * band;
  c = mix(c, mix(c * 0.72, vGlow * 0.85, smoothstep(0.6, 0.05, el)), cloud * 0.55);

  // -- lights ---------------------------------------------------------------
  float up = acos(clamp(dot(dir, uSunrise), -1.0, 1.0));
  float down = acos(clamp(dot(dir, uSunset), -1.0, 1.0));
  c += vec3(0.95, 0.50, 0.17) * (exp(-up * 7.0) * 0.55 + smoothstep(0.052, 0.046, up) * 0.75);
  c += vec3(0.90, 0.20, 0.10) * (exp(-down * 7.0) * 0.45 + smoothstep(0.056, 0.050, down) * 0.7);

  float far = acos(clamp(dot(dir, uMoon), -1.0, 1.0));
  float face = smoothstep(0.043, 0.040, far);
  float seas = ring(vec2(turn * 420.0, el * 66.0), 420.0) * 0.6 + ring(vec2(turn * 900.0, el * 140.0), 900.0) * 0.4;
  c += vec3(0.46, 0.55, 0.80) * exp(-far * 9.0) * 0.16;
  c = mix(c, vec3(0.88, 0.84, 0.70) * (0.52 + 0.42 * seas), face);

  vec3 q = dir * 74.0;
  vec3 cell = floor(q);
  float h = hash21(cell.xy + cell.z * 17.3);
  vec3 off = fract(q) - 0.5 - (vec3(hash21(cell.yz), hash21(cell.zx + 3.1), h) - 0.5) * 0.5;
  float star = step(0.93, h) * smoothstep(0.13, 0.02, length(off));
  star *= 0.55 + 0.45 * sin(uTime * (0.8 + h * 2.0) + h * 80.0);
  c += vec3(0.62, 0.70, 0.95) * star * vNight * (1.0 - cloud) * (1.0 - face) * 0.6 * (0.35 + h);

  // -- the estate -----------------------------------------------------------
  float a = turn * TAU;
  float soft = fwidth(el) * 0.8 + 0.0006;
  float woods = ring(vec2(turn * 260.0, 1.0), 260.0) * 0.010 + ring(vec2(turn * 900.0, 5.0), 900.0) * 0.005;
  float ridge = 0.020 + 0.016 * sin(a * 3.0 + 1.0) + 0.009 * sin(a * 7.0 + 0.4) + woods * 0.45;
  vec3 haze = mix(vec3(0.014, 0.018, 0.034), vGlow, 0.30);
  c = mix(c, haze * (0.80 + 0.3 * stroke), smoothstep(ridge + soft, ridge - soft, el));
  float hill = -0.014 + 0.013 * sin(a * 2.0 + 2.2) + 0.007 * sin(a * 5.0) + woods;
  float under = smoothstep(hill + soft, hill - soft, el);
  if (under > 0.0) {
    vec2 p = dir.xz / max(0.004, -dir.y + 0.012);
    float reach = length(p);
    // Six parcels, each with its rows running out to its own point on the
    // horizon, and a lane where two of them meet.
    float sector = floor(turn * 6.0);
    float heading = (sector + 0.5) / 6.0 * TAU - 3.14159265;
    vec2 along = vec2(sin(heading), -cos(heading));
    float across = dot(p, vec2(-along.y, along.x));
    float run = dot(p, along);
    float row = across * 0.95;
    float wide = fwidth(row);
    float leaf = hash21(floor(vec2(run * 5.0, row * 7.0) + sector * 31.0));
    float s = abs(fract(row) - 0.5) * 2.0;
    float vine = smoothstep(0.70, 0.34, s + (leaf - 0.5) * 0.34);
    vine = mix(vine, 0.42, smoothstep(0.25, 0.8, wide));
    float crown = smoothstep(0.55, 0.0, s) * (0.55 + 0.7 * leaf);
    float lane = smoothstep(0.02, 0.06, abs(fract(turn * 6.0 + 0.5) - 0.5));
    vec3 soil = vec3(0.034, 0.021, 0.022) + vGlow * 0.045;
    vec3 green = vec3(0.012, 0.030, 0.020) + mix(vec3(0.02, 0.05, 0.03), vGlow, 0.55) * crown * 0.22;
    vec3 land = mix(soil, green, vine * lane);
    land = mix(land, haze * 0.62, smoothstep(3.0, 46.0, reach));
    c = mix(c, land, under);
  }

  // One voice at a time: the rest of the day lowers its light for it. And the
  // type is set on this picture, so the picture steps back under the type.
  c *= 1.0 - 0.42 * uHush;
  c *= underType(vScreen.xy / vScreen.z, uNarrow);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;
