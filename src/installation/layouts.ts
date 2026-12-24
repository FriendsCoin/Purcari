/**
 * Act layouts: one grain per record, always the same grains, rearranged.
 *
 * Bar heights are linear in the count everywhere. Where the two networks cannot
 * share a scale — one listens, the other waits for something to walk past — each
 * keeps its own and the caption says so, rather than bending one curve to flatter
 * both.
 */

import { Color } from 'three';
import type { Archive, SiteIndex, Species } from './data';
import { ESTATE_SCALE, estateGround } from './estateModel';
import { INK, grainColor } from './theme';

export interface Layout {
  position: Float32Array;
  color: Float32Array;
  size: Float32Array;
}

export interface LayoutContext {
  archive: Archive;
  color: Float32Array;
}

/** Deterministic, so every reload composes the identical picture. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(TAU * rnd());

export function makeContext(archive: Archive): LayoutContext {
  const color = new Float32Array(archive.count * 3);
  const c = new Color();
  for (let i = 0; i < archive.count; i += 1) {
    grainColor(archive.minute[i], archive.src[i] === 1, archive.kind[i], c).toArray(color, i * 3);
  }
  return { archive, color };
}

function start(ctx: LayoutContext, size: number): Layout {
  const n = ctx.archive.count;
  return {
    position: new Float32Array(n * 3),
    color: Float32Array.from(ctx.color),
    size: new Float32Array(n).fill(size),
  };
}

const put = (l: Layout, i: number, x: number, y: number, z: number) => {
  l.position[i * 3] = x;
  l.position[i * 3 + 1] = y;
  l.position[i * 3 + 2] = z;
};

// ------------------------------------------------------------------ prologue

/** Birds as one long murmuration round the tower; animals as eyes in the grass. */
export function layoutEstate(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.62);
  const rnd = mulberry32(1827);
  const S = ESTATE_SCALE;
  for (let i = 0; i < archive.count; i += 1) {
    if (archive.src[i] === 1) {
      const x = (rnd() * 2 - 1) * 62;
      const z = 12 + rnd() * 34;
      put(out, i, x * S, (estateGround(x, z) + 0.5 + rnd() * 0.5) * S, z * S);
      out.size[i] = 0.62;
      continue;
    }
    // A folded ribbon: dense where it turns, drawn out where it runs.
    const t = rnd() * TAU;
    const fold = Math.sin(t * 2 + 0.6);
    const thick = 1.5 + 3.4 * Math.abs(Math.sin(t * 1.5));
    put(
      out,
      i,
      9 + Math.cos(t) * 33 + gauss(rnd) * thick,
      27 + fold * 6.5 + Math.sin(t) * 5 + gauss(rnd) * thick * 0.6,
      -16 + Math.sin(t) * 20 + gauss(rnd) * thick
    );
    out.size[i] = 0.55 + rnd() * 0.35;
  }
  return out;
}

// -------------------------------------------------------------------- valley

/** Each station lifts its own flock from its real coordinate. */
export function layoutLand(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const { projection, stations } = archive;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(4401);
  const max = Math.max(...stations.map(s => s.total));
  for (let i = 0; i < archive.count; i += 1) {
    const s = stations[archive.st[i]];
    const [x, z] = projection.project(s.lat, s.lng);
    const y = projection.ground(s.lat, s.lng);
    const a = rnd() * TAU;
    if (archive.src[i] === 1) {
      const r = 0.8 + Math.sqrt(rnd()) * 2.6;
      const gx = x + Math.cos(a) * r;
      const gz = z + Math.sin(a) * r;
      put(out, i, gx, projection.groundAt(gx, gz) + 0.22, gz);
      out.size[i] = 0.34;
      continue;
    }
    // A flock lifting off: a loose thread at the ground, a belly, no lid.
    const k = Math.pow(rnd(), 0.72) * (0.72 + 0.42 * rnd());
    const load = Math.sqrt(s.total / max);
    const belly = 0.35 + Math.sin(Math.min(1, k) * Math.PI * 0.86) * (0.9 + 2.6 * load);
    const r = belly * Math.sqrt(-2 * Math.log(1 - rnd() * 0.93)) * 0.62;
    const lean = k * k * 3.2;
    put(
      out,
      i,
      x + Math.cos(a) * r + lean,
      y + 1.2 + k * (3.5 + 11 * load),
      z + Math.sin(a) * r - lean * 0.6
    );
    out.size[i] = 0.3 + rnd() * 0.2;
  }
  return out;
}

export const COLUMN_HEIGHT = 24;

/** One column per station, height strictly proportional to what it recorded. */
export function layoutStations(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const { projection, stations } = archive;
  const out = start(ctx, 0.36);
  const max = Math.max(...stations.map(s => s.total));
  const seen = new Int32Array(stations.length);
  for (let i = 0; i < archive.count; i += 1) {
    const s = stations[archive.st[i]];
    const [x, z] = projection.project(s.lat, s.lng);
    const j = seen[archive.st[i]]++;
    const a = j * 2.39996;
    const r = 0.5 + 0.5 * ((j * 0.7548) % 1);
    put(
      out,
      i,
      x + Math.cos(a) * r,
      projection.ground(s.lat, s.lng) + 0.5 + (j / max) * COLUMN_HEIGHT,
      z + Math.sin(a) * r
    );
  }
  return out;
}

// ---------------------------------------------------------------------- time

export const DIAL = { inner: 17, outer: 27, audioStep: 0.045, cameraStep: 0.42 };
/** Midnight away from the viewer, clockwise from above. */
export const hourAngle = (minute: number) => (minute / 1440) * TAU - Math.PI / 2;

export function layoutDial(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.42);
  const rnd = mulberry32(909);
  const stack = [new Int32Array(144), new Int32Array(144)];
  for (let i = 0; i < archive.count; i += 1) {
    const src = archive.src[i];
    const j = stack[src][Math.floor(archive.minute[i] / 10)]++;
    const a = hourAngle(archive.minute[i]);
    // The recorder runs for the first ten minutes of an hour; widen each burst
    // across its own hour's arc so 24 columns read as 24 columns.
    const spread = src === 0 ? (rnd() - 0.5) * 0.15 : (rnd() - 0.5) * 0.02;
    const r = (src === 0 ? DIAL.inner : DIAL.outer) + (rnd() - 0.5) * (src === 0 ? 2.4 : 0.5);
    const y = 0.35 + j * (src === 0 ? DIAL.audioStep : DIAL.cameraStep);
    put(out, i, Math.cos(a + spread) * r, y, Math.sin(a + spread) * r);
    if (src === 1) out.size[i] = 0.5;
  }
  return out;
}

export const SEASON = { radius: 17, height: 50 };
export const seasonY = (archive: Archive, day: number) =>
  (day / (archive.meta.days - 1) - 0.5) * SEASON.height;

/** The same dial drawn out through the summer: hour around, day up. */
export function layoutSeason(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.4);
  const rnd = mulberry32(2408);
  for (let i = 0; i < archive.count; i += 1) {
    const src = archive.src[i];
    const a = hourAngle(archive.minute[i]) + (src === 0 ? (rnd() - 0.5) * 0.13 : 0);
    const r = SEASON.radius + (src === 0 ? (rnd() - 0.5) * 1.6 : 1.6);
    put(out, i, Math.cos(a) * r, seasonY(archive, archive.day[i] + rnd() * 0.8), Math.sin(a) * r);
    if (src === 1) out.size[i] = 0.62;
  }
  return out;
}

// ----------------------------------------------------------------- community

/** Seating plan: who sings alike sits together. The grouping is ours, by ear. */
export const SECTIONS: Array<{ name: string; voices: string[] }> = [
  { name: 'Хриплые', voices: ['croak', 'mew'] },
  { name: 'Ударные', voices: ['drum'] },
  { name: 'Свистки', voices: ['pip'] },
  { name: 'Позывки', voices: ['chip'] },
  { name: 'Щебет', voices: ['twitter'] },
  { name: 'Флейты', voices: ['flute'] },
  { name: 'Трели', voices: ['trill'] },
  { name: 'Воркование', voices: ['coo', 'purr', 'cuckoo'] },
  { name: 'Трещотки', voices: ['churr', 'roll'] },
  { name: 'Совы и выпи', voices: ['hoot', 'boom'] },
];

export interface Seat {
  species: Species;
  section: number;
  x: number;
  y: number;
  z: number;
}

export function choirSeats(archive: Archive): { seats: Map<number, Seat>; arcs: number[] } {
  const members = SECTIONS.map(sec => archive.species.filter(s => sec.voices.includes(s.voice)));
  // Arc length by section size, with a floor so the small sections stay legible.
  const weight = members.map(m => Math.sqrt(m.length) + 0.9);
  const total = weight.reduce((a, b) => a + b, 0);
  const seats = new Map<number, Seat>();
  const arcs: number[] = [];
  let from = Math.PI * 1.04;
  members.forEach((group, section) => {
    const span = (weight[section] / total) * Math.PI * 1.08;
    arcs.push(from - span / 2);
    let row = 0;
    let placed = 0;
    while (placed < group.length) {
      const r = 15 + row * 4.6;
      const usable = span * 0.86;
      const fit = Math.max(1, Math.floor((usable * r) / 3.4));
      const here = Math.min(fit, group.length - placed);
      for (let k = 0; k < here; k += 1) {
        const a = from - span / 2 + (here > 1 ? (k / (here - 1) - 0.5) * usable : 0);
        const species = group[placed + k];
        seats.set(species.id, {
          species,
          section,
          x: Math.cos(a) * r,
          y: row * 2.1,
          z: -Math.sin(a) * r,
        });
      }
      placed += here;
      row += 1;
    }
    from -= span;
  });
  return { seats, arcs };
}

/** Height one record adds to a singer's column. */
export const CHOIR_STEP = 0.036;

export function layoutChoir(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(7717);
  const { seats } = choirSeats(archive);
  const seen = new Int32Array(archive.species.length);
  for (let i = 0; i < archive.count; i += 1) {
    const seat = seats.get(archive.sp[i]);
    if (!seat || archive.src[i] === 1) {
      // The photographed animals never sang. They sit in the dark and listen.
      const a = Math.PI * (0.12 + rnd() * 0.76);
      const r = 13 + rnd() * 17;
      put(out, i, Math.cos(a) * r, -1.2 + rnd() * 0.4, Math.sin(a) * r + 2);
      out.size[i] = 0.42;
      continue;
    }
    const j = seen[archive.sp[i]]++;
    const a = j * 2.39996;
    const r = 0.16 + 0.055 * Math.sqrt(j);
    put(out, i, seat.x + Math.cos(a) * r, seat.y + 0.5 + j * CHOIR_STEP, seat.z + Math.sin(a) * r);
  }
  return out;
}

export const TAIL = { near: 20, far: -66, perRecord: 0.085 };
export const tailZ = (archive: Archive, rank: number) =>
  TAIL.near + (rank / (archive.species.length - 1)) * (TAIL.far - TAIL.near);

/** Rank abundance, receding. Suspect identifications turn violet. */
export function layoutTail(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.46);
  const doubt = new Color(INK.doubt);
  const seen = new Int32Array(archive.species.length);
  for (let i = 0; i < archive.count; i += 1) {
    const s = archive.species[archive.sp[i]];
    const j = seen[s.id]++;
    put(out, i, (j % 2) * 0.24 - 0.12, 0.3 + j * TAIL.perRecord, tailZ(archive, s.id));
    if (s.doubtful) doubt.toArray(out.color, i * 3);
    // A single record is one grain; make it a visible one.
    if (s.count < 6) out.size[i] = 0.9;
  }
  return out;
}

// ------------------------------------------------------------------- measure

export const SITE_RU: Record<string, string> = {
  Purcari: 'Пуркары',
  'Organic vineyard': 'Органический виноградник',
  'Hotel park': 'Парк при отеле',
  'Peri-urban area': 'Пригород',
};
export const siteRadius = (s: SiteIndex) => s.shannon * 5.4;
export const SITE_X: Record<string, number> = {
  'Peri-urban area': -36.6,
  'Hotel park': -16.9,
  'Organic vineyard': 6.7,
  Purcari: 32.1,
};

/** Petal length for each species the cameras saw, longest for the commonest. */
export function petals(archive: Archive) {
  return archive.species
    .filter(s => s.camera > 0)
    .sort((a, b) => b.camera - a.camera)
    .map((s, i, all) => ({
      species: s,
      angle: (i / all.length) * TAU,
      share: s.camera / all[0].camera,
    }));
}

/**
 * Only Purcari has a flower: its grains are the only records we hold. The other
 * sites are known by their indices alone and stay outlines.
 */
export function layoutIndex(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(5150);
  const home = archive.sites.find(s => s.site === 'Purcari');
  const reach = home ? siteRadius(home) : 11;
  const by = new Map(petals(archive).map(p => [p.species.id, p]));
  const seen = new Map<number, number>();
  for (let i = 0; i < archive.count; i += 1) {
    const petal = by.get(archive.sp[i]);
    if (archive.src[i] === 1 && petal) {
      const j = seen.get(archive.sp[i]) ?? 0;
      seen.set(archive.sp[i], j + 1);
      const t = (j + 0.5) / petal.species.camera;
      const r = 1.6 + t * (reach - 1.6) * (0.25 + 0.75 * petal.share);
      const across = (rnd() - 0.5) * 0.34 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06));
      const a = petal.angle + across;
      put(out, i, SITE_X.Purcari + Math.cos(a) * r, Math.sin(a) * r, Math.sin(t * 2.6) * 1.6);
      out.size[i] = 0.74;
      continue;
    }
    // The voices are not part of a camera index: they stand behind it as pollen.
    const a = rnd() * TAU;
    const r = reach * (1.15 + Math.pow(rnd(), 2.2) * 1.5);
    put(out, i, SITE_X.Purcari + Math.cos(a) * r, Math.sin(a) * r * 0.9, -9 - rnd() * 16);
    out.size[i] = 0.2;
  }
  return out;
}
