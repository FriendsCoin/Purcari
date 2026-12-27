/**
 * Reads back what scripts/bake/squeeze.py wrote: each number as its step from the one
 * `stride` before it, seven bits to a byte, so that a shape is a quarter of its size.
 */

import { bytes } from './arrive';

export function unsqueeze(b64: string, stride = 1): Int32Array {
  const raw = bytes(b64);
  let count = 0;
  for (const b of raw) if (b < 128) count += 1;
  const out = new Int32Array(count);
  let i = 0;
  let step = 0;
  let shift = 0;
  for (const b of raw) {
    step |= (b & 127) << shift;
    shift += 7;
    if (b < 128) {
      out[i] = ((step >>> 1) ^ -(step & 1)) + (i >= stride ? out[i - stride] : 0);
      i += 1;
      step = 0;
      shift = 0;
    }
  }
  return out;
}

/** The triangles of a grid of `nx` by `nz` cells whose first corner is `from`. */
export function gridIndex(grids: Array<[from: number, nx: number, nz: number]>): Uint16Array {
  return Uint16Array.from(
    grids.flatMap(([from, nx, nz]) =>
      Array.from({ length: nx * nz }, (_, k) => {
        const a = from + Math.floor(k / nx) * (nx + 1) + (k % nx);
        return [a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2];
      }).flat()
    )
  );
}
