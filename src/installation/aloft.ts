/**
 * The stations at dusk: every record is a paper lantern let go from the place where it was
 * made. They rise over the station, the wind takes them, and the day let go first is the
 * furthest along; when one has burnt out at the far end it is lit again at the near one.
 *
 * The same sum is done twice, here for the hand and the words, and in the shader that
 * draws them. Places are in valley units.
 */

import type { Archive } from './data';

/** One day of one station: the lanterns that were let go together. */
export interface Release {
  station: number;
  day: number;
  /** In the order of their minutes. */
  records: number[];
}

/** The way a station's lanterns go. */
export interface Stream {
  foot: [number, number, number];
  /** Where the wind takes them, unit length. */
  wind: [number, number];
  /** How far they get downwind and how high. */
  reach: number;
  climb: number;
  /** How thick the stream is at its far end. */
  girth: number;
  /** How far it swings aside, and where in the swing it starts. */
  wander: number;
  turn: number;
}

export interface Lanterns {
  streams: Stream[];
  releases: Release[];
  /** Which release a record belongs to. */
  release: Int32Array;
  /** For every record: how far along it set out, its place across the stream, its own pulse. */
  seat: Float32Array;
}

/** Seconds from the match to the dark. */
export const ROUND = 210;
/** The stream opens like a horn: this share of its girth at the mouth, and the rest later. */
const MOUTH = 0.58;
const FLARE = 1 - MOUTH;
const HORN = 1 - MOUTH ** 3;
/** They go out one after another, from here to the end. */
const DARK = 0.84;

/** Which way each of them is taken, by compass of the scene, and how steeply: at other
 *  heights there are other winds, and two streams side by side would be one. */
const WINDS: Record<string, [heading: number, steep: number]> = {
  CT47: [66, 0.44],
  CT44: [24, 0.66],
  CT46: [30, 0.62],
  CT48: [4, 0.7],
  CT49: [48, 0.6],
  CT45: [-8, 0.6],
  CT43: [56, 0.66],
  CT41: [70, 0.7],
};

const TAU = Math.PI * 2;
const part = (v: number) => v - Math.floor(v);
const made = new WeakMap<Archive, Lanterns>();

export function lanternsOf(archive: Archive): Lanterns {
  const known = made.get(archive);
  if (known) return known;
  const { projection, stations } = archive;
  const most = Math.max(...stations.map(s => s.total));
  const releases: Release[] = [];
  const release = new Int32Array(archive.count).fill(-1);
  const seat = new Float32Array(archive.count * 4);
  const streams = stations.map((s, station): Stream => {
    const [x, z] = projection.project(s.lat, s.lng);
    const mine = Array.from({ length: archive.count }, (_, i) => i)
      .filter(i => archive.st[i] === station)
      .sort((a, b) => archive.day[a] - archive.day[b] || archive.minute[a] - archive.minute[b]);
    const own: Release[] = [];
    for (const i of mine) {
      const last = own[own.length - 1];
      if (last?.day === archive.day[i]) last.records.push(i);
      else own.push({ station, day: archive.day[i], records: [i] });
    }
    // A breath between one day and the next, where a day is big enough to be seen as one.
    const pause = own.map(r => Math.min(r.records.length * 0.3, mine.length * 0.022));
    const all = mine.length + pause.reduce((n, p) => n + p, 0);
    let at = 0;
    own.forEach((r, k) => {
      r.records.forEach((i, j) => {
        release[i] = releases.length;
        // Even across the stream and never in rows: two steps that never meet again.
        const out = part(0.5 + (at + j) * 0.7548777) ** 0.8 * 1.25;
        const round = (at + j) * 2.3999632;
        seat.set(
          [
            1 - (at + j + 0.5) / all,
            Math.cos(round) * out,
            Math.sin(round) * out,
            part(i * 0.5698403),
          ],
          i * 4
        );
      });
      at += r.records.length + pause[k];
      releases.push(r);
    });
    const share = Math.cbrt(Math.max(s.total, 1) / most);
    const [heading, steep] = WINDS[s.id] ?? [40, 0.65];
    const long = 47 * share;
    const a = (heading * Math.PI) / 180;
    return {
      foot: [x, projection.ground(s.lat, s.lng) + 0.35, z],
      wind: [Math.cos(a), Math.sin(a)],
      reach: long * Math.sqrt(1 - steep * steep),
      climb: long * steep * 0.82,
      girth: 4.9 * share,
      wander: long * 0.09,
      turn: part(station * 0.618034) * TAU,
    };
  });
  const all = { streams, releases, release, seat };
  made.set(archive, all);
  return all;
}

/** Where the lantern of a record is, and how far along its way: [x, y, z, 0–1]. */
export function aloft(archive: Archive, i: number, time: number): [number, number, number, number] {
  const { streams, seat } = lanternsOf(archive);
  const s = streams[archive.st[i]];
  const q = part(seat[i * 4] + time / ROUND);
  const pulse = seat[i * 4 + 3] * TAU;
  const wide = Math.cbrt(q * HORN + MOUTH ** 3);
  const u = (wide - MOUTH) / FLARE;
  const along = s.reach * u * Math.sqrt(u);
  const up = s.climb * u * (2 - u);
  const over = 1.5 * s.reach * Math.sqrt(u) + 0.01;
  const rise = 2 * s.climb * (1 - u);
  const long = Math.hypot(over, rise);
  const neck = Math.min(1, u / 0.14);
  const g = s.girth * wide * (0.22 + 0.78 * neck * neck * (3 - 2 * neck));
  const side =
    s.wander * Math.sin(u * 3.6 + s.turn) * u +
    seat[i * 4 + 1] * g +
    0.16 * Math.sin(time * 0.43 + pulse);
  const lift = seat[i * 4 + 2] * g * 0.8 + 0.13 * Math.sin(time * 0.61 + pulse * 3);
  const [wx, wz] = s.wind;
  // Of those lit together some are quicker off than others.
  const loose = (part(seat[i * 4 + 3] * 13.7) - 0.5) * g * 0.75;
  const ahead = along + (over * loose - rise * lift) / long;
  return [
    s.foot[0] + wx * ahead - wz * side,
    s.foot[1] + up + (over * lift + rise * loose) / long,
    s.foot[2] + wz * ahead + wx * side,
    q,
  ];
}

/** `uStreams`: three vectors a station, as `streamed` lays them out. */
export const ALOFT = (stations: number) => /* glsl */ `
  uniform vec4 uStreams[${stations * 3}];
  float stepped(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  /** Where a lantern is and, in w, how much of its flame is left. */
  vec4 aloft(int station, vec4 seat, float time){
    vec4 a = uStreams[station * 3], b = uStreams[station * 3 + 1], c = uStreams[station * 3 + 2];
    float q = fract(seat.x + time / ${ROUND.toFixed(1)});
    float pulse = seat.w * ${TAU.toFixed(6)};
    float wide = pow(q * ${HORN.toFixed(6)} + ${(MOUTH ** 3).toFixed(6)}, 1.0 / 3.0);
    float u = max((wide - ${MOUTH.toFixed(3)}) / ${FLARE.toFixed(3)}, 0.0);
    float along = b.z * u * sqrt(u), up = b.w * u * (2.0 - u);
    float over = 1.5 * b.z * sqrt(u) + 0.01, rise = 2.0 * b.w * (1.0 - u);
    float far = length(vec2(over, rise));
    float g = a.w * wide * (0.22 + 0.78 * stepped(0.0, 0.14, u));
    float side = c.x * sin(u * 3.6 + c.y) * u + seat.y * g + 0.16 * sin(time * 0.43 + pulse);
    float lift = seat.z * g * 0.8 + 0.13 * sin(time * 0.61 + pulse * 3.0);
    float loose = (fract(seat.w * 13.7) - 0.5) * g * 0.75;
    float ahead = along + (over * loose - rise * lift) / far;
    float end = ${DARK.toFixed(3)} + ${(1 - DARK).toFixed(3)} * seat.w;
    return vec4(
      a.x + b.x * ahead - b.y * side, a.y + up + (over * lift + rise * loose) / far, a.z + b.y * ahead + b.x * side,
      stepped(0.0, 0.02, q) * (1.0 - stepped(end - 0.07, end, q)));
  }
`;

/** The same streams as the shader reads them. */
export const streamed = ({ streams }: Lanterns): number[] =>
  streams.flatMap(s => [...s.foot, s.girth, ...s.wind, s.reach, s.climb, s.wander, s.turn, 0, 0]);
