/**
 * Clips at full size. A browser plays a few at a time and no more, so there are a few
 * players, and whichever was asked for longest ago gives way to the next.
 */

import { LinearFilter, LinearMipmapLinearFilter, Texture, VideoTexture } from 'three';

export interface Player {
  /** The clip that is in it, or -1. */
  n: number;
  video: HTMLVideoElement;
  texture: VideoTexture;
  /** There is a picture of this clip in the texture. */
  ready: boolean;
  /** When it was last asked for. */
  asked: number;
}

const makeVideo = () => {
  const v = document.createElement('video');
  v.muted = true;
  v.loop = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.disablePictureInPicture = true;
  // Older phones look for the attributes.
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', '');
  return v;
};

/** Plays it if it may be played; where it may not it stands still, which is no harm. */
export const roll = (v: HTMLVideoElement) => {
  if (v.paused) v.play().catch(() => undefined);
};

/** Seconds a clip should last before it begins again, and the slowest it is played for that. */
const LASTS = 2.4;
const SLOWEST = 0.6;

/** Some animals cross in a second. Those are played slower, or there is no time to see them. */
export const pace = (seconds: number) =>
  seconds > 0 && Number.isFinite(seconds) ? Math.min(1, Math.max(SLOWEST, seconds / LASTS)) : 1;

/** What a player was given last, so that what comes late for an earlier clip is let go. */
const given = new WeakMap<HTMLVideoElement, { url: string; stop: AbortController }>();

/** Takes the film out of a player, or stops it on its way there, and gives the memory back. */
export function unload(v: HTMLVideoElement): void {
  const g = given.get(v);
  given.delete(v);
  g?.stop.abort();
  v.pause();
  v.removeAttribute('src');
  v.load();
  if (g?.url) URL.revokeObjectURL(g.url);
}

/**
 * Puts a film into a player whole, out of memory. Not every server hands out a file in
 * pieces, and without them it can be neither wound nor, in some browsers, shown at all.
 * Where it cannot be fetched it is played from its address, as any other.
 */
export function load(v: HTMLVideoElement, file: string): void {
  // Empty at once: what it still had to say of the clip before would be taken for this one.
  unload(v);
  const g = { url: '', stop: new AbortController() };
  given.set(v, g);
  const put = (src: string) => {
    if (given.get(v) !== g) return;
    const rolling = !v.paused;
    v.src = src;
    v.load();
    if (rolling) roll(v);
  };
  const plainly = () => put(file);
  fetch(file, { signal: g.stop.signal })
    .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then(bytes => {
      if (given.get(v) !== g) return;
      g.url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
      v.addEventListener('error', () => given.get(v) === g && v.src === g.url && plainly(), {
        once: true,
      });
      put(g.url);
    })
    .catch(() => {
      if (!g.stop.signal.aborted) plainly();
    });
}

export class ClipStore {
  readonly players: Player[] = [];
  private beat = 0;

  constructor(
    private readonly file: (n: number) => string,
    private readonly most = 4
  ) {}

  /** The player with this clip in it, if it has one. */
  of(n: number): Player | undefined {
    return this.players.find(p => p.n === n);
  }

  /** Asks for a clip: it starts to come, and is given back whether it is here or not. */
  ask(n: number): Player {
    this.beat += 1;
    let p = this.of(n);
    if (!p && this.players.length < this.most) {
      const video = makeVideo();
      const texture = new VideoTexture(video);
      // On the strip it is a few times smaller than it was taken, and would glitter.
      texture.minFilter = LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      p = { n: -1, video, texture, ready: false, asked: 0 };
      const mine = p;
      const here = () => {
        video.playbackRate = pace(video.duration);
        texture.needsUpdate = true;
        mine.ready = true;
      };
      video.addEventListener('loadeddata', here);
      this.players.push(p);
    }
    p ??= this.players.reduce((a, b) => (b.asked < a.asked ? b : a));
    if (p.n !== n) {
      p.n = n;
      p.ready = false;
      load(p.video, this.file(n));
    }
    p.asked = this.beat;
    return p;
  }

  /** Lets only these run; the rest stand, and can go on from there. */
  only(running: number[]): void {
    for (const p of this.players) {
      if (running.includes(p.n)) roll(p.video);
      else if (!p.video.paused) p.video.pause();
    }
  }

  dispose(): void {
    for (const p of this.players) {
      unload(p.video);
      p.texture.dispose();
    }
    this.players.length = 0;
  }
}

/** The photographs made from the frames: the last few that were asked for. */
export class PrintStore {
  private readonly kept = new Map<number, { texture: Texture; ready: boolean }>();

  constructor(
    private readonly file: (n: number) => string,
    private readonly most = 3
  ) {}

  /** Asks for one: it starts to come, and is given back whether it is here or not. */
  ask(n: number): { texture: Texture; ready: boolean } {
    let p = this.kept.get(n);
    if (p) this.kept.delete(n);
    else {
      const image = new Image();
      const texture = new Texture(image);
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      const mine = { texture, ready: false };
      p = mine;
      image.src = this.file(n);
      image
        .decode()
        .then(() => {
          texture.needsUpdate = true;
          mine.ready = true;
        })
        .catch(() => undefined);
    }
    // The one asked for last is the last to go.
    this.kept.set(n, p);
    if (this.kept.size > this.most) {
      const [old, gone] = this.kept.entries().next().value!;
      gone.texture.dispose();
      this.kept.delete(old);
    }
    return p;
  }

  dispose(): void {
    for (const { texture } of this.kept.values()) texture.dispose();
    this.kept.clear();
  }
}

/** The sheet where all of them move at once, or its picture while that is not to be had. */
export function makeSheet(files: { film: string; still: string }) {
  const video = makeVideo();
  const moving = new VideoTexture(video);
  return { video, moving, files };
}
