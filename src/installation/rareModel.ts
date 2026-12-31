/**
 * «Красная книга» as a place: the animal over the night water, and round it a light for
 * every pair the book has counted. The scene draws it, the labels and the hand ask it.
 */

import type { RedEntry } from './red';

type P3 = [number, number, number];

/** What is known of a cloud besides its strokes. */
interface Life {
  /** From its lowest stroke to its highest, scene units, whatever it stands on included. */
  tall: number;
  /** How wide it is at that height, from the side the camera sees. */
  wide: number;
  /** How much of its foot is under water; less than nothing hangs over it. */
  sinks: number;
  /** Middle of the head, as shares of the width from the middle, and of the height. */
  head: [number, number];
  /**
   * Where the neck begins, as the head is said, and how far before the middle, by the
   * height; the way it points; how soft it is and how far the head goes, by the height.
   */
  neck: { at: P3; to: P3; soft: number; reach: number };
  /** Where «Кто это» stands, if not beside the head as it does for most. */
  ask?: [number, number];
}

/** Clouds are named by the word of the Latin name that tells them apart. */
const NAMED: Record<string, string> = {
  'Bubo bubo': 'bubo',
  'Tyto alba': 'tyto',
  'Botaurus stellaris': 'botaurus',
  'Fulica atra': 'fulica',
};
export const nameOf = (sci: string) => NAMED[sci] ?? sci.split(' ')[1];

const PLAIN: Life = {
  tall: 16,
  wide: 14,
  sinks: 0.6,
  head: [0, 0.85],
  neck: { at: [0, 0.7, 0], to: [0, 1, 0], soft: 0.08, reach: 0.5 },
};
type Flat = [number, number] | P3;
const neck = (at: Flat, to: Flat, reach: number, soft = 0.08): Life['neck'] => ({
  at: [at[0], at[1], at[2] ?? 0],
  to: [to[0], to[1], to[2] ?? 0],
  soft,
  reach,
});
const LIVES: Record<string, Partial<Life>> = {
  oenas: {
    tall: 17,
    wide: 13.7,
    sinks: 1.4,
    head: [-0.2, 0.93],
    neck: neck([-0.16, 0.83, 0.2], [-0.1, 1, 0.2], 0.33),
    ask: [0.02, 1.02],
  },
  pennatus: {
    tall: 17,
    wide: 11.5,
    head: [-0.27, 0.93],
    neck: neck([-0.2, 0.85, -0.14], [-0.3, 1], 0.3),
  },
  ferruginea: {
    tall: 11.4,
    wide: 18,
    head: [-0.36, 0.92],
    neck: neck([-0.27, 0.8], [-0.6, 1], 0.45),
  },
  avosetta: { tall: 15.4, wide: 17.7, head: [0.2, 0.94], neck: neck([0.15, 0.85], [0.4, 1], 0.5) },
  purpurea: { tall: 17, wide: 16.4, head: [0.17, 0.94], neck: neck([0.14, 0.8], [0.6, 0.8], 0.45) },
  botaurus: {
    tall: 16.5,
    wide: 13.7,
    head: [-0.3, 0.96],
    neck: neck([-0.22, 0.88, 0.05], [-1, 0.9], 0.4),
  },
  parva: { tall: 14, wide: 15.7, head: [-0.33, 0.78], neck: neck([-0.27, 0.7], [-0.8, 0.6], 0.3) },
  porzana: {
    tall: 16.4,
    wide: 9.5,
    head: [-0.28, 0.9],
    neck: neck([-0.24, 0.76, 0.28], [-0.1, 0.9, 0.45], 0.36, 0.06),
    ask: [-0.98, 0.96],
  },
  silvestris: {
    tall: 14,
    wide: 15.7,
    sinks: 0.2,
    head: [-0.22, 0.84],
    neck: neck([-0.24, 0.66, 0.34], [-0.1, 0.85, 0.5], 0.5, 0.07),
    ask: [-0.28, 1.14],
  },
  hypoleuca: {
    tall: 17,
    wide: 14.7,
    sinks: 1.3,
    head: [0.3, 0.93],
    neck: neck([0.2, 0.83], [0.9, 0.6], 0.35),
  },
  turtur: {
    tall: 15.4,
    wide: 17.1,
    head: [0.34, 0.86],
    neck: neck([0.26, 0.85, -0.32], [0.9, -0.1, -0.3], 0.28),
  },
  arquata: {
    tall: 15.4,
    wide: 17.8,
    head: [-0.2, 0.95],
    neck: neck([-0.17, 0.84], [-0.5, 1], 0.5),
  },
  alpina: { tall: 11, wide: 18.2, head: [-0.28, 0.92], neck: neck([-0.22, 0.8], [-1, 0.5], 0.5) },
  fulica: { tall: 12.8, wide: 17.2, head: [0.36, 0.94], neck: neck([0.3, 0.78], [0.45, 1], 0.4) },
  frugilegus: {
    tall: 16,
    wide: 14.9,
    sinks: 0.3,
    head: [-0.25, 0.96],
    neck: neck([-0.22, 0.84, 0.22], [-0.5, 1], 0.45),
  },
  martius: { tall: 17, wide: 9.2, head: [-0.22, 0.94], neck: neck([-0.3, 0.8], [0, 1], 0.4, 0.03) },
  tyto: {
    tall: 17,
    wide: 7.1,
    head: [0, 0.9],
    neck: neck([0, 0.73, 0.12], [0, 1], 0.35, 0.06),
    ask: [0.74, 0.97],
  },
  bubo: {
    tall: 16.5,
    wide: 10.2,
    sinks: 1.1,
    head: [0.17, 0.9],
    neck: neck([0.17, 0.8], [0.1, 1], 0.3, 0.06),
    ask: [0.62, 1],
  },
  ciconia: {
    tall: 17,
    wide: 16.4,
    sinks: 0.3,
    head: [-0.24, 0.93],
    neck: neck([-0.21, 0.8], [-0.8, 0.6], 0.45),
  },
  medius: {
    tall: 17,
    wide: 8.9,
    head: [0.3, 0.87],
    neck: neck([0.25, 0.77, -0.04], [-0.3, 1], 0.3, 0.05),
    ask: [0.56, 0.98],
  },
  coturnix: { tall: 13.8, wide: 15, head: [0.34, 0.93], neck: neck([0.3, 0.8], [0.5, 1], 0.4) },
};
const lives = new Map<string, Life>();
export function lifeOf(sci: string): Life {
  const name = nameOf(sci);
  const had = lives.get(name) ?? { ...PLAIN, ...LIVES[name] };
  lives.set(name, had);
  return had;
}

/** A point of the animal by its shares of the width, from the middle, and of the height. */
export function onAnimal(sci: string, u: number, v: number): P3 {
  const { tall, wide, sinks } = lifeOf(sci);
  return [u * wide, v * tall - sinks, 0];
}

/** Whether a ray meets it: it stands on the plane that looks at the eye. */
export function animalUnder(
  {
    from,
    along,
  }: { from: Record<'x' | 'y' | 'z', number>; along: Record<'x' | 'y' | 'z', number> },
  sci: string
): boolean {
  const { tall, wide, sinks } = lifeOf(sci);
  const flat = Math.hypot(from.x, from.z) || 1;
  const n = [from.x / flat, from.z / flat];
  const facing = along.x * n[0] + along.z * n[1];
  if (facing > -1e-4) return false;
  const t = -flat / facing;
  const across = (from.x + along.x * t) * n[1] - (from.z + along.z * t) * n[0];
  const up = from.y + along.y * t;
  return Math.abs(across) < wide * 0.46 && up > 0.3 && up < tall - sinks;
}

// -------------------------------------------------------------------------------- lights

/** The lights on the water: how many burn, how many have gone out, what one stands for. */
export interface Fires {
  lit: number;
  /** Those that burned once and do not any more. */
  out: number;
  of: 'pairs' | 'animals' | 'share';
}

/**
 * A light for each pair, or animal, the Red Book of Moldova has counted, and a dead one for
 * each that was there before. Where nobody has counted, a hundred stand for all there were
 * in Europe, and those that are gone since are out.
 */
export function firesOf(e: Pick<RedEntry, 'left' | 'trend' | 'fell'>): Fires | null {
  if (e.left)
    return { lit: e.left.to, out: Math.max(0, (e.left.was ?? 0) - e.left.to), of: e.left.of };
  const gone = e.trend !== undefined ? -e.trend : e.fell;
  return gone && gone > 0 ? { lit: 100 - gone, out: gone, of: 'share' } : null;
}

/** As many as are ever wanted: the storks of the eighties. */
export const SLOTS = 900;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Places that no animal hides and no words cover: the last three pairs are to be seen. */
const CLEAR: Array<[number, number]> = [
  [5.6, 9.6],
  [8.6, -9],
  [9.4, 2.6],
  [-6.5, 10.4],
  [10.4, -17.4],
  [-9.6, -5.5],
];
/** Nearest the animal come first; never under it, and never quite in rows. */
export function slotAt(i: number): [number, number] {
  if (i < CLEAR.length) return CLEAR[i];
  const k = i - CLEAR.length + 1;
  const a = k * GOLDEN + 2.4 + 0.5 * Math.sin(k * 12.9898);
  const r = 12 + 2.35 * Math.sqrt(k * 1.6) + 0.9 * Math.sin(k * 78.233);
  return [Math.sin(a) * r * 1.15, Math.cos(a) * r - 1];
}
/** Which of the first `all` slots burn: scattered, so the dead are among the living. */
export function burning({ lit, out }: Fires): Float32Array {
  const all = lit + out;
  const chance = (i: number) => (i < CLEAR.length ? i - CLEAR.length : (i * 0.61803) % 1);
  const by = Array.from({ length: all }, (_, i) => i).sort((a, b) => chance(a) - chance(b));
  const state = new Float32Array(SLOTS);
  by.forEach((slot, k) => {
    state[slot] = k < lit ? 2 : 1;
  });
  return state;
}

/** Where one of those that burn is, the nearest to a place on the water. */
export function fireNear(fires: Fires, [x, z]: [number, number]): P3 {
  const state = burning(fires);
  let best: P3 = [x, 0.6, z];
  let least = Infinity;
  for (let i = 0; i < fires.lit + fires.out; i += 1) {
    if (state[i] < 2) continue;
    const [px, pz] = slotAt(i);
    const off = Math.hypot(px - x, pz - z);
    if (off < least) {
      least = off;
      best = [px, 0.6, pz];
    }
  }
  return best;
}
