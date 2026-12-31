import type { Color } from 'three';
import { beastSize } from '../data/bestiary';
import { overlapAxis, overlapMatrix, overlapPairs, overlapSpecies } from '../data/overlap';
import { BOUNDING, EYES } from './procession';

/**
 * Who dances with whom in Chapter V.
 *
 * A hora is danced in a ring, and everybody in it has somebody by either hand.
 * Here a hand is a finding: two kinds hold one another only if the camera traps
 * found them keeping the same hours, by a correlation of `HOLDS` or more. Of the
 * eighteen that leaves two sets with nothing between them, and in each of the two
 * there is an order in which the ring closes, hand in hand all the way round. The
 * eighteenth, the fox, has nobody's.
 */

/** From here on two kinds are said to keep the same hours. */
export const HOLDS = 0.3;

export type Team = 'night' | 'day' | 'fox';

export interface Dancer {
  /** Its place in the matrix. */
  index: number;
  fr: string;
  scientific: string;
  /** The sculpture that stands for it on a floor. */
  body: string;
  team: Team;
  size: number;
  /** Half its length. */
  reach: number;
  /** Goes in hops. */
  bounds: boolean;
  /** Has only two legs to do it on. */
  bird: boolean;
  eyes: Color | undefined;
  /** Everybody it holds by the hand, the closest first. */
  friends: number[];
  /** The one it is nearest to, and the one it is furthest from. */
  closest: number;
  furthest: number;
}

/** The report writes its animals in English; these are their sculptures. */
const BODIES: Record<string, [scientific: string, body?: string]> = {
  Badger: ['Meles meles'],
  Blackbird: ['Turdus merula', 'Turdus merula · au sol'],
  'Brown Hare': ['Lepus europaeus', 'Lepus europaeus · au pas'],
  'Carrion Crow': ['Corvus corone'],
  Cat: ['Felis catus'],
  Chaffinch: ['Fringilla coelebs', 'Fringilla coelebs · au sol'],
  'Common Field Mouse': ['Apodemus sylvaticus'],
  'Common Pheasant': ['Phasianus colchicus'],
  'Common Starling': ['Sturnus vulgaris'],
  Dog: ['Canis lupus'],
  'Eurasian Wild Pig': ['Sus scrofa'],
  'European Roe': ['Capreolus capreolus'],
  'Golden jackal': ['Canis aureus'],
  'Great Tit': ['Parus major', 'Parus major · au sol'],
  'House Sparrow': ['Passer domesticus', 'Passer domesticus · au sol'],
  'Red fox': ['Vulpes vulpes'],
  Rook: ['Corvus frugilegus', 'Corvus frugilegus · au sol'],
  'Song Thrush': ['Turdus philomelos', 'Turdus philomelos · au sol'],
};

const HOPS = new Set([
  ...BOUNDING,
  'Fringilla coelebs · au sol',
  'Passer domesticus · au sol',
  'Turdus merula · au sol',
  'Turdus philomelos · au sol',
]);

/** Modelled larger than life, for the sake of its feet. */
const LARGER: Record<string, number> = { 'Apodemus sylvaticus': 4 };

export const DANCERS: Dancer[] = overlapSpecies.map((species, index) => {
  const [scientific, body = scientific] = BODIES[species.en];
  const { height, length } = beastSize(body);
  const most = Math.max(height, length * 0.78);
  // Kept in order, and drawn in: a mouse has to be seen beside a boar.
  const size = 1.12 * Math.pow(most / (LARGER[body] ?? 1) / 0.92, 0.36);
  const others = overlapSpecies
    .map((_, j) => j)
    .filter(j => j !== index)
    .sort((a, b) => overlapMatrix[index][b] - overlapMatrix[index][a]);
  const friends = others.filter(j => overlapMatrix[index][j] >= HOLDS);
  return {
    index,
    fr: species.fr,
    scientific,
    body,
    team: friends.length === 0 ? 'fox' : overlapAxis[index] < 0 ? 'night' : 'day',
    size,
    reach: ((length / most) * size) / 2,
    bounds: HOPS.has(body),
    bird: species.kind === 'bird',
    eyes: EYES[body],
    friends,
    closest: others[0],
    furthest: others[others.length - 1],
  };
});

export const FOX = DANCERS.findIndex(d => d.team === 'fox');

export const bond = (a: number, b: number): number => overlapMatrix[a][b];

/**
 * The order a set stands in. Of all the rings it can form, the one whose weakest
 * hand is strongest; of those, the one that holds together best.
 */
function close(team: Team): number[] {
  const set = DANCERS.filter(d => d.team === team).map(d => d.index);
  let best: number[] = set;
  let weakest = -1;
  let total = -Infinity;
  const ring = [set[0]];
  const step = (least: number, sum: number): void => {
    if (ring.length === set.length) {
      const last = bond(ring[ring.length - 1], ring[0]);
      const low = Math.min(least, last);
      if (low > weakest + 1e-9 || (low > weakest - 1e-9 && sum + last > total)) {
        weakest = low;
        total = sum + last;
        best = [...ring];
      }
      return;
    }
    for (const next of set) {
      if (ring.includes(next)) continue;
      const hand = bond(ring[ring.length - 1], next);
      if (hand < weakest) continue;
      ring.push(next);
      step(Math.min(least, hand), sum + hand);
      ring.pop();
    }
  };
  step(1, 0);
  return best;
}

export const RINGS = { night: close('night'), day: close('day') };

/** Every two that keep the same hours. */
export const HANDS = DANCERS.flatMap(d =>
  d.friends.filter(j => j > d.index).map(j => ({ a: d.index, b: j, team: d.team }))
);

export const PAIRS = overlapPairs.length;

/** Which place two of them have among all the pairs, the closest being the first. */
export function rank(a: number, b: number): number {
  return overlapPairs.findIndex(p => (p.i === a && p.j === b) || (p.i === b && p.j === a)) + 1;
}

// -------------------------------------------------------------- the dancing --

/** Seconds to a beat, and beats to a figure: six on, and two back. */
export const BEAT = 0.58;
const FIGURE = 8 * BEAT;
/** Radians a second the ring gets round. */
const ROUND = 0.115;

/**
 * How far a ring has turned. It goes on, sways back a little, and goes on again,
 * the way a hora does, and never comes to a stop.
 */
export function turned(time: number): number {
  return ROUND * time + 0.125 * Math.sin((time / FIGURE) * Math.PI * 2);
}

/** 0..1: hands down and hands up. On the way back all of them go in to the middle. */
export function gathered(time: number): number {
  const t = Math.cos((time / FIGURE) * Math.PI * 2);
  return Math.max(0, -t) ** 2;
}

/** 0..1 within a beat: off the floor, and on it again. */
export function lilt(time: number, late = 0): number {
  return Math.abs(Math.sin((time / BEAT + late) * Math.PI));
}
