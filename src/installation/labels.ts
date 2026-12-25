/**
 * Names pinned to places in the scene. Order is priority: when two would collide
 * on screen the earlier one stays.
 */

import type { ActKey } from './acts';
import { clock, dateOf, formatDate, nf, plural, type Archive } from './data';
import {
  CHOIR_STEP,
  heardOf,
  singerHeight,
  COLUMN_HEIGHT,
  DIAL,
  LIFT,
  PETAL,
  SECTIONS,
  SITE_RU,
  SITE_X,
  moonAt,
  moons,
  strata,
  wineY,
  choirSeats,
  flocks,
  hourAngle,
  petalAt,
  seasonAt,
  stringHeight,
  tailAt,
} from './layouts';
import { GLASS, levelOf } from './glassModel';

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
  note?: string;
  tone?: 'place' | 'lost' | 'quiet';
  /** Where the words prefer to stand; they step aside if that spot is taken. */
  side?: Side;
  /** Or: heights in pixels to float above the point (below it, if negative), best
   *  first, on a hairline. */
  lifts?: number[];
  /** Day of the survey it belongs to: unseen until the summer has got that far. */
  day?: number;
  /** Never step aside: shown there or not at all. */
  stay?: boolean;
  species?: number;
  station?: number;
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
      out.push({ id: 'chateau', at: [x, y + 5.4, z], text: 'Château Purcari', tone: 'place' });
    else if (s.kind === 'village')
      out.push({ id: s.name, at: [x, y + 1.4, z], text: PLACES[s.name] ?? s.name, tone: 'quiet' });
  }
  const [dx, dz] = p.project(46.5395, 29.8895);
  out.push({ id: 'dniester', at: [dx, 0.8, dz], text: 'Днестр', tone: 'quiet' });
  return out;
}

function stations(a: Archive, columns: boolean): Label[] {
  const max = Math.max(...a.stations.map(s => s.total));
  const over = new Map(flocks(a).map(f => [f.station, f.to + 1.6]));
  return a.stations
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => columns || s.total > 30)
    .sort((x, y) => y.s.total - x.s.total)
    .map(({ s, i }) => {
      const [x, z] = a.projection.project(s.lat, s.lng);
      const y = a.projection.ground(s.lat, s.lng);
      // Clear of the birds, or of the lanterns.
      const top = columns
        ? y + LIFT + 0.8 + (s.total / max) * COLUMN_HEIGHT
        : (over.get(i) ?? y + 4);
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
        note: [s.total ? `${nf.format(s.total)} зап.` : 'пусто', columns ? fate : '']
          .filter(Boolean)
          .join(', '),
        tone: columns && s.status === 'lost' ? ('lost' as const) : undefined,
        side: 'above' as const,
        station: i,
      };
    });
}

function dial(a: Archive): Label[] {
  const pin = (minute: number, r: number, y = 0): [number, number, number] => {
    const t = hourAngle(minute);
    return [Math.cos(t) * r, y, Math.sin(t) * r];
  };
  const [rise, set] = a.sun[Math.min(67, a.sun.length - 1)];
  // Over the tip of the longest petal.
  const [tipR, tipY] = petalAt(a.hourly.audio[7] * DIAL.audioStep, PETAL.shut);
  const out: Label[] = [
    {
      id: 'rise',
      at: pin(rise, 29.5),
      text: 'Восход',
      note: clock(rise),
      tone: 'place',
      lifts: [6],
    },
    { id: 'set', at: pin(set, 32.5), text: 'Закат', note: clock(set), tone: 'place', side: 'left' },
    {
      id: 'heard',
      at: pin(7 * 60 + 5, tipR, tipY + 0.6),
      text: 'Услышано',
      note: 'по 10 минут в час',
      lifts: [4, 24],
    },
    {
      id: 'seen',
      at: pin(100, DIAL.outer + 1, 2),
      text: 'Увидено',
      note: 'камеры, без перерыва',
      lifts: [2, 20],
    },
  ];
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
    },
    {
      id: 'cams',
      at: seasonAt(a, 130, 47, 0.6),
      text: 'Только камеры',
      note: 'звук не попал в выгрузку',
      day: 48,
      side: 'right',
      stay: true,
    },
  ];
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

function choir(a: Archive): Label[] {
  const { seats } = choirSeats(a);
  // Names lie on the water in front of their section.
  const sections = SECTIONS.map((s, i): Label => {
    const own = [...seats.values()].filter(x => x.section === i);
    const mean = (pick: 'x' | 'z') => own.reduce((n, x) => n + x[pick], 0) / (own.length || 1);
    const near = Math.max(...own.map(x => x.z));
    return {
      id: `sec${i}`,
      at: [mean('x'), 0, (mean('z') + near) / 2 + 4.6],
      text: s.name,
      tone: 'place',
      side: 'centre',
    };
  });
  const loud = [...seats.values()]
    .sort((x, y) => heardOf(y.species) - heardOf(x.species))
    .slice(0, 12)
    .map(
      (s, i): Label => ({
        id: `sp${s.species.id}`,
        at: [s.x, s.y + 0.9 + heardOf(s.species) * CHOIR_STEP, s.z],
        // Only the three loudest stand clear of the small flocks around them.
        lifts: i < 3 ? [0, 20, 40, 60, 80, 100] : [20, 40, 60, 80, 100],
        text: short(s.species.ru),
        note: nf.format(heardOf(s.species)),
        species: s.species.id,
      })
    );
  return [
    ...sections,
    ...loud,
    {
      id: 'listeners',
      at: [-3.5, 3.4, 14],
      text: 'Слушатели',
      note: `${a.meta.camera} снимков`,
      tone: 'quiet',
      side: 'centre',
    },
  ];
}

function tail(a: Archive): Label[] {
  const pick = (id: number, note?: string, drop?: number): Label => {
    const s = a.species[id];
    // A doubtful species is only there upside down.
    const y = 1 + stringHeight(s);
    const [x, z] = tailAt(a, id);
    return {
      id: `sp${id}`,
      at: [x, drop ? -y : y, z],
      text: s.ru,
      note: note ?? nf.format(s.count),
      species: id,
      tone: drop ? 'lost' : undefined,
      lifts: drop ? [-drop, -drop - 30] : undefined,
    };
  };
  const doubtful = a.species.filter(s => s.doubtful);
  const swan = doubtful.find(s => s.sci === 'Cygnus cygnus');
  const eider = doubtful.find(s => s.sci === 'Somateria mollissima');
  const out = [pick(0), pick(5)];
  if (swan) out.push(pick(swan.id, `${swan.count} — зимний гость, в августе вряд ли`, 58));
  if (eider) out.push(pick(eider.id, 'арктическая утка в степи', 66));
  return [...out, pick(1), pick(2), pick(10), pick(16)];
}

function index(a: Archive): Label[] {
  const own = [...a.sites].sort((x, y) => y.shannon - x.shannon);
  const out: Label[] = own.map(s => ({
    id: s.site,
    at: [SITE_X[s.site] ?? 0, GLASS.height + 2.4, 0],
    text: SITE_RU[s.site] ?? s.site,
    note: `${s.shannon.toFixed(2).replace('.', ',')} при ${plural(s.richness, 'виде', 'видах', 'видах')}`,
    tone: s.site === 'Purcari' ? 'place' : undefined,
    side: 'centre',
  }));
  const first = Math.min(...Object.values(SITE_X));
  for (const n of [1, 2]) {
    out.push({
      id: `mark${n}`,
      at: [first - GLASS.reach, levelOf(n), 0],
      text: String(n),
      tone: 'quiet',
      side: 'left',
    });
  }
  // Thin layers push the names above them up a little, so all of them can be read.
  let floor = 0;
  strata(a)
    .slice(0, 7)
    .forEach(l => {
      floor = Math.max(wineY(a, (l.from + l.to) / 2), floor + 1.5);
      out.push({
        id: `sp${l.species.id}`,
        at: [SITE_X.Purcari + GLASS.reach, floor, 0],
        stay: true,
        text: `${short(l.species.ru)}, ${l.species.camera}`,
        species: l.species.id,
        tone: 'quiet',
      });
    });
  return out;
}

/** What the words must not cover, act by act. */
export function bodiesFor(a: Archive, act: ActKey): Body[] {
  if (act === 'stations') {
    const max = Math.max(...a.stations.map(s => s.total));
    return a.stations.map(s => {
      const [x, z] = a.projection.project(s.lat, s.lng);
      return {
        foot: [x, a.projection.ground(s.lat, s.lng), z],
        height: LIFT + (s.total / max) * COLUMN_HEIGHT,
        girth: 1.05,
      };
    });
  }
  if (act === 'choir') {
    return [...choirSeats(a).seats.values()]
      .filter(s => heardOf(s.species) > 12)
      .map(s => ({
        foot: [s.x, s.y + 0.3, s.z],
        height: singerHeight(s.species),
        girth: 1.5,
      }));
  }
  if (act === 'tail') {
    return a.species.map(s => {
      const [x, z] = tailAt(a, s.id);
      return { foot: [x, 0, z], height: stringHeight(s), girth: 0.3 };
    });
  }
  return [];
}

export function labelsFor(a: Archive, act: ActKey): Label[] {
  switch (act) {
    case 'land':
      return [...places(a), ...stations(a, false)];
    case 'stations':
      return [...stations(a, true), ...places(a)];
    case 'dial':
      return dial(a);
    case 'season':
      return season(a);
    case 'choir':
      return choir(a);
    case 'tail':
      return tail(a);
    case 'index':
      return index(a);
    default:
      return [];
  }
}
