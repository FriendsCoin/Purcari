import { Color } from 'three';

export interface Ink {
  r: number;
  g: number;
  b: number;
}
export const ink = (hex: string): Ink => {
  const c = new Color(hex);
  return { r: c.r, g: c.g, b: c.b };
};
/** Goes over `out` with `with_`, so strongly. */
export function over(out: Ink, coat: Ink, share: number) {
  const k = Math.min(1, Math.max(0, share));
  out.r += (coat.r - out.r) * k;
  out.g += (coat.g - out.g) * k;
  out.b += (coat.b - out.b) * k;
}
/** 0 before `a`, 1 after `b`, whichever of them is the greater. */
export function step(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const dice = (x: number, y: number, z: number) => {
  const h = Math.imul(x * 374761393 + y * 668265263 + z * 2147483647, 1274126177);
  return (((h ^ (h >>> 13)) * 1103515245) >>> 8) / 16777216;
};
/** Even noise, −1 to 1. */
export function mottle(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map(t => t * t * (3 - 2 * t));
  let sum = 0;
  for (let c = 0; c < 8; c += 1) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * dice(i + a, j + b, k + d);
  }
  return sum * 2 - 1;
}
