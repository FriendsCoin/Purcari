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
import { lookOf, spread } from './plumage';
import { redOf } from './red';
import { aloft } from './aloft';
import { reliefOf } from './relief';
import { armAt, berryOf, pack } from './bunches';
import type { Guide } from './flock';
import { ISLETS, herdOf } from './herd';
import { INK, grainColor } from './theme';

export interface Layout {
  position: Float32Array;
  color: Float32Array;
  size: Float32Array;
  /**
   * Columns turn: for each grain the x and z it circles and how fast, rad/s. At a rate
   * of 0 the grain is on a string, and x is that string's height; or, below zero, on a
   * petal of the dial: −1 less its hour, and how far along it.
   */
  axis?: Float32Array;
  /** Where the birds of this act are bound, if they fly by themselves. */
  guide?: Guide;
  /** Here a record is a thing that the sun falls on, and not a light. */
  beads?: boolean;
  /** Where a record is by now, if it never stays in one place. */
  aloft?: (record: number, time: number) => readonly number[];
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

/** Puts every bird where it sets out from. */
function settle(l: Layout, guide: Guide) {
  const at = new Float32Array(3);
  guide.birds.forEach((i, k) => {
    guide.want(k, 0, at);
    l.position.set(at, i * 3);
  });
}

/** Turns grain `i` about an upright axis, as the shader does. */
export function turnAbout(p: Float32Array | number[], i: number, x: number, z: number, by: number) {
  const [a, b] = [p[i * 3] - x, p[i * 3 + 2] - z];
  const [c, s] = [Math.cos(by), Math.sin(by)];
  p[i * 3] = x + a * c - b * s;
  p[i * 3 + 2] = z + a * s + b * c;
}

// ------------------------------------------------------------------ prologue

/** Every voice in the archive, by index: these are the ones that fly. */
function birdsOf(archive: Archive) {
  const all: number[] = [];
  for (let i = 0; i < archive.count; i += 1) if (archive.src[i] === 0) all.push(i);
  return Int32Array.from(all);
}

/** Seconds the great flock takes round the tower, and the way it goes. */
const LAP = 24;
function ribbon(t: number, out: Float32Array) {
  out[0] = 9 + Math.cos(t) * 32;
  out[1] = 27.5 + Math.sin(t * 2 + 0.6) * 6 + Math.sin(t) * 4.5;
  out[2] = -18 + Math.sin(t) * 19;
}

/** One great murmuration with a smaller one behind it and a few birds that lost both. */
export function estateGuide(archive: Archive): Guide {
  const birds = birdsOf(archive);
  const rnd = mulberry32(1827);
  const own = new Float32Array(birds.length * 5);
  const draw = () => {
    const dice = rnd();
    const lag =
      dice < 0.64 ? gauss(rnd) * 0.56 : dice < 0.91 ? -2.1 + gauss(rnd) * 0.36 : rnd() * TAU;
    return [lag, gauss(rnd) * 3.3, gauss(rnd) * 2.5, gauss(rnd) * 3.6];
  };
  // Birds of a feather: a kind has its own place in the flock, and most of it keeps there.
  const homes = archive.species.map(draw);
  for (let k = 0; k < birds.length; k += 1) {
    const id = archive.sp[birds[k]];
    const at = draw();
    // The big ones keep out of the crush and go over the top of it.
    const big = lookOf(archive.species[id]).span > 85;
    if (big) at[0] = rnd() * TAU;
    else if (rnd() < 0.8) {
      const near = [0.16, 1.3, 1, 1.4];
      for (let i = 0; i < 4; i += 1) at[i] = homes[id][i] + gauss(rnd) * near[i];
    }
    own.set([...at, big ? 4 + rnd() * 3 : 0], k * 5);
  }
  const lead = (time: number) => 2.5 + (time / LAP) * TAU;
  return {
    birds,
    school: new Int32Array(birds.length),
    speed: 9,
    sight: 2.4,
    room: 1.25,
    floor: () => 7,
    want(k, time, out) {
      const o = k * 5;
      const t = lead(time) + own[o];
      ribbon(t, out);
      // It swells where it turns and is drawn out where it runs.
      const wide = 0.72 + 0.5 * Math.abs(Math.sin(t * 1.5)) + 0.16 * Math.sin(time * 0.7 + t * 3);
      const roll = time * 0.35 + own[o] * 1.6;
      const [c, s] = [Math.cos(roll), Math.sin(roll)];
      out[0] += (own[o + 1] * c - own[o + 2] * s) * wide;
      out[1] += (own[o + 1] * s + own[o + 2] * c) * wide + own[o + 4];
      out[2] += own[o + 3] * wide;
    },
    falcon(time, out) {
      // Every ten seconds or so something stoops through the thick of it.
      const round = time % 10.5;
      if (round < 4 || round > 6.4) return false;
      const share = (round - 4) / 2.4;
      ribbon(lead(time) + 0.15, out);
      const way = Math.floor(time / 10.5) * 2.4;
      out[0] += Math.cos(way) * (share - 0.5) * 26;
      out[1] += (0.5 - share) * 22;
      out[2] += Math.sin(way) * (share - 0.5) * 26;
      return true;
    },
  };
}

/** Birds as a murmuration round the tower; animals as eyes in the grass. */
export function layoutEstate(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.62);
  const rnd = mulberry32(1827);
  const S = ESTATE_SCALE;
  out.guide = estateGuide(archive);
  const grown = archive.species.map(spread);
  const whole = new Set(herdOf(archive, 'estate').map(s => s.record));
  settle(out, out.guide);
  for (let i = 0; i < archive.count; i += 1) {
    if (archive.src[i] === 1) {
      const x = (rnd() * 2 - 1) * 62;
      const z = 12 + rnd() * 34;
      put(out, i, x * S, (estateGround(x, z) + 0.5 + rnd() * 0.5) * S, z * S);
      // Those have a head of their own to be in.
      if (whole.has(i)) out.size[i] = 0;
    } else out.size[i] = (0.64 + rnd() * 0.12) * grown[archive.sp[i]];
  }
  return out;
}

// -------------------------------------------------------------------- valley

/** How big a flock a station lifts: its waist, and how far up it goes. */
const flockOf = (total: number, max: number) => {
  const load = Math.sqrt(total / max);
  return { waist: 1.1 + 3.3 * load, high: 3.5 + 11 * load };
};
export interface Flock {
  station: number;
  x: number;
  z: number;
  /** Round its middle, for a finger to find. */
  reach: number;
  from: number;
  to: number;
}
/** How near the château a flock has to be to keep off its roofs, and by how much. */
const ROOFS = { near: 11, clear: 6.4 };
/** The flocks over the valley that have a bird in them. */
export function flocks(archive: Archive): Flock[] {
  const { projection, stations } = archive;
  const house = archive.landscape?.places.find(p => p.kind === 'winery');
  const [hx, hz] = house ? projection.project(house.lat, house.lng) : [Infinity, Infinity];
  const max = Math.max(...stations.map(s => s.total));
  const birds = new Set<number>();
  for (let i = 0; i < archive.count; i += 1) if (archive.src[i] === 0) birds.add(archive.st[i]);
  return stations.flatMap((s, station) => {
    if (!birds.has(station)) return [];
    const [x, z] = projection.project(s.lat, s.lng);
    const y = projection.ground(s.lat, s.lng);
    const { waist, high } = flockOf(s.total, max);
    const over = Math.hypot(x - hx, z - hz) < ROOFS.near ? ROOFS.clear : 0;
    return [{ station, x, z, reach: 1 + waist, from: y - 0.4 + over, to: y + 1.2 + high }];
  });
}

/**
 * Over each station its own birds go round and up like smoke on a still morning: a band
 * of them winding from the ground through a belly to no lid at all, some strays about it,
 * and the whole of it leaning now one way and now another.
 */
export function valleyGuide(archive: Archive): Guide {
  const birds = birdsOf(archive);
  const { projection } = archive;
  const rnd = mulberry32(4401);
  const homes = new Map(flocks(archive).map(f => [f.station, f]));
  const own = new Float32Array(birds.length * 4);
  const school = new Int32Array(birds.length);
  for (let k = 0; k < birds.length; k += 1) {
    school[k] = archive.st[birds[k]];
    const wide = Math.sqrt(-2 * Math.log(1 - rnd() * 0.9)) * 0.62;
    const up = Math.pow(rnd(), 0.72) * (0.72 + 0.42 * rnd());
    const stray = rnd() < 0.22;
    const way = school[k] % 2 ? 1 : -1;
    own.set(
      [
        up,
        stray ? wide * 1.15 : 0.72 + gauss(rnd) * 0.2,
        stray ? rnd() * TAU : -way * up * 10.5 + gauss(rnd) * 0.5,
        rnd() * TAU,
      ],
      k * 4
    );
  }
  const speed = 3.3;
  return {
    birds,
    school,
    speed,
    sight: 1.35,
    room: 0.95,
    floor: (x, z) => projection.groundAt(x, z) + 0.7,
    want(k, time, out) {
      const o = k * 4;
      const home = homes.get(school[k]) as Flock;
      const up = Math.max(0.02, own[o] + 0.05 * Math.sin(time * 0.31 + own[o + 3]));
      const r = (0.4 + Math.sin(Math.min(1, up) * Math.PI * 0.86) * (home.reach - 1)) * own[o + 1];
      // All at one rate, or the band would wind itself up.
      const way = school[k] % 2 ? 1 : -1;
      const a = own[o + 2] + way * time * 0.86;
      const sway = time * 0.3 - up * 1.8 + school[k] * 1.7;
      const lean = 0.2 + up * 1.7;
      // The rings are not level and not round: the band tips over and folds as it goes.
      const wide = r * (1 + 0.32 * Math.sin(2 * a - time * 1.1 + up * 4 + school[k]));
      const tip = 0.46 * Math.sin(time * 0.23 + school[k] * 2.1) * Math.sin(up * Math.PI);
      out[0] = home.x + Math.cos(a) * wide + Math.sin(sway) * lean + up * up * 1.6;
      out[1] = Math.max(
        home.from + 0.6,
        home.from + 1.6 + up * (home.to - home.from - 1.6) + Math.sin(a + sway) * r * tip
      );
      out[2] = home.z + Math.sin(a) * wide + Math.cos(sway * 0.83) * lean - up * up;
    },
  };
}

/** Each station lifts its own flock from its real coordinate. */
export function layoutLand(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const { projection, stations } = archive;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(4401);
  out.guide = valleyGuide(archive);
  const grown = archive.species.map(spread);
  settle(out, out.guide);
  for (let i = 0; i < archive.count; i += 1) {
    if (archive.src[i] === 1) {
      const s = stations[archive.st[i]];
      const [x, z] = projection.project(s.lat, s.lng);
      const a = rnd() * TAU;
      const r = 0.8 + Math.sqrt(rnd()) * 2.6;
      const [gx, gz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      put(out, i, gx, projection.groundAt(gx, gz) + 0.22, gz);
      out.size[i] = 0.34;
    } else out.size[i] = (0.37 + rnd() * 0.08) * Math.pow(grown[archive.sp[i]], 0.7);
  }
  return out;
}

/**
 * Every record where its lantern is when the piece begins. Here it is the lantern that is
 * seen and not the grain: a grain that gets there goes out, and one that leaves lights up.
 */
export function layoutStations(ctx: LayoutContext): Layout {
  const out = start(ctx, 0);
  const { archive } = ctx;
  out.aloft = (i, time) => aloft(archive, i, time);
  for (let i = 0; i < archive.count; i += 1) {
    const [x, y, z] = aloft(archive, i, 0);
    put(out, i, x, y, z);
  }
  return out;
}

// ----------------------------------------------------------------------- map

/**
 * At every station of the map stands a glass tube, and a record is a bead in it. The tubes
 * are all alike, so that how high one is filled is how much there was.
 */
export const VIAL = {
  /** Radius of a bead, and of the glass that holds them. */
  bead: 0.135,
  glass: 1.03,
  /** Height of the foot, and of the whole. */
  foot: 0.34,
  tall: 7.5,
};
/** A layer of beads: one in the middle and three rings about it. */
const RINGS = [1, 6, 12, 18].map((n, ring) => ({ n, out: [0, 0.27, 0.54, 0.785][ring] }));
const LAYER = RINGS.reduce((sum, r) => sum + r.n, 0);
/** One layer lies in the hollows of the one below. */
const PITCH = VIAL.bead * 2 * 0.816;

/** How high so many records stand in a tube. */
export const filledBy = (records: number) =>
  records ? VIAL.bead * 2 + ((records - 1) / LAYER) * PITCH : 0;

/** Every record in the tube of its station, by the hour: midnight lies at the bottom. */
export function layoutMap(ctx: LayoutContext): Layout {
  const { archive: a } = ctx;
  const out = start(ctx, VIAL.bead * 2);
  const rnd = mulberry32(400);
  const own: number[][] = a.stations.map(() => []);
  for (let i = 0; i < a.count; i += 1) own[a.st[i]].push(i);
  const places = RINGS.flatMap(({ n, out: r }) =>
    Array.from({ length: n }, (_, k) => [r, (k / n) * TAU] as const)
  );
  own.forEach((list, station) => {
    const { lat, lng } = a.stations[station];
    const [x, z] = a.projection.project(lat, lng);
    const floor = a.projection.groundAt(x, z) + VIAL.foot + VIAL.bead;
    list
      .sort((p, q) => a.minute[p] - a.minute[q])
      .forEach((i, k) => {
        const layer = Math.floor(k / LAYER);
        // The last ones, too few for a layer, lie wherever they have rolled.
        const last = (layer + 1) * LAYER > list.length;
        const at = k % LAYER;
        const [r, turn] = places[last ? (at * 17 + 5) % LAYER : at];
        const t = turn + layer * 2.39996 + (rnd() - 0.5) * 0.12;
        const wide = r + (rnd() - 0.5) * 0.02;
        put(
          out,
          i,
          x + Math.cos(t) * wide,
          floor + (layer + (rnd() - 0.5) * 0.3) * PITCH,
          z + Math.sin(t) * wide
        );
      });
  });
  return { ...out, beads: true };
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

/**
 * A petal of the dial: how it stands when shut and when the hand has come to it
 * (radians of lean), how that lean is shared between its root and its length, and how
 * many minutes away it feels the hand.
 */
export const PETAL = { shut: 0.46, open: 1.08, root: 0.35, bend: 0.1, reach: 95, foot: 0.3 };
/** How far out the petals lean: at rest, and where the hand has come to. */
export interface Pose {
  shut: number;
  open: number;
}
/**
 * From high above, as a phone held upright sees it, petals that stand are seen edge on.
 * There the flower lies open.
 */
const LAID: Pose = { shut: 1.55, open: 1.75 };
export const poseOf = (upright: boolean): Pose => (upright ? LAID : PETAL);
/** Half of a petal's width, radians, at a share of its length. */
export const petalSpan = (t: number, long: number) =>
  (Math.min(2.75, 0.45 + 0.42 * long) / DIAL.inner) *
  (0.46 + 0.54 * Math.sin((Math.min(1, t / 0.5) * Math.PI) / 2)) *
  Math.max(0, 1 - t ** 2.3) ** 0.85;
export function petalLean(hour: number, now: number, pose: Pose = PETAL) {
  if (now < 0) return pose.shut;
  const gap = Math.abs(hour * 60 + 5 - now);
  return (
    pose.shut +
    (pose.open - pose.shut) * Math.exp(-(Math.min(gap, 1440 - gap) ** 2) / PETAL.reach ** 2)
  );
}
/** Distance from the axis and height of a point `along` a petal that leans so much. */
export function petalAt(along: number, lean: number): [r: number, y: number] {
  const a = lean * PETAL.root;
  const b = lean * PETAL.bend;
  const t = a + b * along;
  return [
    DIAL.inner + (Math.cos(a) - Math.cos(t)) / b,
    PETAL.foot + (Math.sin(t) - Math.sin(a)) / b,
  ];
}

export const STAMEN = { r: DIAL.outer, lean: 0.14 };
/** The `rank`-th photograph taken in a ten-minute stretch of the day. */
export function stamenAt(bin: number, rank: number): [number, number, number] {
  const a = hourAngle(bin * 10 + 5);
  const up = rank * DIAL.cameraStep;
  const r = STAMEN.r + up * Math.sin(STAMEN.lean);
  return [Math.cos(a) * r, up * Math.cos(STAMEN.lean), Math.sin(a) * r];
}

/** Voices along the petal of their hour, photographs up the stamen of their minutes. */
export function layoutDial(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.3);
  const rnd = mulberry32(909);
  const heard = new Int32Array(24);
  const seen = new Int32Array(144);
  out.axis = new Float32Array(archive.count * 3);
  for (let i = 0; i < archive.count; i += 1) {
    if (archive.src[i] === 1) {
      const bin = Math.floor(archive.minute[i] / 10);
      put(out, i, ...stamenAt(bin, ++seen[bin] - 0.4));
      out.size[i] = 0.62;
      continue;
    }
    const hour = Math.floor(archive.minute[i] / 60);
    const long = archive.hourly.audio[hour] * DIAL.audioStep;
    const along = (heard[hour]++ + 0.5) * DIAL.audioStep;
    const [r, y] = petalAt(along, PETAL.shut);
    const a = hourAngle(hour * 60 + 5) + (rnd() * 2 - 1) * 0.9 * petalSpan(along / long, long);
    put(out, i, Math.cos(a) * r, y, Math.sin(a) * r);
    // On a petal: whose, and how far along it.
    out.axis.set([-1 - hour, along, 0], i * 3);
  }
  return out;
}

/**
 * The dial wound outward through the summer: one turn a day, June at the heart.
 * It hangs over the water as a shallow dish, tipped toward the viewer; `swell` is how
 * high the busiest hour rises from it.
 */
/**
 * The summer's record stands in the lake, leaning back a little, its lowest turns under
 * water. `tilt` is how far it has been raised from lying flat.
 */
export const SEASON = { inner: 6, outer: 37, hub: 34.7, tilt: 1.36, dish: 3.4, swell: 5 };
export const seasonRadius = (archive: Archive, day: number) =>
  SEASON.inner + (day / archive.meta.days) * (SEASON.outer - SEASON.inner);
/** How much nearer the record is seen while the summer has only been poured to `day`, 0–1. */
export const seasonNearer = (archive: Archive, day: number) =>
  Math.max(0, 0.11 * (1 - seasonRadius(archive, day) / SEASON.outer));
const TIP = { c: Math.cos(SEASON.tilt), s: Math.sin(SEASON.tilt) };
/** The dish itself, before it is tipped: its height at a distance from the axis. */
export const seasonDish = (r: number) => SEASON.dish * (r / SEASON.outer) ** 2;
/** Tips a point of the dish into the scene; `back` undoes it. Both turn directions too. */
export const tip = (x: number, y: number, z: number): [number, number, number] => [
  x,
  y * TIP.c - z * TIP.s,
  y * TIP.s + z * TIP.c,
];
export const tipBack = (x: number, y: number, z: number): [number, number, number] => [
  x,
  y * TIP.c + z * TIP.s,
  -y * TIP.s + z * TIP.c,
];
/** Where a minute of a day lies; `day` counts whole days, `lift` is above the dish. */
export function seasonAt(
  archive: Archive,
  minute: number,
  day: number,
  lift = 0
): [number, number, number] {
  const r = seasonRadius(archive, day + minute / 1440);
  const a = hourAngle(minute);
  const [x, y, z] = tip(Math.cos(a) * r, seasonDish(r) + lift, Math.sin(a) * r);
  return [x, y + SEASON.hub, z];
}
/** The moon's quarters hang before the midnight side like a string of lamps. */
export const moonAt = (archive: Archive, day: number) =>
  seasonAt(archive, 0, day, 1.6 + (day / archive.meta.days) * 2.4);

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

/** Every record on its own turn, riding the hill that its neighbours make. */
export function layoutSeason(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.4);
  const rnd = mulberry32(2408);
  const relief = reliefOf(archive);
  for (let i = 0; i < archive.count; i += 1) {
    const src = archive.src[i];
    const [day, minute] = [archive.day[i], archive.minute[i]];
    // Voices rise off the hill like spray; whatever was seen lies on its crest.
    const lift =
      relief.at(minute, day + minute / 1440) * SEASON.swell +
      (src === 0 ? 0.25 + rnd() * rnd() * 2.6 : 0.5);
    // The recorder's ten minutes are spread over their hour, as on the dial.
    const at = src === 0 ? minute + (rnd() - 0.5) * 30 : minute;
    put(out, i, ...seasonAt(archive, at, day, lift));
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

/**
 * The bow they stand in, open to the shore: where it begins, how far round it goes in half
 * turns, how near its first row comes, and how much wider than deep it is.
 */
const ARC = { from: 0.865, over: 0.755, near: 16, wide: 1.15 };

export function choirSeats(archive: Archive): Map<number, Seat> {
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
  let from = Math.PI * ARC.from;
  members.forEach((group, section) => {
    const span = (weight[section] / total) * Math.PI * ARC.over;
    let row = 0;
    let placed = 0;
    while (placed < group.length) {
      const r = ARC.near + row * 3.9;
      const usable = span * 0.86;
      const fit = Math.max(1, Math.floor((usable * r * ARC.wide) / 3.4));
      const here = Math.min(fit, group.length - placed);
      for (let k = 0; k < here; k += 1) {
        const a = from - span / 2 + (here > 1 ? (k / (here - 1) - 0.5) * usable : 0);
        const species = group[placed + k];
        seats.set(species.id, {
          species,
          section,
          x: Math.cos(a) * r * ARC.wide,
          y: 0,
          z: CHOIR_Z - Math.sin(a) * r,
        });
      }
      placed += here;
      row += 1;
    }
    from -= span;
  });
  stepApart([...seats.values()]);
  return seats;
}

/** Half the angle a section's name takes up, and how far before the nearest glass it lies. */
const NAME = { half: 0.08, before: 3.4 };
/**
 * Where the name of each section lies for an eye at `from`: on clear water, in line with
 * its own singers, nearer than any glass in that direction.
 */
export function choirNames(archive: Archive, [ex, , ez]: [number, number, number]) {
  const all = [...choirSeats(archive).values()].map(s => ({
    section: s.section,
    turn: Math.atan2(s.x - ex, ez - s.z),
    far: Math.hypot(s.x - ex, s.z - ez),
    // The tall ones are what a section is known by.
    weight: singerHeight(s.species),
  }));
  return SECTIONS.map((_, i): [number, number, number] => {
    const own = all.filter(s => s.section === i);
    const turn =
      own.reduce((n, s) => n + s.turn * s.weight, 0) / (own.reduce((n, s) => n + s.weight, 0) || 1);
    const line = all.filter(s => Math.abs(s.turn - turn) < NAME.half);
    const far = Math.min(...(line.length ? line : own).map(s => s.far)) - NAME.before;
    return [ex + Math.sin(turn) * far, 0, ez - Math.cos(turn) * far];
  });
}

/** Room left between two singers' glass, for the voices that fly there. */
const BETWEEN = 0.7;
/** Where two sections meet, a singer may have been put into another: they step aside. */
function stepApart(seats: Seat[]) {
  const pairs = seats.flatMap((a, i) =>
    seats.slice(i + 1).flatMap(b => {
      if (Math.hypot(a.x - b.x, a.z - b.z) > 5) return [];
      const top = Math.min(singerHeight(a.species), singerHeight(b.species));
      let glass = 0;
      for (let y = 0; y <= top; y += 0.1)
        glass = Math.max(glass, girthAt(a.species, y) + girthAt(b.species, y));
      return [{ a, b, need: glass + BETWEEN }];
    })
  );
  for (let round = 0; round < 40; round += 1)
    for (const { a, b, need } of pairs) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      if (d >= need) continue;
      const k = (need - d) / 2 / d;
      a.x -= dx * k;
      a.z -= dz * k;
      b.x += dx * k;
      b.z += dz * k;
    }
}

/** Height one record adds to a singer's column. */
export const CHOIR_STEP = 0.064;
/** Records of a species that were heard, which is what a singer is made of. */
export const heardOf = (s: Species) => s.count - s.camera;
export const singerHeight = (s: Species) => 0.5 + heardOf(s) * CHOIR_STEP;

/** What the glasses share: how wide one is by what was heard, and the hour at its foot. */
export const FIGURE = {
  steps: 64,
  /** The birds about a glass are at the height of their hour, from this one to itself. */
  dawn: 3,
  // Seats are 3.4 apart: two loud neighbours still leave room for their voices.
  girth: (many: number) => 0.34 + 1.14 * Math.min(1, Math.sqrt(many / 130)),
};
/** A glass to each kind of voice, from the water to the rim, in shares of its girth. */
const SHAPES: Record<string, number[]> = {
  Хриплые: [0.78, 0.84, 0.91, 0.97, 1],
  Ударные: [0.97, 0.97, 0.97, 0.97, 0.99],
  Свистки: [0.62, 0.68, 0.77, 0.88, 1],
  Позывки: [0.88, 0.94, 0.96, 0.96, 1],
  Щебет: [0.84, 0.95, 1, 1, 0.95, 0.88, 0.93],
  Флейты: [0.68, 0.76, 0.85, 0.93, 1],
  Трели: [0.76, 0.95, 1, 0.94, 0.83, 0.79, 0.88],
  Воркование: [0.78, 0.98, 1, 0.9, 0.76, 0.68, 0.78],
  Трещотки: [0.98, 0.89, 0.83, 0.82, 0.88, 1],
  'Совы и выпи': [0.74, 0.97, 1, 0.9, 0.71, 0.6, 0.72],
};
const sectionOf = (s: Species) => SECTIONS.findIndex(({ voices }) => voices.includes(s.voice));
const figures = new Map<number, Float32Array>();
/** The glass of a section, step by step. */
export function figureOf(section: number): Float32Array {
  const known = figures.get(section);
  if (known) return known;
  const knots = SHAPES[SECTIONS[section]?.name] ?? [1, 1];
  const at = (k: number) => knots[Math.min(knots.length - 1, Math.max(0, k))];
  const out = Float32Array.from({ length: FIGURE.steps }, (_, i) => {
    const x = (i / (FIGURE.steps - 1)) * (knots.length - 1);
    const k = Math.floor(x);
    const f = x - k;
    const [p, q, r, t] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - t + f * (3 * (q - r) + t - p)));
  });
  figures.set(section, out);
  return out;
}

/** How wide a singer's glass is at a height, 0 above its rim. */
export function girthAt(species: Species, y: number): number {
  const t = y / singerHeight(species);
  if (t > 1) return 0;
  const at = Math.max(0, t * (FIGURE.steps - 1));
  const shape = figureOf(sectionOf(species));
  const k = Math.min(FIGURE.steps - 2, Math.floor(at));
  return FIGURE.girth(heardOf(species)) * (shape[k] + (shape[k + 1] - shape[k]) * (at - k));
}

export function layoutChoir(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const rnd = mulberry32(7717);
  const seats = choirSeats(archive);
  const all = [...seats.values()];
  const around = new Map(
    all.map(s => [s, all.filter(o => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 5.5)])
  );
  const seen = new Int32Array(archive.species.length);
  const whole = new Set(herdOf(archive, 'choir').map(s => s.record));
  out.axis = new Float32Array(archive.count * 3);
  for (let i = 0; i < archive.count; i += 1) {
    const seat = seats.get(archive.sp[i]);
    if (!seat || archive.src[i] === 1) {
      // The photographed animals never sang. They sit in the dark and listen.
      const [x, z, r] = ISLETS[Math.floor(rnd() * ISLETS.length)];
      const a = rnd() * TAU;
      // Scattered through the reeds and out past their edge, so no bed is one red heap.
      const d = r * (0.35 + 0.95 * Math.sqrt(rnd()));
      const y = 0.2 + rnd() ** 1.6 * 1.2;
      put(out, i, x + Math.cos(a) * d * 1.7, y, z - 0.2 + Math.sin(a) * d * 0.62);
      out.size[i] = whole.has(i) ? 0 : 0.17;
      continue;
    }
    // Each voice circles its singer at the height of the hour it was heard.
    const hours = (archive.minute[i] / 60 - FIGURE.dawn + 24) % 24;
    const t = Math.min(0.985, (hours + rnd() * 0.5) / 24);
    const a = seen[archive.sp[i]]++ * 2.39996 + rnd() * 0.5;
    // Out in the open air, most of them near the glass and a few well away from it.
    const gap = 0.3 + 1.3 * rnd() ** 2;
    const y = Math.max(0.1, t * singerHeight(seat.species));
    const glass = girthAt(seat.species, y);
    // Round its own singer, and clear of the glass of the next ones at that height.
    let room = Infinity;
    for (const near of around.get(seat) ?? []) {
      const theirs = girthAt(near.species, y);
      if (theirs > 0)
        room = Math.min(room, Math.hypot(near.x - seat.x, near.z - seat.z) - theirs - 0.22);
    }
    const r = Math.max(glass + 0.08, Math.min(glass + gap, room));
    put(out, i, seat.x + Math.cos(a) * r, y, seat.z + Math.sin(a) * r);
    out.size[i] = 0.42;
    const way = seat.section % 2 ? 1 : -1;
    out.axis.set([seat.x, seat.z, (way * (1.05 + 0.3 * rnd())) / (0.9 + r)], i * 3);
  }
  return out;
}

export const TAIL = { x: -2, z: -12, turn: 0.49, perRecord: 0.064 };
/** Length of a species' string: linear in its records, plus a little to hold it by. */
export const stringHeight = (s: Species) => 0.35 + s.count * TAIL.perRecord;

/**
 * The harp, in its own plane: `u` along the row from the tallest string, `v` up from the
 * water. The common species stand in a row; those recorded a few times hang in the scroll
 * the neck ends in, where they face the view instead of running away from it.
 */
export const HARP = {
  /** Records at or below which a species hangs in the scroll. */
  few: 5,
  /** Where the row begins across the view, and how far from it. */
  left: -17.5,
  near: -17,
  /** The far end comes nearer, so the short strings are seen larger. */
  lean: -0.33,
  /** Width of the standing row. */
  run: 25,
  /** The scroll: its rim, its eye, its turns, how low its rim hangs and how far past the row. */
  rim: 5.4,
  eye: 1.3,
  turns: 2.3,
  low: 1.02,
  past: 1.1,
  /** The column stands this far before the first string, and this much above it. */
  column: -1.9,
  crown: 1.7,
};

/** The first species that hangs in the scroll. Species come in the order of their counts. */
export function scrollFrom(archive: Archive): number {
  const at = archive.species.findIndex(s => s.count <= HARP.few);
  return at < 0 ? archive.species.length : at;
}

/** A place in the plane of the harp, on the lake. */
export function harpTo(u: number): [x: number, z: number] {
  const across = HARP.left + u;
  const away = HARP.near + HARP.lean * u;
  const [c, s] = [Math.cos(TAIL.turn), Math.sin(TAIL.turn)];
  return [TAIL.x + across * c - away * s, TAIL.z - across * s - away * c];
}

/** The scroll at a share of its length, 0 at the rim and 1 at the eye. */
export function scrollAt(share: number): [u: number, v: number] {
  const { rim, eye, turns, low, run, past } = HARP;
  // Equal steps of its length, not of its angle: the inner turns are short.
  const k = (eye - rim) / rim;
  const t = Math.abs(k) < 1e-6 ? share : (Math.sqrt(1 + share * k * (2 + k)) - 1) / k;
  const a = -Math.PI / 2 + t * turns * Math.PI * 2;
  const r = rim + (eye - rim) * t;
  return [run + past + Math.cos(a) * r, low + rim + Math.sin(a) * r];
}

/** Where the top of a string is fastened to the neck, in the plane of the harp. */
export function pegAt(archive: Archive, rank: number): [u: number, v: number] {
  const from = scrollFrom(archive);
  if (rank < from)
    return [HARP.run * (rank / Math.max(from, 1)) ** 0.62, stringHeight(archive.species[rank])];
  return scrollAt((rank - from + 1) / (archive.species.length - from + 1));
}

/**
 * Where a string is on the lake, and how high its lower end is: on the water for the
 * strings that stand, in the air for those that hang in the scroll.
 */
export function tailAt(archive: Archive, rank: number): [x: number, z: number, foot: number] {
  const [u, v] = pegAt(archive, rank);
  const foot = rank < scrollFrom(archive) ? 0 : v - stringHeight(archive.species[rank]);
  return [...harpTo(u), foot];
}

/**
 * The peg a string is tied at, just over its upper end. A species' point stands here, and
 * so does the foot of its name while it sings: apart, the one would hide under the other.
 */
export function stringPeg(archive: Archive, rank: number): [number, number, number] {
  const [x, z, foot] = tailAt(archive, rank);
  return [x, 1 + foot + stringHeight(archive.species[rank]), z];
}

/**
 * The harp: a string of records for each species, those of the small hours at its lower
 * end and those of the evening on top. Suspect identifications are violet.
 */
export function layoutTail(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.27);
  out.axis = new Float32Array(archive.count * 3);
  const doubt = new Color(INK.doubt);
  const seen = new Int32Array(archive.species.length);
  const order = Array.from({ length: archive.count }, (_, i) => i).sort(
    (a, b) => archive.minute[a] - archive.minute[b] || a - b
  );
  for (const i of order) {
    const s = archive.species[archive.sp[i]];
    const j = seen[s.id]++;
    const [x, z, foot] = tailAt(archive, s.id);
    put(out, i, x, foot + 0.3 + j * TAIL.perRecord, z);
    // A string has a length and a lower end, and does not turn.
    out.axis.set([stringHeight(s), foot, 0], i * 3);
    if (s.doubtful) doubt.toArray(out.color, i * 3);
    // A single record is one grain; make it a visible one, and a bead where it hangs.
    if (s.count < 6) out.size[i] = foot > 0 ? 0.8 : 0.6;
  }
  return out;
}

// ------------------------------------------------------------------ red book

/**
 * The scene belongs to the animals. The records lie far out on the water as they fell, at
 * the hour they were made, too faint to be taken for the lights that are counted there.
 */
export function layoutRed(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.3);
  const own = new Set(redOf(archive).map(e => e.species.id));
  const rnd = mulberry32(2015);
  const c = new Color();
  for (let i = 0; i < archive.count; i += 1) {
    const a = (archive.minute[i] / 1440) * TAU;
    const mine = own.has(archive.species[archive.sp[i]].id);
    const r = 90 + 40 * Math.sqrt(rnd());
    put(out, i, Math.sin(a) * r, 0.25, -Math.cos(a) * r);
    out.size[i] = mine ? 0.16 : 0.11;
    c.fromArray(out.color, i * 3)
      .multiplyScalar(mine ? 0.34 : 0.2)
      .toArray(out.color, i * 3);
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

/** A species at one station: a berry, as big as it was often recorded there. */
export interface Berry {
  species: Species;
  /** By the camera, and by the microphone. */
  seen: number;
  heard: number;
  count: number;
  /** Its middle when the bunch hangs still, and its radius. */
  at: [number, number, number];
  r: number;
}
/** The camera knew it better than the microphone did: it is a red berry, and else a golden. */
export const isRed = (b: Berry) => b.seen > b.heard;

/** The bunch of a place where something watched or listened. */
export interface Bunch {
  station: number;
  /** What it hangs by. */
  x: number;
  y: number;
  z: number;
  /** Shannon's index of everything recorded there. */
  index: number;
  kinds: number;
  /** The commonest first. */
  berries: Berry[];
  /** Height of its lowest point. */
  tip: number;
}

/** What is left on the vine where nothing was recorded: a bare stalk this long. */
export const BARE = 7.5;

const picked = new WeakMap<Archive, Bunch[]>();
/**
 * Every station has its place on the vine, from the river up the slope, and every species
 * recorded there is a berry. Many berries, and none of them much bigger than the others,
 * is what the index measures.
 */
export function harvest(archive: Archive): Bunch[] {
  const known = picked.get(archive);
  if (known) return known;
  const own = archive.stations.map(() => new Map<number, [seen: number, heard: number]>());
  for (let i = 0; i < archive.count; i += 1) {
    const of = own[archive.st[i]];
    const tally = of.get(archive.sp[i]) ?? [0, 0];
    tally[archive.src[i] === 1 ? 0 : 1] += 1;
    of.set(archive.sp[i], tally);
  }
  const row = archive.stations.map((_, i) => i);
  row.sort((a, b) => archive.stations[a].alt - archive.stations[b].alt);
  const out = row.map((station, k): Bunch => {
    const { total } = archive.stations[station];
    const [x, y, z] = armAt(k / (row.length - 1));
    const kinds = [...own[station]]
      .map(([id, [seen, heard]]) => ({
        species: archive.species[id],
        seen,
        heard,
        count: seen + heard,
      }))
      .sort((a, b) => b.count - a.count || a.species.id - b.species.id);
    const radii = kinds.map(b => berryOf(b.count));
    const at = pack(radii, mulberry32(905 + station));
    // It is turned so that the berry of its commonest species looks at the visitor.
    const turn = kinds.length ? Math.atan2(at[0], at[2]) - Math.atan2(-x * 0.6, 92 - z) : 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const berries = kinds.map((b, i): Berry => {
      const [u, v, w] = at.subarray(i * 3, i * 3 + 3);
      return { ...b, at: [x + u * cos - w * sin, y + v, z + u * sin + w * cos], r: radii[i] };
    });
    return {
      station,
      x,
      y,
      z,
      index: kinds.reduce((h, { count: n }) => h - (n / total) * Math.log(n / total), 0),
      kinds: kinds.length,
      berries,
      tip: Math.min(y - BARE, ...berries.map(b => b.at[1] - b.r)),
    };
  });
  picked.set(archive, out);
  return out;
}

/** The golden berry nearest to the visitor that is big enough to go into. */
export function wayIn(archive: Archive): Berry {
  const [{ berries }] = harvest(archive);
  return berries.find(b => !isRed(b)) ?? berries[0];
}

/** Birds in one wedge at most; a commoner species goes in several. */
const WEDGE = 46;
/**
 * Up from behind the woods on the left, over the vine, and away past the viewer. Once
 * they are up they come nearer and lower at once, so that to the eye they keep to one
 * band of the sky, above the vine.
 */
const AWAY = { from: [-185, 8, -150], to: [150, 40, -6], crest: 62, length: 366 };

/**
 * At daybreak the voices leave, every species in wedges of its own: the length of a
 * wedge is how often that bird was heard.
 */
export function skeinGuide(archive: Archive): Guide {
  const birds = birdsOf(archive);
  const rnd = mulberry32(5150);
  const speed = 7.5;
  const heard = new Map<number, number[]>();
  birds.forEach((i, k) => {
    const sp = archive.sp[i];
    if (!heard.has(sp)) heard.set(sp, []);
    heard.get(sp)?.push(k);
  });
  const school = new Int32Array(birds.length);
  // Start along the road, then sideways, up, how far back in the wedge, and which arm.
  const own = new Float32Array(birds.length * 5);
  let wedge = 0;
  for (const flock of [...heard.values()].sort((a, b) => b.length - a.length)) {
    const parts = Math.ceil(flock.length / WEDGE);
    for (let p = 0; p < parts; p += 1) {
      const line = flock.filter((_, j) => j % parts === p);
      const start = (wedge * 0.618034) % 1;
      const aside = (((wedge * 0.7548777) % 1) - 0.5) * 76;
      const above = (((wedge * 0.5698403) % 1) - 0.5) * 9;
      const long = 0.5 + rnd() * 0.3;
      let [left, right] = [0, 0];
      line.forEach((k, j) => {
        // One arm is always longer than the other.
        const one = j > 0 && left <= (left + right) * long;
        const rank = j === 0 ? 0 : one ? (left += 1) : (right += 1);
        // The far arm is held closer in: at the same angle as the near one it would point at
        // the viewer, and all its birds stand on top of each other.
        const wide = rank * (one ? 1.45 : -0.72);
        const back = rank * (one ? 1.2 : 1.7);
        school[k] = wedge;
        own.set([start - back / AWAY.length, aside + wide, above, rank, wide], k * 5);
      });
      wedge += 1;
    }
  }
  const { from, to } = AWAY;
  const level = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const across = [-(to[2] - from[2]) / level, (to[0] - from[0]) / level];
  return {
    birds,
    school,
    speed,
    sight: 2.8,
    room: 1,
    floor: () => 4,
    want(k, time, out) {
      const o = k * 5;
      const gone = own[o] + (time * speed) / AWAY.length;
      const s = gone - Math.floor(gone);
      const up = Math.min(1, s / 0.38);
      const height = AWAY.crest + (to[1] - AWAY.crest) * Math.max(0, (s - 0.38) / 0.62);
      // A line of birds passes every rise and dip on to the one behind.
      const wave = Math.sin(time * 0.9 - own[o + 3] * 0.32 + school[k]);
      const side = own[o + 1] + wave * 0.5;
      out[0] = from[0] + (to[0] - from[0]) * s + across[0] * side;
      out[1] =
        from[1] +
        (height - from[1]) * up * up * (3 - 2 * up) +
        (own[o + 2] - own[o + 4] * 0.22) * up +
        wave * 0.6;
      out[2] = from[2] + (to[2] - from[2]) * s + across[1] * side;
    },
  };
}

/**
 * A photograph is a spark on the berry of its species, like dew on the side that is looked
 * at. The voices leave as birds.
 */
export function layoutIndex(ctx: LayoutContext): Layout {
  const { archive } = ctx;
  const out = start(ctx, 0.5);
  const berries = new Map(
    harvest(archive).flatMap(m => m.berries.map(b => [`${m.station}:${b.species.id}`, b] as const))
  );
  out.guide = skeinGuide(archive);
  const grown = archive.species.map(spread);
  settle(out, out.guide);
  const seen = new Map<Berry, number>();
  for (let i = 0; i < archive.count; i += 1) {
    const berry =
      archive.src[i] === 1 ? berries.get(`${archive.st[i]}:${archive.sp[i]}`) : undefined;
    if (berry) {
      const j = seen.get(berry) ?? 0;
      seen.set(berry, j + 1);
      // Sown evenly over the near side, from its middle out.
      const off = Math.acos(1 - (0.72 * (j + 0.5)) / berry.seen);
      const a = j * 2.39996 + berry.species.id;
      const r = berry.r * 1.02;
      const [x, y, z] = berry.at;
      put(
        out,
        i,
        x + Math.cos(a) * Math.sin(off) * r,
        y + Math.sin(a) * Math.sin(off) * r,
        z + Math.cos(off) * r
      );
      out.size[i] = 0.4;
      continue;
    }
    out.size[i] = grown[archive.sp[i]];
  }
  return out;
}
