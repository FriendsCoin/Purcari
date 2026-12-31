import type { Ambience } from '../engine/Ambience';

/** The pentatonic on D of the whole soundscape: see `Ambience`. */
const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25];

/** Seconds a sound takes to die away under the vault. */
const TAIL = 2.6;

/**
 * What a cellar does to a sound, and the few sounds that are its own: a knuckle on
 * a cask, a cork, a drop of water. Everything goes out twice, once as it is and once
 * by way of the stone.
 */
export class CellarSound {
  private stone: { context: AudioContext; into: GainNode } | null = null;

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
