/**
 * The points of a scene that open: where each is in the world and on the screen this
 * frame. Written by the labels, which know where every name stands; read by the hands,
 * and by whatever draws the points.
 */

import { Vector3 } from 'three';

export type Box = [x0: number, y0: number, x1: number, y1: number];

export interface Pin {
  key: string;
  at: Vector3;
  x: number;
  y: number;
  /** Where its name is on the page, if it is to be seen. */
  box: Box | null;
  /** In view, and with nothing of the page over it. */
  on: boolean;
}

export interface Pins {
  all: Pin[];
  /** Under the hand, or in the keyboard's focus. */
  over: string | null;
  open: string | null;
  /** Where a hand last was, unless it has left the page. */
  hand: { x: number; y: number } | null;
  /** Opened before: these no longer call. */
  seen: Set<string>;
  /** The open one's middle and reach on the screen. */
  bloom: { x: number; y: number; reach: number; words: Box } | null;
}

export const makePins = (): Pins => ({
  all: [],
  over: null,
  open: null,
  hand: null,
  seen: new Set(),
  bloom: null,
});

export const makePin = (key: string): Pin => ({
  key,
  at: new Vector3(),
  x: 0,
  y: 0,
  box: null,
  on: false,
});

/** The point under a spot of the canvas, or its name; `reach` is wider for a finger. */
export function pinAt(pins: Pins, x: number, y: number, reach: number): string | null {
  let best: string | null = null;
  let least = reach;
  for (const p of pins.all) {
    if (!p.on) continue;
    const inside =
      p.box !== null &&
      x > p.box[0] - 6 &&
      x < p.box[2] + 6 &&
      y > p.box[1] - 4 &&
      y < p.box[3] + 4;
    const far = inside ? 0 : Math.hypot(p.x - x, p.y - y);
    if (far < least) {
      least = far;
      best = p.key;
    }
  }
  return best;
}
