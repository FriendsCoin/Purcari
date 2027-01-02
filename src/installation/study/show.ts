/**
 * What the page and the picture tell each other while a species is on its stage: the page
 * asks for a frame of the gallery, the stage says how far it has got.
 */

import type { Frame, Stage } from './stage';

/** Where the stage has got to, as far as the words need to know. */
export interface Beat {
  /** There is something to see. */
  ready: boolean;
  line: 0 | 1 | 2;
  over: boolean;
}

export interface Show {
  stage: Stage | null;
  /** The stage is in the picture, and not the scene it was opened from. */
  on: boolean;
  /** How dark it is between the two, 0–1. */
  dark: number;
  /** 1 while a frame of film has the whole window, and nothing under it is to be seen. */
  cover: number;
  /** Frame the page has asked for. */
  frame: Frame;
  /** Asked for once more, or by hand. */
  again: number;
  /** Shares of the page that words have taken at the left and at the bottom. */
  room: { left: number; bottom: number };
  /** Turned by hand, radians. */
  spin: { x: number; y: number };
  /** Seconds left before it turns the page itself, and what does it; null when a hand has. */
  wait: { left: number; turn: () => void } | null;
  /** The three small pictures. */
  pictures: Array<HTMLCanvasElement | null>;
  /** Goes along with the action under the second of them. */
  bar: HTMLElement | null;
  tell: (beat: Beat) => void;
  /** Draws the stage as it is now into the canvas. */
  draw: (() => void) | null;
}

export const makeShow = (): Show => ({
  stage: null,
  on: false,
  dark: 0,
  cover: 0,
  frame: 0,
  again: 0,
  room: { left: 0, bottom: 0 },
  spin: { x: 0, y: 0 },
  wait: null,
  pictures: [],
  bar: null,
  tell: () => undefined,
  draw: null,
});
