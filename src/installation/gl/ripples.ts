import { Vector4 } from 'three';

/** Rings alive on the water at once: (x, z, birth time, strength). */
export const RIPPLES = 10;
export const makeRipples = () => Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0));

/** Drops a stone; the oldest ring makes room for it. */
export function drop(rings: Vector4[], x: number, z: number, time: number, strength: number) {
  let oldest = rings[0];
  for (const r of rings) if (r.z < oldest.z) oldest = r;
  oldest.set(x, z, time, strength);
}
