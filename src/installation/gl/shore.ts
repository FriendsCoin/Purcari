/** The far shore of the lake: where its waterline runs, and how the land climbs behind it. */

/** Waterline of the far shore, in every direction from the middle of the lake. */
export const shoreAt = (a: number) =>
  150 + 9 * Math.sin(a * 3 + 0.7) + 5 * Math.sin(a * 7 + 2) + 2 * Math.sin(a * 17);
/** Woods along the top of those hills, too far off to be trees. */
export const crest = (a: number) =>
  1.5 * Math.abs(Math.sin(a * 83 + 2 * Math.sin(a * 13))) +
  1 * Math.abs(Math.sin(a * 197 + 3 * Math.sin(a * 29))) +
  0.6 * Math.abs(Math.sin(a * 431 + 1));
/** The land behind it climbs into low hills. */
export const rise = (a: number, out: number) => {
  const t = Math.min(1, out / 120);
  const hill = 13 + 7 * Math.sin(a * 2 + 1.2) + 4 * Math.sin(a * 5 + 0.4);
  return -0.6 + Math.min(1, out / 5) * 1.4 + t * t * (3 - 2 * t) * hill;
};
