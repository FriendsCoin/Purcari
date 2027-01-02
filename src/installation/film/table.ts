/**
 * The whole roll on a light table: cut into strips and laid in rows, so that a year is seen at
 * once. Every strip begins with a piece of leader, and on that is written what it is a strip of.
 */

import { CLIPS, someone, type Clip } from './clips';
import { PLACES } from './places';
import { hasPrint } from './prints';
import { PITCH } from './paths';

/** What the strips are strips of. */
export type By = 'month' | 'who' | 'camera' | 'hour';
/** What is left on the table. */
export type Left = 'all' | 'day' | 'night' | 'print';

export interface Strip {
  key: string;
  /** What is written on its leader, and under that. */
  name: string;
  note?: string;
  clips: number[];
}

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const hour = (c: Clip) => Number(c.at.slice(11, 13));
const HOURS: Array<[key: string, name: string, from: number, to: number]> = [
  ['morning', 'Утро', 5, 11],
  ['day', 'День', 11, 17],
  ['evening', 'Вечер', 17, 23],
  ['night', 'Ночь', 23, 5],
];
const partOf = (c: Clip) =>
  HOURS.find(([, , from, to]) =>
    from < to ? hour(c) >= from && hour(c) < to : hour(c) >= from || hour(c) < to
  )!;

/** The strip a clip belongs to, its name, and what is written under that. */
const OF: Record<By, (c: Clip) => [key: string, name: string, note?: string]> = {
  month: c => [c.at.slice(0, 7), MONTHS[Number(c.at.slice(5, 7)) - 1], c.at.slice(0, 4)],
  who: c => {
    const who = someone(c.who);
    return who.view ? ['view', 'Погода и свет'] : [c.who, who.ru];
  },
  camera: c => [c.camera, c.camera, PLACES[c.camera].name],
  hour: c => {
    const [key, name, from, to] = partOf(c);
    return [key, name, `с ${from} до ${to} ч`];
  },
};

export const stripKey = (by: By, clip: number): string => OF[by](CLIPS[clip])[0];

const LEFT: Record<Left, (c: Clip) => boolean> = {
  all: () => true,
  day: c => !c.dark,
  night: c => !!c.dark,
  print: c => hasPrint(c.n),
};

/** How many of the clips would be left on the table. */
export const leftOf = (left: Left): number => CLIPS.filter(LEFT[left]).length;

/** From noon on, so that a night is not cut in two. */
const clockwise = (c: Clip) => (hour(c) * 60 + Number(c.at.slice(14)) + 720) % 1440;

/**
 * The strips as they come: months by the calendar, parts of the day by the clock, species and
 * cameras from the one with the most to the one with the least. `only` keeps one of them.
 */
export function stripsBy(by: By, left: Left = 'all', only: string | null = null): Strip[] {
  const made = new Map<string, Strip>();
  for (const c of CLIPS) {
    if (!LEFT[left](c)) continue;
    const [key, name, note] = OF[by](c);
    if (only !== null && key !== only) continue;
    const strip = made.get(key) ?? { key, name, note, clips: [] };
    strip.clips.push(c.n);
    made.set(key, strip);
  }
  const all = [...made.values()];
  if (by === 'month') return all;
  if (by === 'hour') {
    for (const s of all) s.clips.sort((a, b) => clockwise(CLIPS[a]) - clockwise(CLIPS[b]));
    return HOURS.flatMap(([key]) => all.filter(s => s.key === key));
  }
  // Weather and light are nobody: they come last however many there are.
  const last = (s: Strip) => Number(s.key === 'view');
  return all.sort(
    (a, b) => last(a) - last(b) || b.clips.length - a.clips.length || a.clips[0] - b.clips[0]
  );
}

export interface Piece {
  /** Number of the clip, or −1 for the leader of a strip. */
  clip: number;
  /** Which strip it is of. */
  strip: number;
  /** Its middle, pixels from the upper left corner of the table, and how far it is turned. */
  x: number;
  y: number;
  turn: number;
  /** Where the film has been cut: to the left of it, and to the right. */
  cut: [boolean, boolean];
}

export interface Spread {
  pieces: Piece[];
  /** Pixels along the film from one frame to the next. */
  pitch: number;
  /** What all of it takes, and whether that is more than there is. */
  tall: number;
  long: boolean;
}

/** From one strip to the next in a row, in frames; and from row to row, in widths of film. */
const GAP = 0.34;
const ROW = 1.09;
/** Larger than this a frame on a table only shows how small the picture is. */
const MOST = 420;

/** In which row each piece comes, and where in it. */
function flow(strips: Strip[], across: number): Array<Array<{ at: number; n: number; s: number }>> {
  const rows: Array<Array<{ at: number; n: number; s: number }>> = [[]];
  let at = 0;
  strips.forEach((strip, s) => {
    const list = [-1, ...strip.clips];
    if (at > 0) at += GAP;
    list.forEach((n, i) => {
      // A leader is never the last thing in a row, with its strip in the next.
      const needs = i === 0 ? 2 : 1;
      if (at + needs > across + 1e-6 && at > 0) {
        rows.push([]);
        at = 0;
      }
      rows[rows.length - 1].push({ at: at + 0.5, n, s });
      at += 1;
    });
  });
  return rows;
}

/** Nobody lays them quite straight. */
const askew = (n: number) => {
  const r = Math.sin(n * 91.345 + 2.1) * 47453.5453;
  return r - Math.floor(r) - 0.5;
};

/**
 * Lays the strips on a table of this size: as large as they can be with all of them on it, and
 * where that would be smaller than `least` pixels a frame, in a pile that is pulled through.
 */
export function spread(strips: Strip[], width: number, height: number, least: number): Spread {
  const total = strips.reduce((n, s) => n + s.clips.length + 1, 0);
  const fits = (across: number) => {
    const rows = flow(strips, across);
    const widest = Math.max(...rows.map(r => r[r.length - 1].at + 0.5));
    return Math.min(MOST, width / widest, ((height / rows.length) * PITCH) / ROW);
  };
  let across = 2;
  let pitch = 0;
  for (let a = 2; a <= total + strips.length; a += 0.5) {
    const p = fits(a);
    if (p > pitch) [across, pitch] = [a, p];
  }
  const long = pitch < least;
  if (long) {
    // As many to a row as there is room for, and the rest further down.
    across = Math.max(2, Math.floor(width / least));
    pitch = Math.min(MOST, width / across);
  }
  const rows = flow(strips, across);
  const row = (pitch / PITCH) * ROW;
  const tall = rows.length * row;
  const widest = Math.max(...rows.map(r => r[r.length - 1].at + 0.5));
  const left = (width - widest * pitch) / 2;
  const top = long ? 0 : (height - tall) / 2;
  const pieces: Piece[] = [];
  rows.forEach((list, j) => {
    for (let from = 0; from < list.length; ) {
      // One strip, or as much of it as is in this row, is turned as a whole.
      let to = from + 1;
      while (to < list.length && list[to].s === list[from].s) to += 1;
      const some = list.slice(from, to);
      const mid = (some[0].at + some[some.length - 1].at) / 2;
      const turn = (askew(list[from].s * 7 + j) * 0.016) / Math.max(1, some.length / 5);
      const down = askew(list[from].s * 3 + j * 5 + 1) * 0.05 * row;
      for (const { at, n, s } of some)
        pieces.push({
          clip: n,
          strip: s,
          x: left + at * pitch,
          y: top + (j + 0.5) * row + down + (at - mid) * pitch * Math.sin(turn),
          turn,
          cut: [at === some[0].at, at === some[some.length - 1].at],
        });
      from = to;
    }
  });
  return { pieces, pitch, tall, long };
}

/** Part of the page the table has to itself, pixels, and the smallest a frame on it may be. */
export function roomOf(w: number, h: number) {
  const narrow = w < h * 0.85;
  const low = h < 480;
  const side = narrow ? 10 : Math.max(20, w * 0.022);
  const top = narrow ? 92 : low ? 68 : 76;
  const below = narrow ? 190 : low ? 62 : 118;
  return {
    x: side,
    y: top,
    w: w - 2 * side,
    h: h - top - below,
    least: narrow ? Math.min(150, (w - 2 * side) / 3) : low ? 104 : 96,
  };
}

/** What the table of a scene is laid by, to begin with: as its film is cut. */
export const BY: Record<string, By> = {
  estate: 'month',
  land: 'who',
  map: 'camera',
  stations: 'hour',
  dial: 'hour',
  season: 'month',
  tail: 'who',
  red: 'who',
  choir: 'who',
  index: 'who',
};

/** What is on the film once it has been put into the scenes from the table: «только …». */
export function rollName(by: By, strip: Strip | null, left: Left): string {
  const what = strip
    ? {
        month: `${strip.name.toLowerCase()} ${strip.note}`,
        who: strip.name.toLowerCase(),
        camera: `камера\u00a0${strip.name}`,
        hour: strip.name.toLowerCase(),
      }[by]
    : '';
  const when = { all: '', day: 'снятое днём', night: 'снятое ночью', print: 'кадры со снимком' }[
    left
  ];
  return [what, when].filter(Boolean).join(', ');
}

/** The film of a scene with these clips on it alone, in the order that scene has them in. */
export function rollOf(cut: { frames: number[] }, clips: number[]): number[] {
  const mine = new Set(clips);
  const here = cut.frames.filter(n => mine.has(n));
  return here.length ? here : clips;
}

/** Scenes whose film goes by one of these, strip after strip. */
export const GROUPED = ['estate', 'map', 'tail', 'red', 'choir'];
