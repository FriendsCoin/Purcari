/**
 * Even motion. A clock that ticks with the screen and not with whenever the script got
 * round to it, and a governor that gives up resolution, never frame rate, and takes it
 * back when there is room again.
 */

/** Time of the frame being drawn, as the screen counts it, in ms. */
const onScreen = () =>
  (typeof document === 'undefined' ? null : (document.timeline?.currentTime as number | null)) ??
  performance.now();

/**
 * Seconds between frames with the jitter taken out: a frame that came a little early or
 * late counts as one that came on time, and what that leaves over is paid back slowly.
 */
export class Metronome {
  private last = -1;
  private owed = 0;
  private readonly recent: number[] = [];

  constructor(private readonly now: () => number = onScreen) {}

  tick(): number {
    const now = this.now();
    const raw = this.last < 0 ? 0 : Math.max(0, now - this.last) / 1000;
    this.last = now;
    // A tab that was away, or the first frame: no rhythm to keep.
    if (raw === 0 || raw > 0.25) {
      this.recent.length = 0;
      this.owed = 0;
      return raw;
    }
    this.recent.push(raw);
    if (this.recent.length > 12) this.recent.shift();
    // The middle one says which of them are of the rhythm; those together say what it is.
    const middle = [...this.recent].sort((a, b) => a - b)[this.recent.length >> 1];
    const even = this.recent.filter(gap => Math.abs(gap - middle) < middle * 0.45);
    const usual = even.reduce((sum, gap) => sum + gap, 0) / even.length;
    this.owed += raw;
    // A frame that was really dropped has to be made up for at once.
    const beat = Math.abs(raw - usual) < usual * 0.45 ? usual : raw;
    const out = Math.max(raw * 0.4, beat + (this.owed - beat) * 0.12);
    this.owed -= out;
    return out;
  }
}

/** Shares of full resolution to draw at; the picture is brought up to size and sharpened. */
export const STEPS = [1, 0.88, 0.77, 0.68, 0.6, 0.52];
const WINDOW = 1.5;
/** Slower than this is seen as unevenness; quicker, there may be room for more. */
const SLOW = 20.5;
const QUICK = 17.9;

export class Governor {
  level = 0;
  /** Resolution alone did not do it: leave out the costliest extras too. */
  lean = false;
  private span = 0;
  private frames = 0;
  /** Windows to sit out: shaders and new targets make the first moments unlike the rest. */
  private rest = 2;
  private good = 0;
  private patience = 5;
  private trial = false;
  /** The last step down, until it is known whether it was of any use. */
  private step: { from: number; ms: number } | null = null;
  /**
   * How many times longer than usual a frame may take. A screen saving its battery draws
   * thirty a second whatever it is given, and giving it less would only blur the picture.
   */
  private pace = 1;
  private held = 0;
  private hold = 30;

  /** `level` to begin with: a phone climbs to full resolution rather than falling from it. */
  constructor(level = 0) {
    this.level = level;
    if (level > 0) this.patience = 2;
  }

  get scale() {
    return STEPS[this.level];
  }

  /** Counts a frame; true if the scale has changed. `calm` is when nobody would notice. */
  frame(delta: number, calm = true): boolean {
    if (delta <= 0 || delta > 0.25) return false;
    this.span += delta;
    this.frames += 1;
    if (!calm) this.step = null;
    if (this.span < WINDOW) return false;
    const ms = (this.span / this.frames) * 1000;
    this.span = 0;
    this.frames = 0;
    if (this.rest > 0) {
      this.rest -= 1;
      return false;
    }
    const { step } = this;
    this.step = null;
    if (step) {
      const saved = 1 - (this.scale / STEPS[step.from]) ** 2;
      if (ms > step.ms * (1 - 0.35 * saved)) {
        // It is not the pixels that take the time. Back to all of them, for a good while.
        this.pace = Math.max(1, (ms * 1.05) / 16.7);
        this.held = this.hold;
        this.hold *= 4;
        this.lean = false;
        return this.move(step.from);
      }
    }
    if (this.pace > 1) {
      this.held -= 1;
      if (this.held <= 0 || ms < QUICK) this.pace = 1;
    }
    if (ms > SLOW * this.pace) {
      this.good = 0;
      // It was too much to ask, and will not be asked again soon.
      if (this.trial) this.patience = Math.min(80, this.patience * 3);
      this.trial = false;
      if (this.level === STEPS.length - 1) {
        this.lean ||= ms > SLOW * 1.15;
        return false;
      }
      // Time goes with the number of pixels.
      const want = this.scale * Math.sqrt(16.5 / ms);
      let level = this.level + 1;
      while (level < STEPS.length - 1 && level < this.level + 3 && STEPS[level] > want) level += 1;
      if (calm) this.step = { from: this.level, ms };
      return this.move(level);
    }
    this.good = ms < QUICK ? this.good + 1 : 0;
    if (this.good >= 2) this.trial = false;
    if (this.good < this.patience || this.level === 0 || !calm) return false;
    this.good = 0;
    this.trial = true;
    return this.move(this.level - 1);
  }

  private move(level: number) {
    this.level = level;
    this.rest = 1;
    return true;
  }
}
