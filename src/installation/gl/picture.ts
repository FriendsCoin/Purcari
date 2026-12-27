/** A picture for the scene, on its material before it has arrived. */

import { ImageLoader, Texture } from 'three';
import { insist } from '../arrive';

export function loadPicture(url: string, after?: Promise<void>): Texture {
  const texture = new Texture();
  const loader = new ImageLoader();
  Promise.resolve(after)
    .then(() => insist(() => loader.loadAsync(url)))
    .then(
      image => {
        texture.image = image;
        texture.needsUpdate = true;
      },
      () => undefined
    );
  return texture;
}
