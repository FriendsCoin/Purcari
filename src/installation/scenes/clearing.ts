import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector4 } from 'three';
import { clamp } from './ChapterBase';
import { LAND } from './chorusLand';

/**
 * Where Chapter V is danced: two floors in a clearing among the vines, and
 * between them the road that comes down from the house.
 *
 * The road is the edge of the night. On its left hand it is dark and on its
 * right it is day, from the grass up to the sky; and the edge can be pushed over
 * to either side until all of the land lies under one of them. The painted land
 * and the animals both ask here which it is (`day` below, and its twin in the
 * shader of `chorusLand`), so that nobody stands in a light the ground is not in.
 */

export interface Floor {
  x: number;
  z: number;
  r: number;
}

/** The floors' own height over the grass. Their top is the scene's zero. */
export const RISE = 0.13;

/** The ground the map covers: nearest and farthest, and the widest bearing. */
const NEAR = 1.1;
const FAR = 170;
const WIDE = 1.15;
const MAP = { across: 256, up: 256 };

/** Half of the road, and what is kept clear beside a floor for those who stand there. */
const HALF = 0.42;
const ROOM = 1.75;

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The night's floor lies behind the day's; on a phone, more so than on a wall. */
const LAID = {
  wall: { night: [-1.5, -17, 2.3], day: [1.5, -11.2, 2.42], eye: 4.6 },
  phone: { night: [-0.95, -16.6, 2.3], day: [0.95, -11.2, 2.42], eye: 5 },
} as const;

export class Clearing {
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

  readonly night: Floor = { x: 0, z: 0, r: 1 };
  readonly day: Floor = { x: 0, z: 0, r: 1 };
  /** Eye above the grass. */
  eye = 4;

  readonly uniforms = {
    /** x, z, radius and height of either floor. */
    uFloors: { value: [new Vector4(), new Vector4()] },
    /** The road's x beside the near floor and beside the far one, and how far off each is. */
    uEdge: { value: new Vector4() },
    /** -1 all day, 0 as the road divides it, 1 all night. */
    uShare: { value: 0 },
    /** What the lamps over either floor give, 0..1. */
    uLamps: { value: [0, 0] },
  };

  private narrow = -1;

  constructor() {
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** Lays it for a screen: 0 a wall, 1 a phone. */
  lay(narrow: number): void {
    if (Math.abs(narrow - this.narrow) < 0.004) return;
    this.narrow = narrow;
    const { wall, phone } = LAID;
    for (const side of ['night', 'day'] as const) {
      const at = wall[side].map((v, i) => mix(v, phone[side][i], narrow));
      Object.assign(this[side], { x: at[0], z: at[1], r: at[2] });
    }
    this.eye = mix(wall.eye, phone.eye, narrow);
    const { night, day } = this;
    this.uniforms.uFloors.value[0].set(night.x, night.z, night.r, RISE);
    this.uniforms.uFloors.value[1].set(day.x, day.z, day.r, RISE);
    this.uniforms.uEdge.value.set(
      day.x - day.r - HALF - 0.16,
      night.x + night.r + HALF + 0.16,
      -day.z,
      -night.z
    );
    this.draw();
  }

  /** The x of the road, `d` units out. */
  road(d: number): number {
    const [near, far, from, to] = this.uniforms.uEdge.value.toArray();
    return mix(near, far, ramp(from, to, d));
  }

  /** 0 where it is night, 1 where it is day. The shader's `daylight` is the same. */
  daylight(x: number, z: number): number {
    const d = Math.max(0, -z);
    const edge = this.road(d) + this.uniforms.uShare.value * (0.95 * d + 2);
    return ramp(-1, 1, (x - edge) / (0.42 + 0.07 * Math.max(0, d - 18)));
  }

  private draw(): void {
    const pixels = this.map.image.data as Uint8Array;
    const { across, up } = MAP;
    const floors = [this.night, this.day];
    for (let j = 0; j < up; j += 1) {
      const d = NEAR * Math.pow(FAR / NEAR, (j + 0.5) / up);
      const way = this.road(d);
      const slope = (this.road(d * 1.02) - this.road(d * 0.98)) / (d * 0.04);
      const lean = 1 / Math.hypot(1, slope);
      const half = HALF + d * 0.008;
      for (let i = 0; i < across; i += 1) {
        const x = ((i + 0.5) / across - 0.5) * 2 * WIDE * d;
        const off = (Math.abs(x - way) * lean) / half;
        let grown = ramp(1.3, 2.6, off);
        for (const floor of floors) {
          const far = -floor.z;
          // Clear all round it, and nothing in front of it that would hide a foot.
          const beside = Math.hypot(x - floor.x, d - far) - floor.r;
          grown = Math.min(grown, ramp(ROOM * 0.8, ROOM * 1.25, beside));
          if (d < far) {
            const wide = ((floor.r + ROOM) * d) / far;
            const before = Math.abs(x - (floor.x * d) / far) - wide;
            const drop = (1 - d / far) * this.eye;
            grown = Math.min(
              grown,
              Math.max(ramp(-0.2, 1.1, before), Math.min(1, (0.55 * drop) / LAND.vine))
            );
          }
        }
        // None at the visitor's own feet, where a vine is only a smear.
        grown *= ramp(7, 9.4, d);
        const o = (j * across + i) * 4;
        pixels[o] = Math.round(clamp(grown, 0, 1) * 255);
        pixels[o + 1] = Math.round(clamp(1 - off / 3, 0, 1) * 255);
        pixels[o + 2] = 0;
        pixels[o + 3] = 255;
      }
    }
    this.map.needsUpdate = true;
  }

  dispose(): void {
    this.map.dispose();
  }
}
