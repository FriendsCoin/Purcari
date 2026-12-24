/**
 * What a finger lands on: the ring of the day, a glass, a turn of the summer.
 * Everything here is a ray against a plain solid, so it needs no meshes.
 */

import type { Vector3 } from 'three';
import { GLASS } from '../glassModel';
import { DIAL, SEASON } from '../layouts';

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

/** Day of the survey under the ray, or −1. The thread climbs a day for every turn. */
export function dayAt(ray: Ray, days: number): number {
  const hit = cylinder(ray, 0, SEASON.radius + 1.4, SEASON.base, SEASON.base + SEASON.height);
  if (!hit) return -1;
  const x = ray.from.x + ray.along.x * hit.t;
  const z = ray.from.z + ray.along.z * hit.t;
  const turn = (((Math.atan2(z, x) / (Math.PI * 2) + 0.25) % 1) + 1) % 1;
  const day = Math.round(((hit.y - SEASON.base) / SEASON.height) * days - turn);
  return day >= 0 && day < days ? day : -1;
}
