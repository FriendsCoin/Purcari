/**
 * The animals that are there in the flesh. Of three hundred and fifty photographs most are
 * a pair of eyes in the dark; a few of them have come near enough to be seen whole: on the
 * bank from which the château is looked at, and on the reed beds before the choir. Each
 * stands for one record, and the pair of eyes of that record is in its head.
 */

import type { ActKey } from './acts';
import type { Archive } from './data';
import { BEAST_OF, type BeastName } from './study/beasts';
import { ease, pace, stand, step, type BeastPose } from './study/poses';
import type { Rig } from './study/rig';

/** What it is doing there. */
export type Way = 'sit' | 'stand' | 'graze' | 'roam';

export interface Place {
  x: number;
  z: number;
  /** Which way it looks: 0 along x, and on towards the reader. */
  turn: number;
  /** Where one that roams goes to and back from. */
  to?: [x: number, z: number];
}
export interface Sitter {
  sci: string;
  beast: BeastName;
  /** The photograph it stands for. */
  record: number;
  way: Way;
  /** Times its real size. */
  size: number;
  at: Place;
  /** Where it is on an upright screen, unless it is in the same place or not in view at all. */
  tall?: Place | null;
  seed: number;
}

type Plan = Omit<Sitter, 'beast' | 'record' | 'seed'>;

/**
 * On the near bank. Places are counted from the eye: across, and away from it; what is
 * written is in scene units, a fox being its own size.
 */
const BANK: Plan[] = [
  {
    sci: 'Vulpes vulpes',
    way: 'sit',
    size: 1,
    at: { x: 0.06, z: -4.2, turn: 0.5 },
    tall: { x: -0.36, z: -5.0, turn: 0.5 },
  },
  {
    sci: 'Lepus europaeus',
    way: 'sit',
    size: 1,
    at: { x: 0.78, z: -4.15, turn: 2.75 },
    tall: { x: 0.2, z: -4.7, turn: 2.8 },
  },
  {
    sci: 'Capreolus capreolus',
    way: 'graze',
    size: 1,
    at: { x: 1.5, z: -5.3, turn: 2.8 },
    tall: { x: 0.79, z: -5.35, turn: 2.75 },
  },
  {
    sci: 'Meles meles',
    way: 'roam',
    size: 1,
    at: { x: -1.25, z: -5.1, turn: 0, to: [-0.55, -5.25] },
    tall: null,
  },
];

/** Reed beds in front of the choir: (x, z, radius). The first bears the listeners' name. */
export const ISLETS: Array<[x: number, z: number, r: number]> = [
  [0.5, 4.5, 1.7],
  [-12, 7, 2.4],
  [11, 9, 2],
  [18.5, 5, 2.4],
  [-21, 3, 2.6],
  [28, 3, 3],
];

/** On the reed beds, in the lake's own units; there everything is larger than life. */
export const ISLES: Plan[] = [
  { sci: 'Vulpes vulpes', way: 'sit', size: 3.3, at: { x: -0.75, z: 5.3, turn: 0.35 } },
  { sci: 'Lepus europaeus', way: 'sit', size: 3.1, at: { x: 1.75, z: 5.1, turn: 2.2 } },
  { sci: 'Sus scrofa', way: 'graze', size: 2.2, at: { x: 10.1, z: 7.6, turn: 2.8 } },
  // These two beds are what an upright screen looks over.
  { sci: 'Capreolus capreolus', way: 'graze', size: 2.7, at: { x: 21.2, z: 4.4, turn: 0.4 } },
  { sci: 'Lepus europaeus', way: 'sit', size: 2.9, at: { x: 23.5, z: 5.6, turn: 2.5 } },
  { sci: 'Meles meles', way: 'graze', size: 2.9, at: { x: 28.2, z: 4.6, turn: 2.8 } },
];
const HERDS: Partial<Record<ActKey, Plan[]>> = { estate: BANK, choir: ISLES };

const known = new WeakMap<Archive, Map<ActKey, Sitter[]>>();
/** Who has come out of the dark in a scene. */
export function herdOf(archive: Archive, act: ActKey): Sitter[] {
  let mine = known.get(archive);
  if (!mine) known.set(archive, (mine = new Map()));
  const before = mine.get(act);
  if (before) return before;
  const taken = new Set<number>();
  const herd = (HERDS[act] ?? []).flatMap((plan, seed): Sitter[] => {
    const species = archive.species.findIndex(s => s.sci === plan.sci);
    const beast = BEAST_OF[plan.sci];
    if (species < 0 || !beast) return [];
    const own: number[] = [];
    for (let i = 0; i < archive.count; i += 1)
      if (archive.sp[i] === species && archive.src[i] === 1 && !taken.has(i)) own.push(i);
    if (!own.length) return [];
    // Not all of them the first of their kind.
    const record = own[Math.floor(own.length * (0.2 + 0.13 * seed)) % own.length];
    taken.add(record);
    return [{ ...plan, beast, record, seed }];
  });
  mine.set(act, herd);
  return herd;
}

/** Height of the near bank under the eye, `x` across and `z` away from it. */
export function bankAt(x: number, z: number): number {
  const s = (a: number, b: number, v: number) => ease(Math.min(1, Math.max(0, (v - a) / (b - a))));
  const lie = 0.05 * Math.sin(x * 2.3 + z * 1.1) + 0.03 * Math.sin(x * 5.1 - z * 2.7 + 1);
  // It rises to the right, away from the words, and goes down to the water behind.
  return -0.8 + 0.1 * s(-0.4, 1.7, x) - 0.2 * s(-0.6, -2.6, x) + lie - 4.6 * s(-5.4, -9.6, z);
}

/** What a bed is grown together from: itself, and the hummock of whoever sits on it. */
const HUMMOCKS = [
  ...ISLETS.map(([x, z, r]) => [x, z, r * 1.42, r * 0.72]),
  ...ISLES.map(({ at, size }) => [at.x, at.z, 0.56 * size, 0.36 * size]),
];
/** Height of the reed beds over the lake, and under it where there are none. */
export function isleAt(x: number, z: number): number {
  let land = 0;
  for (const [hx, hz, rx, rz] of HUMMOCKS) {
    const d = ((x - hx) / rx) ** 2 + ((z - hz) / rz) ** 2;
    if (d < 9) land += Math.exp(-1.25 * d);
  }
  const ragged = 0.06 * Math.sin(x * 3.7 + z * 2.3) + 0.05 * Math.sin(x * 7.9 - z * 5.1 + 1);
  const k = Math.min(1, Math.max(0, (land + ragged - 0.2) / 0.75));
  return -0.14 + 0.52 * k * (2 - k) + 0.03 * Math.sin(x * 2.9 - z * 4.1);
}

const cycle = (clock: number, long: number, seed: number) => {
  const t = clock / long + seed * 0.37;
  return t - Math.floor(t);
};
const hump = (t: number, a: number, b: number, c: number, d: number) => {
  const k = (from: number, to: number) => ease(Math.min(1, Math.max(0, (t - from) / (to - from))));
  return k(a, b) * (1 - k(c, d));
};

/** How it sits: haunches down, forelegs straight under it. */
export function seated(rig: Pick<Rig, 'joints' | 'soles'>, share = 1): BeastPose {
  const p = stand();
  const at = (i: number) => rig.joints[i].at;
  const [hip, knee, hock] = [15, 16, 17].map(at);
  const [shoulder, elbow, wrist] = [9, 10, 11].map(at);
  const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [fore, hind] = [rig.soles[0], rig.soles[2]];
  const foot = far(hock, hind);
  // The haunches come down until the shank lies along the ground.
  const low = Math.max(0.36 * hip[1], foot * 0.9);
  const reach = 0.985 * (far(shoulder, elbow) + far(elbow, wrist)) + (wrist[1] - fore[1]);
  const [hips, chest] = [at(0), at(1)];
  const hunch = -0.28;
  const high = (pitch: number) => {
    const turn = (v: number[], a: number) => v[0] * Math.sin(a) + v[1] * Math.cos(a);
    return (
      low +
      turn([chest[0] - hips[0], chest[1] - hips[1]], pitch) +
      turn([shoulder[0] - chest[0], shoulder[1] - chest[1]], pitch + hunch)
    );
  };
  let [lo, hi] = [0, 1.3];
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    if (high(mid) < reach + fore[1]) lo = mid;
    else hi = mid;
  }
  const pitch = lo;
  const spine = pitch + hunch;
  const under =
    hips[0] +
    (chest[0] - hips[0]) * Math.cos(pitch) -
    (chest[1] - hips[1]) * Math.sin(pitch) +
    (shoulder[0] - chest[0]) * Math.cos(spine) -
    (shoulder[1] - chest[1]) * Math.sin(spine);
  p.lift = share * (low - hips[1]);
  p.pitch = share * pitch;
  p.arch = share * hunch;
  p.neck = -share * spine * 0.55;
  p.head = -share * spine * 0.45;
  p.tail = -share * (pitch + 0.42);
  for (const i of [0, 1]) p.paws[i].x = share * (under - fore[0]);
  for (const i of [2, 3])
    Object.assign(p.paws[i], {
      x: share * (hip[0] + 0.75 * foot + 0.2 * far(hip, knee) - hind[0]),
      roll: share * 1.2,
    });
  return p;
}

/** What it takes to bring its nose to the ground: shoulders down, neck, and head on the neck. */
export interface Low {
  pitch: number;
  neck: number;
  head: number;
}
/** Nose to the grass at `height`, metres of its own: the neck first, then the forelegs give. */
export function lowered(rig: Pick<Rig, 'joints' | 'reach'>, height = 0.05): Low {
  const [hips, , nape, skull] = rig.joints.map(j => j.at);
  const nose = [rig.reach.front, skull[1] - 0.35 * (rig.reach.front - skull[0])];
  const [nx, ny] = [skull[0] - nape[0], skull[1] - nape[1]];
  const [mx, my] = [nose[0] - skull[0], nose[1] - skull[1]];
  const DOWN = -1.05;
  const sinks = (pitch: number) => {
    const y =
      hips[1] + (nape[0] - hips[0]) * Math.sin(pitch) + (nape[1] - hips[1]) * Math.cos(pitch);
    return (y + Math.hypot(mx, my) * Math.sin(DOWN) - height) / Math.hypot(nx, ny);
  };
  let pitch = 0;
  while (pitch > -0.36 && sinks(pitch) > 0.95) pitch -= 0.02;
  const neck = -Math.asin(Math.min(0.95, Math.max(-0.95, sinks(pitch)))) - Math.atan2(ny, nx);
  return { pitch, neck: neck - pitch, head: DOWN - Math.atan2(my, mx) - neck };
}

/** Whether it has its nose in the grass, 0–1: now and then it stops and listens. */
export const grazes = (way: Way, clock: number, seed: number) =>
  way === 'graze' ? hump(cycle(clock, 19, seed), 0.08, 0.17, 0.66, 0.73) : 0;

/** Where one that roams is, which way it is going, and how much of a walk it is in. */
export function roams(at: Place, clock: number, seed: number) {
  if (!at.to) return { x: at.x, z: at.z, turn: at.turn, gone: 0, share: 0, sniff: 0 };
  const [dx, dz] = [at.to[0] - at.x, at.to[1] - at.z];
  const long = Math.hypot(dx, dz);
  // There, a while with its nose to the ground, round, and back.
  const t = cycle(clock, 46, seed) * 2;
  const back = t >= 1;
  const s = back ? t - 1 : t;
  const k = Math.min(1, s / 0.46);
  const go = k < 0.08 ? (k * k) / 0.16 : k > 0.92 ? 0.92 - (1 - k) ** 2 / 0.16 : k - 0.04;
  const along = go / 0.92;
  const share = hump(s, 0, 0.03, 0.43, 0.46);
  const round = ease(Math.min(1, Math.max(0, (s - 0.86) / 0.13)));
  const ahead = Math.atan2(dz, dx);
  const far = back ? 1 - along : along;
  return {
    x: at.x + dx * far,
    z: at.z + dz * far,
    turn: ahead + (back ? Math.PI : 0) + Math.PI * round,
    gone: along * long,
    share: Math.max(share, 0.6 * hump(s, 0.86, 0.88, 0.97, 0.99)),
    sniff: hump(s, 0.47, 0.52, 0.8, 0.85),
  };
}

/** What a hand, or a voice, does to it. */
export interface Heed {
  /** Turn of the head it asks for, from where the body looks, and nose up. */
  look: number;
  nod: number;
  /** How much of its mind is on it. */
  weight: number;
}

/** How it holds itself at a moment. `gone` is how far it has walked, in its own metres. */
export function bearing(
  s: Pick<Sitter, 'way' | 'seed'>,
  rest: BeastPose,
  low: Low,
  clock: number,
  heed: Heed,
  walk: { gone: number; share: number; sniff: number }
): BeastPose {
  const p: BeastPose = { ...rest, paws: rest.paws.map(q => ({ ...q })) as BeastPose['paws'] };
  const t = clock + s.seed * 17.3;
  const mind = heed.weight;
  // Breathing, and a flick of an ear.
  p.lift += 0.0025 * Math.sin(t * 1.9);
  p.arch += 0.012 * Math.sin(t * 1.9 + 0.6);
  p.ears +=
    0.4 * Math.max(0, Math.sin(t * 0.9)) ** 14 +
    0.45 * Math.max(0, Math.sin(t * 0.61 + 2)) ** 22 +
    0.16 * mind;
  p.wag += s.way === 'sit' ? 0.62 + 0.1 * Math.sin(t * 0.5) : 0.2 * Math.sin(t * 0.8);
  // The head turns all at once and holds, as it does on anything that listens.
  const beat = t * 0.31;
  const at = (n: number) => 0.75 * Math.sin(n * 12.9898 + s.seed * 4.1);
  const n = Math.floor(beat);
  const own = at(n - 1) + (at(n) - at(n - 1)) * ease(Math.min(1, (beat - n) / 0.16));
  const down = Math.max(grazes(s.way, clock, s.seed), walk.sniff) * (1 - mind);
  p.look += (own * (1 - mind) + heed.look * mind) * (1 - 0.8 * down);
  p.neck += heed.nod * 0.5 * mind;
  p.head += heed.nod * 0.5 * mind;
  p.pitch += low.pitch * down;
  p.neck += low.neck * down;
  p.head += (low.head + 0.06 * Math.sin(t * 6.5)) * down;
  if (walk.share > 0) step(p, 'walk', walk.gone / pace('walk', 0.16), 0.16, 0.032, walk.share);
  return p;
}
