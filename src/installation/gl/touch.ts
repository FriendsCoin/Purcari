/**
 * What a finger lands on: the ring of the day, a glass, a turn of the summer.
 * Everything here is a ray against a plain solid, so it needs no meshes.
 */

import type { Vector3 } from 'three';
import { GLASS } from '../glassModel';
import type { Archive } from '../data';
import { DIAL, SEASON, seasonDish, tipBack } from '../layouts';
import { reliefOf } from '../relief';

export interface Ray {
  from: Vector3;
  /** Unit length. */
  along: Vector3;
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

/** Nearest crossing of an upright cylinder standing at (x, 0), between two heights. */
function cylinder({ from, along }: Ray, x: number, r: number, y0: number, y1: number) {
  const ox = from.x - x;
  const a = along.x ** 2 + along.z ** 2;
  const b = ox * along.x + from.z * along.z;
  const c = ox ** 2 + from.z ** 2 - r * r;
  const d = b * b - a * c;
  if (d < 0 || a < 1e-9) return null;
  // The near wall, or the inside of the far one seen over the edge.
  for (const t of [(-b - Math.sqrt(d)) / a, (-b + Math.sqrt(d)) / a]) {
    const y = from.y + along.y * t;
    if (t > 0 && y >= y0 && y <= y1) return { t, y };
  }
  return null;
}

/** Which of the glasses standing at `places` the ray meets first, or −1. */
export function glassAt(ray: Ray, places: number[]): number {
  let best = -1;
  let near = Infinity;
  places.forEach((x, i) => {
    const hit = cylinder(ray, x, 7.2, GLASS.bottom - 1, GLASS.height);
    if (hit && hit.t < near) {
      near = hit.t;
      best = i;
    }
  });
  return best;
}

/** A singer on the water: who, where, and how tall a column. */
export interface Stand {
  species: number;
  x: number;
  z: number;
  height: number;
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

/**
 * The string the ray passes closest to, above the water or in it. A species that is
 * only `below` is found only there.
 */
export function stringAt(
  { from, along }: Ray,
  strings: Array<Stand & { below: boolean }>,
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
    if (s.below && y > 0) continue;
    const past = Math.max(Math.abs(y) - s.height - 0.4, 0);
    const d = Math.hypot((x * along.z - z * along.x) / flat, past);
    if (d >= near) continue;
    near = d;
    best = { species: s.species, high: Math.min(1, Math.abs(y) / s.height) };
  }
  return best;
}

/** Day of the survey under the ray, or −1: a walk along it down to the hills of the dish. */
export function dayAt({ from, along }: Ray, archive: Archive): number {
  const { days } = archive.meta;
  const relief = reliefOf(archive);
  const [ox, oy, oz] = tipBack(from.x, from.y - SEASON.hub, from.z);
  const [dx, dy, dz] = tipBack(along.x, along.y, along.z);
  if (dy >= -1e-6) return -1;
  /** How far the ray is over the ground there, and which turn it is over. */
  const over = (t: number) => {
    const [x, z] = [ox + dx * t, oz + dz * t];
    const r = Math.hypot(x, z);
    const turn = (((Math.atan2(z, x) / (Math.PI * 2) + 0.25) % 1) + 1) % 1;
    const at = ((r - SEASON.inner) / (SEASON.outer - SEASON.inner)) * days;
    const on = at >= -0.5 && at <= days + 0.5;
    const ground = seasonDish(r) + (on ? relief.at(turn * 1440, at) * SEASON.swell : 0);
    return { gap: oy + dy * t - ground, day: on ? Math.round(at - turn) : -1 };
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
  const { day } = over(far);
  return day >= 0 && day < days ? day : -1;
}
