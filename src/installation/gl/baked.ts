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
  Vector3,
} from 'three';
import data from '../assets/estate/estate.json';
import { arrived, country, door, insist } from '../arrive';
import { SHAPE, SIGN, sizesFor, type Surface } from '../estateFiles';
import { gridIndex, unsqueeze } from '../squeeze';

/** Positions stay in the baker's units; scale the mesh by `UNIT` to reach metres. */
export const UNIT = data.unit;
export const GAIN = data.gain;
/** Bare bulbs and lanterns: x, y, z in metres and the size of their halo. */
export const BULBS = data.bulbs as number[][];

interface Part {
  position: string;
  uv: string;
}
interface Shape {
  cards: Part & { index: string; across: string; sway: string; seed: string };
  ground: Part & { grids: Array<[from: number, nx: number, nz: number]> };
  facade: Part & { index: string; room: string };
}

function geometry(part: Part, index: Uint16Array): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Int16Array.from(unsqueeze(part.position, 3)), 3));
  g.setAttribute('uv', new BufferAttribute(Uint16Array.from(unsqueeze(part.uv, 2)), 2, true));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** Which way each wall looks; no two of them share a corner unless they lie in one plane. */
function faces(walls: BufferGeometry): Int8Array {
  const at = walls.attributes.position;
  const index = walls.index!.array;
  const out = new Int8Array(at.count * 3);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(at, index[i]);
    b.fromBufferAttribute(at, index[i + 1]).sub(a);
    c.fromBufferAttribute(at, index[i + 2]).sub(a);
    const look = b.cross(c).normalize().multiplyScalar(127).round();
    for (let k = 0; k < 3; k += 1) look.toArray(out, index[i + k] * 3);
  }
  return out;
}

/** The three shapes the estate is made of, from what scripts/bake wrote down. */
export function shapesOf({ cards, ground, facade }: Shape) {
  const plants = geometry(cards, Uint16Array.from(unsqueeze(cards.index)));
  plants.setAttribute('aAcross', new BufferAttribute(Int16Array.from(unsqueeze(cards.across)), 1));
  plants.setAttribute(
    'aSway',
    new BufferAttribute(Uint8Array.from(unsqueeze(cards.sway)), 1, true)
  );
  plants.setAttribute(
    'aSeed',
    new BufferAttribute(
      Float32Array.from(unsqueeze(cards.seed), v => v / 1000),
      1
    )
  );
  const walls = geometry(facade, Uint16Array.from(unsqueeze(facade.index)));
  // Which window a pane belongs to; zero is wall.
  walls.setAttribute(
    'aRoom',
    new BufferAttribute(Uint8Array.from(unsqueeze(facade.room)), 1, true)
  );
  walls.setAttribute('aFace', new BufferAttribute(faces(walls), 3, true));
  return { cards: plants, lawn: geometry(ground, gridIndex(ground.grids)), facade: walls };
}

let drawn: Promise<Shape> | null = null;
const drawing = () => {
  drawn ??= arrived(SHAPE).then(b => JSON.parse(new TextDecoder().decode(b)) as Shape);
  return drawn;
};
/** A set of its own for whoever asks. */
export const shapes = async () => shapesOf(await drawing());

/** Decodes off the main thread. */
const fetched = (url: string) =>
  insist(async () => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  });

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

export type Pictures = Record<Surface | 'sign', Texture>;
type Wearer = (p: Pictures) => void | Promise<void>;

const wearers = new Set<Wearer>();
let now: Pictures | null = null;
let coming: Promise<void> | null = null;

async function hang(next: Pictures) {
  const was = now;
  now = next;
  await Promise.all([...wearers].map(wear => wear(next)));
  for (const t of was ? Object.values(was) : []) if (!Object.values(next).includes(t)) t.dispose();
}

async function dress(detail: number) {
  const letters = picture(SIGN, 1);
  for (const [i, { files, keep }] of sizesFor(detail).entries()) {
    if (i > 0) await country.passed();
    const [plantsSky, plantsLamps, facadeSky, facadeLamps, sign] = await Promise.all([
      picture(files.plantsSky, keep),
      picture(files.plantsLamps, keep),
      picture(files.facadeSky, keep),
      picture(files.facadeLamps, keep),
      letters,
    ]);
    await hang({ plantsSky, plantsLamps, facadeSky, facadeLamps, sign });
    performance.mark?.(`house ${i + 1}`);
    door.open();
  }
}

/** Sends for the house while the scene it stands in is still being set up. */
export function sendForHouse(detail: number) {
  drawing().catch(() => undefined);
  coming ??= dress(detail).catch(() => undefined);
}

/**
 * One set for the whole piece; both the estate and the valley's landmark wear it. It is
 * handed over as soon as there is one and again when a sharper one has come. Returns the
 * way to take it off.
 */
export function wearPictures(detail: number, wearer: Wearer): () => void {
  wearers.add(wearer);
  if (now) void wearer(now);
  sendForHouse(detail);
  return () => {
    wearers.delete(wearer);
  };
}
