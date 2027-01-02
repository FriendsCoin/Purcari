/**
 * Names pinned to places in the scene. Order is priority: when two would collide
 * on screen the earlier one stays.
 */

import { ACTS, type ActKey } from './acts';
import { clock, dateOf, formatDate, nf, plural, skyOf, type Archive } from './data';
import { ISLETS } from './herd';
import {
  harvest,
  CHOIR_STEP,
  choirSeats,
  choirNames,
  DIAL,
  flocks,
  HARP,
  VIAL,
  harpTo,
  heardOf,
  hourAngle,
  moonAt,
  moons,
  pegAt,
  petalAt,
  poseOf,
  seasonAt,
  SECTIONS,
  singerHeight,
  stringHeight,
  stringPeg,
  tailAt,
} from './layouts';
import { lanternsOf } from './aloft';
import { CLIPS } from './film/clips';
import { PLACES as PLACES_OF_FILM } from './film/places';
import { standsIn } from './film/stand';
import { fireNear, firesOf, lifeOf, onAnimal } from './rareModel';
import { traceOf } from './held';
import { leftOf, redOf } from './red';
import { PLINTH, ZONES, heartOf } from './zones';

export type Side = 'right' | 'left' | 'above' | 'centre';

/** A lit column. Words may stand beside or on top of one, never across it. */
export interface Body {
  foot: [number, number, number];
  height: number;
  girth: number;
}

export interface Label {
  id: string;
  at: [number, number, number];
  text: string;
  /** What it is called where nothing is written by it: for the keyboard and the reader. */
  spoken?: string;
  note?: string;
  /** The rest of the note, where the page is wide enough for it. */
  more?: string;
  tone?: 'place' | 'lost' | 'quiet' | 'ink';
  /** Where the words prefer to stand; they step aside if that spot is taken. */
  side?: Side;
  /** Instead, or after that spot: heights in pixels to float above the point (below it,
   *  if negative), best first, on a hairline. */
  lifts?: number[];
  /** It flies from that hairline like a flag, to the right of it. */
  flag?: boolean;
  /** Day of the survey it belongs to: unseen until the summer has got that far. */
  day?: number;
  /** Never step aside: shown there or not at all. */
  stay?: boolean;
  species?: number;
  station?: number;
  /** Flock it belongs to: it rides over it wherever that goes. */
  flock?: number;
  /** Or records whose birds it rides on: one of them, for as long as that is in sight. */
  rides?: number[];
  /** Story its point opens into: see `stories.ts`. */
  opens?: string;
}

const PLACES: Record<string, string> = { Purcari: 'Пуркары', Antonești: 'Антонешты' };

const GENITIVE: Record<string, string> = { июнь: 'июня', июль: 'июля', август: 'августа' };
const IN_MONTH: Record<string, string> = { июнь: 'июне', август: 'августе' };

/** The choir is made of voices only; a pheasant's portraits do not sing. */

/** A name without the adjective every field guide starts with. */
const short = (ru: string) => {
  const s = ru.replace(/^(Обыкновенный|Обыкновенная|Европейская) /, '');
  return s[0].toUpperCase() + s.slice(1);
};

function places(a: Archive): Label[] {
  const p = a.projection;
  const out: Label[] = [];
  for (const s of a.landscape?.places ?? []) {
    const [x, z] = p.project(s.lat, s.lng);
    if (Math.abs(x) > p.extent.width * 0.4 || Math.abs(z) > p.extent.depth * 0.42) continue;
    const y = p.ground(s.lat, s.lng);
    if (s.kind === 'winery')
      out.push({
        id: 'chateau',
        at: [x, y + 5.2, z],
        text: 'Château Purcari',
        tone: 'place',
        side: 'above',
        opens: 'chateau',
      });
    else if (s.kind === 'village')
      out.push({ id: s.name, at: [x, y + 1.4, z], text: PLACES[s.name] ?? s.name, tone: 'quiet' });
  }
  // On the water itself, at the reach that shows between the woods from the vines.
  const [dx, dz] = (a.landscape?.rivers ?? [])
    .filter(r => r.kind === 'river')
    .flatMap(r => r.pts.map(([lat, lng]) => p.project(lat, lng)))
    .reduce(
      (best, q) =>
        Math.hypot(q[0] - 35.4, q[1] + 37.7) < Math.hypot(best[0] - 35.4, best[1] + 37.7)
          ? q
          : best,
      p.project(46.5395, 29.8895)
    );
  out.push({ id: 'dniester', at: [dx, 0.8, dz], text: 'Днестр', tone: 'quiet', opens: 'dniester' });
  return out;
}

/** Stations seen over the one in front of them, and on which side there is room. */
const ASIDE: Record<string, Side> = { CT44: 'right', CT48: 'left' };

function stations(a: Archive, columns: boolean): Label[] {
  const over = new Map(flocks(a).map(f => [f.station, f.to + 1.6]));
  return a.stations
    .map((s, i) => ({ s, i }))
    .sort((x, y) => y.s.total - x.s.total)
    .map(({ s, i }) => {
      const [x, z] = a.projection.project(s.lat, s.lng);
      const y = a.projection.ground(s.lat, s.lng);
      // Clear of the birds; or where the lanterns leave the ground.
      const top = columns ? y + 0.35 : (over.get(i) ?? y + (s.total > 30 ? 4 : 1));
      const fate =
        s.status === 'lost'
          ? `потеряна в ${IN_MONTH[s.since ?? ''] ?? s.since}`
          : s.status === 'moved'
            ? 'перенесена в августе'
            : '';
      return {
        id: s.id,
        at: [x, top, z] as [number, number, number],
        text: s.id,
        note: s.total ? `${nf.format(s.total)} зап.` : 'пусто',
        ...(columns && fate ? { more: fate } : {}),
        // By day the great flocks stand before the mist, where only dark words can be read.
        tone: columns
          ? s.status === 'lost'
            ? ('lost' as const)
            : undefined
          : s.total > 50
            ? ('ink' as const)
            : undefined,
        // Two flocks that meet put one name over the other.
        // Over a station are its lanterns: the words go down into the dark under it, or
        // stand aside where another station is there.
        ...(columns
          ? { side: ASIDE[s.id], lifts: [-16, -52, -88] }
          : over.has(i)
            ? { flock: i, lifts: [10, 52] }
            : { side: 'above' as const }),
        station: i,
        opens: `station:${i}`,
      };
    });
}

/** Tubes on the map with others close by: on which side there is room for the words. */
const CROWDED: Record<string, Side> = { CT42: 'left', CT44: 'left', CT43: 'right' };

/** The map: its zones by name, and the stations with what they have. */
function map(a: Archive): Label[] {
  const p = a.projection;
  const own = stations(a, false).map((l): Label => {
    const i = l.station ?? 0;
    const { lat, lng, total } = a.stations[i];
    const [x, z] = p.project(lat, lng);
    return {
      id: l.id,
      at: [x, p.groundAt(x, z) + VIAL.tall + 1.3, z],
      text: l.id,
      note: total ? nf.format(total) : 'пусто',
      tone: a.stations[i].status === 'lost' && !total ? 'lost' : undefined,
      side: CROWDED[l.id],
      lifts: [8, 34],
      station: i,
      opens: l.opens,
    };
  });
  const zones = ZONES.flatMap((z, i): Label[] => {
    const at = heartOf(a, i);
    return at
      ? [
          {
            id: `zone${i}`,
            at: [at[0], p.groundAt(...at) + 0.8, at[1]],
            text: z.name,
            tone: 'place',
            side: 'above',
            opens: `zone:${i}`,
          },
        ]
      : [];
  });
  // The bar let into the southern side of the table.
  const { width, depth } = p.extent;
  const bar: Label = {
    id: 'km',
    at: [-width / 2 + 3 + p.metresToUnits(1000) / 2, 3.3 - PLINTH, depth / 2 + 0.1],
    text: '1 км',
    tone: 'quiet',
    side: 'centre',
  };
  return [...own.slice(0, 5), ...zones, ...own.slice(5), bar];
}

/** What to ask: who it is, how many are left, and how grave it all is. */
function red(a: Archive, page: number, tall: boolean): Label[] {
  const all = redOf(a);
  const e = all[page] ?? all[0];
  const { species } = e;
  const { head, ask } = lifeOf(species.sci);
  const fires = firesOf(e);
  const side = head[0] < 0 ? -1 : 1;
  const pins: Label[] = [
    {
      id: 'who',
      at: onAnimal(species.sci, ...(ask ?? ([head[0] + 0.1 * side, head[1] + 0.09] as const))),
      text: 'Кто это',
      opens: `species:${species.id}`,
    },
  ];
  if (fires)
    pins.push({
      id: 'fires',
      at: fireNear(fires, tall ? [-6.5, 10.4] : [9.4, 2.6]),
      text:
        fires.of === 'share'
          ? `Осталось ${e.fell ? 'не больше ' : ''}${fires.lit} из 100`
          : `В стране ${leftOf(e)}`,
      opens: `fires:${species.id}`,
    });
  pins.push({
    id: 'grave',
    at: onAnimal(species.sci, -0.2 * side, 0.03),
    text: '',
    spoken: 'Насколько всё серьёзно',
    opens: 'grave',
  });
  return tall ? pins.slice(0, 2) : pins;
}

/** Three things to ask at the château: the house, the birds over it, the eyes by it. */
function estate(a: Archive): Label[] {
  const birds: number[] = [];
  for (let i = 0; i < a.count; i += 1) if (a.src[i] === 0 && i % 331 === 7) birds.push(i);
  return [
    // Over the stepped gable: the flock goes round the tower.
    { id: 'house', at: [-0.6, 12, 2], text: 'Усадьба', lifts: [6, 30], opens: 'house' },
    {
      id: 'flock',
      at: [9, 24, -6],
      text: 'Стая голосов',
      lifts: [8, 36],
      opens: 'flock',
      rides: birds,
    },
    { id: 'eyes', at: [1.5, 1.7, 20], text: 'Глаза в траве', lifts: [14, 40], opens: 'eyes' },
  ];
}

function dial(a: Archive, held: number, tall: boolean): Label[] {
  const pin = (minute: number, r: number, y = 0): [number, number, number] => {
    const t = hourAngle(minute);
    return [Math.cos(t) * r, y, Math.sin(t) * r];
  };
  const [rise, set] = skyOf(a);
  // Over the tip of the longest petal: with a species in hand that is its loudest hour.
  const mine = held >= 0 ? traceOf(a, held) : null;
  const loud = mine ? mine.loud : 7;
  const [tipR, tipY] = petalAt(
    (mine ? Math.max(...a.hourly.audio) : a.hourly.audio[7]) * DIAL.audioStep,
    poseOf(tall).shut
  );
  const out: Label[] = [
    {
      id: 'rise',
      at: pin(rise, 29.5),
      text: 'Восход',
      note: clock(rise),
      tone: 'place',
      lifts: [6],
      opens: 'rise',
    },
    {
      id: 'set',
      at: pin(set, 32.5),
      text: 'Закат',
      note: clock(set),
      tone: 'place',
      side: 'left',
      opens: 'set',
    },
  ];
  if (loud >= 0)
    out.push({
      id: 'heard',
      at: pin(loud * 60 + 5, tipR, tipY + 0.6),
      text: mine ? 'Его голос' : 'Услышано',
      note: mine ? `чаще всего в ${loud} ч` : 'по 10 минут в час',
      // An open flower brings this point down beside the numbers of the hours.
      lifts: tall ? [38, 58] : [4, 24],
      opens: 'heard',
    });
  if (!mine || mine.seen)
    out.push({
      id: 'seen',
      at: pin(mine ? mine.watched * 60 + 30 : 100, DIAL.outer + 1, 2),
      text: mine ? 'Его снимки' : 'Увидено',
      note: mine ? `чаще всего в ${mine.watched} ч` : 'камеры, без перерыва',
      lifts: [2, 20],
      opens: 'seen',
    });
  for (let h = 0; h < 24; h += 3) {
    out.push({
      id: `h${h}`,
      at: pin(h * 60, 15.1),
      text: `${String(h).padStart(2, '0')}`,
      tone: 'quiet',
      side: 'centre',
    });
  }
  return out;
}

function season(a: Archive): Label[] {
  const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });
  const [from, to] = a.meta.acousticSpan;
  // Along the evening side, where the turns come out from under the moons.
  const evening = 1375;
  const out: Label[] = [
    {
      id: 'sound',
      at: seasonAt(a, 1130, a.meta.days + 2, 2.5),
      text: 'Здесь есть звук',
      note: `${formatDate(a, from)} – ${formatDate(a, to)}`,
      day: to,
      tone: 'place',
      side: 'left',
      stay: true,
      opens: 'sound',
    },
    {
      id: 'cams',
      at: seasonAt(a, 130, 47, 0.6),
      text: 'Только камеры',
      note: 'звук не попал в выгрузку',
      day: 48,
      side: 'right',
      stay: true,
      opens: 'cams',
    },
  ];
  // The hours stand round it as on the dial; noon is under water.
  for (const h of [0, 6, 18]) {
    out.push({
      id: `h${h}`,
      at: seasonAt(a, h * 60, a.meta.days + (h ? 11 : 10) - h / 24, 0.5),
      text: String(h).padStart(2, '0'),
      day: a.meta.days - 1,
      tone: 'quiet',
      side: 'centre',
    });
  }
  for (const q of moons(a)) {
    if (q.phase !== 0.5) continue;
    out.push({
      id: `moon${Math.round(q.day)}`,
      at: moonAt(a, q.day),
      text: 'Полнолуние',
      note: formatDate(a, Math.floor(q.day)),
      day: q.day,
      tone: 'quiet',
      stay: true,
      opens: `moon:${Math.floor(q.day)}`,
    });
  }
  a.daily.forEach((d, i) => {
    if (d.date.endsWith('-01')) {
      out.push({
        id: d.date,
        at: seasonAt(a, evening, i, 0.4),
        day: i,
        text: `1 ${GENITIVE[month.format(dateOf(a, i))] ?? ''}`,
        tone: 'quiet',
        side: 'left',
        stay: true,
      });
    }
  });
  return out;
}

/** «Золотистая щурка» is «Щурка». */
const noun = (name: string) => {
  const word = name.slice(name.lastIndexOf(' ') + 1);
  return word[0].toUpperCase() + word.slice(1);
};

function choir(a: Archive, held: number, tall: boolean): Label[] {
  const seats = choirSeats(a);
  const act = ACTS.find(x => x.key === 'choir')!;
  const names = choirNames(a, ((tall && act.tall) || act.shot).eye);
  const sections = SECTIONS.map(
    (s, i): Label => ({
      id: `sec${i}`,
      at: names[i],
      text: s.name,
      tone: 'place',
      side: 'centre',
    })
  );
  // With a species in hand only its own singer is named, however small.
  const loud = [...seats.values()]
    .sort((x, y) => heardOf(y.species) - heardOf(x.species))
    .filter((s, i) => (held < 0 ? i < 12 : s.species.id === held))
    .map(
      (s, i): Label => ({
        id: `sp${s.species.id}`,
        at: [s.x, s.y + 0.9 + heardOf(s.species) * CHOIR_STEP, s.z],
        // Only the three loudest stand clear of the small flocks around them.
        lifts: i < 3 ? [0, 20, 40, 60, 80, 100] : [20, 40, 60, 80, 100, 120, 140],
        // Upright there is room for what it is, not for which.
        text: tall ? noun(s.species.ru) : short(s.species.ru),
        note: nf.format(heardOf(s.species)),
        species: s.species.id,
        // The rest open to a hand on the glass itself.
        ...(i < 5 ? { opens: `species:${s.species.id}` } : {}),
      })
    );
  return [
    ...sections,
    ...loud,
    {
      id: 'listeners',
      at: [ISLETS[0][0], 3.2, ISLETS[0][1]],
      text: 'Слушатели',
      note: `${a.meta.camera} снимков`,
      tone: 'quiet',
      side: 'above',
      opens: 'listeners',
    },
  ];
}

function tail(a: Archive, held = -1): Label[] {
  const over = (id: number) => stringPeg(a, id);
  const pick = (id: number, note = nf.format(a.species[id].count)): Label => ({
    id: `sp${id}`,
    at: over(id),
    text: a.species[id].ru,
    note,
    species: id,
    opens: `species:${id}`,
  });
  // With a species in hand the one string that sounds is the one that is named.
  if (held >= 0) return [pick(held, plural(a.species[held].count, 'запись', 'записи', 'записей'))];
  const alone = a.species.filter(s => s.count === 1);
  const odd = a.species.find(s => s.sci === 'Cygnus cygnus');
  // The neck falls to the right: a name flies over it on that side, clear of the leaves.
  const flag = (id: number, lifts: number[]): Label => ({ ...pick(id), lifts, flag: true });
  const out: Label[] = [
    // The tallest string is tied under the bend: its name goes over the top.
    {
      ...pick(0, plural(a.species[0].count, 'запись', 'записи', 'записей')),
      text: short(a.species[0].ru),
      lifts: [58, 84, 40, 26],
    },
    {
      id: 'alone',
      // They are the inner turns of the scroll; the words stand clear of the outer one.
      at: over(alone.reduce((top, s) => (pegAt(a, s.id)[1] > pegAt(a, top.id)[1] ? s : top)).id),
      text: `Ещё ${plural(alone.length, 'вид', 'вида', 'видов')}`,
      note: 'по одной записи',
      lifts: [92, 118, 22],
      opens: 'alone',
    },
    flag(5, [98, 78, 44, 26]),
  ];
  if (odd)
    out.push({
      ...pick(odd.id, 'сомнительно: зимний гость'),
      tone: 'lost',
      lifts: [58, 92, 30],
    });
  return [...out, flag(1, [66, 42, 30]), flag(10, [58, 78, 40]), flag(2, [86, 64, 40])];
}

function index(a: Archive): Label[] {
  return harvest(a).map((m): Label => {
    const { id } = a.stations[m.station];
    return {
      id,
      // Under the lowest berry, where a tag would hang.
      at: [m.x, m.tip - 0.6, m.z],
      text: id,
      note: m.kinds ? plural(m.kinds, 'вид', 'вида', 'видов') : 'пусто',
      tone: m.kinds ? undefined : 'lost',
      lifts: [-4, -30, -58],
      opens: `bunch:${m.station}`,
    };
  });
}

/** What the words must not cover, act by act. */
export function bodiesFor(a: Archive, act: ActKey): Body[] {
  if (act === 'stations') {
    // Only where they go up, and not where they start: further on there is sky between them.
    return lanternsOf(a)
      .streams.filter((_, i) => a.stations[i].total > 0)
      .map(({ foot: [x, y, z], climb, girth }) => ({
        foot: [x, y + 1.6, z],
        height: climb * 0.4,
        girth: girth * 0.4,
      }));
  }
  if (act === 'choir') {
    return [...choirSeats(a).values()]
      .filter(s => heardOf(s.species) > 12)
      .map(s => ({
        foot: [s.x, s.y + 0.3, s.z],
        height: singerHeight(s.species),
        girth: 1.5,
      }));
  }
  if (act === 'tail') {
    const [x, z] = harpTo(HARP.column);
    const trunk: Body = {
      foot: [x, 0, z],
      height: stringHeight(a.species[0]) + HARP.crown,
      girth: 1.7,
    };
    return [
      trunk,
      ...a.species.map((s): Body => {
        const [sx, sz, foot] = tailAt(a, s.id);
        const tall = stringHeight(s);
        // Over the end of a string are the neck and its leaf.
        return { foot: [sx, foot, sz], height: tall + 1.1 + tall * 0.06, girth: 0.3 };
      }),
    ];
  }
  return [];
}

/** While the film goes through a scene with the valley in it: where its frame was taken. */
export function takenAt(a: Archive, act: ActKey, clip: number): Label[] {
  const camera = CLIPS[clip]?.camera;
  const stand = camera ? standsIn(a, act, camera) : null;
  if (!stand) return [];
  const [x, y, z] = stand.at;
  return [
    {
      id: 'taken',
      at: [x, y + 0.15, z],
      text: camera,
      note: PLACES_OF_FILM[camera].name,
      tone: 'place',
      lifts: [-22, -52],
    },
  ];
}

/** The names of a scene; with a species in hand the stations say how much of it they have. */
export function labelsFor(a: Archive, act: ActKey, held = -1, tall = false, page = 0): Label[] {
  if (act === 'red') return red(a, page, tall);
  const all = namesFor(a, act, held, tall);
  if (held < 0) return all;
  const { stations: own } = traceOf(a, held);
  const bunch = new Map(a.stations.map((s, i) => [s.id, i]));
  return all.map(l => {
    const i = l.station ?? (act === 'index' ? bunch.get(l.id) : undefined);
    if (i === undefined) return l;
    return {
      ...l,
      note: own[i]
        ? `${nf.format(own[i])} из ${nf.format(a.stations[i].total)} зап.`
        : 'не записан',
      more: undefined,
      tone: own[i] ? l.tone : (l.tone ?? 'quiet'),
    };
  });
}

function namesFor(a: Archive, act: ActKey, held: number, tall: boolean): Label[] {
  switch (act) {
    case 'estate':
      return estate(a);
    case 'land':
      return [...places(a), ...stations(a, false)];
    case 'map':
      return map(a);
    case 'stations':
      return [...stations(a, true), ...places(a)];
    case 'dial':
      return dial(a, held, tall);
    case 'season':
      return season(a);
    case 'choir':
      return choir(a, held, tall);
    case 'tail':
      return tail(a, held);
    case 'index':
      return index(a);
    default:
      return [];
  }
}
