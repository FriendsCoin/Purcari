/**
 * The birds themselves: a phrase of a real recording for each species that has a free
 * one, from xeno-canto or iNaturalist. scripts/voices finds, checks and cuts them.
 */

import { DataTexture, LinearFilter, RedFormat } from 'three';
import type { Archive } from './data';
import credits from './assets/voices-credits.json';

export interface Recording {
  from: string;
  by: string;
  licence: string;
  page: string;
  seconds: number;
  /** How loud it is from step to step, a hex digit pair for each. */
  swell: string;
}

const known = credits as { [sci: string]: Recording | undefined };
export const recordingOf = (sci: string): Recording | null => known[sci] ?? null;
/** Whose voices these are, species by species. */
export const RECORDINGS = Object.entries(known) as Array<[sci: string, own: Recording]>;

/** What a row of `swell` covers, s, and in how many steps. */
export const PHRASE = 3.2;
export const SWELL_STEPS = 64;

/** Loudness of a species' phrase at each step, 0–1. Those without one are given a chirp. */
export function swellOf(sci: string): number[] {
  const own = recordingOf(sci)?.swell;
  return Array.from({ length: SWELL_STEPS }, (_, i) => {
    if (own) return (parseInt(own.slice(i * 2, i * 2 + 2), 16) || 0) / 255;
    const t = ((i + 0.5) / SWELL_STEPS) * PHRASE;
    return Math.exp(-t * 1.6) * (0.75 + 0.25 * Math.cos(t * 24));
  });
}

const drawn = new WeakMap<Archive, DataTexture>();

/** The same for the shaders: a row for each species, time to the right. */
export function swellTexture(archive: Archive): DataTexture {
  const done = drawn.get(archive);
  if (done) return done;
  const rows = archive.species.map(s => swellOf(s.sci).map(v => Math.round(v * 255)));
  const t = new DataTexture(
    Uint8Array.from(rows.flat()),
    SWELL_STEPS,
    archive.species.length,
    RedFormat
  );
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  drawn.set(archive, t);
  return t;
}

/** `swell(species, age)`: how loud a voice is so long after it began. */
export const SWELL = /* glsl */ `
  uniform sampler2D uSwell;
  float swell(float species, float age){
    float rows = float(textureSize(uSwell, 0).y);
    float on = step(0.0, age) * step(age, ${PHRASE.toFixed(1)});
    return on * texture2D(uSwell, vec2(clamp(age / ${PHRASE.toFixed(1)}, 0.0, 1.0), (floor(species + 0.5) + 0.5) / rows)).r;
  }
`;

function bytes(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out.buffer;
}

/**
 * The phrases themselves. The pack is fetched when sound is first wanted, and each
 * voice decoded when it is first called on, at half the usual rate: no bird here
 * sings above 11 kHz, and all of them together take a third of the memory.
 */
export class VoiceBank {
  private pack: Promise<Record<string, string>> | null = null;
  private ready = new Map<string, AudioBuffer | null>();
  private coming = new Map<string, Promise<AudioBuffer | null>>();
  private studio = new OfflineAudioContext(1, 1, 24000);

  /** The phrase, a promise of it while it is on its way, or null if there is none. */
  take(sci: string): AudioBuffer | Promise<AudioBuffer | null> | null {
    if (!recordingOf(sci)) return null;
    const done = this.ready.get(sci);
    if (done !== undefined) return done;
    let wait = this.coming.get(sci);
    if (!wait) {
      this.pack ??= import('./assets/voices.json').then(m => m.default as Record<string, string>);
      wait = this.pack
        .then(all => this.studio.decodeAudioData(bytes(all[sci])))
        .catch(() => null)
        .then(b => {
          this.ready.set(sci, b);
          this.coming.delete(sci);
          return b;
        });
      this.coming.set(sci, wait);
    }
    return wait;
  }
}
