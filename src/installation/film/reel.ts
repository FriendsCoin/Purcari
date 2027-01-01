/**
 * How the film runs: pulled by a hand it has weight, let go it runs on and comes to rest
 * with a frame in the gate, and from one cut to another it is wound over at full speed.
 */

export interface Reel {
  /** Which frame is in the gate, counted without end; between two of them it is not whole. */
  at: number;
  /** Frames a second. */
  speed: number;
  /** In a hand. */
  held: boolean;
  /** The frame it is on its way to, or null. */
  goal: number | null;
  /** Being wound over to another cut. */
  over: { t: number; seconds: number; way: -1 | 1; from: number; to: number; done: boolean } | null;
}

/** Where the film ends and begins again there is a frame that was lit up when it was put in. */
export const LEADER = -1;

export const makeReel = (at = 0): Reel => ({ at, speed: 0, held: false, goal: null, over: null });

/** Frames that go by on the way from one cut to another. */
const RUN = 26;
/** Slower than this it is caught by the next frame. */
const CATCH = 1.1;

/** Share of the winding that is behind it: slow, very fast, slow. */
const gone = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;

/** Frame `n` of an endless film that is nearest to where it stands. */
export const nearestTurn = (at: number, n: number, of: number) =>
  n + Math.round((at - n) / of) * of;

/** Winds the film over to another cut, where it stops at `to`. */
export function windOver(r: Reel, to: number, seconds: number, way: -1 | 1): void {
  r.over = { t: 0, seconds: Math.max(0.1, seconds), way, from: r.at, to, done: false };
  r.goal = null;
  r.held = false;
}

/** One step. True once, in the middle of winding over, when the cut is to be changed. */
export function run(r: Reel, delta: number): boolean {
  const was = r.at;
  const { over } = r;
  if (over) {
    over.t = Math.min(1, over.t + delta / over.seconds);
    const by = gone(over.t) * RUN * over.way;
    const turned = !over.done && over.t >= 0.5;
    if (turned) over.done = true;
    r.at = over.done ? over.to - (RUN * over.way - by) : over.from + by;
    // The jump from one cut to the other is not a movement.
    if (!turned && delta > 0) r.speed = (r.at - was) / delta;
    if (over.t >= 1) {
      r.over = null;
      r.speed = 0;
      r.at = over.to;
    }
    return turned;
  }
  if (delta <= 0) return false;
  if (r.held) {
    r.speed *= Math.exp(-delta * 9);
    return false;
  }
  if (r.goal !== null) {
    const off = r.goal - r.at;
    // A spring that does not swing back.
    const k = 7;
    const pull = k * k * off - 2 * k * r.speed;
    r.speed += pull * delta;
    r.at += r.speed * delta;
    if (Math.abs(off) < 0.002 && Math.abs(r.speed) < 0.01) {
      r.at = r.goal;
      r.speed = 0;
      r.goal = null;
    }
    return false;
  }
  if (Math.abs(r.speed) < CATCH) {
    // Caught by the frame it is about to reach, or falls back to the one it is on.
    if (Math.abs(r.at - Math.round(r.at)) > 0.001 || Math.abs(r.speed) > 0.05)
      r.goal = Math.round(r.at + r.speed * 0.28);
    return false;
  }
  r.at += (r.speed * (1 - Math.exp(-delta * 2.1))) / 2.1;
  r.speed *= Math.exp(-delta * 2.1);
  return false;
}

/** The hand has pulled it by so many frames in `delta` seconds. */
export function pull(r: Reel, by: number, delta: number): void {
  r.goal = null;
  r.at += by;
  if (delta > 0) r.speed += (by / delta - r.speed) * (1 - Math.exp(-delta * 28));
}

/** On by so many frames, from wherever it was going. */
export function step(r: Reel, by: number): void {
  r.held = false;
  r.goal = Math.round(r.goal ?? r.at) + by;
}

/** What is at a place of the endless film. */
export const frameAt = (at: number, frames: number[]): number =>
  frames[((Math.round(at) % frames.length) + frames.length) % frames.length];
