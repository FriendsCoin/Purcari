/**
 * The estate as it was rendered offline: path-traced light on every wall, leaf
 * and blade, kept as two exposures — by skylight and by lamplight — that the
 * hour mixes back together. See scripts/bake.
 */

import {
  BufferAttribute,
  BufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
} from 'three';
import data from '../assets/estate/estate.json';
import plantsSky from '../assets/estate/plants-sky.webp';
import plantsLamps from '../assets/estate/plants-lamps.webp';
import facadeSky from '../assets/estate/facade-sky.webp';
import facadeLamps from '../assets/estate/facade-lamps.webp';
import signUrl from '../assets/estate/sign.webp';
import { AGAIN } from './picture';

function bytes(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out.buffer;
}

interface Part {
  position: string;
  uv: string;
  index: string;
}

/** Positions stay in the baker's units; scale the mesh by `UNIT` to reach metres. */
export const UNIT = data.unit;
export const GAIN = data.gain;
/** Bare bulbs and lanterns: x, y, z in metres and the size of their halo. */
export const BULBS = data.bulbs as number[][];

function geometry(part: Part): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Int16Array(bytes(part.position)), 3));
  g.setAttribute('uv', new BufferAttribute(new Uint16Array(bytes(part.uv)), 2, true));
  g.setIndex(new BufferAttribute(new Uint16Array(bytes(part.index)), 1));
  return g;
}

export function cardsGeometry() {
  const g = geometry(data.cards);
  const { across, sway, seed } = data.cards;
  g.setAttribute('aAcross', new BufferAttribute(new Int16Array(bytes(across)), 1));
  g.setAttribute('aSway', new BufferAttribute(new Uint8Array(bytes(sway)), 1, true));
  g.setAttribute('aSeed', new BufferAttribute(new Float32Array(bytes(seed)), 1));
  return g;
}

export const lawnGeometry = () => geometry(data.ground);

export function facadeGeometry() {
  const g = geometry(data.facade);
  // Which window a pane belongs to; zero is wall.
  g.setAttribute('aRoom', new BufferAttribute(new Uint8Array(bytes(data.facade.room)), 1, true));
  return g;
}

/** Decodes off the main thread, and asks again for what a dropped line did not bring. */
async function fetched(url: string, attempt = 0): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch (e) {
    if (attempt >= AGAIN.length) throw e;
    await new Promise(r => setTimeout(r, AGAIN[attempt]));
    return fetched(url, attempt + 1);
  }
}

/** At a fraction of full size where memory is short. */
async function picture(url: string, scale: number): Promise<Texture> {
  const image = await fetched(url);
  const texture: Texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  if (typeof createImageBitmap === 'function') {
    try {
      (texture as Texture<ImageBitmap>).image = await createImageBitmap(image, {
        resizeWidth: Math.round(image.naturalWidth * scale),
        resizeHeight: Math.round(image.naturalHeight * scale),
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
        imageOrientation: 'flipY',
      });
      texture.flipY = false;
    } catch {
      // Older Safari takes no options here; the plain image still works.
    }
  }
  texture.needsUpdate = true;
  return texture;
}

export interface Pictures {
  plantsSky: Texture;
  plantsLamps: Texture;
  facadeSky: Texture;
  facadeLamps: Texture;
  sign: Texture;
}

let loading: Promise<Pictures> | null = null;

/** One set for the whole piece; both the estate and the valley's landmark wear it. */
export function pictures(scale: number): Promise<Pictures> {
  loading ??= Promise.all([
    picture(plantsSky, scale),
    picture(plantsLamps, scale),
    picture(facadeSky, scale),
    picture(facadeLamps, scale),
    picture(signUrl, 1),
  ]).then(([a, b, c, d, e]) => ({
    plantsSky: a,
    plantsLamps: b,
    facadeSky: c,
    facadeLamps: d,
    sign: e,
  }));
  return loading;
}
