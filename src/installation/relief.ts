/**
 * How busy every hour of the summer was, as a landscape wrapped round the tower.
 * The height is the density of records about that minute and that day, on a log
 * scale, because one fortnight has sound and ten weeks have only cameras.
 */

import type { Archive } from './data';

/** Smoothing: minutes round the clock, days up the thread. */
const SPREAD = { minutes: 34, days: 0.75 };
const W = 288;
/** Density at which a hill starts to count; a single record makes one of height 1. */
const ALONE = 0.45;
const PER_DAY = 2;

export interface Relief {
  /** 0–1 at a minute of the day and a height on the thread, both in the survey's days. */
  at(minute: number, day: number): number;
}

const made = new WeakMap<Archive, Relief>();

export function reliefOf(archive: Archive): Relief {
  const known = made.get(archive);
  if (known) return known;
  const H = archive.meta.days * PER_DAY + 1;
  const sum = new Float32Array(W * H);
  const minutes = 1440 / W;
  const reachX = Math.ceil((3 * SPREAD.minutes) / minutes);
  const reachY = Math.ceil(3 * SPREAD.days * PER_DAY);
  for (let i = 0; i < archive.count; i += 1) {
    const x = archive.minute[i] / minutes;
    // The thread climbs all day, so midnight joins one day to the next.
    const y = (archive.day[i] + archive.minute[i] / 1440) * PER_DAY;
    for (let r = Math.floor(y) - reachY; r <= Math.ceil(y) + reachY; r += 1) {
      if (r < 0 || r >= H) continue;
      const v = Math.exp(-(((r - y) / PER_DAY / SPREAD.days) ** 2) / 2);
      for (let k = Math.floor(x) - reachX; k <= Math.ceil(x) + reachX; k += 1) {
        const u = Math.exp(-((((k - x) * minutes) / SPREAD.minutes) ** 2) / 2);
        sum[r * W + (((k % W) + W) % W)] += u * v;
      }
    }
  }
  let top = 0;
  for (const v of sum) top = Math.max(top, v);
  const scale = Math.log1p(top / ALONE);
  for (let k = 0; k < sum.length; k += 1) sum[k] = Math.log1p(sum[k] / ALONE) / scale;

  const relief: Relief = {
    at(minute, day) {
      const x = (((minute / minutes) % W) + W) % W;
      const y = Math.min(H - 1.001, Math.max(0, day * PER_DAY));
      const [x0, y0] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - x0, y - y0];
      const x1 = (x0 + 1) % W;
      const a = sum[y0 * W + x0] * (1 - fx) + sum[y0 * W + x1] * fx;
      const b = sum[(y0 + 1) * W + x0] * (1 - fx) + sum[(y0 + 1) * W + x1] * fx;
      return a * (1 - fy) + b * fy;
    },
  };
  made.set(archive, relief);
  return relief;
}
