import { Color, Vector3 } from 'three';
import { clamp } from './ChapterBase';

/**
 * The sky of the call: a day laid out as bearings, and with it the small change
 * that every painted sky here shares.
 *
 * Bearing is the hour. It is not a clock face, though — two birds in three of an
 * estate sing mostly between sunrise and early afternoon, and a true clock would
 * pile them on one another and leave the rest of the horizon empty. So the day
 * is stretched where there is more to hear.
 */
export interface Bearing {
  yaw: number;
  pitch: number;
}

const TAU = Math.PI * 2;
/** Steps the day is measured in. */
const STEPS = 240;

/** How low and how high a bird may be put, for a sky one can turn about in. */
const HEIGHTS: [number, number] = [-0.05, 1.0];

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
  settle(
    birds: { hour: number; night: number; pin?: number }[],
    apart = 0.36,
    [lowest, highest] = HEIGHTS
  ): Bearing[] {
    const order = birds.map((b, i) => ({ i, night: b.night })).sort((a, b) => a.night - b.night);
    const lift = new Float32Array(birds.length);
    order.forEach(({ i }, rank) => {
      // Every third bird starts higher, or the whole day would sing off the
      // ground and the easing would have to do all the work.
      const t = (((rank * 0.618) % 1) * 0.65 + (rank / birds.length) * 0.35) ** 1.15;
      lift[i] = lowest + t * (highest - lowest);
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
          spots[i].pitch = clamp(spots[i].pitch - y * push, lowest, highest);
          spots[j].pitch = clamp(spots[j].pitch + y * push, lowest, highest);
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

/** The grain of the brush every sky and every field here is laid in with. */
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
