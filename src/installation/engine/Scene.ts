import type { PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Pointer } from './Pointer';

import type { Ambience } from './Ambience';

export type ChapterId =
  | 'chorus'
  | 'terroir'
  | 'circadian'
  | 'species'
  | 'flux'
  | 'overlap'
  | 'passages'
  | 'tail'
  | 'status'
  | 'methods'
  | 'call';

/** What a hand does with a chapter. The overlay draws each one moving. */
export type Gesture = 'tap' | 'drag' | 'turn';

/** What the WebGL layer wants the DOM overlay to display right now. */
export interface Readout {
  /** Small letterspaced label above the title. */
  eyebrow?: string;
  /** Large display-type line. */
  title?: string;
  /** On a wall the picture comes close to the type: the name is set in two lines sooner. */
  slim?: boolean;
  /** Supporting sentence. */
  body?: string;
  /** Label/value pairs rendered as a compact table. */
  stats?: { label: string; value: string }[];
  /** 24 normalised values, drawn as an activity sparkline. */
  spark?: number[];
  /** The one of them that is being shown. The others stand back. */
  sparkAt?: number;
  /** Accent colour, as CSS. */
  accent?: string;
  /**
   * Where the overlay should anchor a pointer line, in 0..1 screen coordinates
   * with y down. Set when a chapter has a selected object on screen.
   */
  marker?: { x: number; y: number };
  /**
   * Provenance for the chapter currently on screen. Chapters drawn from a
   * different survey than the acoustic default set these so the masthead and
   * footer never label a chapter with the wrong dates or the wrong source.
   */
  period?: string;
  source?: string;
  /**
   * The one thing to do here, shown on arrival and to a hand that hesitates.
   * Left out, the chapter's own from `ui/chapters.ts`; null, nothing at all.
   */
  hint?: { gesture: Gesture; text: string } | null;
  /** Replaces the guild legend when a chapter colours by something else. */
  legend?: { label: string; color: string }[];
  /**
   * Alternative configurations of whatever the chapter is drawing, offered as a
   * row of chips under the text. Selecting one calls the chapter's `setMode`.
   * A chapter with one way of arranging its figure leaves this unset.
   */
  modes?: { id: string; label: string; active: boolean }[];
  /**
   * Labelled ticks along the top edge, positioned in 0..1 of the viewport width.
   * Set by chapters whose horizontal axis carries a unit a visitor has to be
   * able to name — the eighty-night wall is unreadable without knowing where
   * midnight is. Positions are recomputed every frame, so they track the camera.
   */
  axis?: { label: string; x: number }[];
  /**
   * Names written beside things in the picture, in 0..1 of the viewport with y
   * down. Refilled every frame in place, so they follow the camera.
   */
  labels?: Label[];
}

/** A name written over the picture, 0..1 across and down the frame. */
export interface Label {
  text: string;
  x: number;
  y: number;
  strong: boolean;
  /** Not written at all where it would run over another name or over the type. */
  shy?: boolean;
}

/** A piece of the frame with type on it, in pixels from its top left corner. */
export interface Block {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface FrameContext {
  /** Seconds since the previous frame, clamped so a stall cannot slingshot motion. */
  delta: number;
  /** Seconds since the scene was entered. */
  elapsed: number;
  /** Seconds since the engine started. */
  time: number;
  pointer: Pointer;
  width: number;
  height: number;
  /** Portrait panels get different framing than landscape ones. */
  aspect: number;
  /**
   * Height of the actual framebuffer in device pixels, after the pixel ratio and
   * the quality governor. Point sizes are derived from this so a sprite covers
   * the same fraction of the screen on a 1080p panel and a 4K one.
   */
  pixelHeight: number;
  /** 0 while the visitor is interacting, easing to 1 after the idle threshold. */
  idle: number;
  /** Rendering quality, 0.5 (struggling) to 1 (comfortable). */
  quality: number;
}

/**
 * A chapter of the installation. Each owns its scene graph and camera so the
 * engine can render two of them at once during a dissolve.
 */
export interface Chapter {
  readonly id: ChapterId;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;

  /** Plane that touches are projected onto, as (normal, constant). */
  readonly interactionPlane: { normal: Vector3; constant: number };

  /** Look overrides handed to the post chain while this chapter is on screen. */
  readonly look?: {
    exposure?: number;
    bloom?: number;
    grain?: number;
    aberration?: number;
    vignette?: number;
    /** Phosphor persistence, 0..~0.92: per-frame decay of the wake at 60 fps. */
    trail?: number;
  };

  enter(): void;
  exit(): void;
  resize(width: number, height: number): void;
  update(ctx: FrameContext): void;

  /** Current overlay content. Polled once per frame; return the same object when nothing changed. */
  readout(): Readout;

  /** Switches between the configurations the readout offers, by id. */
  setMode?(id: string): void;

  /**
   * Handed a way to open another chapter at registration. The map uses it: an
   * estate with a chapter standing on each of its places is a better way in
   * than a list of names down the side.
   */
  setNavigator?(go: (id: ChapterId) => void): void;
  /**
   * Told every so often where the type stands, for a chapter that sets things in
   * the picture clear of it; and how large a name would be written.
   */
  keepClear?(type: Block[], measure: (text: string, strong: boolean) => [number, number]): void;

  /**
   * Handed the soundscape at registration, for a chapter that makes a sound of
   * its own. Sharing the engine's graph rather than opening a second audio
   * context is what lets such a chapter duck the room while it speaks.
   */
  setAmbience?(ambience: Ambience): void;

  dispose(): void;
}
