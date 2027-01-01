/**
 * The archive, sung.
 *
 * There are no recordings in the exports, only names and times. The birds are heard
 * from other people's instead, a phrase of each species (`voices.ts`). The few that have
 * no free recording are synthesised: fifteen small patches, each a caricature of how a
 * family of birds sounds, tuned a little differently per species. What is real either
 * way is the score: which species, how often, at what hour.
 */

import type { Species } from './data';
import { VoiceBank } from './voiceBank';

type Patch = (v: Voice, t: number, tune: number) => number;

interface Voice {
  ctx: AudioContext | OfflineAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
}

/** A sine gliding through [time, Hz] points under an attack/decay envelope. */
function tone(
  v: Voice,
  t: number,
  points: Array<[number, number]>,
  level: number,
  { type = 'sine' as OscillatorType, attack = 0.01, tremolo = 0, depth = 0.9 } = {}
) {
  const { ctx } = v;
  const length = points[points.length - 1][0];
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  points.forEach(([at, hz], i) =>
    i
      ? osc.frequency.exponentialRampToValueAtTime(hz, t + at)
      : osc.frequency.setValueAtTime(hz, t + at)
  );
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(level, t + Math.min(attack, length * 0.4));
  env.gain.setValueAtTime(level, t + length * 0.6);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(env);
  if (tremolo) {
    const am = ctx.createGain();
    const lfo = ctx.createOscillator();
    const amt = ctx.createGain();
    am.gain.value = 1 - depth / 2;
    amt.gain.value = depth / 2;
    lfo.frequency.value = tremolo;
    lfo.connect(amt).connect(am.gain);
    env.connect(am).connect(v.out);
    lfo.start(t);
    lfo.stop(t + length + 0.02);
  } else env.connect(v.out);
  osc.start(t);
  osc.stop(t + length + 0.02);
  return length;
}

function breath(v: Voice, t: number, length: number, hz: number, q: number, level: number) {
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  const band = v.ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = hz;
  band.Q.value = q;
  const env = v.ctx.createGain();
  env.gain.setValueAtTime(level, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(band).connect(env).connect(v.out);
  src.start(t, Math.random() * 1.5, length + 0.02);
}

const PATCHES: Record<string, Patch> = {
  chip: (v, t, k) => {
    tone(
      v,
      t,
      [
        [0, 5200 * k],
        [0.05, 3300 * k],
      ],
      0.16
    );
    return (
      tone(
        v,
        t + 0.17,
        [
          [0, 4800 * k],
          [0.05, 3100 * k],
        ],
        0.12
      ) + 0.17
    );
  },
  twitter: (v, t, k) => {
    let at = 0;
    for (let i = 0; i < 8; i += 1) {
      const f = (3000 + ((i * 7919) % 1900)) * k;
      tone(
        v,
        t + at,
        [
          [0, f],
          [0.035, f * 1.35],
          [0.065, f * 0.9],
        ],
        0.1
      );
      at += 0.075 + ((i * 31) % 5) * 0.012;
    }
    return at;
  },
  trill: (v, t, k) => {
    for (let i = 0; i < 13; i += 1)
      tone(
        v,
        t + i * 0.062,
        [
          [0, 4300 * k],
          [0.045, 3500 * k],
        ],
        0.11 * Math.sin((Math.PI * (i + 1)) / 14)
      );
    return 0.85;
  },
  flute: (v, t, k) => {
    const f = 1500 * k;
    tone(
      v,
      t,
      [
        [0, f],
        [0.14, f * 1.32],
      ],
      0.2,
      { attack: 0.03 }
    );
    tone(
      v,
      t + 0.17,
      [
        [0, f * 1.2],
        [0.12, f * 0.9],
      ],
      0.18,
      { attack: 0.02 }
    );
    tone(
      v,
      t + 0.32,
      [
        [0, f * 1.42],
        [0.12, f * 1.5],
        [0.36, f * 0.96],
      ],
      0.22,
      { attack: 0.03 }
    );
    tone(
      v,
      t + 0.32,
      [
        [0, f * 2.84],
        [0.36, f * 1.92],
      ],
      0.035
    );
    return 0.7;
  },
  pip: (v, t, k) =>
    tone(
      v,
      t,
      [
        [0, 1280 * k],
        [0.05, 1340 * k],
        [0.26, 1190 * k],
      ],
      0.2,
      { attack: 0.03 }
    ),
  coo: (v, t, k) => {
    const f = 470 * k;
    for (const [at, len] of [
      [0, 0.2],
      [0.27, 0.44],
      [0.78, 0.2],
    ]) {
      tone(
        v,
        t + at,
        [
          [0, f * 0.93],
          [len * 0.4, f],
          [len, f * 0.9],
        ],
        0.26,
        { attack: 0.05 }
      );
    }
    return 1;
  },
  purr: (v, t, k) =>
    tone(
      v,
      t,
      [
        [0, 430 * k],
        [1.1, 410 * k],
      ],
      0.24,
      { attack: 0.12, tremolo: 19 }
    ),
  hoot: (v, t, k) => {
    const f = 415 * k;
    tone(
      v,
      t,
      [
        [0, f],
        [0.35, f * 0.97],
      ],
      0.28,
      { attack: 0.06 }
    );
    tone(
      v,
      t + 0.75,
      [
        [0, f * 0.98],
        [0.3, f * 1.03],
        [1, f * 0.9],
      ],
      0.3,
      { attack: 0.08, tremolo: 7.5, depth: 0.45 }
    );
    return 1.8;
  },
  boom: (v, t, k) =>
    tone(
      v,
      t,
      [
        [0, 150 * k],
        [0.9, 138 * k],
      ],
      0.42,
      { attack: 0.16 }
    ),
  churr: (v, t, k) => {
    tone(
      v,
      t,
      [
        [0, 1750 * k],
        [0.9, 1750 * k],
        [1, 1500 * k],
        [1.7, 1500 * k],
      ],
      0.075,
      { type: 'triangle', attack: 0.18, tremolo: 34 }
    );
    return 1.7;
  },
  roll: (v, t, k) => {
    tone(
      v,
      t,
      [
        [0, 1500 * k],
        [0.16, 1850 * k],
        [0.3, 1450 * k],
      ],
      0.14,
      { tremolo: 27 }
    );
    return (
      tone(
        v,
        t + 0.36,
        [
          [0, 1600 * k],
          [0.22, 1350 * k],
        ],
        0.11,
        { tremolo: 27 }
      ) + 0.36
    );
  },
  drum: (v, t, k) => {
    for (let i = 0; i < 15; i += 1)
      breath(
        v,
        t + i * 0.045 * (1 - i * 0.012),
        0.04,
        1050 * k,
        3,
        0.55 * Math.sin((Math.PI * (i + 2)) / 18)
      );
    return 0.65;
  },
  croak: (v, t, k) => {
    for (const at of [0, 0.3]) {
      tone(
        v,
        t + at,
        [
          [0, 640 * k],
          [0.2, 420 * k],
        ],
        0.09,
        { type: 'sawtooth', tremolo: 62 }
      );
      breath(v, t + at, 0.2, 1100 * k, 1.4, 0.13);
    }
    return 0.55;
  },
  mew: (v, t, k) => {
    tone(
      v,
      t,
      [
        [0, 2300 * k],
        [0.12, 2500 * k],
        [0.75, 1500 * k],
      ],
      0.12,
      { attack: 0.05 }
    );
    return tone(
      v,
      t,
      [
        [0, 4600 * k],
        [0.75, 3000 * k],
      ],
      0.025
    );
  },
  cuckoo: (v, t, k) => {
    tone(
      v,
      t,
      [
        [0, 690 * k],
        [0.18, 670 * k],
      ],
      0.3,
      { attack: 0.03 }
    );
    return (
      tone(
        v,
        t + 0.32,
        [
          [0, 550 * k],
          [0.28, 535 * k],
        ],
        0.3,
        { attack: 0.03 }
      ) + 0.32
    );
  },
  /** A shutter in the grass, for everything that was seen and not heard. */
  none: (v, t) => {
    breath(v, t, 0.03, 2600, 1.2, 0.2);
    breath(v, t + 0.09, 0.045, 1700, 1.2, 0.16);
    return 0.15;
  },
};

/** Noise and tremolo lose level that a held note keeps. */
const QUIET: Record<string, number> = {
  chip: 1.4,
  churr: 1.9,
  drum: 1.9,
  croak: 1.7,
  none: 1.6,
  roll: 1.4,
  boom: 0.8,
};

export const VOICES = Object.keys(PATCHES);

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown: boolean) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i += 1) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    d[i] = brown ? last * 3.4 : w;
  }
  return b;
}

function openAir(ctx: BaseAudioContext) {
  const len = Math.floor(ctx.sampleRate * 2.6);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return b;
}

/** Slight, stable detuning so two finches are not the same finch. */
const tuning = (id: number) => 0.9 + ((id * 0.61803) % 1) * 0.22;

/** How many recordings are heard at once. */
const CHORUS = 6;
/** How late a voice may still come in, s. */
const LATE = 1.5;

export class Soundscape {
  readonly ctx: AudioContext | OfflineAudioContext;
  private noise: AudioBuffer;
  private dry: GainNode;
  private wet: GainNode;
  private master: GainNode;
  private crickets: GainNode;
  private wind: GainNode;
  private pad: GainNode;
  private hiss: GainNode;
  private busy = 0;
  private bank = new VoiceBank();
  private tapes: { level: GainNode; src: AudioBufferSourceNode; ends: number }[] = [];

  constructor(ctx: AudioContext | OfflineAudioContext) {
    this.ctx = ctx;
    this.noise = noiseBuffer(ctx, 2, false);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 8;
    // The compressor adds make-up gain and lets attacks through, so a dawn chorus
    // could still clip. A soft ceiling after it is inaudible on single voices.
    const half = ctx.createGain();
    half.gain.value = 0.5;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from(
      { length: 2049 },
      (_, i) => 0.92 * Math.tanh(((i / 1024 - 1) * 2) / 0.92)
    );
    ceiling.oversample = '2x';
    this.master.connect(limit).connect(half).connect(ceiling).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    const air = ctx.createConvolver();
    air.buffer = openAir(ctx);
    this.dry.connect(this.master);
    this.wet.connect(air).connect(this.master);

    this.wind = this.bed(noiseBuffer(ctx, 5, true), 420, 0.5);
    this.crickets = this.chorus();
    this.pad = this.drone();
    this.hiss = this.bed(noiseBuffer(ctx, 3, false), 5200, 0.6);
  }

  private bed(buffer: AudioBuffer, hz: number, q: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = hz;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return g;
  }

  private chorus() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    for (const [hz, rate, pan] of [
      [4350, 17, -0.6],
      [4620, 15.2, 0.5],
      [3980, 12.6, 0.1],
    ]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = hz;
      const am = this.ctx.createGain();
      am.gain.value = 0.5;
      const l = this.ctx.createOscillator();
      l.type = 'square';
      l.frequency.value = rate;
      const d = this.ctx.createGain();
      d.gain.value = 0.5;
      l.connect(d).connect(am.gain);
      const slow = this.ctx.createOscillator();
      slow.frequency.value = 0.21 + hz / 40000;
      const swell = this.ctx.createGain();
      swell.gain.value = 0.55;
      const sd = this.ctx.createGain();
      sd.gain.value = 0.45;
      slow.connect(sd).connect(swell.gain);
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      o.connect(am).connect(swell).connect(p).connect(g);
      for (const x of [o, l, slow]) x.start();
    }
    g.connect(this.master);
    return g;
  }

  private drone() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 620;
    // An open fifth and a ninth over a low D: no key to resolve to.
    for (const [hz, level] of [
      [73.4, 0.5],
      [110, 0.34],
      [164.8, 0.2],
      [220.5, 0.1],
    ]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const l = this.ctx.createGain();
      l.gain.value = level;
      const sway = this.ctx.createOscillator();
      sway.frequency.value = 0.03 + hz / 5000;
      const sd = this.ctx.createGain();
      sd.gain.value = level * 0.45;
      sway.connect(sd).connect(l.gain);
      o.connect(l).connect(f);
      o.start();
      sway.start();
    }
    f.connect(g);
    g.connect(this.master);
    g.connect(this.wet);
    return g;
  }

  /** Fades the whole piece in or out. */
  fade(on: boolean, seconds = 1.4) {
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, seconds / 3);
  }

  /** Beds follow the light: insects by night, wind by day, the drone when aloft. */
  weather(night: number, aloft: number) {
    const t = this.ctx.currentTime;
    this.crickets.gain.setTargetAtTime(0.0055 * night * (1 - aloft * 0.7), t, 0.8);
    this.wind.gain.setTargetAtTime((0.07 + 0.06 * (1 - night)) * (1 - aloft * 0.75), t, 0.8);
    this.pad.gain.setTargetAtTime(0.035 + aloft * 0.085, t, 1.2);
  }

  /**
   * A berry touched in a wet bunch: the leaves brush, the berry gives, and a drop of dew
   * goes into the lake after it. `size` is 0–1, and the bigger the berry the lower it is.
   */
  pluck(size: number, pan = 0) {
    const t = this.ctx.currentTime;
    const at = this.stand(pan, 0.7, 0.9);
    const brush = this.ctx.createBufferSource();
    brush.buffer = this.noise;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(5200, t);
    band.frequency.exponentialRampToValueAtTime(2600, t + 0.3);
    band.Q.value = 0.8;
    const soft = this.ctx.createGain();
    soft.gain.setValueAtTime(0, t);
    soft.gain.linearRampToValueAtTime(0.05, t + 0.05);
    soft.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    brush.connect(band).connect(soft).connect(at.level);
    brush.start(t, Math.random());
    brush.stop(t + 0.45);
    // A drop is heard as the bubble it shuts in: a short note that slides up.
    const drip = (when: number, hertz: number, level: number) => {
      const o = this.ctx.createOscillator();
      o.frequency.setValueAtTime(hertz, when);
      o.frequency.exponentialRampToValueAtTime(hertz * 1.9, when + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(level, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.17);
      o.connect(g).connect(at.level);
      o.start(when);
      o.stop(when + 0.2);
    };
    const low = 620 * 2 ** (-1.3 * size);
    drip(t, low, 0.22);
    drip(t + 0.95, low * 1.7, 0.09);
    at.leave(t + 1.3);
  }

  /** A flock going up: a hundred wings that start together and fall out of step. */
  wings(pan = 0, strength = 1) {
    const t = this.ctx.currentTime;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    const send = this.ctx.createGain();
    send.gain.value = 0.5;
    p.connect(this.dry);
    p.connect(send).connect(this.wet);
    for (const [hz, beats, late, level] of [
      [520, 9.2, 0, 0.4],
      [900, 10.7, 0.08, 0.32],
      [1700, 12.4, 0.2, 0.14],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.setValueAtTime(hz, t);
      band.frequency.linearRampToValueAtTime(hz * 1.35, t + 2.2);
      band.Q.value = 0.8;
      const beat = this.ctx.createGain();
      beat.gain.value = 0.55;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.setValueAtTime(beats * 1.25, t);
      lfo.frequency.linearRampToValueAtTime(beats * 0.8, t + 2);
      const depth = this.ctx.createGain();
      depth.gain.setValueAtTime(0.45, t);
      depth.gain.linearRampToValueAtTime(0.12, t + 1.8);
      lfo.connect(depth).connect(beat.gain);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * strength, t + 0.16 + late);
      g.gain.exponentialRampToValueAtTime(0.0002, t + 2.3 + late);
      src.connect(band).connect(beat).connect(g).connect(p);
      src.start(t, late * 3);
      lfo.start(t);
      src.stop(t + 2.6);
      lfo.stop(t + 2.6);
    }
    globalThis.setTimeout(() => {
      p.disconnect();
      send.disconnect();
    }, 5200);
  }

  /** One goes to sparks and off on the wind, the next gathers out of them. */
  scatter(way: number) {
    const t = this.ctx.currentTime + 0.02;
    const p = this.ctx.createStereoPanner();
    p.pan.setValueAtTime(0, t);
    p.pan.linearRampToValueAtTime(-0.6 * way, t + 1);
    p.pan.linearRampToValueAtTime(0.5 * way, t + 1.15);
    p.pan.linearRampToValueAtTime(0, t + 3);
    p.connect(this.dry);
    for (const [from, to, at, long, level] of [
      [900, 5600, 0, 1.35, 0.04],
      [420, 1500, 0.05, 1, 0.045],
      [5200, 640, 0.95, 1.9, 0.034],
      [240, 330, 1.3, 1.9, 0.07],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 1.1;
      band.frequency.setValueAtTime(from, t + at);
      band.frequency.exponentialRampToValueAtTime(to, t + at + long);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(level, t + at + long * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0002, t + at + long);
      src.connect(band).connect(g).connect(p);
      src.start(t + at, at);
      src.stop(t + at + long + 0.05);
    }
    // The sparks themselves: tiny, high, ever fewer, then ever more.
    for (let i = 0; i < 22; i += 1) {
      const away = i < 12;
      const at = away ? 0.1 + 1.1 * (i / 12) ** 1.6 : 1.1 + 1.5 * ((i - 11) / 11) ** 0.6;
      const o = this.ctx.createOscillator();
      o.frequency.value = 2300 + 4200 * ((i * 0.618) % 1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(0.0035 + 0.003 * ((i * 0.37) % 1), t + at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.16);
      o.connect(g).connect(p);
      o.start(t + at);
      o.stop(t + at + 0.18);
    }
    globalThis.setTimeout(() => p.disconnect(), 3600);
  }

  /** Has these ready before they are called on, one after another so nothing stutters. */
  async rehearse(all: Species[]) {
    for (const s of all) await this.bank.take(s.sci);
  }

  /** The needle is on the record, or off it: the groove itself is faintly heard. */
  groove(down: boolean) {
    this.hiss.gain.setTargetAtTime(down ? 0.0042 : 0, this.ctx.currentTime, down ? 0.12 : 0.3);
  }

  /** The shutter of a camera in the grass: what the needle passes that was seen, not heard. */
  shutter(pan = 0, near = 0.5, when = this.ctx.currentTime) {
    if (this.busy >= 22) return;
    const at = this.stand(pan, near, (0.42 + near * 1.18) * QUIET.none);
    at.leave(when + PATCHES.none({ ctx: this.ctx, out: at.level, noise: this.noise }, when, 1));
  }

  /** A frame of film going by a claw: a dry tick, and quieter the faster they come. */
  sprocket(pan = 0, near = 0.4, when = this.ctx.currentTime) {
    if (this.busy >= 14) return;
    const at = this.stand(pan, near, (0.3 + near * 0.7) * QUIET.none);
    const rig = { ctx: this.ctx, out: at.level, noise: this.noise };
    breath(rig, when, 0.014, 3900, 1.6, 0.13);
    breath(rig, when + 0.012, 0.03, 820, 2.2, 0.1);
    at.leave(when + 0.08);
  }

  /** Sings one record. `pan` −1…1, `near` 0…1. */
  sing(species: Species, pan = 0, near = 0.7, when = this.ctx.currentTime) {
    const phrase = this.bank.take(species.sci);
    if (phrase instanceof Promise) {
      // Worth waiting for, but not so long that it answers somebody else.
      void phrase.then(tape => {
        if (tape && this.ctx.currentTime < when + LATE) this.play(tape, pan, near, when);
      });
    } else if (phrase) this.play(phrase, pan, near, when);
    else if (this.busy < 22) {
      const level = (0.42 + near * 1.18) * (QUIET[species.voice] ?? 1);
      const at = this.stand(pan, near, level);
      const patch = PATCHES[species.voice] ?? PATCHES.chip;
      const rig = { ctx: this.ctx, out: at.level, noise: this.noise };
      at.leave(when + patch(rig, when, tuning(species.id)));
    }
  }

  /** A recording, from the place it is heard. */
  private play(tape: AudioBuffer, pan: number, near: number, when: number) {
    const at = this.stand(pan, near, 0.24 + near * 0.66);
    const src = this.ctx.createBufferSource();
    src.buffer = tape;
    src.connect(at.level);
    const start = Math.max(when, this.ctx.currentTime);
    src.start(start);
    at.leave(start + tape.duration);
    // Real birds talk over one another only so far: past a handful the first falls silent.
    this.tapes.push({ level: at.level, src, ends: start + tape.duration });
    this.tapes = this.tapes.filter(t => t.ends > this.ctx.currentTime);
    while (this.tapes.length > CHORUS) {
      const old = this.tapes.shift();
      old?.level.gain.setTargetAtTime(0, start, 0.09);
      old?.src.stop(start + 0.5);
    }
  }

  /** Somewhere to sing from: off to a side, and nearer or farther in the open air. */
  private stand(pan: number, near: number, loud: number) {
    const level = this.ctx.createGain();
    level.gain.value = loud;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    const send = this.ctx.createGain();
    send.gain.value = 0.75 - near * 0.4;
    level.connect(p).connect(this.dry);
    p.connect(send).connect(this.wet);
    this.busy += 1;
    const leave = (then: number) =>
      void globalThis.setTimeout(
        () => {
          this.busy -= 1;
          p.disconnect();
          send.disconnect();
        },
        (then - this.ctx.currentTime + 0.3) * 1000
      );
    return { level, leave };
  }
}
