/** Where in a scene a camera's place is: in those that have the valley in them. */

import type { ActKey } from '../acts';
import type { Archive } from '../data';
import { MODEL } from '../layouts';
import { PLACES } from './places';

export interface Stand {
  /** On the ground, scene units. */
  at: [number, number, number];
  /** Height of the ground round it. */
  height: (x: number, z: number) => number;
  /** How high the animal stands there, a share of the window's height. */
  share: number;
  /** How wide the light lies round it, scene units. */
  pool: number;
  /** By day light alone is not seen: how much of what is behind it is covered. */
  solid: number;
}

/** How high it stands, how wide it is lit and how solid it is, scene by scene. */
const SIZES: Partial<Record<ActKey, [share: number, pool: number, solid: number]>> = {
  land: [0.15, 9, 1],
  stations: [0.14, 8, 0.8],
  map: [0.13, 16, 0.85],
  dial: [0.13, 4.5, 0.85],
};

const known = new Map<string, Stand | null>();

export function standsIn(a: Archive, act: ActKey, camera: string): Stand | null {
  const key = `${act} ${camera}`;
  const before = known.get(key);
  if (before !== undefined) return before;
  const size = SIZES[act];
  const place = PLACES[camera];
  let out: Stand | null = null;
  if (size && place && a.landscape) {
    const p = a.projection;
    const [x, z] = p.project(place.lat, place.lng);
    const model = act === 'dial';
    // The model on the dial is a round piece of the valley, and the last rows are not on it.
    if (!model || Math.hypot(x - MODEL.x, z - MODEL.z) < MODEL.radius - 1) {
      const k = MODEL.scale;
      const height = model
        ? (px: number, pz: number) =>
            (p.groundAt(px / k + MODEL.x, pz / k + MODEL.z) - MODEL.level) * k
        : p.groundAt;
      const [sx, sz] = model ? [(x - MODEL.x) * k, (z - MODEL.z) * k] : [x, z];
      out = { at: [sx, height(sx, sz), sz], height, share: size[0], pool: size[1], solid: size[2] };
    }
  }
  known.set(key, out);
  return out;
}
