/** What the page, the hands and the picture tell each other about the film. */

import { LEADER, makeReel, type Reel } from './reel';
import type { Strip } from './table';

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

/** The end of it that hangs in at the side of the page while the rest is not there. */
export interface TheEnd {
  /** It is to be seen. */
  on: boolean;
  /** Width of the film, how much of it is out, and how far down it hangs, pixels. */
  wide: number;
  long: number;
  y: number;
  /** A hand is over it; or has hold of it, and has pulled so much more of it out. */
  near: boolean;
  held: boolean;
  pull: number;
  /** It has been pulled in: it goes on into the scene, and not back. */
  taken: boolean;
}

/** What the hands and the page know of the light table. */
export interface OnTable {
  /** The visitor wants it. */
  on: boolean;
  /** 0 on the strip, 1 on the table. */
  readonly open: number;
  /** The piece under the hand, or −1. */
  over: number;
  /** Pixels it has been pulled up by, the most there are of that, and how fast it goes. */
  scroll: number;
  most: number;
  speed: number;
  held: boolean;
  /** The piece at a point of the canvas, or −1. */
  pick: (x: number, y: number) => number;
  /** The next one from a piece, along the strips or a row up or down. */
  step: (piece: number, across: number, down: number) => number;
  /** The clip on a piece, or −1; and the strip it is the leader of, or −1. */
  clipOf: (piece: number) => number;
  stripOf: (piece: number) => number;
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
  end: TheEnd;
  /** The light table, once there is one; and what is to lie on it. */
  table: OnTable | null;
  strips: Strip[];
  /** The page is told what is under the hand there: a clip, or the leader of a strip. */
  point: (clip: number, strip: number) => void;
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
  end: {
    on: false,
    wide: 60,
    long: 160,
    y: 110,
    near: false,
    held: false,
    pull: 0,
    taken: false,
  },
  table: null,
  strips: [],
  point: () => undefined,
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
