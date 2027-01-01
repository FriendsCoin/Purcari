/**
 * What a finger lands on: the ring of the day, a berry, a turn of the summer.
 * Everything here is a ray against a plain solid, so it needs no meshes.
 */

import type { Vector3 } from 'three';
import { SLACK } from '../bunches';
import type { Archive } from '../data';
import {
  DIAL,
  PETAL,
  SEASON,
  petalLean,
  petalSpan,
  seasonAt,
  seasonDish,
  tipBack,
  type Bunch,
  type Flock,
  type Pose,
} from '../layouts';
import { reliefOf } from '../relief';

export interface Ray {
  from: Vector3;
  /** Unit length. */
  along: Vector3;
}

/** Where the ray comes down on the ground of the map, or null if it passes it by. */
export function groundUnder(
  { from, along }: Ray,
  groundAt: (x: number, z: number) => number,
  [hx, hz]: [number, number]
): [x: number, z: number] | null {
  if (along.y >= -0.02) return null;
  const HIGH = 24;
  const STEP = 0.4;
  const t0 = Math.max(0, (HIGH - from.y) / along.y);
  const t1 = (-3 - from.y) / along.y;
  for (let t = t0; t < t1; t += STEP) {
    const [x, z] = [from.x + along.x * t, from.z + along.z * t];
    if (Math.abs(x) > hx || Math.abs(z) > hz) continue;
    if (from.y + along.y * t <= groundAt(x, z) + 0.3) return [x, z];
  }
  return null;
}

/** Minute of the day under the ray, and how far from the middle of the dial it is. */
export function dialAt({ from, along }: Ray): { minute: number; radius: number } | null {
  const t = -from.y / along.y;
  if (!(t > 0)) return null;
  const x = from.x + along.x * t;
  const z = from.z + along.z * t;
  const turn = Math.atan2(z, x) + Math.PI / 2;
  return {
    minute: ((((turn / (Math.PI * 2)) * 1440) % 1440) + 1440) % 1440,
    radius: Math.hypot(x, z),
  };
}
/** The band of sky and the hand that crosses it. */
export const onRing = (radius: number) => radius > DIAL.inner + 1.6 && radius < DIAL.outer + 3.6;

/** Hour of the petal the ray meets first while the hand is at `now`, or −1. */
export function petalOn(
  { from, along }: Ray,
  voices: number[],
  now: number,
  pose: Pose = PETAL
): number {
  const mid = -(from.x * along.x + from.y * along.y + from.z * along.z);
  const STEP = 0.35;
  let was = null as { hour: number; gap: number } | null;
  for (let t = Math.max(0, mid - 32); t < mid + 32; t += STEP) {
    const [x, y, z] = [from.x + along.x * t, from.y + along.y * t, from.z + along.z * t];
    const turn = (((Math.atan2(z, x) / (Math.PI * 2) + 0.25) % 1) + 1) % 1;
    const hour = Math.round(turn * 24 - 5 / 60) % 24;
    const lean = petalLean(hour, now, pose);
    const [a, b] = [lean * PETAL.root, lean * PETAL.bend];
    // Along its length a petal is an arc: where on it this height and distance lie,
    // and how far off it they are.
    const under = y - PETAL.foot + Math.sin(a) / b;
    const out = DIAL.inner + Math.cos(a) / b - Math.hypot(x, z);
    const bent = Math.atan2(under, out);
    if (bent < a) {
      was = null;
      continue;
    }
    const gap = Math.hypot(under, out) - 1 / b;
    if (was?.hour === hour && was.gap * gap <= 0) {
      const long = voices[hour] * DIAL.audioStep;
      const share = (bent - a) / b / long;
      const off = Math.abs(((turn - (hour * 60 + 5) / 1440 + 1.5) % 1) - 0.5) * Math.PI * 2;
      if (share <= 1 && off <= petalSpan(share, long) + 0.01) return hour;
    }
    was = { hour, gap };
  }
  return -1;
}

/** Nearest crossing of an upright cylinder standing at (x, z), between two heights. */
function cylinder({ from, along }: Ray, x: number, r: number, y0: number, y1: number, z = 0) {
  const ox = from.x - x;
  const oz = from.z - z;
  const a = along.x ** 2 + along.z ** 2;
  const b = ox * along.x + oz * along.z;
  const c = ox ** 2 + oz ** 2 - r * r;
  const d = b * b - a * c;
  if (d < 0 || a < 1e-9) return null;
  // The near wall, or the inside of the far one seen over the edge.
  for (const t of [(-b - Math.sqrt(d)) / a, (-b + Math.sqrt(d)) / a]) {
    const y = from.y + along.y * t;
    if (t > 0 && y >= y0 && y <= y1) return { t, y };
  }
  return null;
}

/** What of the vine is under the ray: a bunch by its place in the row, and which berry of it. */
export interface Picked {
  bunch: number;
  /** Index of the berry, or −1 on a bare stalk. */
  berry: number;
}

/** The berry the ray meets first, or the one it only just misses; or a bare stalk. */
export function berryAt({ from, along }: Ray, row: Bunch[]): Picked | null {
  let best: Picked | null = null;
  let near = Infinity;
  /** Nothing was hit: how far off the closest was. */
  let miss = SLACK;
  row.forEach((m, bunch) => {
    m.berries.forEach((b, berry) => {
      const to = b.at.map((v, k) => v - from.getComponent(k));
      const t = to[0] * along.x + to[1] * along.y + to[2] * along.z;
      if (t < 0) return;
      const off = Math.sqrt(Math.max(0, to[0] ** 2 + to[1] ** 2 + to[2] ** 2 - t * t));
      if (off < b.r) {
        const front = t - Math.sqrt(b.r * b.r - off * off);
        if (front >= near) return;
        near = front;
        best = { bunch, berry };
      } else if (near === Infinity && off - b.r < miss) {
        miss = off - b.r;
        best = { bunch, berry };
      }
    });
    if (m.berries.length) return;
    const bare = cylinder({ from, along }, m.x, 2.2, m.tip - 0.5, m.y, m.z);
    if (bare && bare.t < near) {
      near = bare.t;
      best = { bunch, berry: -1 };
    }
  });
  return best;
}

/** Station of the flock the ray goes into first, or −1. */
export function flockAt(ray: Ray, all: Flock[]): number {
  let best = -1;
  let near = Infinity;
  for (const flock of all) {
    const hit = cylinder(ray, flock.x, flock.reach, flock.from, flock.to, flock.z);
    if (hit && hit.t < near) {
      near = hit.t;
      best = flock.station;
    }
  }
  return best;
}

/** A singer on the water: who, where, and how tall a column. */
export interface Stand {
  species: number;
  x: number;
  z: number;
  height: number;
  /** How high its lower end is; on the water if not said. */
  foot?: number;
  /** How far over its upper end it can still be touched: a leaf stands there. */
  leaf?: number;
}

/** The singer the ray passes closest to, within reach, and how high up it passes, 0–1. */
export function singerAt({ from, along }: Ray, stands: Stand[], reach = 2.1) {
  const flat = Math.hypot(along.x, along.z);
  if (flat < 1e-6) return null;
  let best: { stand: Stand; high: number } | null = null;
  let near = reach;
  for (const stand of stands) {
    const x = stand.x - from.x;
    const z = stand.z - from.z;
    const t = (x * along.x + z * along.z) / (flat * flat);
    if (t <= 0) continue;
    const y = from.y + along.y * t;
    const past = Math.max(-1 - y, y - stand.height - 1, 0);
    const d = Math.hypot((x * along.z - z * along.x) / flat, past);
    if (d >= near) continue;
    near = d;
    best = { stand, high: Math.min(1, Math.max(0, y / stand.height)) };
  }
  return best;
}

/** The string the ray passes closest to, above the water or in it, standing or hung. */
export function stringAt(
  { from, along }: Ray,
  strings: Stand[],
  reach = 0.7
): { species: number; high: number } | null {
  const flat = Math.hypot(along.x, along.z);
  if (flat < 1e-6) return null;
  let best: { species: number; high: number } | null = null;
  let near = reach;
  for (const s of strings) {
    const x = s.x - from.x;
    const z = s.z - from.z;
    const t = (x * along.x + z * along.z) / (flat * flat);
    if (t <= 0) continue;
    // Past the surface the line of sight runs on into the mirrored world.
    const y = from.y + along.y * t;
    const low = s.foot ?? 0;
    const up = Math.abs(y) - low;
    const past = Math.max(up - s.height - (s.leaf ?? 0.4), -0.4 - up, 0);
    const d = Math.hypot((x * along.z - z * along.x) / flat, past);
    if (d >= near) continue;
    near = d;
    best = { species: s.species, high: Math.min(1, Math.max(0, up / s.height)) };
  }
  return best;
}

/** Where the needle stands on the record at a moment of the summer, in days. */
export function needleAt(archive: Archive, at: number, over = 0): [number, number, number] {
  const day = Math.floor(at);
  const part = at - day;
  const lift = reliefOf(archive).at(part * 1440, at) * SEASON.swell;
  return seasonAt(archive, part * 1440, day, lift + over);
}

/** Day of the survey under the ray, or −1. */
export const dayAt = (ray: Ray, archive: Archive): number => momentAt(ray, archive)?.day ?? -1;

/**
 * Day and minute of the record under the ray, or null: a walk along it down to the hills
 * of the dish.
 */
export function momentAt(
  { from, along }: Ray,
  archive: Archive
): { day: number; minute: number } | null {
  const { days } = archive.meta;
  const relief = reliefOf(archive);
  const [ox, oy, oz] = tipBack(from.x, from.y - SEASON.hub, from.z);
  const [dx, dy, dz] = tipBack(along.x, along.y, along.z);
  if (dy >= -1e-6) return null;
  /** How far the ray is over the ground there, and which turn it is over. */
  const over = (t: number) => {
    const [x, z] = [ox + dx * t, oz + dz * t];
    const r = Math.hypot(x, z);
    const turn = (((Math.atan2(z, x) / (Math.PI * 2) + 0.25) % 1) + 1) % 1;
    const at = ((r - SEASON.inner) / (SEASON.outer - SEASON.inner)) * days;
    const on = at >= -0.5 && at <= days + 0.5;
    const ground = seasonDish(r) + (on ? relief.at(turn * 1440, at) * SEASON.swell : 0);
    return { gap: oy + dy * t - ground, day: on ? Math.round(at - turn) : -1, turn };
  };
  let near = Math.max(0, (SEASON.dish + SEASON.swell - oy) / dy);
  let far = -oy / dy;
  // Fine enough not to step over a crest a single day wide.
  const step = (far - near) / 160;
  for (let t = near; t <= far; t += step) {
    if (over(t).gap < 0) {
      far = t;
      break;
    }
    near = t;
  }
  for (let k = 0; k < 10; k += 1) {
    const mid = (near + far) / 2;
    if (over(mid).gap < 0) far = mid;
    else near = mid;
  }
  const { day, turn } = over(far);
  return day >= 0 && day < days ? { day, minute: turn * 1440 } : null;
}
