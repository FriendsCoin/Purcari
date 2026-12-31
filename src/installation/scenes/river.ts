import {
  DataTexture,
  FloatType,
  LinearFilter,
  RGBAFormat,
  UnsignedByteType,
  type Vector3,
} from 'three';
import { clamp } from './ChapterBase';

/**
 * The river, from under the hill of the house to the visitor.
 *
 * A handful of points on the map and a smooth line through them, measured by its
 * own length: the boats are put on it that way, and so are the lights, which
 * look the line up in a strip of texture. The painted land reads the same river
 * from above, in a map with the bearing across and the logarithm of the distance
 * up, that says how far it is to the bank and how high a vine may stand there.
 */

/** Where the course runs, from the hill down; on a wall and on a phone. */
const COURSE: { wall: [number, number][]; phone: [number, number][] } = {
  wall: [
    [20, -200],
    [11, -118],
    [6, -78],
    [1.5, -58],
    [-1.5, -45],
    [2.5, -33.5],
    [-4.5, -28],
    [-7.2, -21.8],
    [-6, -15.6],
    [-0.5, -12.3],
    [7, -10.2],
    [18, -9.4],
    [34, -12],
  ],
  phone: [
    [12, -204],
    [7, -122],
    [4, -84],
    [1, -66],
    [-1.5, -52],
    [1.8, -41],
    [0.6, -33],
    [-3.4, -27],
    [-3.2, -20.2],
    [0.2, -16],
    [4, -12.4],
    [10, -8.5],
    [20, -5],
  ],
};

/** Which of the points above is the one in front of the visitor. */
const HERE = 9;

/** The ground the map covers: nearest and farthest, and the widest bearing. */
const NEAR = 2;
const FAR = 190;
const WIDE = 1.5;
const MAP = { across: 192, up: 192 };

/** Metres of shore that fit in the map's green, either side of the waterline. */
export const SHORE = 8;

/** The strip the lights look the course up in: its two ends, and its steps. */
const STRIP = { from: -34, to: 126, steps: 512 };

const STEPS = 900;

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class River {
  /** Red: how much of a vine may stand here. Green: how far out from the bank. */
  readonly map = new DataTexture(
    new Uint8Array(MAP.across * MAP.up * 4),
    MAP.across,
    MAP.up,
    RGBAFormat,
    UnsignedByteType
  );
  /** For the painter: from a bearing and a log distance to a place on the map. */
  readonly scale: [number, number, number] = [0.5 / WIDE, Math.log(NEAR), 1 / Math.log(FAR / NEAR)];

  /** The course for a shader: x, z, and the way downstream. */
  readonly strip = new DataTexture(
    new Float32Array(STRIP.steps * 4),
    STRIP.steps,
    1,
    RGBAFormat,
    FloatType
  );
  /** For the same: where a length along the course is in the strip. */
  readonly reel: [number, number] = [STRIP.from, 1 / (STRIP.to - STRIP.from)];

  private narrow = -1;
  private readonly x = new Float32Array(STEPS + 1);
  private readonly z = new Float32Array(STEPS + 1);
  /** Length upstream of the place in front of the visitor. */
  private readonly along = new Float32Array(STEPS + 1);

  constructor() {
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** Lays it for a screen: 0 a wall, 1 a phone. */
  lay(narrow: number): void {
    if (Math.abs(narrow - this.narrow) < 0.004) return;
    this.narrow = narrow;
    const points = COURSE.wall.map(([x, z], i) => [
      x + (COURSE.phone[i][0] - x) * narrow,
      z + (COURSE.phone[i][1] - z) * narrow,
    ]);

    const last = points.length - 1;
    const at = (i: number): number[] => points[clamp(i, 0, last)];
    for (let i = 0; i <= STEPS; i += 1) {
      // Counted from the near end, so that length grows upstream.
      const s = (1 - i / STEPS) * last;
      const k = Math.min(last - 1, Math.floor(s));
      const t = s - k;
      const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      const through = (n: number): number =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      this.x[i] = through(0);
      this.z[i] = through(1);
      this.along[i] =
        i === 0
          ? 0
          : this.along[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    }
    const here = this.along[Math.round((1 - HERE / last) * STEPS)];
    for (let i = 0; i <= STEPS; i += 1) this.along[i] -= here;

    this.wind();
    this.draw();
  }

  /**
   * The place `u` units upstream of the boat in front, and the way the water
   * goes there, as an angle about the vertical for something that faces +x.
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
    const t = clamp((u - along[lo]) / Math.max(1e-6, along[hi] - along[lo]), 0, 1);
    const dx = x[lo] - x[hi];
    const dz = z[lo] - z[hi];
    const length = Math.hypot(dx, dz) || 1;
    out.set(x[lo] - dx * t - (dz / length) * aside, 0, z[lo] - dz * t + (dx / length) * aside);
    return Math.atan2(-dz, dx);
  }

  /** Half the water, by how far up it one is: open here, a thread by the hills. */
  private half(u: number): number {
    const open = 6.6 + 0.05 * clamp(u, 0, 40);
    return (
      open * (1 - 0.78 * ramp(42, 130, u)) + 0.8 * Math.sin(u * 0.21) + 0.5 * Math.sin(u * 0.53 + 2)
    );
  }

  private wind(): void {
    const strip = this.strip.image.data as unknown as Float32Array;
    const spot = {
      x: 0,
      z: 0,
      set: (x: number, _y: number, z: number) => Object.assign(spot, { x, z }),
    };
    for (let i = 0; i < STRIP.steps; i += 1) {
      const u = STRIP.from + ((i + 0.5) / STRIP.steps) * (STRIP.to - STRIP.from);
      const heading = this.at(u, spot as unknown as Vector3);
      strip.set([spot.x, spot.z, Math.cos(heading), -Math.sin(heading)], i * 4);
    }
    this.strip.needsUpdate = true;
  }

  private draw(): void {
    const pixels = this.map.image.data as unknown as Uint8Array;
    const { across, up } = MAP;
    const every = 6;
    for (let j = 0; j < up; j += 1) {
      const d = NEAR * Math.pow(FAR / NEAR, (j + 0.5) / up);
      for (let i = 0; i < across; i += 1) {
        const gx = ((i + 0.5) / across - 0.5) * 2 * WIDE * d;
        const gz = -d;
        let least = Infinity;
        let nearest = 0;
        for (let k = 0; k <= STEPS; k += every) {
          const off = (this.x[k] - gx) ** 2 + (this.z[k] - gz) ** 2;
          if (off >= least) continue;
          least = off;
          nearest = k;
        }
        const out = this.half(this.along[nearest]) - Math.sqrt(least);
        const o = (j * across + i) * 4;
        // Reeds and grass first, then the rows, so that no vine hides a boat.
        pixels[o] = Math.round(ramp(1, 4.2, -out) * 255);
        pixels[o + 1] = Math.round(clamp(0.5 + (out / SHORE) * 0.5, 0, 1) * 255);
        pixels[o + 2] = 0;
        pixels[o + 3] = 255;
      }
    }
    this.map.needsUpdate = true;
  }

  dispose(): void {
    this.map.dispose();
    this.strip.dispose();
  }
}
