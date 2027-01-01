/**
 * The hour.
 *
 * One number — local time of day — lights everything: where the sun stands, what
 * colour the sky is, how thick the haze, whether the windows are lit. Acts ask
 * for an hour and the world runs forward to it, so moving between acts is also
 * time passing. Nothing in the scene sets its own light.
 */

import { Color, Vector3 } from 'three';
import { MODEL } from './layouts';
import { LAKE_PHASE, litOf } from './moon';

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
  {
    at: -18,
    zenith: '#050a1e',
    mid: '#0a1230',
    horizon: '#18203f',
    glow: '#1b2142',
    light: '#7f9ccc',
    power: 1.3,
    ambient: 0.8,
  },
  {
    at: -10,
    zenith: '#070e25',
    mid: '#101b3d',
    horizon: '#252d50',
    glow: '#40324f',
    light: '#8aa2d0',
    power: 0.9,
    ambient: 0.7,
  },
  {
    at: -5,
    zenith: '#0c1836',
    mid: '#27375f',
    horizon: '#5d5673',
    glow: '#d0694a',
    light: '#a79bbd',
    power: 0.3,
    ambient: 0.62,
  },
  {
    at: -1,
    zenith: '#182b55',
    mid: '#41527f',
    horizon: '#94788a',
    glow: '#ff9350',
    light: '#ffa873',
    power: 0.7,
    ambient: 0.8,
  },
  {
    at: 4,
    zenith: '#1f3a69',
    mid: '#54719b',
    horizon: '#ab93a0',
    glow: '#ffb469',
    light: '#ffc389',
    power: 2.5,
    ambient: 0.85,
  },
  {
    at: 14,
    zenith: '#2a5488',
    mid: '#7199bd',
    horizon: '#a3b7c6',
    glow: '#ffdca4',
    light: '#ffe3bd',
    power: 2.8,
    ambient: 1,
  },
  {
    at: 60,
    zenith: '#2c5c96',
    mid: '#7ba6cb',
    horizon: '#97b7d0',
    // High up it lights the whole sky alike and no longer hugs the horizon.
    glow: '#c9d8e0',
    light: '#fff3dd',
    power: 1.95,
    ambient: 0.82,
  },
];

const parsed = KEYS.map(k => ({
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

/**
 * `model` is the valley again, cut out round and set on a stand among the stars;
 * `lake` is the still water every chart of the piece is reflected in; `chart` is the valley
 * a third time, as a scale model of its zones.
 */
export type Stage = 'estate' | 'valley' | 'chart' | 'model' | 'lake';

/**
 * Which compass bearing lies straight ahead (−z) on each stage. The château is
 * filmed looking west across its pond, so the sun goes down behind it; the
 * valley keeps north up.
 */
const AHEAD: Record<Stage, number> = {
  estate: 268 * RAD,
  valley: 0,
  chart: 0,
  model: 0,
  lake: 60 * RAD,
};

export interface World {
  hour: number;
  stage: Stage;
  /** 0 on the ground, 1 when the act floats free among the stars. */
  aloft: number;
  /** Radius of ground left around the model's middle, valley units. */
  disc: number;
  /** While the model still stands: how much of the lake has come in around it, 0–1. */
  flood: number;
  /** How far the model has gone down into that lake, scene units. */
  sunk: number;
  /** How far the scale model has taken the place of the living valley, 0–1. */
  chart: number;
  /** Multiplies distance for the haze, so a shrinking valley keeps its air. */
  air: number;
  /** And so does the shot, where it is taken from very far: 1, or less. */
  clear: number;
  /** The camera goes under in a glass: height of the wine in the frame, and how opaque. */
  wine: { line: number; full: number };
  sky: Sky;
  /** Unit vector toward the sun, or toward the moon once the sun is well down. */
  key: Vector3;
  sun: Vector3;
  fog: Color;
  /** 0 by day, 1 in full dark; lamps and stars follow it. */
  night: number;
  /** The château when it is first seen: how far it has come out of the dusk, and its lamps. */
  house: { seen: number; lamps: number };
  /** The moon over the lake: 0 new, 0.5 full. The night there is as light as it is. */
  phase: number;
  /** Whether that moon is up: 1 where it hangs, 0 behind the woods. */
  up: number;
  /** How far the lens is open: 1, or less where a scene looks into the sun. */
  exposure: number;
  /** Seconds since the piece began; frozen for visitors who ask for less motion. */
  time: number;
}

/** The wine is below the frame. */
export const DRY = -0.2;

export const makeWorld = (hour: number, stage: Stage): World => {
  const w: World = {
    hour,
    stage,
    aloft: stage === 'model' || stage === 'chart' ? 1 : 0,
    disc: MODEL.radius,
    flood: 0,
    sunk: 0,
    chart: stage === 'chart' ? 1 : 0,
    air: 1,
    clear: 1,
    wine: { line: DRY, full: 0 },
    sky: makeSky(),
    key: new Vector3(0, 1, 0),
    sun: new Vector3(0, 1, 0),
    fog: new Color(),
    night: 0,
    house: { seen: 0, lamps: 0 },
    phase: LAKE_PHASE,
    up: 1,
    exposure: 1,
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
/** Over the lake the moon hangs low ahead and lights the woods from behind. */
export const LAKE_MOON = new Vector3(-0.19, 0.11, -0.975).normalize();
/** The same moon as it is seen, which may have gone down; its light keeps the old direction. */
export const SEEN_MOON = LAKE_MOON.clone();
/** By daybreak it has gone on westward, rad; in «Мера» it then looks out between two glasses. */
const MOON_WEST = 0.094;
const BEARING = Math.atan2(LAKE_MOON.x, -LAKE_MOON.z);
const OPPOSITE = new Vector3();
const moon = new Vector3();

export function updateWorld(w: World): void {
  skyAt(w.hour, w.sky);
  const { elevation, azimuth } = solarAt(w.hour);
  const el = elevation * RAD;
  // Over the model the sun rides the hand of the dial, so the hour and the light
  // come from one place; its height is still the real one.
  // On the way up from the valley the one becomes the other.
  let a = azimuth - AHEAD[w.stage];
  if (w.stage === 'model') {
    const gap = (w.hour / 24) * Math.PI * 2 - a;
    a += Math.atan2(Math.sin(gap), Math.cos(gap)) * w.aloft;
  }
  w.sun.set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
  const gone = 0.5 * (smooth(2.4, 3.6, w.hour) + smooth(5.2, 6, w.hour)) * smooth(12, 7, w.hour);
  const west = BEARING + MOON_WEST * gone;
  const flat = Math.hypot(LAKE_MOON.x, LAKE_MOON.z);
  LAKE_MOON.set(Math.sin(west) * flat, LAKE_MOON.y, -Math.cos(west) * flat);
  SEEN_MOON.copy(LAKE_MOON);
  SEEN_MOON.y -= 0.24 * (1 - w.up);
  SEEN_MOON.normalize();
  const dark = smooth(-2, -7, elevation);
  w.key.copy(w.sun);
  // Keep the key light above the ground through the crossover.
  w.key.y = Math.max(w.key.y, 0.045);
  if (w.stage === 'model') OPPOSITE.set(-Math.sin(a), 0.72, Math.cos(a)).normalize();
  moon.copy(w.stage === 'lake' ? LAKE_MOON : MOON);
  if (w.stage === 'model') moon.lerp(OPPOSITE, w.aloft).lerp(LAKE_MOON, w.flood).normalize();
  w.key.lerp(moon, dark).normalize();
  w.night = smooth(1, -7, elevation);
  if (w.stage === 'lake') {
    // The night over the lake is the moon's: with less of it the air and the woods go dark.
    const shade = 1 + (nightlight(w) - 1) * 0.5 * w.night;
    for (const c of [w.sky.zenith, w.sky.mid, w.sky.horizon, w.sky.glow]) c.multiplyScalar(shade);
  }
  w.fog.copy(w.sky.horizon).lerp(w.sky.mid, 0.25);
}

/** How far the lens stops down for a high sun over the valley: 1 at dawn, dusk and on the model. */
export const daystop = (w: World) => {
  const land = w.stage === 'valley' ? 1 : w.stage === 'model' ? 1 - w.aloft : 0;
  return 1 - 0.34 * land * smooth(6, 34, w.sky.elevation);
};

/** How much light the moon gives against the moon the lake was lit for: 0 new or set, a little
 *  over 1 full. */
export const moonlight = (w: World) => (w.up * litOf(w.phase)) / litOf(LAKE_PHASE);

/** The same for whatever the twilight lights as well, where the moon hardly counts. */
export const nightlight = (w: World) =>
  1 + (moonlight(w) - 1) * (0.1 + 0.9 * smooth(-6, -12, w.sky.elevation));

/** Runs the clock forward only; the piece never rewinds. */
export const hoursUntil = (from: number, to: number) => (((to - from) % 24) + 24) % 24;

/**
 * Share of the light that reaches the ground. The model floats in the dark with a
 * lamp on it: full daylight would only bleach it, and its shadows are deeper.
 */
export const underSky = (w: World) => {
  const lamp = w.stage === 'model' ? w.aloft * (1 - w.night * 0.6) : 0;
  // After dark it would be a black lump; a lamp somewhere over the table sees to that.
  const low = Math.min(1, Math.max(0, (14 - w.sky.elevation) / 18));
  const late = w.stage === 'model' ? 1 + 1.3 * w.aloft * low : 1;
  return { key: 1 - 0.3 * lamp, fill: (1 - 0.55 * lamp) * late };
};
