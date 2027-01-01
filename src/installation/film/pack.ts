/** In a file of a clip the picture is above, and under it, half the size, how near all of it is. */
export const PACK = {
  /** Share of the height that is the picture. */
  picture: 604 / 912,
  /** Where the other begins, and its width and height, shares of the whole. */
  depth: [610 / 912, 0.5, 302 / 912] as const,
};
