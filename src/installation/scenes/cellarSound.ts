import type { Ambience } from '../engine/Ambience';

/** The pentatonic on D of the whole soundscape: see `Ambience`. */
const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25];

/** Eight glasses, the fullest first: the more there is in one, the lower it sounds. */
const GLASSES = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];

/** One that a finger goes round. */
interface Rubbed {
  gain: GainNode;
  level: number;
  stop: (after: number) => void;
}

/** Seconds a sound takes to die away under the vault. */
const TAIL = 2.6;

/**
 * What a cellar does to a sound, and the few sounds that are its own: a knuckle on
 * a cask, a cork, a drop of water. Everything goes out twice, once as it is and once
 * by way of the stone.
 */
export class CellarSound {
  private stone: { context: AudioContext; into: GainNode } | null = null;

  private readonly rubbed = new Map<number, Rubbed>();

  constructor(private readonly ambience: () => Ambience | null) {}

  /** Where a sound is to be put, or null before the first touch. */
  room(): { context: AudioContext; into: GainNode } | null {
    const bus = this.ambience()?.bus;
    if (!bus) return null;
    if (this.stone?.context === bus.context) return this.stone;
    const { context, destination } = bus;
    const into = context.createGain();
    const vault = context.createConvolver();
    vault.buffer = echo(context);
    const wet = context.createGain();
    wet.gain.value = 0.42;
    into.connect(destination);
    into.connect(vault).connect(wet).connect(destination);
    this.stone = { context, into };
    return this.stone;
  }

  /** On the head of a cask: the smaller it is, the higher it answers. */
  knock(scale: number): void {
    const room = this.room();
    if (!room) return;
    const { context, into } = room;
    const now = context.currentTime;
    const hz = 74 / Math.max(0.24, scale) ** 0.85;
    this.tone(hz * 1.5, hz, 0.42, 0.34);
    this.tone(hz * 2.7, hz * 2.3, 0.14, 0.12);
    const tap = context.createBufferSource();
    tap.buffer = hiss(context, 0.03);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.value = 0.22;
    tap.connect(band).connect(gain).connect(into);
    tap.start(now);
  }

  cork(after = 0): void {
    const room = this.room();
    if (!room) return;
    const { context, into } = room;
    const from = context.currentTime + after;
    this.tone(330, 760, 0.075, 0.4, after);
    const breath = context.createBufferSource();
    breath.buffer = hiss(context, 0.16);
    const high = context.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 1700;
    const gain = context.createGain();
    gain.gain.value = 0.1;
    breath.connect(high).connect(gain).connect(into);
    breath.start(from + 0.03);
  }

  /** Two glasses, or a bottle set down. */
  clink(after = 0): void {
    this.tone(2140, 2135, 0.7, 0.035, after);
    this.tone(3290, 3286, 0.45, 0.02, after);
  }

  /** A glass of the eight, touched: it rings, and the ring of it is never quite in tune. */
  ring(glass: number, after = 0): void {
    const hz = GLASSES[glass % GLASSES.length];
    this.tone(hz * 2, hz * 2, 1.9, 0.05, after);
    this.tone(hz * 4.64, hz * 4.63, 0.9, 0.012, after);
    this.tone(hz * 8.5, hz * 8.47, 0.25, 0.008, after);
  }

  /** A wet finger round its rim: `level` is how hard, 0..1, and 0 lets it die away. */
  rub(glass: number, level: number): void {
    const was = this.rubbed.get(glass);
    if (!was && level <= 0) return;
    const room = this.room();
    if (!room) return;
    const { context, into } = room;
    const now = context.currentTime;
    if (was) {
      if (Math.abs(was.level - level) < 0.04 && level > 0) return;
      was.level = level;
      was.gain.gain.cancelScheduledValues(now);
      was.gain.gain.setTargetAtTime(level * 0.085, now, level > 0 ? 0.14 : 0.42);
      if (level > 0) return;
      was.stop(3);
      this.rubbed.delete(glass);
      return;
    }
    // Two tones a hair apart: that is the finger going round, in front and behind.
    const hz = GLASSES[glass % GLASSES.length];
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level * 0.085, now, 0.16);
    gain.connect(into);
    const voices = [
      [hz * 0.9978, 1],
      [hz * 1.0022, 1],
      [hz * 2.003, 0.16],
      [hz * 3.01, 0.05],
    ].map(([frequency, loud]) => {
      const voice = context.createOscillator();
      voice.frequency.value = frequency;
      const share = context.createGain();
      share.gain.value = loud;
      voice.connect(share).connect(gain);
      voice.start();
      return voice;
    });
    const stop = (after: number): void => {
      for (const voice of voices) voice.stop(context.currentTime + after);
    };
    this.rubbed.set(glass, { gain, level, stop });
  }

  /** No finger on any of them. */
  still(): void {
    for (const glass of [...this.rubbed.keys()]) this.rub(glass, 0);
  }

  /** Wine into a glass, which rises as it fills. */
  pourOut(after: number, seconds: number): void {
    const room = this.room();
    if (!room) return;
    const { context, into } = room;
    const from = context.currentTime + after;
    const run = context.createBufferSource();
    run.buffer = hiss(context, 0.5);
    run.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5;
    band.frequency.setValueAtTime(520, from);
    band.frequency.exponentialRampToValueAtTime(1350, from + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, from);
    gain.gain.exponentialRampToValueAtTime(0.2, from + 0.12);
    gain.gain.setValueAtTime(0.2, from + seconds - 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0002, from + seconds);
    run.connect(band).connect(gain).connect(into);
    run.start(from);
    run.stop(from + seconds + 0.05);
    for (let i = 0; i < 9; i += 1) {
      const hz = 480 + i * 70 + Math.random() * 260;
      this.tone(hz, hz * 1.5, 0.06, 0.03, after + 0.1 + (i / 9) * seconds);
    }
  }

  drip(): void {
    const hz = 780 + Math.random() * 700;
    this.tone(hz, hz * 1.7, 0.055, 0.035);
  }

  /** A string, plucked: `note` counts up the scale. */
  pluck(note: number, after = 0, level = 0.06): void {
    const hz = SCALE[Math.min(SCALE.length - 1, note)];
    this.tone(hz, hz, 1.5, level, after);
    this.tone(hz * 2.01, hz * 2.01, 0.8, level * 0.35, after);
  }

  private tone(from: number, to: number, seconds: number, level: number, after = 0): void {
    const room = this.room();
    if (!room) return;
    const { context, into } = room;
    const at = context.currentTime + after;
    const voice = context.createOscillator();
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0002, at + seconds);
    voice.connect(gain).connect(into);
    voice.start(at);
    voice.stop(at + seconds + 0.05);
  }

  dispose(): void {
    this.still();
    this.stone?.into.disconnect();
    this.stone = null;
  }
}

function hiss(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.ceil(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  return buffer;
}

/** Noise that dies away, and loses its top as it does: a long stone room. */
function echo(context: AudioContext): AudioBuffer {
  const length = Math.ceil(context.sampleRate * TAIL);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let dull = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const soft = 0.25 + 0.7 * t;
      dull = dull * soft + (Math.random() * 2 - 1) * (1 - soft);
      data[i] = dull * (1 - t) ** 3 * (i < 400 ? i / 400 : 1);
    }
  }
  return buffer;
}
