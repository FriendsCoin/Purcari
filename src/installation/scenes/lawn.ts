import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { clamp } from './ChapterBase';

/**
 * The grass the Red Book lies in: a round place in the vineyard with nothing grown
 * in it, and nothing before it that would hide the book from who has come to read.
 *
 * A map for `createLand`, by bearing and by the logarithm of the distance, as the
 * one of `Road` and of `Clearing`; only that here no road comes by.
 */
const NEAR = 1.1;
const FAR = 170;
const WIDE = 1.15;
const MAP = { across: 192, up: 192 };

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Lawn {
  /** Red: how much of a vine may stand here. Green: a road, which there is not. */
  readonly map = new DataTexture(
    new Uint8Array(MAP.across * MAP.up * 4),
    MAP.across,
    MAP.up,
    RGBAFormat,
    UnsignedByteType
  );
  readonly scale: [number, number, number] = [0.5 / WIDE, Math.log(NEAR), 1 / Math.log(FAR / NEAR)];

  constructor() {
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** Mows it: round `z`, as far as `r`, and all the way from there to who is reading. */
  lay(z: number, r: number): void {
    const pixels = this.map.image.data as Uint8Array;
    const { across, up } = MAP;
    for (let j = 0; j < up; j += 1) {
      const d = NEAR * Math.pow(FAR / NEAR, (j + 0.5) / up);
      for (let i = 0; i < across; i += 1) {
        const x = ((i + 0.5) / across - 0.5) * 2 * WIDE * d;
        let grown = ramp(r, r + 1.6, Math.hypot(x * 0.86, d + z));
        if (d < -z) grown = Math.min(grown, ramp(-0.2, 1.3, Math.abs(x) - (r * 0.86 * d) / -z));
        grown *= ramp(7, 9.4, d);
        const o = (j * across + i) * 4;
        pixels[o] = Math.round(clamp(grown, 0, 1) * 255);
        pixels[o + 1] = 0;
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
