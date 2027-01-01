/**
 * The voices written down: pitch upwards, time to the right, a page to a species. Worked
 * out of the same phrases that are heard, by scripts/voices/write.py.
 */

import {
  DataArrayTexture,
  ImageLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
} from 'three';
import { insist } from './arrive';
import { RECORDINGS } from './voices';
import sheet from './assets/voices-writing.webp';

/** A page of the sheet, and how many stand side by side on it. */
export const PAGE = { wide: 256, tall: 96, across: 8 };

const pages = new Map(RECORDINGS.map(([sci], i) => [sci, i]));
/** Which page is a species', or −1 where its voice could not be had. */
export const pageOf = (sci: string) => pages.get(sci) ?? -1;

const asPages = (data: Uint8Array<ArrayBuffer>, many: number) => {
  const t = new DataArrayTexture(data, PAGE.wide, PAGE.tall, many);
  t.format = RedFormat;
  // A phrase goes round its glass and meets itself.
  t.wrapS = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

/** An empty page, for as long as the sheet is on its way. */
export function blankPages(): DataArrayTexture {
  const t = new DataArrayTexture(new Uint8Array(4), 1, 1, 4);
  t.format = RedFormat;
  t.needsUpdate = true;
  return t;
}

/** The sheet cut into its pages. */
export function cutPages(rgba: Uint8ClampedArray, width: number, many: number) {
  const { wide, tall, across } = PAGE;
  const out = new Uint8Array(wide * tall * many);
  for (let page = 0; page < many; page += 1) {
    const left = (page % across) * wide;
    const top = Math.floor(page / across) * tall;
    for (let y = 0; y < tall; y += 1)
      for (let x = 0; x < wide; x += 1)
        out[(page * tall + y) * wide + x] = rgba[((top + y) * width + left + x) * 4];
  }
  return out;
}

export async function writtenPages(): Promise<DataArrayTexture> {
  const loader = new ImageLoader();
  const image = await insist(() => loader.loadAsync(sheet));
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const x = canvas.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('no canvas to read the writing from');
  x.drawImage(image, 0, 0);
  const { data } = x.getImageData(0, 0, image.width, image.height);
  return asPages(cutPages(data, image.width, RECORDINGS.length), RECORDINGS.length);
}
