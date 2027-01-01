import type { Ambience } from '../engine/Ambience';
import { loudness, sing, type Song, SONGS } from '../engine/songs';

/**
 * The one voice on the map. Whoever is looked at is heard, and whoever was being
 * heard stops: a field of animals all calling at once is a noise, and nobody
 * could say which of them was the fox.
 */
export class Speaker {
  ambience: Ambience | null = null;

  private hush: (() => void) | null = null;
  private song: { score: Song; from: number } | null = null;

  /** Has it call. Answers how many seconds that takes, 0 if it has no voice. */
  say(scientific: string, level: number): number {
    this.stop();
    const score = SONGS[scientific];
    if (!score) return 0;
    this.song = { score, from: performance.now() };
    const bus = this.ambience?.bus;
    if (bus) {
      const gain = bus.context.createGain();
      gain.gain.value = level;
      gain.connect(bus.destination);
      this.hush = sing(bus.context, gain, score);
      this.ambience?.duck(score.length + 0.5, 0.3);
    }
    return score.length;
  }

  stop(): void {
    this.hush?.();
    this.hush = null;
    this.song = null;
  }

  /** How loud it is at this moment, 0..1. */
  get level(): number {
    if (!this.song) return 0;
    const at = (performance.now() - this.song.from) / 1000 - 0.04;
    if (at <= this.song.score.length) return loudness(this.song.score, at);
    this.song = null;
    return 0;
  }
}
