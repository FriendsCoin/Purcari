import { atlas, points } from './atlas';
import { CAST } from './cast';
import { passages } from './passages';
import { solarDay } from './solar';

/**
 * Every kind met on the estate, once, whichever of the two surveys met it: what
 * the recorders heard and what the cameras saw, put together. Four birds are in
 * both, and are one kind each. The sixteen pictures that came in the same file as
 * the voices are not counted: the cameras' own record has them already.
 */
export interface Kind {
  name: string;
  scientific: string;
  guild: string;
  heard: number;
  /** Animals that walked past a camera. */
  seen: number;
  /** Both. */
  count: number;
  hourly: number[];
  /** Share of it between nine in the evening and dawn. */
  nocturnality: number;
  /** The day it was first met, as the calendar has it. */
  first: string;
  /** Where it was met, as indices into `PLACES`, and where most. */
  places: number[];
  home: number;
  /** Not built for sitting on a shoot: it stays on the ground under it. */
  grounded: boolean;
}

const cameras = passages.cameras.map(({ lon, lat, code }) => ({ lon, lat, code }));

/** For each recorder, the camera that hung on the same post. */
const POST_OF = atlas.stations.map(station => {
  const off = cameras.map(c => Math.hypot(c.lon - station.lon, c.lat - station.lat));
  return off.indexOf(Math.min(...off));
});

/** The eight posts of both surveys, by the name of the recorder where there was one. */
export const PLACES: string[] = cameras.map(({ code }, i) => {
  const station = atlas.stations.find(s => s.heard > 0 && POST_OF[s.id] === i);
  return (station?.code ?? code).toUpperCase();
});

/** What is too heavy for a shoot, or was never in a tree. */
const AFOOT = new Set([
  'Canis aureus',
  'Sus scrofa',
  'Meles meles',
  'Capreolus capreolus',
  'Equus caballus',
  'Felis catus',
  'Felis silvestris',
]);

function gather(): Kind[] {
  const found = new Map<string, Kind & { at: number[] }>();
  const kind = (scientific: string, name: string, guild: string, grounded: boolean) => {
    let it = found.get(scientific);
    if (!it) {
      it = {
        name,
        scientific,
        guild,
        heard: 0,
        seen: 0,
        count: 0,
        hourly: new Array<number>(24).fill(0),
        nocturnality: 0,
        first: '',
        places: [],
        home: 0,
        grounded,
        at: cameras.map(() => 0),
      };
      found.set(scientific, it);
    }
    return it;
  };

  for (let i = 0; i < points.voices; i += 1) {
    const { scientific, name, grounded } = CAST[points.species[i]];
    if (!scientific) continue;
    const it = kind(scientific, name, atlas.species[points.species[i]].guild, grounded);
    it.heard += 1;
    it.hourly[Math.floor(points.minute[i] / 60)] += 1;
    it.at[POST_OF[points.station[i]]] += 1;
    const { date } = atlas.days[points.day[i]];
    if (!it.first || date < it.first) it.first = date;
  }
  const { events } = passages;
  const known = new Map(CAST.map(({ scientific, grounded }) => [scientific, grounded]));
  for (let e = 0; e < events.species.length; e += 1) {
    const { scientific, fr } = passages.species[events.species[e]];
    const low = AFOOT.has(scientific) || (known.get(scientific) ?? false);
    const it = kind(scientific, fr, 'mammal', low);
    it.seen += events.count[e];
    it.hourly[Math.floor(events.minute[e] / 60)] += events.count[e];
    it.at[events.camera[e]] += events.count[e];
    const { date } = passages.days[events.day[e]];
    if (!it.first || date < it.first) it.first = date;
  }
  return [...found.values()]
    .map(({ at, ...it }) => {
      const count = it.heard + it.seen;
      const night = it.hourly.reduce((sum, n, h) => (h >= 21 || h < 6 ? sum + n : sum), 0);
      return {
        ...it,
        count,
        nocturnality: night / count,
        places: at.flatMap((n, i) => (n > 0 ? [i] : [])),
        home: at.indexOf(Math.max(...at)),
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** The most met first. */
export const KIND: Kind[] = gather();

/** A kind by any of the names the chapters know it by, or -1. */
export function kindNamed(name: string | null): number {
  if (!name) return -1;
  const scientific =
    CAST.find(each => each.name === name)?.scientific ??
    passages.species.find(each => each.fr === name)?.scientific;
  return KIND.findIndex(each => each.scientific === scientific);
}

export interface Meeting {
  /** Index into `KIND`. */
  kind: number;
  /** Before sunrise or after sunset, on the day it was. */
  dark: boolean;
}

/** One to a voice and one to an animal that walked past, in the order they came. */
export function meetings(): Meeting[] {
  const { lat, lon } = atlas.meta.origin;
  const indexOf = new Map(KIND.map(({ scientific }, i) => [scientific, i]));
  const all: Meeting[] = [];
  const suns = atlas.days.map(({ date }) => solarDay(date, lat, lon));
  for (let i = 0; i < points.voices; i += 1) {
    const kind = indexOf.get(CAST[points.species[i]].scientific ?? '');
    const sun = suns[points.day[i]];
    const minute = points.minute[i];
    if (kind !== undefined) all.push({ kind, dark: minute < sun.sunrise || minute > sun.sunset });
  }
  const { events } = passages;
  const later = passages.days.map(({ date }) => solarDay(date, lat, lon));
  for (let e = 0; e < events.species.length; e += 1) {
    const kind = indexOf.get(passages.species[events.species[e]].scientific);
    const sun = later[events.day[e]];
    const minute = events.minute[e];
    if (kind === undefined) continue;
    for (let n = 0; n < events.count[e]; n += 1)
      all.push({ kind, dark: minute < sun.sunrise || minute > sun.sunset });
  }
  return all;
}
