/**
 * Act layouts: one grain per record, always the same grains, rearranged.
 *
 * Bar heights are linear in the count everywhere. Where the two networks cannot
 * share a scale — one listens, the other waits for something to walk past — each
 * keeps its own and the caption says so, rather than bending one curve to flatter
 * both.
 */

import { Color } from 'three';
import type { Archive, Species } from './data';
import { ESTATE_SCALE, estateGround } from './estateModel';
import { reliefOf } from './relief';
import { GLASS, innerRadius, levelOf } from './glassModel';
import { INK, grainColor } from './theme';

export interface Layout {
  position: Float32Array;
  color: Float32Array;
  size: Float32Array;
  /** Columns turn: for each grain the x and z it circles and how fast, rad/s, or 0. */
  axis?: Float32Array;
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

/** Turns grain `i` about an upright axis, as the shader does. */
export function turnAbout(p: Float32Array | number[], i: number, x: number, z: number, by: number) {
  const [a, b] = [p[i * 3] - x, p[i * 3 + 2] - z];
  const [c, s] = [Math.cos(by), Math.sin(by)];
  p[i * 3] = x + a * c - b * s;
  p[i * 3 + 2] = z + a * s + b * c;
}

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
  const rnd = mulberry32(2025);
  const seen = new Int32Array(stations.length);
  out.axis = new Float32Array(archive.count * 3);
  for (let i = 0; i < archive.count; i += 1) {
    const s = stations[archive.st[i]];
    const [x, z] = projection.project(s.lat, s.lng);
    const j = seen[archive.st[i]]++;
    out.axis.set([x, z, archive.st[i] % 2 ? 0.16 : -0.16], i * 3);
    const a = j * 2.39996 + rnd() * 0.8;
    const r = (0.4 + 0.6 * Math.sqrt(rnd())) * (1 - 0.3 * (j / Math.max(s.total, 1)) ** 2);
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
/** The round piece of the real valley that stands inside the dial, in valley units. */
export const MODEL = { x: -3, z: 8, radius: 33, level: 5.2, floor: -3.4, scale: 0.385 };
/**
 * Midnight away from the viewer, clockwise from above. North is away too, so the
 * hand points where the sun really is, near enough: east at six, south at noon.
 */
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

/** `swell` is how far the busiest hour stands out from the bare thread. */
export const SEASON = { radius: 13.6, height: 39, base: 2.6, swell: 4.6 };
export const seasonY = (archive: Archive, day: number) =>
  SEASON.base + (day / archive.meta.days) * SEASON.height;

/** Quarters of the moon over the survey, UTC; phase 0 is new, 0.5 full. */
const QUARTERS: Array<[at: string, phase: number]> = [
  ['2025-06-03T03:41Z', 0.25],
  ['2025-06-11T07:44Z', 0.5],
  ['2025-06-18T19:19Z', 0.75],
  ['2025-06-25T10:31Z', 0],
  ['2025-07-02T19:30Z', 0.25],
  ['2025-07-10T20:37Z', 0.5],
  ['2025-07-18T00:38Z', 0.75],
  ['2025-07-24T19:11Z', 0],
  ['2025-08-01T12:41Z', 0.25],
  ['2025-08-09T07:55Z', 0.5],
  ['2025-08-16T05:12Z', 0.75],
];

/** The same, in days from the start of the survey, Moldovan summer time. */
export function moons(archive: Archive): Array<{ day: number; phase: number }> {
  const first = Date.parse(`${archive.meta.firstDay}T00:00:00+03:00`);
  return QUARTERS.map(([at, phase]) => ({
    day: (Date.parse(at) - first) / 86400000,
    phase,
  })).filter(q => q.day >= 0 && q.day < archive.meta.days);
}

/** The same dial wound up through the summer: one turn a day, eighty turns. */
export function layoutSeason(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.4);
  const rnd = mulberry32(2408);
  const relief = reliefOf(archive);
  for (let i = 0; i < archive.count; i += 1) {
    const src = archive.src[i];
    const spread = src === 0 ? (rnd() - 0.5) * 0.13 : 0;
    const a = hourAngle(archive.minute[i]) + spread;
    // Voices stand off the cloth like nap; whatever was seen is sewn on top.
    const rise = relief.at(archive.minute[i], archive.day[i] + archive.minute[i] / 1440);
    const r = SEASON.radius + rise * SEASON.swell + (src === 0 ? 0.2 + rnd() * 1.2 : 0.8);
    const y = seasonY(archive, archive.day[i] + archive.minute[i] / 1440);
    put(out, i, Math.cos(a) * r, y + (src === 0 ? (rnd() - 0.5) * 0.3 : 0), Math.sin(a) * r);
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

/** The singers stand a little way out; the listeners keep the near water. */
export const CHOIR_Z = -9;

export function choirSeats(archive: Archive): { seats: Map<number, Seat>; arcs: number[] } {
  // Tall singers at the back, as in any choir.
  const members = SECTIONS.map(sec =>
    archive.species
      .filter(s => sec.voices.includes(s.voice))
      .sort((a, b) => a.count - a.camera - (b.count - b.camera))
  );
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
      const r = 14 + row * 3.9;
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
          y: 0,
          z: CHOIR_Z - Math.sin(a) * r,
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
export const CHOIR_STEP = 0.05;
/** Reed beds in front of the choir: (x, z, radius). */
export const ISLETS: Array<[x: number, z: number, r: number]> = [
  [-27, 9, 3.4],
  [-15, 16.5, 2.6],
  [-3.5, 14, 2.1],
  [9.5, 17.5, 2.8],
  [21, 11.5, 3],
  [33, 4.5, 3.6],
];

/** Records of a species that were heard, which is what a singer is made of. */
export const heardOf = (s: Species) => s.count - s.camera;
export const singerHeight = (s: Species) => 0.5 + heardOf(s) * CHOIR_STEP;

export function layoutChoir(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(7717);
  const { seats } = choirSeats(archive);
  const seen = new Int32Array(archive.species.length);
  out.axis = new Float32Array(archive.count * 3);
  for (let i = 0; i < archive.count; i += 1) {
    const seat = seats.get(archive.sp[i]);
    if (!seat || archive.src[i] === 1) {
      // The photographed animals never sang. They sit in the dark and listen.
      const [x, z, r] = ISLETS[Math.floor(rnd() * ISLETS.length)];
      const a = rnd() * TAU;
      const d = Math.sqrt(rnd()) * r;
      const y = 0.35 + rnd() * 1.1;
      put(out, i, x + Math.cos(a) * d * 1.6, y, z + 0.4 + Math.sin(a) * d * 0.65);
      out.size[i] = 0.46;
      continue;
    }
    const j = seen[archive.sp[i]]++;
    // Birds circling up a thermal: narrow at the water, widest halfway, thinning out
    // at the top. The height is still the count.
    const many = heardOf(seat.species);
    const u = (j + 0.5) / Math.max(many, 1);
    const full = 0.28 + 1.05 * Math.min(1, Math.sqrt(many / 130));
    const a = j * 2.39996 + rnd() * 0.5;
    const r =
      0.12 + full * Math.sin(Math.PI * (0.1 + 0.82 * u)) ** 0.8 * (0.45 + 0.55 * Math.sqrt(rnd()));
    put(out, i, seat.x + Math.cos(a) * r, 0.5 + j * CHOIR_STEP, seat.z + Math.sin(a) * r);
    const way = seat.section % 2 ? 1 : -1;
    out.axis.set([seat.x, seat.z, way * (0.36 + 0.2 / (0.4 + full))], i * 3);
  }
  return out;
}

export const TAIL = { near: 20, far: -66, perRecord: 0.064 };
export const tailZ = (archive: Archive, rank: number) =>
  TAIL.near + (rank / (archive.species.length - 1)) * (TAIL.far - TAIL.near);

/**
 * Rank abundance, receding over the water. Suspect identifications are violet, and
 * once the row has settled they are left only in the mirror.
 */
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
    if (s.count < 6) out.size[i] = 0.72;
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
export const SITE_X: Record<string, number> = {
  'Peri-urban area': -28.5,
  'Hotel park': -9.5,
  'Organic vineyard': 9.5,
  Purcari: 28.5,
};

/** From the lees up; neighbours differ enough for the layers to show. */
const WINE = [
  '#96163a',
  '#d8393a',
  '#a81f3d',
  '#ea6a3e',
  '#c22f43',
  '#f2944f',
  '#e0583f',
  '#f6c481',
];

/**
 * The wine in Purcari's glass, settled into one layer per species the cameras saw,
 * commonest at the bottom. How evenly it divides is what the index measures.
 */
export function strata(archive: Archive) {
  const seen = archive.species.filter(s => s.camera > 0).sort((a, b) => b.camera - a.camera);
  const total = seen.reduce((n, s) => n + s.camera, 0);
  let from = 0;
  return seen.map((species, i) => {
    const to = from + species.camera / total;
    const tone = species.kind === 'domestic' ? '#b9bcc4' : WINE[Math.min(i, WINE.length - 1)];
    const layer = { species, from, to, tone };
    from = to;
    return layer;
  });
}

/** Height of a point in the wine, given as a share of its depth. */
export function wineY(archive: Archive, share: number) {
  const home = archive.sites.find(s => s.site === 'Purcari');
  return GLASS.bottom + (levelOf(home?.shannon ?? 0) - GLASS.bottom) * share;
}

/**
 * Only Purcari's glass is filled: its grains are the only records we hold. The
 * other sites are known by their indices alone, so theirs hold clear water.
 */
export function layoutIndex(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(5150);
  const by = new Map(strata(archive).map(l => [l.species.id, l]));
  const seen = new Map<number, number>();
  for (let i = 0; i < archive.count; i += 1) {
    const layer = by.get(archive.sp[i]);
    if (archive.src[i] === 1 && layer) {
      const j = seen.get(archive.sp[i]) ?? 0;
      seen.set(archive.sp[i], j + 1);
      const t = (j + 0.5) / layer.species.camera;
      const y = wineY(archive, layer.from + (layer.to - layer.from) * t);
      const a = j * 2.39996 + layer.from * 40;
      const r = innerRadius(y) * 0.9 * Math.sqrt(rnd());
      put(out, i, SITE_X.Purcari + Math.cos(a) * r, y, Math.sin(a) * r);
      out.size[i] = 0.62;
      continue;
    }
    // The voices are not part of a camera index: they are out over the water.
    const a = rnd() * TAU;
    const r = 60 + Math.sqrt(rnd()) * 74;
    put(out, i, Math.cos(a) * r, 0.6 + Math.pow(rnd(), 2) * 13, -Math.abs(Math.sin(a)) * r - 12);
    out.size[i] = 0.34;
  }
  return out;
}
