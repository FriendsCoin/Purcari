import type { Ambience } from '../engine/Ambience';

/** The pentatonic on D of the whole soundscape: see `Ambience`. */
const SCALE = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880, 1046.5];

/**
 * What a large book sounds like: a page going over, card standing up, the cover
 * laid back on the grass. All of it is one breath of noise, cut to a shape.
 */
export class PaperSound {
  private breath: AudioBuffer | null = null;

  constructor(private readonly ambience: () => Ambience | null) {}

  /** A page, lifted and let down again, over that many seconds. */
  page(seconds: number, level = 0.16): void {
    // The lift, with the edge catching, and the air going out from under it.
    this.noise(0, seconds * 0.45, 2600, 5200, level * 0.5, 0.9);
    this.noise(seconds * 0.3, seconds * 0.55, 3400, 700, level, 0.5);
    this.noise(seconds * 0.82, 0.16, 420, 160, level * 1.5, 0.7);
  }

  /** Boards standing up one after another. */
  rise(count: number, after = 0): void {
    for (let i = 0; i < count; i += 1) {
      const at = after + (i / count) * 0.9 + Math.random() * 0.05;
      this.noise(at, 0.09, 1500 + i * 260, 900 + i * 200, 0.075, 1.6);
      this.noise(at + 0.07, 0.03, 3800, 2600, 0.05, 2.2);
    }
  }

  /** The cover, or a picture folded away. */
  thud(after = 0, level = 0.4): void {
    this.noise(after, 0.22, 190, 70, level, 0.8);
    this.tone(after, 92, 54, 0.26, level * 0.5);
  }

  /** A light coming on behind a hole in a card. */
  bell(note: number, after = 0): void {
    const hz = SCALE[((note % SCALE.length) + SCALE.length) % SCALE.length];
    this.tone(after, hz, hz, 2.2, 0.055);
    this.tone(after, hz * 2.76, hz * 2.76, 0.9, 0.014);
  }

  private noise(
    after: number,
    seconds: number,
    from: number,
    to: number,
    level: number,
    q: number
  ): void {
    const bus = this.ambience()?.bus;
    if (!bus) return;
    const { context, destination } = bus;
    if (!this.breath || this.breath.sampleRate !== context.sampleRate) {
      this.breath = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = this.breath.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const at = context.currentTime + after;
    const source = context.createBufferSource();
    source.buffer = this.breath;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + seconds * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0002, at + seconds);
    source.connect(band).connect(gain).connect(destination);
    source.start(at, Math.random());
    source.stop(at + seconds + 0.05);
  }

  private tone(after: number, from: number, to: number, seconds: number, level: number): void {
    const bus = this.ambience()?.bus;
    if (!bus) return;
    const { context, destination } = bus;
    const at = context.currentTime + after;
    const voice = context.createOscillator();
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0002, at + seconds);
    voice.connect(gain).connect(destination);
    voice.start(at);
    voice.stop(at + seconds + 0.05);
  }
}
