/** What the page, the hands and the picture tell each other about the film. */

import { LEADER, makeReel, type Reel } from './reel';

/** A frame that has been entered. */
export interface Inside {
  /** The clip in the window. */
  clip: number;
  /** The one before it, while the film is pulled from one to the other; and which way. */
  was: number;
  way: -1 | 1;
  /** How far it has been pulled, 0–1. */
  pulled: number;
  /** How much of the window the frame has taken, 0–1; and whether it is to take it all. */
  grown: number;
  out: boolean;
  /** Where the eye has moved to in front of it, −1…1, and where it is moving. */
  look: { x: number; y: number };
  goal: { x: number; y: number };
  /** Where the hand points the torch, −1…1 across the window; until it does, at the animal. */
  torch: { x: number; y: number } | null;
  /** On an upright screen the picture is wider than the window: which part is seen, −1…1. */
  pan: number;
  /** Seconds since this clip came into the window. */
  since: number;
  /** Stopped by the visitor. */
  still: boolean;
  /** The photograph made from it is to be seen. */
  print: boolean;
  /** How far that has come up over the frame, 0–1; and the one of the clip before. */
  dev: number;
  devWas: number;
  /**
   * Where across the picture the frame of the camera ends and the photograph begins, 0–1:
   * at 0 there is nothing but the photograph. Where that line is going; whether a hand has it.
   */
  line: number;
  lineTo: number;
  lineWas: number;
  held: boolean;
  /** Seconds since the photograph is there and the line goes over it by itself, or −1. */
  shown: number;
}

export interface Hit {
  /** Frame of the endless film. */
  frame: number;
  clip: number;
  /** Pixels along the film to one frame here, and which way on the page it runs. */
  pitch: number;
  along: [number, number];
}

export interface FilmState {
  /** It is to be in the scene. */
  on: boolean;
  /** How much of it has been let in, 0–1. */
  let: number;
  reel: Reel;
  /** Clips in the order they are on it, with the leader at the end. */
  frames: number[];
  /** Frame of the endless film under the hand, or null. */
  over: number | null;
  inside: Inside | null;
  /** When it was last touched, ms. */
  touched: number;
  /** What is on the film at a point of the canvas. */
  hit: (x: number, y: number) => Hit | null;
  /** The page is told what has come to the gate. */
  tell: (clip: number) => void;
  /** A frame has gone by, this fast; the film is heard by it. */
  tick: (speed: number) => void;
  /** The clip the next cut is to begin with, if it has it: somebody has asked for its place. */
  want: number | null;
  /** Player of the entered clip, once there is one. */
  video: HTMLVideoElement | null;
}

export const makeFilm = (frames: number[]): FilmState => ({
  on: false,
  let: 0,
  reel: makeReel(),
  frames: [...frames, LEADER],
  over: null,
  inside: null,
  touched: -Infinity,
  hit: () => null,
  tell: () => undefined,
  tick: () => undefined,
  want: null,
  video: null,
});

export const makeInside = (clip: number, print = false): Inside => ({
  clip,
  was: clip,
  way: 1,
  pulled: 1,
  grown: 0,
  out: false,
  look: { x: 0, y: 0 },
  goal: { x: 0, y: 0 },
  torch: null,
  pan: 0,
  since: 0,
  still: false,
  print,
  dev: 0,
  devWas: 0,
  line: 0,
  lineTo: 0,
  lineWas: 0,
  held: false,
  shown: print ? 0 : -1,
});
