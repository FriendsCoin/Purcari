/**
 * Ten ways to put the same year of film together, one for every scene. The clips never
 * change, only what comes after what: by the calendar, by the clock, by the thermometer,
 * by how near they came.
 */

import { plural } from '../data';
import { CLIPS, someone, type Clip } from './clips';

export interface Cut {
  /** What the scene is called while the film goes through it. */
  title: string;
  line: string;
  /** Frames in their order, numbers in `CLIPS`. */
  frames: number[];
  /** The one it opens on: whoever came near, wherever in the order that is. */
  start: number;
}

const minute = (c: Clip) => Number(c.at.slice(11, 13)) * 60 + Number(c.at.slice(14));
/** From noon to noon, so that a night stays in one piece. */
const fromNoon = (c: Clip) => (minute(c) + 720) % 1440;
/** Somebody is on it, and it is known who. */
const isAnimal = (c: Clip) => someone(c.who).sci !== undefined;

const counted = <K extends string>(key: (c: Clip) => K, list: Clip[]) => {
  const n = new Map<K, number>();
  for (const c of list) n.set(key(c), (n.get(key(c)) ?? 0) + 1);
  return n;
};
/** Together by `key`, those with the most first, and in each of them by the calendar. */
function grouped(key: (c: Clip) => string, list: Clip[]): Clip[] {
  const n = counted(key, list);
  return [...list].sort(
    (a, b) => n.get(key(b))! - n.get(key(a))! || key(a).localeCompare(key(b)) || a.n - b.n
  );
}

/** Who on the film stands in a red list: three in that of Moldova, the rook in Europe's. */
const GUARDED = new Set(['wildcat', 'pine-marten', 'otter', 'rook']);

const animals = CLIPS.filter(isAnimal);
const warm = CLIPS.filter(c => c.degrees !== undefined);
const degrees = (v: number) => `${v > 0 ? '+' : ''}${v}`.replace('-', '−');
const coldest = Math.min(...warm.map(c => c.degrees!));
const hottest = Math.max(...warm.map(c => c.degrees!));
const cameras = counted(c => c.camera, CLIPS).size;

/** One clip of each: the one where it comes nearest to the lens. */
const nearest = [...counted(c => c.who, animals).keys()].map(who =>
  animals.filter(c => c.who === who).reduce((a, b) => (b.near > a.near ? b : a))
);

const cut = (title: string, line: string, list: Clip[], start = list[0].n): Cut => ({
  title,
  line,
  frames: list.map(c => c.n),
  start,
});

/** By the key of the act. */
export const CUTS: Record<string, Cut> = {
  estate: cut(
    'Год на плёнке',
    `Архив лета кончается 16 августа 2025 года, а камеры работали дальше. Здесь ${plural(CLIPS.length, 'клип', 'клипа', 'клипов')} по порядку, до конца июля 2026-го.`,
    CLIPS,
    18
  ),
  land: cut(
    'Нос к носу',
    'Те же клипы, но по расстоянию: сначала морда у самого объектива, в конце точка у дальних рядов.',
    [...animals].sort((a, b) => b.near - a.near || a.n - b.n)
  ),
  map: cut(
    'По камерам',
    `${plural(cameras, 'камера', 'камеры', 'камер')}, и у каждой своя тропа. Сначала те, что сняли больше.`,
    grouped(c => c.camera, CLIPS),
    60
  ),
  stations: cut(
    'Ночная смена',
    'Только то, что снято в темноте, с вечера до утра. Ночью камера светит инфракрасным, поэтому цвета нет.',
    CLIPS.filter(c => c.dark).sort((a, b) => fromNoon(a) - fromNoon(b)),
    49
  ),
  dial: cut(
    'Круглые сутки',
    'Весь год сложен в один день: от полуночи до полуночи, по часам камеры.',
    [...CLIPS].sort((a, b) => minute(a) - minute(b)),
    25
  ),
  season: cut(
    'От мороза к жаре',
    `По термометру на камере: от ${degrees(coldest)} до ${degrees(hottest)}\u00a0°C.`,
    [...warm].sort((a, b) => a.degrees! - b.degrees! || a.n - b.n),
    34
  ),
  tail: cut(
    'Часто и однажды',
    'Сначала те, кого на плёнке больше всего. В конце те, кто попался один раз.',
    grouped(c => c.who, animals),
    42
  ),
  red: cut(
    'Под охраной',
    'Лесной кот, лесная куница и выдра занесены в Красную книгу Молдовы. Грач в Европе признан уязвимым.',
    grouped(
      c => c.who,
      CLIPS.filter(c => GUARDED.has(c.who))
    ),
    45
  ),
  choir: cut(
    'Птицы на земле',
    'Камера видит птицу, только когда та спускается на землю. В кронах их слышат микрофоны.',
    grouped(
      c => c.who,
      CLIPS.filter(c => someone(c.who).bird)
    ),
    47
  ),
  index: cut(
    'По одному кадру',
    `${plural(nearest.length, 'зверь или птица', 'зверя и птицы', 'зверей и птиц')}, у каждого один клип: тот, где он ближе всего к камере.`,
    nearest.sort((a, b) => b.near - a.near)
  ),
};

/**
 * What the clock says at a place of the film, minutes; between two frames it is between
 * them. The end of the roll is midnight, where the day ends and begins again.
 */
export function minuteAt(at: number, frames: number[]): number {
  const own = (i: number, from: boolean) => {
    const n = frames[((i % frames.length) + frames.length) % frames.length];
    return n < 0 ? (from ? 0 : 1440) : minute(CLIPS[n]);
  };
  const i = Math.floor(at);
  const [a, b] = [own(i, true), own(i + 1, false)];
  const gap = (((b - a) % 1440) + 1440) % 1440;
  return (a + gap * (at - i)) % 1440;
}

/** The frame that was taken nearest to this minute of the day. */
export const frameBy = (to: number, frames: number[]): number => {
  const off = (n: number) => {
    const d = Math.abs(minute(CLIPS[n]) - to) % 1440;
    return Math.min(d, 1440 - d);
  };
  return frames.reduce((best, n, i) => (n >= 0 && off(n) < off(frames[best]) ? i : best), 0);
};

/** Clips with this species on them, by its Latin name, by the calendar. */
export const framesOf = (sci: string): number[] =>
  CLIPS.filter(c => [c.who, c.beside].some(who => who && someone(who).sci === sci)).map(c => c.n);

/** The same film with a species in the hand: its frames alone, in the order of the cut. */
export const only = (cut: Cut, sci: string): number[] => {
  const his = new Set(framesOf(sci));
  const here = cut.frames.filter(n => his.has(n));
  return here.length ? here : [...his];
};

/** The frame a film opens on, whatever has been left on it: the nearest, if not its own. */
export const startOf = (cut: Cut, frames: number[]): number =>
  frames.includes(cut.start)
    ? cut.start
    : frames.reduce((best, n) => (CLIPS[n].near > CLIPS[best].near ? n : best), frames[0]);

const DAY = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** «14 ноября 2025, 07:17, 0 °C», as the camera stamped it. */
export function stampOf({ at, degrees: d }: Pick<Clip, 'at' | 'degrees'>): string {
  const [day, time] = at.split('T');
  const date = DAY.format(new Date(`${day}T00:00:00Z`)).replace(/\s*г\.$/, '');
  const how = d === undefined ? '' : `, ${String(d).replace('-', '−')}\u00a0°C`;
  return `${date.replace(/ /g, '\u00a0')}, ${time}${how}`;
}
