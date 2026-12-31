import { CatmullRomCurve3, Vector3 } from 'three';
import { atlas, points } from '../data/atlas';
import { CAST } from '../data/cast';
import { GUILD_ORDER, type GuildId, guildLabel } from '../engine/palette';
import { hash } from './callSky';
import { clamp } from './ChapterBase';

/**
 * How the vine of species grows: where each of its 121 shoots ends, and the way
 * it takes to get there. One vine, or the same shoots parted into several, by
 * whatever the survey can be parted by. Nothing here draws anything.
 */

export const SHOOTS = atlas.species.length;

/** Points a shoot is described by, root to tip. */
export const SAMPLES = 30;

/** The top of the soil it stands in: level with the leaves of the rows about it. */
export const GROUND = 1.2;

/** Room each animal is given along its ring of the crown. */
const ELBOW = 0.88;
/** One ring of the crown over the next. */
const RISE = 0.66;

export interface Stock {
  /** What the vine is made of, for the label over it. French; empty for the whole. */
  label: string;
  /** Species on it, as indices into the atlas. */
  members: number[];
  /** Where it stands among the others: right of the middle, and toward the visitor. */
  x: number;
  z: number;
  /** How far its crown reaches, and how high. */
  reach: number;
  top: number;
  /** The mound it grows from. */
  mound: number;
}

export interface Arrangement {
  id: string;
  label: string;
  /** How far above them it is seen from, as a share of the distance. */
  over: number;
  stocks: Stock[];
  /** For each shoot, the vine it belongs to. */
  stockOf: Uint8Array;
  /** Shoot by shoot, `SAMPLES` of (x, y, z, radius) about its vine's own foot. */
  paths: Float32Array;
  /** Where each animal stands: at the tip, or on the ground under it. */
  seats: Vector3[];
}

/** The hour a species is heard at on average, taken round the clock. */
export const MEAN_HOUR = atlas.species.map(({ hourly }) => {
  let x = 0;
  let y = 0;
  hourly.forEach((n, h) => {
    x += n * Math.cos((h / 12) * Math.PI);
    y += n * Math.sin((h / 12) * Math.PI);
  });
  return ((Math.atan2(y, x) / Math.PI) * 12 + 24) % 24;
});

/** The recorder that heard each species most. */
export const HOME_STATION = atlas.species.map((_, species) => {
  const heard = new Array<number>(atlas.stations.length).fill(0);
  for (let i = 0; i < points.count; i += 1)
    if (points.species[i] === species) heard[points.station[i]] += 1;
  return heard.indexOf(Math.max(...heard));
});

/** Thickness of a shoot: by how much is hanging from it. */
function girth(species: number): number {
  return 0.014 + 0.036 * Math.sqrt(atlas.species[species].count / atlas.species[0].count);
}

/** Rings of a crown that reaches `reach`, bottom first: their radii. */
function ringsOf(reach: number): number[] {
  const rings: number[] = [];
  for (let k = 0; k * RISE <= reach; k += 1) {
    const up = (k * RISE) / (reach + 0.35);
    rings.push(reach * Math.sqrt(1 - up * up) * (k === 0 ? 0.95 : 1));
  }
  return rings;
}

const roomOn = (radius: number): number => Math.max(1, Math.floor((2 * Math.PI * radius) / ELBOW));

const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The shorter way from one bearing to another. */
export function turnTo(from: number, to: number): number {
  const off = (to - from) % (Math.PI * 2);
  return off > Math.PI ? off - Math.PI * 2 : off < -Math.PI ? off + Math.PI * 2 : off;
}

interface Tip {
  species: number;
  angle: number;
  radius: number;
  y: number;
}

/** Grows one vine out of its members: the loudest low down, the rarest on top. */
function grow(label: string, members: number[], paths: Float32Array, seats: Vector3[]): Stock {
  const perched = members.filter(s => !CAST[s].grounded);
  const afoot = members.filter(s => CAST[s].grounded);

  let reach = 0.32;
  let rings = ringsOf(reach);
  while (rings.reduce((sum, r) => sum + roomOn(r), 0) < perched.length) {
    reach += 0.04;
    rings = ringsOf(reach);
  }
  const foot = GROUND + 0.95 + 0.33 * reach;
  const mound = 0.75 + 0.5 * reach + (afoot.length > 0 ? 0.45 : 0);

  const tips: Tip[] = [];
  const room = rings.map(roomOn);
  const all = room.reduce((a, b) => a + b, 0);
  let from = 0;
  let owed = 0;
  rings.forEach((radius, k) => {
    owed += (room[k] / all) * perched.length;
    const upTo = k === rings.length - 1 ? perched.length : Math.round(owed);
    // Round the ring by the hour they sing at: one side of a vine is its night.
    const ring = perched.slice(from, upTo).sort((a, b) => MEAN_HOUR[a] - MEAN_HOUR[b]);
    from = upTo;
    ring.forEach((species, j) => {
      const loose = hash(species * 3.1 + 0.7) - 0.5;
      tips.push({
        species,
        angle: ((j + (k % 2) * 0.5 + loose * 0.22) / ring.length) * Math.PI * 2,
        radius: Math.max(0.06, radius + (hash(species * 5.7) - 0.5) * 0.4),
        y: foot + k * RISE + (hash(species * 9.3) - 0.5) * 0.46,
      });
    });
  });
  // Those that stay on the ground have their grapes hung where they can see them.
  afoot.forEach((species, j) => {
    tips.push({
      species,
      angle: ((j + 0.5) / afoot.length) * Math.PI * 2,
      radius: mound * 0.5,
      y: GROUND + 1.28,
    });
  });

  const trunk = Math.sqrt(members.reduce((sum, s) => sum + girth(s) ** 2, 0) / 0.62);
  const height = foot - GROUND;
  const arms = clamp(Math.round(members.length / 9), 2, 9);
  const lean = 0.1 + 0.05 * reach;
  const p = new Vector3();
  tips.forEach(({ species, angle, radius, y }, i) => {
    // The trunk is nothing but the shoots, laid side by side and twisted.
    const inside = trunk * Math.sqrt((((i * 0.618) % 1) * members.length + 0.5) / members.length);
    const strand = (at: number, turn: number, spread: number): Vector3 =>
      new Vector3(
        Math.sin(angle + turn) * inside * spread + Math.sin(at * 2.6 + 0.6) * lean - 0.056 * lean,
        GROUND + at * height,
        Math.cos(angle + turn) * inside * spread + (Math.cos(at * 2.1) - 1) * lean * 0.6
      );
    const step = (Math.PI * 2) / arms;
    const arm =
      Math.round(angle / step) * step + (hash(Math.round(angle / step) * 3.3) - 0.5) * 0.5;
    const out = (bearing: number, far: number, up: number, loose: number): Vector3 =>
      new Vector3(
        Math.sin(bearing) * far + (hash(species * 2.3) - 0.5) * loose,
        up + (hash(species * 4.9) - 0.5) * loose,
        Math.cos(bearing) * far + (hash(species * 7.7) - 0.5) * loose
      );
    const head = GROUND + height * 0.74;
    const curve = new CatmullRomCurve3(
      [
        strand(0.04, -2.0, 1.3),
        strand(0.16, -1.6, 1.08),
        strand(0.34, -1.1, 0.95),
        strand(0.66, -0.3, 1.0),
        out(arm, radius * 0.42, between(head, y, 0.42) + 0.1, 0.13),
        out(arm + turnTo(arm, angle) * 0.7, radius * 0.8, between(head, y, 0.86), 0.1),
        new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius),
      ],
      false,
      'centripetal'
    );
    const thick = girth(species);
    for (let k = 0; k < SAMPLES; k += 1) {
      const s = k / (SAMPLES - 1);
      curve.getPoint(s, p);
      const wide =
        thick *
        (s < 0.5 ? between(1.75, 1, Math.sqrt(s / 0.5)) : between(1, 0.42, (s - 0.5) / 0.5));
      paths.set([p.x, p.y, p.z, Math.max(0.0095, wide)], (species * SAMPLES + k) * 4);
    }
    seats[species] = CAST[species].grounded
      ? new Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(mound * 0.62)
      : p.clone();
    if (CAST[species].grounded) seats[species].y = moundAt(mound * 0.62, mound);
  });

  return {
    label,
    members,
    x: 0,
    z: 0,
    reach,
    top: foot + (rings.length - 1) * RISE,
    mound,
  };
}

/** Height of the soil on a mound, so far out from its middle. */
export function moundAt(far: number, size: number): number {
  const t = clamp(far / size, 0, 1);
  return GROUND + 0.2 - 0.62 * t * t;
}

interface Part {
  label: string;
  members: number[];
  /** Where it stands: see `Stock`. */
  at?: readonly [x: number, z: number];
}

/** Parts the shoots into vines, and stands those together in one picture. */
function arrange(id: string, label: string, over: number, parts: Part[]): Arrangement {
  const paths = new Float32Array(SHOOTS * SAMPLES * 4);
  const seats: Vector3[] = new Array(SHOOTS);
  const stockOf = new Uint8Array(SHOOTS);
  const stocks = parts.map(({ label: name, members, at = [0, 0] }, i) => {
    const stock = grow(name, members, paths, seats);
    [stock.x, stock.z] = at;
    for (const s of members) stockOf[s] = i;
    return stock;
  });
  return { id, label, over, stocks, stockOf, paths, seats };
}

const everyone = atlas.species.map((_, i) => i);
const by = (test: (species: number) => boolean): number[] => everyone.filter(test);

/** The large vine at the back, and the small ones where they do not hide it. */
const GUILD_PLACES: Record<GuildId, readonly [number, number]> = {
  songbird: [-0.9, -2.6],
  water: [2.75, -0.7],
  nocturnal: [-2.05, 1.5],
  mammal: [0.35, 2.7],
  raptor: [2.6, 2.6],
  unknown: [-1.3, 3.9],
};

/**
 * The recorders in the order they stand in on the ground, seen from the south:
 * three kilometres of the estate, with the far end of it at the back.
 */
const STATION_PLACES: Record<string, readonly [number, number]> = {
  'AU-05': [-2.05, -3.2],
  ct47: [1.55, -3.4],
  'AU-03': [2.75, 0.3],
  ct48: [-1.5, 1.0],
  ct45: [0.95, 3.5],
};

/** The vine as it stands, and the three ways it comes apart. */
export function arrangements(): Arrangement[] {
  return [
    arrange('all', 'Ensemble', 0.05, [{ label: '', members: everyone }]),
    arrange(
      'guilds',
      'Groupes',
      0.17,
      GUILD_ORDER.map(guild => ({
        label: guildLabel(guild),
        members: by(s => atlas.species[s].guild === guild),
        at: GUILD_PLACES[guild],
      }))
    ),
    arrange(
      'stations',
      'Stations',
      0.24,
      atlas.stations.map(({ id, code }) => ({
        label: code,
        members: by(s => HOME_STATION[s] === id),
        at: STATION_PLACES[code],
      }))
    ),
    arrange('daynight', 'Jour et nuit', 0.13, [
      { label: 'Jour', members: by(s => atlas.species[s].nocturnality <= 0.5), at: [-0.95, -1.2] },
      { label: 'Nuit', members: by(s => atlas.species[s].nocturnality > 0.5), at: [2.75, 1.5] },
    ]),
  ];
}

// --------------------------------------------------------------- the grapes --

/** Radius of a grape. */
export const GRAPE = 0.047;

/**
 * Places in a bunch, best first: the first n of them are a bunch of n. Grapes
 * are packed as close as spheres go, inside a shape with shoulders and a point
 * that is let out just as far as it has to be.
 */
export function bunchPlaces(most: number): Vector3[] {
  const step = GRAPE * 1.9;
  const profile = (u: number): number =>
    u <= 0 || u >= 1 ? 0 : u < 0.24 ? Math.sqrt(u / 0.24) : ((1 - u) / 0.76) ** 0.8;
  const places: { at: Vector3; size: number }[] = [];
  const layers = 18;
  for (let j = 0; j < layers; j += 1) {
    const y = (j + 0.5) * step * 0.816;
    for (let a = -7; a <= 7; a += 1) {
      for (let b = -7; b <= 7; b += 1) {
        const x = (a + b * 0.5 + (j % 2) * 0.5) * step;
        const z = (b * 0.866 + (j % 2) * 0.289) * step;
        const far = Math.hypot(x, z);
        let size = 0.06;
        while (size < 2 && (y > size || far > size * 0.37 * profile(y / size) + step * 0.3))
          size *= 1.025;
        if (size >= 2) continue;
        const i = places.length;
        const shake = (n: number): number => (hash(i * n + 0.37) - 0.5) * step * 0.34;
        places.push({ at: new Vector3(x + shake(1.7), -y + shake(2.9), z + shake(4.3)), size });
      }
    }
  }
  return places
    .sort((p, q) => p.size - q.size)
    .slice(0, most)
    .map(place => place.at);
}
