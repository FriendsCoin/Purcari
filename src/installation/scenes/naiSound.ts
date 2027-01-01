import type { Ambience } from '../engine/Ambience';
import { PIPES } from './nai';

/**
 * What the canes are tuned to: the mode a doina is played in, with its raised
 * fourth, from the D above middle C up. A hand that runs along them runs along
 * that, and the country it is from is in it.
 */
const STEPS = [0, 2, 3, 6, 7, 9, 10];
const LOWEST = 293.66;

export const TUNING = Array.from(
  { length: PIPES },
  (_, i) => LOWEST * 2 ** (Math.floor(i / STEPS.length) + STEPS[i % STEPS.length] / 12)
);

/** One cane being blown, for as long as somebody does. */
export interface Breath {
  stop(): void;
}

const SILENT: Breath = { stop: () => undefined };

/**
 * The nai under a hand, synthesised like every other sound of the piece: a cane
 * closed at one end, which gives its own note and a little of the third above
 * it, and as much air as tone when it is struck.
 */
export class NaiSound {
  private hiss: AudioBuffer | null = null;
  private room: { context: AudioContext; into: GainNode } | null = null;

  constructor(private readonly ambience: () => Ambience | null) {}

  blow(cane: number): Breath {
    const bus = this.ambience()?.bus;
    if (!bus) return SILENT;
    const { context } = bus;
    const into = this.valley(context, bus.destination);
    const hz = TUNING[cane];
    const now = context.currentTime + 0.005;

    const voice = context.createGain();
    voice.gain.setValueAtTime(0.0001, now);
    voice.gain.exponentialRampToValueAtTime(0.3, now + 0.045);
    voice.gain.setTargetAtTime(0.2, now + 0.08, 0.25);
    voice.connect(into);

    const ends: (OscillatorNode | AudioBufferSourceNode)[] = [];
    // A player leans on a note once it is there, and not before.
    const lean = context.createOscillator();
    lean.frequency.value = 5.1;
    const depth = context.createGain();
    depth.gain.setValueAtTime(0, now + 0.22);
    depth.gain.linearRampToValueAtTime(13, now + 0.75);
    lean.connect(depth);
    ends.push(lean);
    for (const [times, level] of [
      [1, 0.8],
      [2, 0.05],
      [3, 0.13],
      [5, 0.025],
    ]) {
      const tone = context.createOscillator();
      // Each note is reached for from just under.
      tone.frequency.setValueAtTime(hz * times * 0.965, now);
      tone.frequency.exponentialRampToValueAtTime(hz * times, now + 0.07);
      depth.connect(tone.detune);
      const share = context.createGain();
      share.gain.value = level;
      tone.connect(share).connect(voice);
      ends.push(tone);
    }

    const air = context.createBufferSource();
    air.buffer = this.air(context);
    air.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = Math.min(7000, hz * 2.1);
    band.Q.value = 1.1;
    const puff = context.createGain();
    puff.gain.setValueAtTime(1.5, now);
    puff.gain.setTargetAtTime(0.32, now + 0.03, 0.07);
    air.connect(band).connect(puff).connect(voice);
    ends.push(air);
    for (const end of ends) end.start(now);

    let done = false;
    return {
      stop: () => {
        if (done) return;
        done = true;
        // Short taps still get a whole note: nobody hears a thing that is over.
        const at = Math.max(context.currentTime, now + 0.14);
        voice.gain.cancelScheduledValues(at);
        voice.gain.setTargetAtTime(0.0001, at, 0.085);
        for (const end of ends) end.stop(at + 0.7);
        window.setTimeout(() => voice.disconnect(), (at - context.currentTime) * 1000 + 900);
      },
    };
  }

  /** The far side of the valley, which answers twice. */
  private valley(context: AudioContext, destination: AudioNode): GainNode {
    if (this.room?.context === context) return this.room.into;
    const into = context.createGain();
    into.connect(destination);
    const dull = context.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2100;
    dull.connect(destination);
    for (const [seconds, level] of [
      [0.19, 0.3],
      [0.43, 0.17],
    ]) {
      const delay = context.createDelay(0.6);
      delay.delayTime.value = seconds;
      const echo = context.createGain();
      echo.gain.value = level;
      into.connect(delay).connect(echo).connect(dull);
    }
    this.room = { context, into };
    return into;
  }

  private air(context: AudioContext): AudioBuffer {
    if (this.hiss?.sampleRate === context.sampleRate) return this.hiss;
    this.hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return this.hiss;
  }
}
