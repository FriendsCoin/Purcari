/**
 * A picture for the scene. A line that drops for a moment must not cost the piece its
 * woods or its moon for the rest of the show, so a picture that did not arrive is asked
 * for again, each time after a longer wait.
 */

import { ImageLoader, Texture } from 'three';

/** Waits before each new attempt, in milliseconds. */
export const AGAIN = [400, 1500, 4000, 10000, 30000];

export function loadPicture(url: string): Texture {
  const texture = new Texture();
  const loader = new ImageLoader();
  const ask = (attempt: number) =>
    loader.load(
      url,
      image => {
        texture.image = image;
        texture.needsUpdate = true;
      },
      undefined,
      () => {
        if (attempt < AGAIN.length) globalThis.setTimeout(() => ask(attempt + 1), AGAIN[attempt]);
      }
    );
  ask(0);
  return texture;
}
