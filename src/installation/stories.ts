/**
 * What there is to read in a scene, and where. A story belongs to a point of it: a bird,
 * a station, a turn of the summer. Opened, it blooms there: rays round the point are its
 * figures, and a few words stand beside them. Every number is counted from the archive.
 */

import type { ActKey } from './acts';
import {
  clock,
  formatDate,
  nf,
  plural,
  skyOf,
  type Archive,
  type Species,
  type Station,
} from './data';
import { choirSeats, harvest, isRed, singerHeight, stringHeight, tailAt } from './layouts';
import { firesOf } from './rareModel';
import { CATEGORY, leftOf, redNoteOf, redOf, warning, type Category } from './red';
import { INK, hourColor } from './theme';

export type P3 = [number, number, number];

export interface Beam {
  /** 0–1, how long. */
  size: number;
  /** Linear colour. */
  tone: P3;
  /** What it says when a hand is on it. */
  says: string;
}

export interface Story {
  key: string;
  name: string;
  /** The Latin name, or a line about the place. */
  also?: string;
  latin?: boolean;
  tell: string;
  /** Something to be wary of, or to be careful with. */
  doubt?: string;
  rare?: string;
  beams: Beam[];
  /** The beams are the 24 hours of a day, midnight away from the reader. */
  hours?: boolean;
  /** Beam that is this very one. */
  lit?: number;
  /** Who can be heard and singled out here. */
  species?: number;
  station?: number;
  record?: number;
  /** Leads on to the page about the work. */
  leads?: 'notes';
  /** It is told by the photographs themselves. */
  photos?: true;
  /** Its words go to the left of it where they can: on the right they would lie on the picture. */
  left?: boolean;
  /** They may lie on a pale page, and need a deeper dusk under them. */
  pale?: true;
}

const tones = {
  ember: hexTone(INK.ember),
  lamp: hexTone('#ffc46b'),
  river: hexTone('#8fd0e8'),
  wax: hexTone('#d8402f'),
};
function hexTone(hex: string): P3 {
  const c = hourColor(0).clone().set(hex);
  return [c.r, c.g, c.b];
}
const hourTone = (h: number): P3 => {
  const c = hourColor(h + 0.5);
  return [c.r, c.g, c.b];
};

const voices = (n: number) => plural(n, 'голос', 'голоса', 'голосов');
const shots = (n: number) => plural(n, 'снимок', 'снимка', 'снимков');
const kinds = (n: number) => plural(n, 'вид', 'вида', 'видов');
/** «Одна из 241 записи», but «из 242 записей». */
const outOf = (n: number, one: string, many: string) =>
  `${nf.format(n)} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
const both = (heard: number, seen: number) =>
  [heard && voices(heard), seen && shots(seen)].filter(Boolean).join(' и ');
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const top = (list: number[]) => list.indexOf(Math.max(...list));

/** A day as 24 beams, from what was heard and what was seen in each hour. */
function dayOf(heard: number[], seen: number[]): Beam[] {
  const most = Math.max(1, ...heard.map((n, h) => n + seen[h]));
  const silent = heard.every(n => !n);
  return heard.map((n, h) => ({
    size: (n + seen[h]) / most,
    tone: silent || (!n && seen[h]) ? tones.ember : hourTone(h),
    says: `${clock(h * 60)}: ${both(n, seen[h]) || 'тихо'}`,
  }));
}

interface Tally {
  heard: number[];
  seen: number[];
  /** Records of each species. */
  own: Map<number, number>;
  stations: Map<number, number>;
}
/** Everything a set of records adds up to. */
function tally(a: Archive, passes: (i: number) => boolean): Tally {
  const t: Tally = {
    heard: new Array(24).fill(0),
    seen: new Array(24).fill(0),
    own: new Map(),
    stations: new Map(),
  };
  for (let i = 0; i < a.count; i += 1) {
    if (!passes(i)) continue;
    (a.src[i] === 1 ? t.seen : t.heard)[Math.floor(a.minute[i] / 60)] += 1;
    t.own.set(a.sp[i], (t.own.get(a.sp[i]) ?? 0) + 1);
    t.stations.set(a.st[i], (t.stations.get(a.st[i]) ?? 0) + 1);
  }
  return t;
}
const ranked = (m: Map<number, number>) => [...m].sort((x, y) => y[1] - x[1]);
const sum = (list: number[]) => list.reduce((n, x) => n + x, 0);
/** «зеленушка (255), горлица (241)». */
const names = (a: Archive, own: Map<number, number>, n: number) =>
  ranked(own)
    .slice(0, n)
    .map(([id, k]) => `${lower(a.species[id].ru)} (${nf.format(k)})`)
    .join(', ');

const DOUBT =
  'В августе этой птицы здесь быть не должно. Скорее всего, ошиблась программа распознавания.';
const FEW = 'Этих записей мало: находку нужно подтвердить.';
const aside = (a: Archive, s: Species) => {
  const red = redNoteOf(a, s.id);
  return {
    ...(s.doubtful ? { doubt: DOUBT } : {}),
    ...(red ? { rare: red.sure ? warning(red) : `${warning(red)} ${FEW}` } : {}),
  };
};

function ofSpecies(a: Archive, id: number, key: string): Story {
  const s = a.species[id];
  const t = tally(a, i => a.sp[i] === id);
  const places = ranked(t.stations);
  let tell: string;
  if (s.count === 1) {
    const i = a.sp.indexOf(id);
    tell = `Единственная запись: ${formatDate(a, a.day[i])} в ${clock(a.minute[i])}, станция ${a.stations[a.st[i]].id}.`;
  } else {
    const where =
      places.length === 1
        ? `все на ${a.stations[places[0][0]].id}`
        : `на ${plural(places.length, 'станции', 'станциях', 'станциях')}, больше всего на ${a.stations[places[0][0]].id}`;
    tell = `${both(sum(t.heard), sum(t.seen))}: ${where}. Чаще всего в ${clock(top(s.hours) * 60)}.`;
  }
  return {
    key,
    name: s.ru,
    also: s.sci,
    latin: true,
    tell,
    beams: dayOf(t.heard, t.seen),
    hours: true,
    species: id,
    ...aside(a, s),
  };
}

function ofRecord(a: Archive, i: number, key: string): Story {
  const s = a.species[a.sp[i]];
  const at = a.stations[a.st[i]];
  const story = ofSpecies(a, s.id, key);
  const how = a.src[i] === 1 ? 'Увидено фотоловушкой' : 'Услышано микрофоном';
  return {
    ...story,
    tell: `${how} ${formatDate(a, a.day[i])} в ${clock(a.minute[i])}, станция ${at.id}, ${at.alt} м над морем. ${
      s.count === 1
        ? 'Единственная запись этого вида.'
        : `Одна из ${outOf(s.count, 'записи', 'записей')} вида.`
    }`,
    lit: Math.floor(a.minute[i] / 60),
    record: i,
  };
}

const fate = (s: Station) =>
  s.status === 'lost'
    ? `, потеряна в ${{ июнь: 'июне', июль: 'июле', август: 'августе' }[s.since ?? ''] ?? s.since}`
    : s.status === 'moved'
      ? ', перенесена в августе'
      : '';

function ofStation(a: Archive, id: number, key: string): Story {
  const s = a.stations[id];
  const t = tally(a, i => a.st[i] === id);
  const few = redOf(a).filter(e => t.own.has(e.species.id)).length;
  return {
    key,
    name: `Станция ${s.id}`,
    also: `${s.alt} м над морем${fate(s)}`,
    tell: s.total
      ? `${both(s.audio, s.camera)}, ${kinds(s.richness)}${few ? `, ${few} под охраной` : ''}. Чаще всех ${names(a, t.own, 2)}.`
      : 'Отсюда не пришло ни одной записи.',
    beams: s.total ? dayOf(t.heard, t.seen) : [],
    hours: s.total > 0,
    station: id,
  };
}

/** A bunch: its beams are who was recorded there, the commonest first. */
function ofBunch(a: Archive, station: number, key: string): Story {
  const m = harvest(a).find(x => x.station === station);
  const s = a.stations[station];
  const place = {
    key,
    name: `Станция ${s.id}`,
    also: `${s.alt} м над морем${fate(s)}`,
    station,
  };
  if (!m?.berries.length)
    return { ...place, tell: 'Голая лоза: отсюда не пришло ни одной записи.', beams: [] };
  const [first, second] = m.berries;
  const silent = m.berries.every(b => !b.heard);
  return {
    ...place,
    tell: `${kinds(m.kinds)}, индекс Шеннона ${m.index.toFixed(2).replace('.', ',')}. ${
      silent
        ? 'Голосов отсюда нет ни одного, только снимки: записано здесь мало, а сколько живёт на самом деле, по ним не сказать.'
        : 'Он растёт, когда видов много и ни один не заглушает остальных.'
    } Чаще всех ${lower(first.species.ru)} (${nf.format(first.count)})${second ? ` и ${lower(second.species.ru)} (${nf.format(second.count)})` : ''}.`,
    beams: m.berries.map(b => ({
      size: b.count / first.count,
      tone: isRed(b) ? tones.ember : tones.lamp,
      says: `${b.species.ru}: ${b.count}`,
    })),
  };
}

/** A berry: one species, as one station knew it. */
function ofBerry(a: Archive, station: number, species: number, key: string): Story | null {
  const m = harvest(a).find(x => x.station === station);
  const b = m?.berries.find(x => x.species.id === species);
  if (!b) return null;
  const { id } = a.stations[station];
  const here = tally(a, i => a.sp[i] === species && a.st[i] === station);
  const { count } = b.species;
  return {
    ...ofSpecies(a, species, key),
    tell: `${both(b.heard, b.seen)} на ${id}${
      count > b.count
        ? ` из ${outOf(count, 'записи', 'записей')} вида.`
        : b.count > 1
          ? ': больше вид нигде не записан.'
          : ': единственная запись вида.'
    }`,
    beams: dayOf(here.heard, here.seen),
  };
}

const EARTH = 6371;
/** Kilometres between two places. */
function apart(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * EARTH;
}
const metres = (km: number) => `${nf.format(Math.round(km * 20) * 50)} м`;

/** Days as beams: one network over the whole summer. */
const summerOf = (a: Archive, pick: 'audio' | 'camera'): Beam[] => {
  const most = Math.max(...a.daily.map(d => d[pick]));
  const word = pick === 'audio' ? voices : shots;
  return a.daily.map((d, i) => ({
    size: d[pick] / most,
    tone: pick === 'audio' ? tones.lamp : tones.ember,
    says: `${formatDate(a, i)}: ${d[pick] ? word(d[pick]) : 'ничего'}`,
  }));
};

/** The one-off stories of each scene, by the point they hang on. */
/** Longest for those there are fewest of; for the rest their category has to do. */
const GRAVE: Record<Category, number> = { CR: 1, EN: 0.8, VU: 0.55, NT: 0.34 };

const TOLD: Record<string, (a: Archive, key: string) => Story> = {
  grave: (a, key) => {
    const red = redOf(a);
    const how = (cat: Category) => red.filter(e => e.cat === cat).length;
    return {
      key,
      name: 'Насколько всё серьёзно',
      left: true,
      pale: true,
      tell: `CR — на грани исчезновения: ${kinds(how('CR'))}. EN — под угрозой: ${how('EN')}. VU — уязвимый: ${how('VU')}. NT — близок к уязвимому: ${how('NT')}.`,
      beams: red.map(e => ({
        size: GRAVE[e.cat],
        tone: tones.wax,
        says: `${e.species.ru}: ${CATEGORY[e.cat]}${e.left ? `, ${leftOf(e)}` : ''}`,
      })),
    };
  },
  house: (a, key) => ({
    key,
    name: 'Château Purcari',
    tell: `Винодельня над Днестром. Летом 2025 года на холмах вокруг стояли ${plural(a.stations.length, 'станция', 'станции', 'станций')}: микрофоны слушали птиц, камеры ждали зверей.`,
    beams: dayOf(a.hourly.audio, a.hourly.camera),
    hours: true,
    leads: 'notes',
  }),
  flock: (a, key) => ({
    key,
    name: 'Стая голосов',
    tell: `${voices(a.meta.acoustic)}, и каждый стал птицей. Силуэт, окраска и взмах у ${outOf(a.meta.birds, 'вида', 'видов')} свои. Нажмите на любую, и она назовёт себя.`,
    beams: dayOf(a.hourly.audio, new Array(24).fill(0)),
    hours: true,
  }),
  eyes: (a, key) => {
    const t = tally(a, i => a.src[i] === 1);
    return {
      key,
      name: 'Глаза в траве',
      tell: `Летом 2025 года камеры сделали ${shots(a.meta.camera)}. Чаще всех попадались ${names(a, t.own, 3)}.`,
      beams: [],
      photos: true,
    };
  },
  chateau: (a, key) => {
    const house = a.landscape?.places.find(p => p.kind === 'winery');
    const near = [...a.stations].sort((x, y) =>
      house ? apart(house, x) - apart(house, y) : y.total - x.total
    );
    const most = Math.max(...a.stations.map(s => s.total));
    return {
      key,
      name: 'Château Purcari',
      tell: `Ближе всех к винодельне станция ${near[0].id}${house ? `, до неё ${metres(apart(house, near[0]))}` : ''}: ${plural(near[0].total, 'запись', 'записи', 'записей')} за лето${near[0].total === most ? ', больше, чем где-либо' : ''}.`,
      beams: near.map(s => ({
        size: Math.max(0.05, s.total / most),
        tone: tones.lamp,
        says: `${s.id}${house ? `, ${metres(apart(house, s))}` : ''}: ${plural(s.total, 'запись', 'записи', 'записей')}`,
      })),
    };
  },
  dniester: (a, key) => {
    const up = [...a.stations].sort((x, y) => x.alt - y.alt);
    const last = up[up.length - 1];
    return {
      key,
      name: 'Днестр',
      tell: `От реки склон поднимается к виноградникам. Ниже всех стояла ${up[0].id}, ${up[0].alt} м над морем, выше всех ${last.id}, ${last.alt} м.`,
      beams: up.map(s => ({
        size: s.alt / last.alt,
        tone: tones.river,
        says: `${s.id}: ${s.alt} м`,
      })),
    };
  },
  rise: (a, key) => {
    const h = Math.floor(skyOf(a)[0] / 60);
    const { audio } = a.hourly;
    return {
      key,
      name: 'Восход',
      tell: `За час до него ${voices(audio[h - 1])}, в его час уже ${nf.format(audio[h])}, а в следующий ${nf.format(audio[h + 1])}.`,
      beams: dayOf(audio, new Array(24).fill(0)),
      hours: true,
      lit: h,
    };
  },
  set: (a, key) => {
    const h = Math.floor(skyOf(a)[1] / 60);
    const { audio } = a.hourly;
    const night = tally(a, i => a.src[i] === 0 && (a.minute[i] >= 22 * 60 || a.minute[i] < 4 * 60));
    return {
      key,
      name: 'Закат',
      tell: `Ещё ${voices(audio[h])} в этот час, и птицы смолкают: в следующий только ${nf.format(audio[h + 1])}. Ночью чаще других слышны ${names(a, night.own, 2)}.`,
      beams: dayOf(audio, new Array(24).fill(0)),
      hours: true,
      lit: h,
    };
  },
  heard: (a, key) => {
    const h = top(a.hourly.audio);
    return {
      key,
      name: 'Услышано',
      tell: `Микрофоны включались на первые десять минут каждого часа. Громче всего в ${clock(h * 60)}: ${voices(a.hourly.audio[h])}.`,
      beams: dayOf(a.hourly.audio, new Array(24).fill(0)),
      hours: true,
      lit: h,
    };
  },
  seen: (a, key) => {
    const h = top(a.hourly.camera);
    return {
      key,
      name: 'Увидено',
      tell: `Камеры ждали движения без перерыва. Чаще всего оно было в ${clock(h * 60)}: ${shots(a.hourly.camera[h])}. Днём звери почти не выходят.`,
      beams: dayOf(new Array(24).fill(0), a.hourly.camera),
      hours: true,
      lit: h,
    };
  },
  sound: (a, key) => {
    const [from, to] = a.meta.acousticSpan;
    const all = a.daily.map(d => d.audio);
    const best = top(all);
    return {
      key,
      name: 'Здесь есть звук',
      tell: `${formatDate(a, from)} – ${formatDate(a, to)}, ${voices(sum(all))}. Громче всего ${formatDate(a, best)}: ${nf.format(all[best])}. Раньше птицы тоже пели, но записи не попали в выгрузку.`,
      beams: summerOf(a, 'audio'),
      lit: best,
      left: true,
    };
  },
  cams: (a, key) => {
    const all = a.daily.map(d => d.camera);
    const best = top(all);
    return {
      key,
      name: 'Только камеры',
      tell: `Они работали всё лето и сняли ${plural(sum(all), 'кадр', 'кадра', 'кадров')}. Больше всего ${formatDate(a, best)}: ${nf.format(all[best])}. Дней без единого кадра ${nf.format(all.filter(n => !n).length)}.`,
      beams: summerOf(a, 'camera'),
      lit: best,
    };
  },
  listeners: (a, key) => ({
    ...TOLD.eyes(a, key),
    name: 'Слушатели',
  }),
  alone: (a, key) => {
    const once = a.species.filter(s => s.count === 1);
    const odd = once.filter(s => s.doubtful).length;
    const t = tally(a, i => a.species[a.sp[i]].count === 1);
    return {
      key,
      name: `Ещё ${kinds(once.length)}`,
      tell: `Каждый записан один раз: ${once
        .filter(s => !s.doubtful)
        .slice(0, 4)
        .map(s => lower(s.ru))
        .join(', ')} и другие. В ${odd} из них уверенности нет.`,
      beams: dayOf(t.heard, t.seen),
      hours: true,
    };
  },
};

/** The night of a full moon among all the others: from nine in the evening to five. */
function ofMoon(a: Archive, day: number, key: string): Story {
  const night = new Array(a.meta.days).fill(0);
  for (let i = 0; i < a.count; i += 1) {
    if (a.src[i] !== 1) continue;
    const late = a.minute[i] >= 21 * 60;
    const early = a.minute[i] < 5 * 60;
    const of = late ? a.day[i] : a.day[i] - 1;
    if ((late || early) && of >= 0) night[of] += 1;
  }
  const most = Math.max(...night);
  const usual = (sum(night) / night.length).toFixed(1).replace('.', ',');
  return {
    key,
    name: 'Полнолуние',
    also: `ночь на ${formatDate(a, day + 1)}`,
    tell: `До рассвета камеры сняли ${night[day] ? plural(night[day], 'кадр', 'кадра', 'кадров') : 'ноль кадров'}. Обычная ночь того лета даёт в среднем ${usual}.`,
    beams: night.map((n, i) => ({
      size: n / most,
      tone: tones.ember,
      says: `Ночь на ${formatDate(a, i + 1)}: ${n ? shots(n) : 'ничего'}`,
    })),
    lit: day,
  };
}

/** The lights on the water round a protected species: what one of them stands for. */
function ofFires(a: Archive, id: number, key: string): Story | null {
  const e = redNoteOf(a, id);
  const fires = e && firesOf(e);
  if (!e || !fires) return null;
  const counted = redOf(a).filter(o => o.left);
  const most = Math.max(...counted.map(o => o.left?.to ?? 0));
  const gone = fires.out ? ' Погасшие — те, кого уже нет.' : '';
  const tell =
    fires.of === 'share'
      ? `Сколько их в Молдове, никто не считал. Поэтому огоньков сто, это вся Европа ${e.fell ? 'до спада' : '1980 года'}: горят ${fires.lit}, погасли ${e.fell ? 'не меньше ' : ''}${fires.out}.`
      : `Каждый огонёк — ${fires.of === 'pairs' ? 'одна пара, которая живёт' : 'один зверь, который живёт'} в стране. Красная книга Молдовы насчитала ${leftOf(e)}${e.left?.once ? `, ${e.left.once}` : ''}.${gone}`;
  return {
    key,
    name: 'Огоньки на воде',
    also: e.species.ru,
    left: true,
    pale: true,
    tell,
    beams: counted.map(o => ({
      size: Math.sqrt((o.left?.to ?? 0) / most),
      tone: o === e ? tones.lamp : tones.ember,
      says: `${o.species.ru}: ${leftOf(o)}`,
    })),
  };
}

/** Reads a key such as `species:12`, `record:554`, or the name of a one-off story. */
export function storyOf(a: Archive, key: string): Story | null {
  const story = read(a, key);
  // A figure stays on one line with what it counts.
  return story && { ...story, tell: story.tell.replace(/(\d) (?=[а-я])/g, '$1\u00a0') };
}
function read(a: Archive, key: string): Story | null {
  const [what, id, kind] = key.split(':');
  const n = Number(id);
  if (id === undefined) return TOLD[what]?.(a, key) ?? null;
  if (what === 'species' && a.species[n]) return ofSpecies(a, n, key);
  if (what === 'record' && n < a.count) return ofRecord(a, n, key);
  if (what === 'station' && a.stations[n]) return ofStation(a, n, key);
  if (what === 'fires') return ofFires(a, n, key);
  if (what === 'bunch' && a.stations[n]) return ofBunch(a, n, key);
  if (what === 'berry') return ofBerry(a, n, Number(kind), key);
  if (what === 'moon' && n < a.meta.days) return ofMoon(a, n, key);
  return null;
}

/** Where a story stands that no name in the scene is pinned to; a record flies about. */
export function standOf(a: Archive, act: ActKey, key: string): P3 | null {
  const [what, id, kind] = key.split(':');
  const n = Number(id);
  if (what === 'species' && act === 'choir') {
    const seat = choirSeats(a).get(n);
    return seat ? [seat.x, singerHeight(a.species[n]) + 1.1, seat.z] : null;
  }
  if (what === 'species' && act === 'tail') {
    const [x, z, foot] = tailAt(a, n);
    return [x, foot + stringHeight(a.species[n]) + 1, z];
  }
  if (what === 'bunch' || what === 'berry') {
    const m = harvest(a).find(x => x.station === n);
    if (!m || what === 'bunch') return m ? [m.x, m.tip - 0.6, m.z] : null;
    return m.berries.find(b => b.species.id === Number(kind))?.at ?? null;
  }
  return null;
}
