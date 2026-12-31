import { Color } from 'three';
import { beastSize } from '../data/bestiary';
import { moonPhase } from '../data/moon';
import { passageEvents, passageSolar, passages, type PassageSpecies } from '../data/passages';

/**
 * Who follows whom. Every record of the camera traps in the order it was taken,
 * and between one date and the next, its midnight. Each has a length of road of
 * its own, so that a crowded night in June is long and an August one is a moon
 * after a moon.
 */

export type Kept = 'all' | 'night' | 'day' | 'species';

/** One record: an animal, or the few that went by together. */
export interface Passage {
  /** Index into `passageEvents`. */
  event: number;
  species: number;
  taxon: PassageSpecies;
  /** The sculpture that stands for it on foot. */
  body: string;
  size: number;
  /** Half its length on the road. */
  reach: number;
  animals: number;
  day: number;
  minute: number;
  /** The sun was down. */
  dark: boolean;
  /** Units along the road from the start of the procession. */
  slot: number;
  /** How far behind that place it still is, while the ranks close. */
  gap: number;
  here: boolean;
}

export interface Midnight {
  day: number;
  phase: number;
  slot: number;
  gap: number;
  here: boolean;
  /** 0..1, how much of it is lit up. */
  shown: number;
}

/** These were modelled sitting on something, and pass here on foot. */
const ON_FOOT: Record<string, string> = {
  'Lepus europaeus': 'Lepus europaeus · au pas',
  'Parus major': 'Parus major · au sol',
  'Lanius collurio': 'Lanius collurio · au sol',
  'Erithacus rubecula': 'Erithacus rubecula · au sol',
};

/** They cover the ground in bounds. */
export const BOUNDING = new Set([
  'Lepus europaeus · au pas',
  'Parus major · au sol',
  'Lanius collurio · au sol',
  'Erithacus rubecula · au sol',
]);

const green = new Color().setRGB(0.55, 1.0, 0.5);
const gold = new Color().setRGB(1.0, 0.78, 0.32);
const white = new Color().setRGB(0.8, 0.95, 1.0);
const red = new Color().setRGB(1.0, 0.36, 0.2);

/** What a night animal's eyes give back; those of the day give back nothing. */
export const EYES: Record<string, Color> = {
  'Vulpes vulpes': green,
  'Canis aureus': gold,
  'Canis lupus': green,
  'Felis catus': green,
  'Felis silvestris': green,
  'Meles meles': white,
  'Martes martes': white,
  'Lepus europaeus · au pas': red,
  'Capreolus capreolus': gold,
  'Sus scrofa': red,
  'Equus caballus': white,
};

/** Clear road between one and the next. */
const APART = 0.42;
/** The room a midnight takes. */
const MOON = 1.05;

/**
 * A tit next to a horse is one to a hundred and fifty. Drawn so, there would be
 * a horse and a speck: every size is kept in order and drawn in toward the fox.
 */
function sizeOf(body: string): { size: number; reach: number } {
  const { height, length } = beastSize(body);
  const most = Math.max(height, length * 0.78);
  const size = 1.3 * Math.pow(most / 0.92, 0.42);
  return { size, reach: ((length / most) * size) / 2 };
}

/** The whole survey, oldest first. */
export function muster(): Passage[] {
  const e = passageEvents;
  return Array.from({ length: e.count }, (_, event) => event)
    .sort((a, b) => e.day[a] - e.day[b] || e.minute[a] - e.minute[b])
    .map(event => {
      const taxon = passages.species[e.species[event]];
      const body = ON_FOOT[taxon.scientific] ?? taxon.scientific;
      const { size, reach } = sizeOf(body);
      const animals = e.animals[event];
      const sun = passageSolar[e.day[event]];
      return {
        event,
        species: e.species[event],
        taxon,
        body,
        size,
        reach: reach + (animals > 1 ? 0.5 : 0) + (animals > 2 ? 0.35 : 0),
        animals,
        day: e.day[event],
        minute: e.minute[event],
        dark: e.minute[event] < sun.sunrise || e.minute[event] > sun.sunset,
        slot: 0,
        gap: 0,
        here: true,
      };
    });
}

/**
 * How many of these passed between sunset and sunrise, of a hundred. The export
 * counts its night from nine to five; here the sky over the road is the one
 * that keeps the time, and the figure has to agree with it.
 */
export function afterSunset(ranks: Passage[]): string {
  let all = 0;
  let dark = 0;
  for (const { animals, dark: late } of ranks) {
    all += animals;
    if (late) dark += animals;
  }
  return `${Math.round((dark / Math.max(all, 1)) * 100)} %`;
}

export function midnights(): Midnight[] {
  return passages.days.map((day, i) => ({
    day: i,
    phase: moonPhase(day.date),
    slot: 0,
    gap: 0,
    here: true,
    shown: 1,
  }));
}

/**
 * Lines them up. Those who are not wanted keep the place they had and are only
 * no longer here; the others close up. With everybody on the road the nights
 * nothing passed are on it too, as a moon with nobody behind it.
 */
export function line(
  ranks: Passage[],
  moons: Midnight[],
  wanted: (passage: Passage) => boolean
): number {
  let along = 0;
  let next = 0;
  const all = ranks.every(wanted);
  const nights = new Set(ranks.filter(wanted).map(p => p.day));
  const moonsUntil = (day: number): void => {
    for (; next < moons.length && next <= day; next += 1) {
      const moon = moons[next];
      moon.here = all || nights.has(next);
      if (!moon.here) continue;
      moon.slot = along + MOON / 2;
      along += MOON;
    }
  };
  for (const passage of ranks) {
    passage.here = wanted(passage);
    if (!passage.here) continue;
    moonsUntil(passage.day);
    passage.slot = along + APART / 2 + passage.reach;
    along += APART + passage.reach * 2;
  }
  moonsUntil(moons.length - 1);
  return along;
}
