/**
 * The record of the summer, played. A needle rides the groove, a turn a day, and whatever
 * was recorded at the minute it is passing is heard: a full day is listened to, an empty
 * one is passed over.
 */

import type { Archive } from './data';

/** Seconds a day takes under the needle, by what there is in it. */
export const DAY_SECONDS = { empty: 1.3, full: 10, each: 0.046 };
/** No two voices come in closer together than this, s. */
export const ONSET_GAP = 0.11;

export interface Groove {
  days: number;
  /** Records in the order the needle meets them. */
  order: Uint32Array;
  /** When each of those was made, in days from the first midnight. */
  when: Float64Array;
  /** Seconds each day takes to play. */
  seconds: Float32Array;
}

const cut = new WeakMap<Archive, Groove>();

export function grooveOf(archive: Archive): Groove {
  const had = cut.get(archive);
  if (had) return had;
  const { days } = archive.meta;
  const at = (i: number) => archive.day[i] + archive.minute[i] / 1440;
  const order = Uint32Array.from({ length: archive.count }, (_, i) => i).sort(
    (a, b) => at(a) - at(b) || a - b
  );
  const full = new Float32Array(days);
  for (let i = 0; i < archive.count; i += 1) full[archive.day[i]] += 1;
  const g: Groove = {
    days,
    order,
    when: Float64Array.from(order, at),
    seconds: full.map(n => Math.min(DAY_SECONDS.full, DAY_SECONDS.empty + n * DAY_SECONDS.each)),
  };
  cut.set(archive, g);
  return g;
}

/** Days that go by in a second where the needle is: it slows down into a full day. */
export function paceAt(g: Groove, at: number): number {
  const day = Math.max(0, Math.min(g.days - 1, Math.floor(at)));
  const next = Math.min(g.days - 1, day + 1);
  const part = Math.max(0, Math.min(1, at - day));
  // Half a day before the next one its pace is already felt.
  const lean = Math.max(0, part - 0.5) * 2;
  const seconds = g.seconds[day] + (g.seconds[next] - g.seconds[day]) * lean * lean * 0.5;
  return 1 / seconds;
}

/** The first record at or after a moment, as a place in `order`. */
export function seek(g: Groove, at: number): number {
  let [low, high] = [0, g.order.length];
  while (low < high) {
    const mid = (low + high) >> 1;
    if (g.when[mid] < at) low = mid + 1;
    else high = mid;
  }
  return low;
}

export interface Needle {
  /** Where it is, in days from the first midnight; −1 while it is off the record. */
  at: number;
  /** The next record it comes to, as a place in `order`. */
  next: number;
  playing: boolean;
}

export const lifted = (): Needle => ({ at: -1, next: 0, playing: false });

/** Sets the needle down at a moment of the summer. */
export function drop(g: Groove, needle: Needle, at: number): void {
  needle.at = Math.max(0, Math.min(g.days - 1e-4, at));
  needle.next = seek(g, needle.at);
}

/**
 * Lets the record turn for `delta` seconds. Returns the records the needle has passed, in
 * order; at the end of the last groove it stops by itself.
 */
export function play(g: Groove, needle: Needle, delta: number): number[] {
  if (!needle.playing || needle.at < 0) return [];
  // In short steps, so that a long frame does not carry a slow day's pace over a quick one.
  let left = Math.min(delta, 0.5);
  while (left > 1e-6) {
    const dt = Math.min(left, 0.05);
    needle.at += dt * paceAt(g, needle.at);
    left -= dt;
  }
  const passed: number[] = [];
  while (needle.next < g.order.length && g.when[needle.next] <= needle.at) {
    passed.push(g.order[needle.next]);
    needle.next += 1;
  }
  if (needle.at >= g.days) {
    needle.at = g.days - 1e-4;
    needle.playing = false;
  }
  return passed;
}

/**
 * Of the records passed at once only so many are heard: the first of a species that has
 * not just sung, so that a dawn chorus is many birds and not one of them many times.
 */
export function heard(passed: number[], species: ArrayLike<number>, last: number): number {
  if (!passed.length) return -1;
  return passed.find(i => species[i] !== last) ?? passed[0];
}

/** Whole length of the record, s. */
export const lengthOf = (g: Groove): number => g.seconds.reduce((a, b) => a + b, 0);
