/**
 * The lie of the land at Château Purcari. Built in metres — x along the façade,
 * z toward the pond, water at zero — and scaled into the scene once.
 *
 * What stands on it is modelled and lit offline by scripts/bake, whose house.py
 * carries the same two functions: change them together, then bake again.
 */

/** Scene units per metre on the estate stage. */
export const ESTATE_SCALE = 0.62;
const FLOOR = 6;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const shoreline = (x: number) => 47 + 4 * Math.sin(x * 0.045) + 2.4 * Math.sin(x * 0.13 + 1);

/** Ground height in metres. Water level is zero. */
export function estateGround(x: number, z: number): number {
  const shore = shoreline(x);
  const lawn = FLOOR * (1 - smooth(7, shore, z));
  const bank = z > shore - 3 ? -1.4 * smooth(shore - 3, shore + 5, z) : 0;
  const swell = 0.35 * Math.sin(x * 0.11 + z * 0.07) * smooth(8, 22, z) * (1 - smooth(34, 44, z));
  const hill = smooth(-24, -190, z) * (30 + 9 * Math.sin(x * 0.017 + 0.8) + 4 * Math.sin(x * 0.05));
  const shoulder = smooth(62, 170, Math.abs(x)) * 5 * (1 - smooth(20, 60, z));
  return lawn + bank + swell + hill + shoulder;
}
