/**
 * What the ground of the estate is, zone by zone, and who was recorded within hearing of it.
 *
 * The vines and the houses are OpenStreetMap's, parcel by parcel; all the ground between
 * them is cut from ESA WorldCover 2021 by `scripts/bake/cover.py`. The areas are counted
 * from those outlines. A microphone of this kind hears a songbird some hundred metres off,
 * so a station speaks for every zone that begins within a hundred metres of it, and mostly
 * for more than one.
 */

import type { Archive, GeoShape } from './data';
import { redOf } from './red';

export type ZoneKey = 'vines' | 'fields' | 'steppe' | 'wood' | 'water' | 'homes';
type P2 = [number, number];

export interface Zone {
  key: ZoneKey;
  name: string;
  /** What it is a zone of, in one sentence. */
  tell: string;
  /** Its colour, for the page: what it is made of on the map, as it looks under the lamp. */
  tone: string;
}

/** The vines first, and then what lies round them. */
export const ZONES: Zone[] = [
  {
    key: 'vines',
    name: 'Виноградники',
    tell: 'Лозы на склонах вокруг усадьбы, участок за участком, и несколько садов.',
    tone: '#a8294a',
  },
  {
    key: 'fields',
    name: 'Поля',
    tell: 'Пашня на плато и в пойме Днестра: самая большая зона карты.',
    tone: '#d9ab62',
  },
  {
    key: 'steppe',
    name: 'Степь и луга',
    tell: 'Нераспаханные склоны, межи и пойменные луга: трава, шиповник, тёрн.',
    tone: '#b9b58c',
  },
  {
    key: 'wood',
    name: 'Лес и посадки',
    tell: 'Лесистая балка между виноградниками, лесополосы и пойменный лес.',
    tone: '#5f8a48',
  },
  {
    key: 'water',
    name: 'Вода',
    tell: 'Днестр, пруды, ручьи и канавы.',
    tone: '#5c83d2',
  },
  {
    key: 'homes',
    name: 'Усадьба и село',
    tell: 'Винодельня и Пуркары: дома, дворы и сады при них.',
    tone: '#e39a72',
  },
];

export const zoneIndex = (key: ZoneKey) => ZONES.findIndex(z => z.key === key);

/** Metres a station is taken to hear. */
export const EARSHOT = 100;
/** As many stations as the map has room for in its shaders. */
export const STATIONS = 10;
/** Down from the lowest ground of the map to the foot of its table, scene units. */
export const PLINTH = 5.4;
/** Width a stream is drawn at, metres: wider than it is, to be seen. */
const STREAM = 14;

export interface Parcel {
  zone: number;
  /** Ground of its own, or a thing that stands on it. */
  kind: 'ground' | 'house' | 'stream';
  /** Outline in scene units, not closed, and then its holes, turning the other way. */
  rings: P2[][];
  /** Middle of it. */
  x: number;
  z: number;
  /** Square units. */
  area: number;
}

export interface ZoneFacts {
  /** Hectares. */
  area: number;
  /** Stations within hearing, those with most records first. */
  stations: number[];
  records: number;
  species: number;
  /** Species of the red lists among them, by their place in the book. */
  red: number[];
}

const areaOf = (r: P2[]) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1)
    a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
};

function inside(r: P2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
    const [xi, zi] = r[i];
    const [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}
/** Whether a point is on a parcel, and not in a hole of it. */
export const within = ({ rings: [outer, ...holes] }: Parcel, x: number, z: number) =>
  inside(outer, x, z) && !holes.some(r => inside(r, x, z));

/** Distance from a point to the nearest side of a parcel. */
function edge({ rings }: Parcel, x: number, z: number): number {
  let best = Infinity;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const [ax, az] = r[j];
      const [bx, bz] = [r[i][0] - ax, r[i][1] - az];
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))
      );
      best = Math.min(best, Math.hypot(x - ax - bx * t, z - az - bz * t));
    }
  return best;
}
/** Distance from a point to a parcel, 0 on it. */
const gap = (q: Parcel, x: number, z: number) => (within(q, x, z) ? 0 : edge(q, x, z));

/** What is left of an outline inside the map's own edges. */
function clip(ring: P2[], hx: number, hz: number): P2[] {
  const sides: Array<(p: P2) => number> = [
    ([x]) => x + hx,
    ([x]) => hx - x,
    ([, z]) => z + hz,
    ([, z]) => hz - z,
  ];
  return sides.reduce<P2[]>((r, into) => {
    const out: P2[] = [];
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      const [a, b] = [into(p), into(q)];
      if (a >= 0) out.push(p);
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    return out;
  }, ring);
}

/** Without points on top of one another, and turning the way it is told to. */
function tidy(ring: P2[], way: 1 | -1): P2[] {
  const out = ring.filter((p, i) => {
    const q = ring[(i + ring.length - 1) % ring.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02;
  });
  return areaOf(out) * way < 0 ? out.reverse() : out;
}

/** A line given a width on the ground. */
function band(line: P2[], width: number): P2[] {
  const left: P2[] = [];
  const right: P2[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    left.push([p[0] + (nx * width) / 2, p[1] + (nz * width) / 2]);
    right.push([p[0] - (nx * width) / 2, p[1] - (nz * width) / 2]);
  });
  return [...left, ...right.reverse()];
}

export interface Plan {
  parcels: Parcel[];
  facts: ZoneFacts[];
  /** Half the map, east to west and north to south. */
  half: P2;
}

const known = new WeakMap<Archive, Plan>();

/** The whole map, once. */
export function planOf(archive: Archive): Plan {
  const had = known.get(archive);
  if (had) return had;
  const { landscape: land, projection: p } = archive;
  const half: P2 = [p.extent.width / 2, p.extent.depth / 2];
  const parcels: Parcel[] = [];
  const line = (pts: GeoShape['pts']): P2[] => pts.map(([lat, lng]) => p.project(lat, lng));
  const lay = (key: ZoneKey, kind: Parcel['kind'], [outer, ...holes]: P2[][], least = 0.02) => {
    const ring = tidy(clip(outer, ...half), 1);
    const cut = holes.map(r => tidy(r, -1)).filter(r => r.length > 2);
    const area = [ring, ...cut].reduce((a, r) => a + (r.length > 2 ? areaOf(r) : 0), 0);
    if (area < least) return;
    const n = ring.length;
    parcels.push({
      zone: zoneIndex(key),
      kind,
      rings: [ring, ...cut],
      x: ring.reduce((a, q) => a + q[0], 0) / n,
      z: ring.reduce((a, q) => a + q[1], 0) / n,
      area,
    });
  };
  if (land) {
    land.cover?.forEach(c => lay(c.kind, 'ground', c.rings.map(line)));
    land.vineyards.forEach(s => lay('vines', 'ground', [line(s.pts)]));
    land.rivers
      .filter(r => r.kind !== 'river')
      .forEach(r => lay('water', 'stream', [band(line(r.pts), p.metresToUnits(STREAM))]));
    land.buildings.forEach(s => lay('homes', 'house', [line(s.pts)], 0));
  }
  const made: Plan = { parcels, half, facts: factsOf(archive, parcels) };
  known.set(archive, made);
  return made;
}

function factsOf(archive: Archive, parcels: Parcel[]): ZoneFacts[] {
  const { projection: p, stations } = archive;
  const hectare = p.metresToUnits(100) ** 2;
  const reach = p.metresToUnits(EARSHOT);
  return ZONES.map((_, zone) => {
    const own = parcels.filter(q => q.zone === zone && q.kind !== 'house');
    const near = stations
      .map((s, i) => ({ i, s, at: p.project(s.lat, s.lng) }))
      .filter(({ at }) => own.some(q => gap(q, ...at) <= reach))
      .sort((a, b) => b.s.total - a.s.total)
      .map(({ i }) => i);
    const kinds = new Set<number>();
    let records = 0;
    for (let i = 0; i < archive.count; i += 1)
      if (near.includes(archive.st[i])) {
        records += 1;
        kinds.add(archive.sp[i]);
      }
    return {
      area: own.reduce((n, q) => n + q.area, 0) / hectare,
      stations: near,
      records,
      species: kinds.size,
      red: redOf(archive)
        .filter(e => kinds.has(e.species.id))
        .map(e => e.n),
    };
  });
}

/** The zone at a point of the map, or -1. What was laid last lies on top. */
export function zoneAt(archive: Archive, x: number, z: number): number {
  const { parcels } = planOf(archive);
  for (let i = parcels.length - 1; i >= 0; i -= 1)
    if (within(parcels[i], x, z)) return parcels[i].zone;
  return -1;
}

/** Where the name of a zone stands: the point of its largest parcel furthest from the edges. */
export function heartOf(archive: Archive, zone: number): P2 | null {
  const own = planOf(archive).parcels.filter(q => q.zone === zone);
  if (!own.length) return null;
  const widest = own.reduce((best, q) => (q.area > best.area ? q : best));
  const xs = widest.rings[0].map(q => q[0]);
  const zs = widest.rings[0].map(q => q[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  let best: P2 | null = null;
  let room = -1;
  const N = 24;
  for (let i = 1; i < N; i += 1)
    for (let j = 1; j < N; j += 1) {
      const [x, z] = [x0 + ((x1 - x0) * i) / N, z0 + ((z1 - z0) * j) / N];
      if (!within(widest, x, z)) continue;
      const free = edge(widest, x, z);
      if (free > room) {
        room = free;
        best = [x, z];
      }
    }
  return best;
}
