/**
 * In a file of a clip the picture is above. Under it, half the size, is how near all of it
 * is, and beside that the animal alone, white on black.
 */
export const PACK = {
  /** Share of the height that is the picture. */
  picture: 690 / 1040,
  /** Where the other begins, and its width and height, shares of the whole. */
  depth: [696 / 1040, 0.5, 344 / 1040] as const,
  /** The animal: where it begins from the left, from above, and its width and height. */
  mask: [652 / 1280, 696 / 1040, 626 / 1280, 344 / 1040] as const,
};
