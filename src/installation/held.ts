/**
 * One species taken in hand. It stays taken from scene to scene, and every scene answers
 * with what it knows of it: where, on which days, at what hours.
 */

import type { ActKey } from './acts';
import { formatDate, nf, plural, type Archive } from './data';
import { choirSeats } from './layouts';
import { redNoteOf, warning } from './red';

export interface Trace {
  species: number;
  total: number;
  heard: number;
  seen: number;
  /** Records at each station. */
  stations: number[];
  /** Stations it was recorded at. */
  places: number;
  top: number;
  /** Records in each hour of the day, and the fullest of them. */
  hours: number[];
  peak: number;
  /** Voices in each hour of the day, and the hour it sang in most; -1 if it never sang. */
  sung: number[];
  loud: number;
  /** Photographs in each ten minutes of the day, and the hour it was seen in most. */
  shots: Uint16Array;
  watched: number;
  /** Records on each day of the survey. */
  days: number[];
  dayCount: number;
  first: number;
  last: number;
  best: number;
  /** Records by day and hour, 24 to a day. */
  grid: Uint16Array;
}

const known = new WeakMap<Archive, Map<number, Trace>>();

/** Everything the archive holds of one species, counted once. */
export function traceOf(archive: Archive, species: number): Trace {
  let mine = known.get(archive);
  if (!mine) known.set(archive, (mine = new Map()));
  const had = mine.get(species);
  if (had) return had;
  const { days } = archive.meta;
  const t: Trace = {
    species,
    total: 0,
    heard: 0,
    seen: 0,
    stations: archive.stations.map(() => 0),
    places: 0,
    top: -1,
    hours: Array.from({ length: 24 }, () => 0),
    peak: 0,
    sung: Array.from({ length: 24 }, () => 0),
    loud: -1,
    shots: new Uint16Array(144),
    watched: -1,
    days: Array.from({ length: days }, () => 0),
    dayCount: 0,
    first: -1,
    last: -1,
    best: -1,
    grid: new Uint16Array(days * 24),
  };
  for (let i = 0; i < archive.count; i += 1) {
    if (archive.sp[i] !== species) continue;
    const hour = Math.min(23, Math.floor(archive.minute[i] / 60));
    t.total += 1;
    if (archive.src[i] === 1) {
      t.seen += 1;
      t.shots[Math.min(143, Math.floor(archive.minute[i] / 10))] += 1;
    } else {
      t.heard += 1;
      t.sung[hour] += 1;
    }
    t.stations[archive.st[i]] += 1;
    t.hours[hour] += 1;
    t.days[archive.day[i]] += 1;
    t.grid[archive.day[i] * 24 + hour] += 1;
  }
  const most = (list: number[]) => list.reduce((best, n, i) => (n > list[best] ? i : best), 0);
  t.places = t.stations.filter(Boolean).length;
  t.dayCount = t.days.filter(Boolean).length;
  if (t.total) {
    t.top = most(t.stations);
    t.peak = most(t.hours);
    if (t.heard) t.loud = most(t.sung);
    if (t.seen)
      t.watched = most(
        t.hours.map((_, h) => t.shots.slice(h * 6, h * 6 + 6).reduce((a, n) => a + n, 0))
      );
    t.best = most(t.days);
    t.first = t.days.findIndex(Boolean);
    t.last = days - 1 - [...t.days].reverse().findIndex(Boolean);
  }
  mine.set(species, t);
  return t;
}

const records = (n: number) => plural(n, 'запись', 'записи', 'записей');
/** The word alone, in the form its number asks for. */
const form = (n: number, one: string, few: string, many: string) =>
  plural(n, one, few, many).slice(nf.format(n).length + 1);

/** What this scene shows of the species, in the words that stand under the scene's name. */
export function heldLine(archive: Archive, t: Trace, act: ActKey): string {
  const all = archive.stations.length;
  const station = t.top >= 0 ? archive.stations[t.top].id : '';
  if (!t.total) return 'В выгрузке нет ни одной записи этого вида.';
  switch (act) {
    case 'estate':
      return `${records(t.total)} за лето: ${
        t.seen === 0
          ? 'всё — голос'
          : t.heard === 0
            ? 'всё — снимки камер'
            : `${nf.format(t.heard)} голосом, ${nf.format(t.seen)} на снимках`
      }. Остальные птицы отступили в тень.`;
    case 'land':
      return `Записан на ${plural(t.places, 'станции', 'станциях', 'станциях')} из ${all}; больше всего у ${station} — ${nf.format(t.stations[t.top])}.`;
    case 'map':
      return t.places === 1
        ? `Бусины вида светятся в одной колбе — ${station}: больше вид нигде не записан.`
        : `Бусины вида светятся в колбах: ${plural(t.places, 'станция', 'станции', 'станций')} из ${all}, чаще всего ${station}.`;
    case 'stations':
      return `Горят только его фонарики: ${records(t.total)} за ${plural(t.dayCount, 'день', 'дня', 'дней')} на ${plural(t.places, 'станции', 'станциях', 'станциях')}.`;
    case 'dial':
      return t.heard && t.seen
        ? `Цветок сложился по его суткам: лепестки — голос, чаще всего в ${t.loud} ч; тычинки — снимки, чаще всего в ${t.watched} ч.`
        : t.heard
          ? `Цветок сложился по его суткам: чаще всего он пел в ${t.loud} ч — ${records(t.sung[t.loud])}.`
          : `Голоса его нет, и лепестки сложены. Остались тычинки — его снимки, чаще всего в ${t.watched} ч.`;
    case 'season':
      return t.dayCount === 1
        ? `На пластинке светится его единственный день — ${formatDate(archive, t.first)}.`
        : `На пластинке светятся его дни и часы: с ${formatDate(archive, t.first)} по ${formatDate(archive, t.last)}, больше всего ${formatDate(archive, t.best)} — ${nf.format(t.days[t.best])}.`;
    case 'choir':
      return choirSeats(archive).seats.has(t.species) && t.heard
        ? `В хоре поёт он один: его голос вплавлен в стекло, ${records(t.heard)} голосом.`
        : 'В хоре его нет: вид только снимали, голоса не записано.';
    case 'tail':
      return `На арфе звучит одна его струна: ${records(t.total)} — её высота.`;
    case 'red': {
      const e = redNoteOf(archive, t.species);
      return e
        ? `${warning(e)} ${e.tell}`
        : 'В охранных списках Молдовы, Европы и мира этого вида нет: ему пока ничто не грозит.';
    }
    case 'index':
      return `В бокалах светится его слой: вид есть на ${plural(t.places, 'станции', 'станциях', 'станциях')} из ${all}.`;
    default:
      return '';
  }
}

/** The three numbers under the line, while a species is in hand. */
export function heldFigures(archive: Archive, t: Trace): Array<[string, string]> {
  return [
    [nf.format(t.total), form(t.total, 'запись вида', 'записи вида', 'записей вида')],
    [String(t.places), `из ${archive.stations.length} станций`],
    [String(t.dayCount), `из ${archive.meta.days} дней`],
  ];
}
