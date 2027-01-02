/**
 * Where the animal is in every clip, moment by moment: the window that is kept on it, and
 * the ground under it. Worked out beforehand from its outline.
 */

import { GROUND, KEYS, TRACKS } from './tracks';

/** Shares of the picture, from its upper left corner. */
export interface Shot {
  /** Middle of the window, and half its size: the same share of the width and of the height. */
  x: number;
  y: number;
  half: number;
  /** Where its feet are. */
  foot: number;
  /** There is somebody in the clip. */
  any: boolean;
  /** What is left of the light behind it. */
  ground: number;
}

export const makeShot = (): Shot => ({ x: 0.5, y: 0.5, half: 0.5, foot: 1, any: false, ground: 1 });

/** At a share of the clip's time. */
export function follow(clip: number, share: number, out: Shot): Shot {
  const track = TRACKS[clip];
  if (!track)
    return Object.assign(out, { x: 0.5, y: 0.5, half: 0.5, foot: 1, any: false, ground: 1 });
  const t = Math.min(1, Math.max(0, share)) * (KEYS - 1);
  const i = Math.min(KEYS - 2, Math.floor(t));
  const k = t - i;
  const at = (n: number) =>
    (track[i * 4 + n] + (track[i * 4 + 4 + n] - track[i * 4 + n]) * k) / 1000;
  out.x = at(0);
  out.y = at(1);
  out.half = at(2);
  out.foot = at(3);
  out.any = true;
  out.ground = GROUND[clip] / 100;
  return out;
}

/** Which side of a clip its animal keeps to, left or right of the middle, over all its time. */
export function keepsTo(clip: number): -1 | 1 {
  const track = TRACKS[clip];
  if (!track) return 1;
  let sum = 0;
  for (let i = 0; i < KEYS; i += 1) sum += track[i * 4];
  return sum / KEYS / 1000 < 0.48 ? -1 : 1;
}

/**
 * The same window let out, as far as the picture goes. `aside` and `up`: how far from the
 * middle of it the animal is to be, in shares of half the window, so the words have room.
 */
export function widen(shot: Shot, by: number, out: Shot, aside = 0, up = 0): Shot {
  const half = Math.min(0.5, shot.half * by);
  out.x = Math.min(1 - half, Math.max(half, shot.x - aside * half));
  out.y = Math.min(1 - half, Math.max(half, shot.y + up * half));
  out.half = half;
  out.foot = shot.foot;
  out.any = shot.any;
  out.ground = shot.ground;
  return out;
}
