/**
 * Names pinned to places in the scene. Order is priority: when two would collide
 * on screen the earlier one stays.
 */

import type { ActKey } from './acts';
import { clock, dateOf, formatDate, nf, type Archive } from './data';
import {
  COLUMN_HEIGHT,
  DIAL,
  SEASON,
  SECTIONS,
  SITE_RU,
  SITE_X,
  TAIL,
  choirSeats,
  hourAngle,
  petals,
  seasonY,
  siteRadius,
  tailZ,
} from './layouts';

export interface Label {
  id: string;
  at: [number, number, number];
  text: string;
  note?: string;
  tone?: 'place' | 'lost' | 'quiet';
  align?: 'center' | 'left';
  species?: number;
  station?: number;
}

const PLACES: Record<string, string> = { Purcari: 'Пуркарь', Antonești: 'Антонешты' };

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
  return a.stations
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => columns || s.total > 30)
    .sort((x, y) => y.s.total - x.s.total)
    .map(({ s, i }) => {
      const [x, z] = a.projection.project(s.lat, s.lng);
      const y = a.projection.ground(s.lat, s.lng);
      const top = columns ? 1.6 + (s.total / max) * COLUMN_HEIGHT : 8 + 11 * (s.total / max);
      const fate =
        s.status === 'lost'
          ? `потеряна в ${s.since}е`
          : s.status === 'moved'
            ? 'перенесена в августе'
            : '';
      return {
        id: s.id,
        at: [x, y + top, z] as [number, number, number],
        text: s.id,
        note: [s.total ? `${nf.format(s.total)} зап.` : 'пусто', columns ? fate : '']
          .filter(Boolean)
          .join(', '),
        tone: columns && s.status === 'lost' ? ('lost' as const) : undefined,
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
  const out: Label[] = [
    { id: 'rise', at: pin(rise, 32.5), text: 'Восход', note: clock(rise), tone: 'place' },
    { id: 'set', at: pin(set, 32.5), text: 'Закат', note: clock(set), tone: 'place' },
    {
      id: 'heard',
      at: pin(7 * 60 + 5, DIAL.inner, 12.4),
      text: 'Услышано',
      note: 'по 10 минут в час',
    },
    {
      id: 'seen',
      at: pin(4 * 60 + 5, DIAL.outer + 1, 6),
      text: 'Увидено',
      note: 'камеры, без перерыва',
    },
  ];
  for (let h = 0; h < 24; h += 3) {
    out.push({
      id: `h${h}`,
      at: pin(h * 60, 12.4),
      text: `${String(h).padStart(2, '0')}`,
      tone: 'quiet',
      align: 'center',
    });
  }
  return out;
}

function season(a: Archive): Label[] {
  const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });
  const [from, to] = a.meta.acousticSpan;
  const r = SEASON.radius + 4;
  const out: Label[] = [
    {
      id: 'sound',
      at: [r, seasonY(a, (from + to) / 2), 0],
      text: 'Здесь есть звук',
      note: `${formatDate(a, from)} – ${formatDate(a, to)}`,
      tone: 'place',
    },
    {
      id: 'cams',
      at: [r, seasonY(a, 26), 0],
      text: 'Только камеры',
      note: 'звук за эти недели в выгрузку не попал',
    },
  ];
  a.daily.forEach((d, i) => {
    if (d.date.endsWith('-01')) {
      out.push({
        id: d.date,
        at: [-r, seasonY(a, i), 0],
        text: month.format(dateOf(a, i)),
        tone: 'quiet',
      });
    }
  });
  return out;
}

function choir(a: Archive): Label[] {
  const { seats, arcs } = choirSeats(a);
  const outer = SECTIONS.map(() => ({ r: 0, y: 0 }));
  for (const s of seats.values()) {
    const r = Math.hypot(s.x, s.z);
    if (r > outer[s.section].r) outer[s.section] = { r, y: s.y };
  }
  const sections = SECTIONS.map(
    (s, i): Label => ({
      id: `sec${i}`,
      at: [
        Math.cos(arcs[i]) * (outer[i].r + 3),
        outer[i].y + 3.4,
        -Math.sin(arcs[i]) * (outer[i].r + 3),
      ],
      text: s.name,
      tone: 'place',
      align: 'center',
    })
  );
  const loud = [...seats.values()]
    .sort((x, y) => y.species.count - x.species.count)
    .slice(0, 9)
    .map(
      (s): Label => ({
        id: `sp${s.species.id}`,
        at: [s.x, s.y + 1.9 + s.species.count * 0.036, s.z],
        align: 'center',
        text: short(s.species.ru),
        note: nf.format(s.species.count),
        species: s.species.id,
      })
    );
  return [
    ...sections,
    ...loud,
    {
      id: 'listeners',
      at: [0, 0.6, 24],
      text: 'Слушатели',
      note: `${a.meta.camera} снимков`,
      tone: 'quiet',
      align: 'center',
    },
  ];
}

function tail(a: Archive): Label[] {
  const pick = (id: number, tone?: Label['tone'], note?: string): Label => {
    const s = a.species[id];
    return {
      id: `sp${id}`,
      at: [0, 1.2 + s.count * TAIL.perRecord, tailZ(a, id)],
      text: s.ru,
      note: note ?? nf.format(s.count),
      species: id,
      tone,
    };
  };
  const doubtful = a.species.filter(s => s.doubtful);
  const swan = doubtful.find(s => s.sci === 'Cygnus cygnus');
  const eider = doubtful.find(s => s.sci === 'Somateria mollissima');
  const out = [pick(0), pick(5)];
  if (swan) out.push(pick(swan.id, 'lost', `${swan.count} — зимний гость, в августе вряд ли`));
  if (eider) out.push(pick(eider.id, 'lost', 'арктическая утка в степи'));
  return [...out, pick(1), pick(2), pick(10), pick(16)];
}

function index(a: Archive): Label[] {
  const home = a.sites.find(s => s.site === 'Purcari');
  const reach = home ? siteRadius(home) : 11;
  const out: Label[] = a.sites.map(s => ({
    id: s.site,
    at: [SITE_X[s.site] ?? 0, siteRadius(s) + 2.6, 0],
    text: SITE_RU[s.site] ?? s.site,
    note: `${s.shannon.toFixed(2).replace('.', ',')} · ${s.richness} видов`,
    tone: s.site === 'Purcari' ? 'place' : undefined,
    align: 'center',
  }));
  petals(a)
    .slice(0, 8)
    .forEach(p => {
      const r = 1.6 + (reach - 1.6) * (0.25 + 0.75 * p.share) + 0.6;
      out.push({
        id: `sp${p.species.id}`,
        at: [SITE_X.Purcari + Math.cos(p.angle) * r, Math.sin(p.angle) * r, 1],
        text: short(p.species.ru),
        note: String(p.species.camera),
        species: p.species.id,
        tone: 'quiet',
      });
    });
  return out;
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
