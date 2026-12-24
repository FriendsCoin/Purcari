/**
 * The hour.
 *
 * One number — local time of day — lights everything: where the sun stands, what
 * colour the sky is, how thick the haze, whether the windows are lit. Acts ask
 * for an hour and the world runs forward to it, so moving between acts is also
 * time passing. Nothing in the scene sets its own light.
 */

import { Color, Vector3 } from 'three';

const RAD = Math.PI / 180;
const LAT = 46.52 * RAD;
/** Sun over Purcari on 4 August, the busiest day of the acoustic record. */
const DECLINATION = 17.2 * RAD;
const SOLAR_NOON = 13.12;

export function solarAt(hour: number): { elevation: number; azimuth: number } {
  const h = (hour - SOLAR_NOON) * 15 * RAD;
  const sinEl =
    Math.sin(LAT) * Math.sin(DECLINATION) + Math.cos(LAT) * Math.cos(DECLINATION) * Math.cos(h);
  const el = Math.asin(sinEl);
  const cosAz =
    (Math.sin(DECLINATION) - sinEl * Math.sin(LAT)) / (Math.cos(el) * Math.cos(LAT) || 1e-6);
  const az = Math.acos(Math.min(1, Math.max(-1, cosAz)));
  return { elevation: el / RAD, azimuth: Math.sin(h) > 0 ? 2 * Math.PI - az : az };
}

interface SkyKey {
  at: number;
  zenith: string;
  mid: string;
  horizon: string;
  /** Glow that hugs the horizon under the sun. */
  glow: string;
  light: string;
  power: number;
  ambient: number;
}

/** Keyed by solar elevation in degrees, not by clock, so dawn and dusk agree. */
const KEYS: SkyKey[] = [
  { at: -18, zenith: '#02040a', mid: '#050914', horizon: '#0a1120', glow: '#0a1120', light: '#7f9ccc', power: 0.35, ambient: 0.32 },
  { at: -10, zenith: '#050a1a', mid: '#0d1732', horizon: '#1f2a48', glow: '#3a2f4a', light: '#8aa2d0', power: 0.32, ambient: 0.42 },
  { at: -5, zenith: '#0c1836', mid: '#27375f', horizon: '#5d5673', glow: '#d0694a', light: '#a79bbd', power: 0.3, ambient: 0.62 },
  { at: -1, zenith: '#182b55', mid: '#4a5c86', horizon: '#a88a8c', glow: '#ff9350', light: '#ffa873', power: 0.7, ambient: 0.8 },
  { at: 4, zenith: '#23406f', mid: '#6582a4', horizon: '#d2ae90', glow: '#ffc27c', light: '#ffc389', power: 2.5, ambient: 0.85 },
  { at: 14, zenith: '#2a5488', mid: '#7199bd', horizon: '#bccbd0', glow: '#ffe2b0', light: '#ffe3bd', power: 3.2, ambient: 1 },
  { at: 60, zenith: '#2c5c96', mid: '#7ba6cb', horizon: '#c6d6dc', glow: '#fff0d0', light: '#fff3dd', power: 3.3, ambient: 1.05 },
];

const parsed = KEYS.map((k) => ({
  ...k,
  zenith: new Color(k.zenith),
  mid: new Color(k.mid),
  horizon: new Color(k.horizon),
  glow: new Color(k.glow),
  light: new Color(k.light),
}));

export interface Sky {
  zenith: Color;
  mid: Color;
  horizon: Color;
  glow: Color;
  light: Color;
  power: number;
  ambient: number;
  elevation: number;
}

export const makeSky = (): Sky => ({
  zenith: new Color(),
  mid: new Color(),
  horizon: new Color(),
  glow: new Color(),
  light: new Color(),
  power: 0,
  ambient: 0,
  elevation: 0,
});

export function skyAt(hour: number, out: Sky = makeSky()): Sky {
  const { elevation } = solarAt(hour);
  let i = 0;
  while (i < parsed.length - 2 && elevation > parsed[i + 1].at) i += 1;
  const a = parsed[i];
  const b = parsed[i + 1];
  const t = Math.min(1, Math.max(0, (elevation - a.at) / (b.at - a.at)));
  out.zenith.lerpColors(a.zenith, b.zenith, t);
  out.mid.lerpColors(a.mid, b.mid, t);
  out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.glow.lerpColors(a.glow, b.glow, t);
  out.light.lerpColors(a.light, b.light, t);
  out.power = a.power + (b.power - a.power) * t;
  out.ambient = a.ambient + (b.ambient - a.ambient) * t;
  out.elevation = elevation;
  return out;
}

export type Stage = 'estate' | 'valley' | 'sky';

/**
 * Which compass bearing lies straight ahead (−z) on each stage. The château is
 * filmed looking west across its pond, so the sun goes down behind it; the
 * valley keeps north up.
 */
const AHEAD: Record<Stage, number> = { estate: 268 * RAD, valley: 0, sky: 0 };

export interface World {
  hour: number;
  stage: Stage;
  /** 0 on the ground, 1 when the act floats free in the night sky. */
  aloft: number;
  sky: Sky;
  /** Unit vector toward the sun, or toward the moon once the sun is well down. */
  key: Vector3;
  sun: Vector3;
  fog: Color;
  /** 0 by day, 1 in full dark; lamps and stars follow it. */
  night: number;
  /** Seconds since the piece began; frozen for visitors who ask for less motion. */
  time: number;
}

export const makeWorld = (hour: number, stage: Stage): World => {
  const w: World = {
    hour,
    stage,
    aloft: stage === 'sky' ? 1 : 0,
    sky: makeSky(),
    key: new Vector3(0, 1, 0),
    sun: new Vector3(0, 1, 0),
    fog: new Color(),
    night: 0,
    time: 0,
  };
  updateWorld(w);
  return w;
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const MOON = new Vector3(-0.45, 0.62, 0.55).normalize();

export function updateWorld(w: World): void {
  skyAt(w.hour, w.sky);
  const { elevation, azimuth } = solarAt(w.hour);
  const el = elevation * RAD;
  const a = azimuth - AHEAD[w.stage];
  w.sun.set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
  const dark = smooth(-2, -7, elevation);
  w.key.copy(w.sun);
  // Keep the key light above the ground through the crossover.
  w.key.y = Math.max(w.key.y, 0.045);
  w.key.lerp(MOON, dark).normalize();
  w.night = smooth(1, -7, elevation);
  w.fog.copy(w.sky.horizon).lerp(w.sky.mid, 0.25);
}

/** Runs the clock forward only; the piece never rewinds. */
export const hoursUntil = (from: number, to: number) => (((to - from) % 24) + 24) % 24;
