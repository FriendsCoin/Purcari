import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, type Vector3 } from 'three';
import { clamp } from './ChapterBase';
import { LAND } from './chorusLand';

/**
 * The road from the house to the visitor.
 *
 * It is drawn first as it is seen, a bend to the left and a bend to the right
 * across the frame, and only then laid on the ground: for every distance there
 * is a bearing, and that is the whole road. Both sides read it. The animals are
 * put on it by arc length; the painted land looks it up in a small map of the
 * ground, bearing across and the logarithm of the distance up, which says where
 * the road is and how high the vines may stand without hiding it.
 */

/** Eye above the soil, in the scene's units. */
export const EYE = 2.45;

/** Half the width of the road where it passes the visitor. */
const HALF = 0.82;

/** The ground the map covers: nearest and farthest, and the widest bearing. */
const NEAR = 1.1;
const FAR = 170;
const WIDE = 1.15;
const MAP = { across: 256, up: 256 };

/** Where on the road the arc-length table begins and ends. */
const FIRST = 1.7;
const LAST = 150;
const STEPS = 720;

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Road {
  /** Red: how much of a vine may stand here. Green: how near the road is. */
  readonly map = new DataTexture(
    new Uint8Array(MAP.across * MAP.up * 4),
    MAP.across,
    MAP.up,
    RGBAFormat,
    UnsignedByteType
  );
  /** For the painter: from a bearing and a log distance to a place on the map. */
  readonly scale: [number, number, number] = [0.5 / WIDE, Math.log(NEAR), 1 / Math.log(FAR / NEAR)];

  /** How far off the animal in front stands. */
  distance = 5;

  private narrow = -1;
  private readonly x = new Float32Array(STEPS + 1);
  private readonly z = new Float32Array(STEPS + 1);
  private readonly along = new Float32Array(STEPS + 1);

  constructor() {
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** Lays it for a screen: 0 a wall, 1 a phone. */
  lay(narrow: number, house: number): void {
    if (Math.abs(narrow - this.narrow) < 0.004) return;
    this.narrow = narrow;
    this.distance = 5 + 1.7 * narrow;
    this.house = Math.tan(house);

    let length = 0;
    let zero = 0;
    for (let i = 0; i <= STEPS; i += 1) {
      const d = FIRST * Math.pow(LAST / FIRST, i / STEPS);
      const b = this.bearing(d);
      this.x[i] = b * d;
      this.z[i] = -d;
      if (i > 0) length += Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
      this.along[i] = length;
      if (d <= this.distance) zero = length;
    }
    for (let i = 0; i <= STEPS; i += 1) this.along[i] -= zero;
    this.draw();
  }

  private house = 0;

  /** Sideways over forward, for a point of the road `d` units ahead. */
  private bearing(d: number): number {
    const s = Math.log(d / this.distance);
    const n = this.narrow;
    const swing = 0.3 - 0.165 * n;
    // Wide where it matters and drawn in toward the house. In front of the
    // visitor it crosses the frame, which shows an animal from the side.
    const bend = swing * (1 - 0.85 * ramp(1.5, 3.2, s)) * (1 + 1.1 * ramp(0.35, -0.5, s));
    const wave = Math.sin(2.75 * s - 3.42) * bend;
    return this.house * ramp(1.3, 3.1, s) + wave;
  }

  /** Half the road, a little generous far off, where it would be a hair. */
  private half(d: number): number {
    return HALF + d * 0.011;
  }

  /**
   * The place `u` units back along the road from the animal in front, and the
   * way the road goes there toward the visitor, as an angle about the vertical.
   */
  at(u: number, out: Vector3, aside = 0): number {
    const { along, x, z } = this;
    let lo = 0;
    let hi = STEPS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (along[mid] <= u) lo = mid;
      else hi = mid;
    }
    const t = (u - along[lo]) / (along[hi] - along[lo]);
    const dx = x[lo] - x[hi];
    const dz = z[lo] - z[hi];
    const length = Math.hypot(dx, dz);
    out.set(x[lo] - dx * t - (dz / length) * aside, 0, z[lo] - dz * t + (dx / length) * aside);
    return Math.atan2(-dz, dx);
  }

  get nearest(): number {
    return this.along[0];
  }

  private draw(): void {
    const { data } = this.map.image;
    const { across, up } = MAP;
    const pixels = data as Uint8Array;
    for (let j = 0; j < up; j += 1) {
      const d = NEAR * Math.pow(FAR / NEAR, (j + 0.5) / up);
      // The road is looked for from here back to where a vine's shadow on the
      // eye would end.
      const views: [number, number, number][] = [];
      const reach = 1 / (1 - LAND.vine / EYE);
      for (let k = 0; k <= 22; k += 1) {
        const far = d * Math.pow(reach * 1.06, k / 22);
        views.push([this.bearing(far), (this.half(far) + 0.35) / far, 1 - d / far]);
      }
      const here = this.bearing(d);
      const slope = (this.bearing(d * 1.01) - here) / Math.log(1.01) + here;
      const lean = 1 / Math.hypot(1, slope);
      for (let i = 0; i < across; i += 1) {
        const b = ((i + 0.5) / across - 0.5) * 2 * WIDE;
        const off = (Math.abs(b - here) * d * lean) / this.half(d);
        // None at the visitor's own feet, where a vine is only a smear.
        let grown = ramp(1.2, 2.2, off) * ramp(3.6 + 1.4 * this.narrow, 5.6 + 2.6 * this.narrow, d);
        for (const [centre, wide, drop] of views) {
          const clear = ramp(1, 1.7, Math.abs(b - centre) / wide);
          grown = Math.min(grown, Math.max(clear, (drop * EYE) / LAND.vine));
        }
        const o = (j * across + i) * 4;
        pixels[o] = Math.round(clamp(grown, 0, 1) * 255);
        pixels[o + 1] = Math.round(clamp(1 - off / 3, 0, 1) * 255);
        pixels[o + 2] = 0;
        pixels[o + 3] = 255;
      }
    }
    this.map.needsUpdate = true;
  }
}
