/**
 * Where the animal is in every clip, moment by moment: the window that is kept on it, and
 * the ground under it. Worked out beforehand from its outline.
 */

import { KEYS, TRACKS } from './tracks';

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
}

export const makeShot = (): Shot => ({ x: 0.5, y: 0.5, half: 0.5, foot: 1, any: false });

/** At a share of the clip's time. */
export function follow(clip: number, share: number, out: Shot): Shot {
  const track = TRACKS[clip];
  if (!track) return Object.assign(out, { x: 0.5, y: 0.5, half: 0.5, foot: 1, any: false });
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
  return out;
}

/** The same window let out, as far as the picture goes. */
export function widen(shot: Shot, by: number, out: Shot): Shot {
  const half = Math.min(0.5, shot.half * by);
  out.x = Math.min(1 - half, Math.max(half, shot.x));
  out.y = Math.min(1 - half, Math.max(half, shot.y));
  out.half = half;
  out.foot = shot.foot;
  out.any = shot.any;
  return out;
}
