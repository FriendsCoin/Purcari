/**
 * The wood of the harp: an old vine cast in gilt bronze. Its trunk comes up out of the
 * lake, bends over into the neck and runs out into the tendril the rare species hang in.
 * A leaf of enamel stands over every string, in the colour of the hour the species was
 * recorded in most; a rare species hangs as a bunch of glass berries, one for each of its records.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Archive } from '../data';
import { HARP, harpTo, mulberry32, pegAt, scrollAt, scrollFrom, stringHeight } from '../layouts';
import { INK } from '../theme';

type P2 = [u: number, v: number];

/** The neck clears a peg by at least this much; it is thickest where the strings are long. */
const CLEAR = { least: 0.3, more: 0.42 };
const STEP = 0.1;

const gaugeOf = (tall: number) => Math.sqrt(Math.min(1, Math.max(0, (tall - 0.35) / 16.4)));

/**
 * The line of the neck over the standing strings, in the plane of the harp: as low as it
 * can be without a corner in it, and nowhere under the end of a string.
 */
export function neckLine(archive: Archive): P2[] {
  const from = scrollFrom(archive);
  const pegs = Array.from({ length: from }, (_, i): P2 => {
    const [u, v] = pegAt(archive, i);
    return [u, v + CLEAR.least + CLEAR.more * gaugeOf(v)];
  });
  const end = scrollAt(0);
  const [start, stop] = [-0.9, end[0]];
  const n = Math.round((stop - start) / STEP);
  const line: number[] = [];
  let k = 0;
  for (let i = 0; i <= n; i += 1) {
    const u = start + ((stop - start) * i) / n;
    while (k + 1 < pegs.length && pegs[k + 1][0] < u) k += 1;
    const [a, b] = [pegs[k], pegs[k + 1] ?? end];
    const t = Math.min(1, Math.max(0, (u - a[0]) / Math.max(1e-6, b[0] - a[0])));
    line.push(a[1] + (b[1] - a[1]) * t);
  }
  const floor = line.slice();
  // Drawn tight and let out again, until it hangs over them all in one sweep.
  for (let turn = 0; turn < 110; turn += 1) {
    for (let i = 1; i < n; i += 1) line[i] += ((line[i - 1] + line[i + 1]) / 2 - line[i]) * 0.9;
    if (turn < 80) for (let i = 1; i < n; i += 1) line[i] = Math.max(line[i], floor[i]);
    line[0] = line[1] + (line[1] - line[2]) * 0.4;
    line[n] = end[1];
    line[n - 1] = Math.max(end[1], line[n - 1]);
  }
  // The last passes only round it off; what they took from the clearance is given back.
  let short = 0;
  pegs.forEach(([u, v]) => {
    const at = (u - start) / STEP;
    const i = Math.min(n - 1, Math.floor(at));
    const own = line[i] + (line[i + 1] - line[i]) * (at - i);
    short = Math.max(short, v - CLEAR.least * 0.4 - own);
  });
  return line.map((v, i) => [
    start + ((stop - start) * i) / n,
    v + short * Math.min(1, (n - i) / 30),
  ]);
}

/** How thick it is at a share of its length, from the root to the eye. */
function girthAt(share: number, bend: number): number {
  if (share < bend) {
    const t = share / bend;
    return 0.56 + 0.62 * Math.exp(-t * 9) + 0.12 * Math.exp(-(((t - 0.93) / 0.07) ** 2));
  }
  const t = (share - bend) / (1 - bend);
  // It ends in a bud, closed at the tip.
  const left = 1 - t;
  const bud = 0.12 * Math.exp(-(((left - 0.014) / 0.011) ** 2));
  return (
    ((0.1 + 0.46 * left ** 1.5) * Math.min(1, 0.3 + left * 12) + bud) * Math.min(1, left / 0.006)
  );
}

/** A little noise along a line. */
export const waver = (x: number) =>
  Math.sin(x * 1.7) * 0.5 + Math.sin(x * 3.1 + 1.3) * 0.3 + Math.sin(x * 5.3 + 4.1) * 0.2;

export interface Mould {
  position: number[];
  normal: number[];
  /** Height of the relief 0–1, length along it, place in the order it grows, warmth. */
  carve: number[];
  index: number[];
}

/** Sweeps a round of varying girth along a line, with bark on it where it is old. */
export function sweep(
  out: Mould,
  line: Vector3[],
  around: number,
  girth: (i: number) => number,
  grows: (i: number) => number,
  bark: (i: number) => number,
  warm: Vector3
) {
  const base = out.position.length / 3;
  const rings = line.length;
  const at: Vector3[] = [];
  const carve: number[] = [];
  const [tangent, side, up] = [new Vector3(), new Vector3(), new Vector3(0, 0, 1)];
  let run = 0;
  for (let i = 0; i < rings; i += 1) {
    tangent.subVectors(line[Math.min(rings - 1, i + 1)], line[Math.max(0, i - 1)]).normalize();
    // Carried along without turning, so the bark twists only as it is told to.
    if (i === 0 && Math.abs(tangent.z) > 0.9) up.set(1, 0, 0);
    up.addScaledVector(tangent, -up.dot(tangent)).normalize();
    side.crossVectors(tangent, up);
    if (i > 0) run += line[i].distanceTo(line[i - 1]);
    const [r, old] = [girth(i), bark(i)];
    for (let k = 0; k < around; k += 1) {
      const a = (k / around) * Math.PI * 2;
      const twist = run * 0.5 + waver(run * 0.45) * 0.7;
      // Round at the bottom of the groove: a sharp one would catch stray sparks of light.
      const rope = ((Math.cos(a * 2 + twist) ** 2 + 0.03) / 1.03) ** 0.35;
      const fibre = 0.5 + 0.5 * Math.cos(a * 7 - run * 0.55 + 2 * waver(run * 0.8 + a));
      const lift = 0.7 * rope + 0.3 * fibre;
      const knot = 1 + 0.12 * old * waver(run * 0.9 + 2.2 * Math.cos(a));
      const d = r * knot * (1 + old * 0.42 * (lift - 0.62));
      at.push(
        line[i]
          .clone()
          .addScaledVector(side, Math.cos(a) * d)
          .addScaledVector(up, Math.sin(a) * d)
      );
      carve.push(1 + (lift - 1) * Math.min(1, old * 1.25), run, grows(i), 0);
    }
  }
  const [p, q, m] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < rings; i += 1)
    for (let k = 0; k < around; k += 1) {
      const own = at[i * around + k];
      p.subVectors(
        at[Math.min(rings - 1, i + 1) * around + k],
        at[Math.max(0, i - 1) * around + k]
      );
      q.subVectors(
        at[i * around + ((k + 1) % around)],
        at[i * around + ((k + around - 1) % around)]
      );
      m.crossVectors(q, p).normalize();
      if (m.dot(q.subVectors(own, line[i])) < 0) m.negate();
      // The strings light the wood from inside the harp.
      p.subVectors(warm, own);
      const far = p.length();
      const lit = Math.max(0, m.dot(p) / far) ** 1.5 / (1 + (far / 11) ** 2);
      out.position.push(own.x, own.y, own.z);
      out.normal.push(m.x, m.y, m.z);
      const c = (i * around + k) * 4;
      out.carve.push(carve[c], carve[c + 1], carve[c + 2], lit);
      if (i < rings - 1) {
        const [a, b] = [base + i * around + k, base + i * around + ((k + 1) % around)];
        out.index.push(a, a + around, b, b, a + around, b + around);
      }
    }
}

/**
 * A vine leaf by its edge: how far it reaches at an angle from the midrib. `whole` fills in
 * the bays between its lobes: a leaf cut in metal has none of it, a living one a good half.
 */
export function leafEdge(angle: number, whole = 0): number {
  const a = Math.abs(angle);
  const lobes: Array<[at: number, long: number, wide: number]> = [
    [0, 1, 0.42],
    [0.92, 0.84, 0.42],
    [1.92, 0.6, 0.5],
  ];
  let r = 0.4 * Math.min(1, (Math.PI - a) / 0.5) + 0.07;
  for (const [at, long, wide] of lobes) {
    const x = (a - at) / wide;
    r = Math.max(r, long * Math.exp(-0.62 * Math.abs(x) ** 1.7));
  }
  if (whole) {
    const heart = (0.93 - 0.115 * a) * Math.min(1, 0.25 + (Math.PI - a) / 0.55);
    r += Math.max(0, heart - r) * whole;
  }
  // Toothed, coarser at the tips.
  const tooth = Math.abs(((((a * 5.6) % 1) + 1) % 1) - 0.5) * 2;
  return r * (0.93 + (0.1 + 0.05 * whole) * tooth);
}

/** The blade, lying in the plane of x and y with its stalk at the origin and its tip at y = 1. */
export function leafBlade(fine: boolean, whole = 0): InstancedBufferGeometry {
  const [spokes, rings] = fine ? [112, 7] : [64, 4];
  const p: number[] = [];
  const blade: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j += 1)
    for (let i = 0; i <= spokes; i += 1) {
      const a = (i / spokes) * Math.PI * 2 - Math.PI;
      const share = j / rings;
      const r = leafEdge(a, whole) * share;
      const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
      // The blade is quilted between its veins, and its tips turn down.
      const quilt = Math.cos(a * 6.8) * -0.045 * share;
      const cup = -0.2 * r * r * (0.6 + 0.4 * Math.cos(a)) + 0.05 * Math.sin(a * 3 + 1) * share;
      p.push(x, y, quilt + cup);
      blade.push(share, a);
      if (j < rings && i < spokes) {
        const [q, s] = [j * (spokes + 1) + i, (j + 1) * (spokes + 1) + i];
        index.push(q, s, q + 1, q + 1, s, s + 1);
      }
    }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(blade), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A leaf that stands for no species is bronze like the wood. */
const PLAIN = '#8a5a1e';

/** Enamel for the hour a bird is heard most: blue at night, amber at dawn, green, then garnet. */
const ENAMEL: Array<[hour: number, colour: string]> = [
  [0, '#2a3fae'],
  [3.5, '#5a3bb0'],
  [5.5, '#e0702a'],
  [7.5, '#e8a52e'],
  [10.5, '#86a838'],
  [15, '#5f9a48'],
  [18, '#d0552e'],
  [20.5, '#a81f43'],
  [22.5, '#44339c'],
  [24, '#2a3fae'],
];

export function enamelAt(hour: number, out = new Color()): Color {
  const h = ((hour % 24) + 24) % 24;
  const k = Math.max(0, ENAMEL.findIndex(([at], i) => i > 0 && h < at) - 1);
  const [[a, from], [b, to]] = [ENAMEL[k], ENAMEL[k + 1]];
  return out.set(from).lerp(new Color(to), (h - a) / (b - a));
}

/** The hour a species was recorded in most, with the hours next to it counted in. */
export function hoursOf(archive: Archive): number[] {
  const STEPS = 48;
  const day = archive.species.map(() => new Float32Array(STEPS));
  for (let i = 0; i < archive.count; i += 1) {
    const at = (archive.minute[i] / 1440) * STEPS;
    const own = day[archive.sp[i]];
    for (let k = -8; k <= 8; k += 1) {
      const slot = Math.round(at) + k;
      own[(slot + STEPS) % STEPS] += Math.exp(-(((slot - at) / 3) ** 2));
    }
  }
  return day.map(own => (own.indexOf(Math.max(...own)) / STEPS) * 24);
}

export interface Vine {
  wood: BufferGeometry;
  leaves: InstancedBufferGeometry;
  berries: InstancedBufferGeometry;
  /** Where in the order of growth a string is tied. */
  place: number[];
  /** The eye of the tendril. */
  eye: Vector3;
}

export function growVine(archive: Archive, fine: boolean): Vine {
  const rnd = mulberry32(126);
  const [ax, az] = harpTo(0);
  const [bx, bz] = harpTo(1);
  const right = new Vector3(bx - ax, 0, bz - az).normalize();
  // The harp faces the one who looks at it.
  const face = right.clone().cross(new Vector3(0, 1, 0));
  if (face.z < 0) face.negate();
  const put = (u: number, v: number, w = 0) => {
    const [x, z] = harpTo(u);
    return new Vector3(x, v, z).addScaledVector(face, w);
  };
  const from = scrollFrom(archive);
  const neck = neckLine(archive);

  const through: Vector3[] = [
    put(-3.1, -0.9, 0.1),
    put(-2.75, 0.5, 0.25),
    put(-2.1, 2.9, 0.05),
    put(-2.55, 6, -0.2),
    put(-2.05, 9.3, 0.15),
    put(-2.6, 12.6, 0.1),
    put(-2.5, 15.4, -0.05),
    put(-1.95, 17.15, 0),
  ];
  // The bend goes over the top of the longest string and falls into the line of the neck.
  neck.forEach(([u, v], i) => {
    if (i % 6 === 0 && u > 0.2 && u < HARP.run - 0.2) through.push(put(u, v));
  });
  const crook = neck.find(([u]) => u > -0.5) as P2;
  through.splice(8, 0, put(crook[0] - 0.4, crook[1] + 0.12));
  for (let i = 0; i <= 90; i += 1) through.push(put(...scrollAt(i / 90)));
  const curve = new CatmullRomCurve3(through, false, 'centripetal');
  curve.arcLengthDivisions = 1600;
  const length = curve.getLength();
  const rings = Math.round(length / (fine ? 0.11 : 0.2));
  const spine = curve.getSpacedPoints(rings);
  /** Share of its length nearest to a place in the plane of the harp. */
  const nearest = (at: Vector3, low = 0, high = 1) => {
    let [best, share] = [Infinity, 0];
    for (let i = Math.floor(low * rings); i <= high * rings; i += 1) {
      const d = spine[i].distanceToSquared(at);
      if (d < best) [best, share] = [d, i / rings];
    }
    return share;
  };
  const bend = nearest(put(0, crook[1]));
  const rim = nearest(put(...scrollAt(0)), bend);
  const place = archive.species.map((_, i) => {
    const [u, v] = pegAt(archive, i);
    if (i < from) {
      const over = neck.reduce((a, b) => (Math.abs(b[0] - u) < Math.abs(a[0] - u) ? b : a));
      return nearest(put(over[0], over[1]), bend * 0.9, rim + 0.02);
    }
    // The turns of the tendril lie close together: it is looked for along its own length.
    const t = (i - from + 1) / (archive.species.length - from + 1);
    return nearest(
      put(u, v),
      Math.max(0, rim + t * (1 - rim) - 0.03),
      Math.min(1, rim + t * (1 - rim) + 0.03)
    );
  });

  const out: Mould = { position: [], normal: [], carve: [], index: [] };
  const warm = put(4.5, 5.5);
  const girth = (share: number) => girthAt(share, bend);
  const swell = (share: number) => {
    // It is thicker where a leaf or a shoot has sprung from it.
    let knot = 0;
    for (let i = 0; i < Math.min(18, from); i += 1)
      knot += Math.exp(-((((share - place[i]) * length) / 0.34) ** 2));
    return 1 + 0.2 * Math.min(1, knot);
  };
  const old = (share: number) => 1 - 0.72 * Math.min(1, Math.max(0, (share - bend) / (rim - bend)));
  sweep(
    out,
    spine,
    fine ? 28 : 14,
    i => girth(i / rings) * swell(i / rings),
    i => i / rings,
    i => old(i / rings),
    warm
  );

  const frameAt = (share: number) => {
    const i = Math.min(rings - 1, Math.max(1, Math.round(share * rings)));
    const t = spine[i + 1]
      .clone()
      .sub(spine[i - 1])
      .normalize();
    return { at: spine[i], t, over: t.clone().cross(face).negate().normalize() };
  };

  const trunkFoot = put(-2.8, 0);

  // A younger shoot has wound itself round the old wood.
  const wound: Vector3[] = [];
  const reach = bend + (rim - bend) * 0.8;
  const coils = Math.round(rings * reach);
  for (let i = Math.round(rings * 0.012); i <= coils; i += 1) {
    const share = i / rings;
    const { at, over } = frameAt(share);
    const a = share * length * 1.15 + 0.6 * waver(share * length * 0.3);
    const r = girth(share) * swell(share) * 1.02 + 0.05;
    wound.push(
      at
        .clone()
        .addScaledVector(over, Math.cos(a) * r)
        .addScaledVector(face, Math.sin(a) * r)
    );
  }
  const first = Math.round(rings * 0.012);
  sweep(
    out,
    wound,
    fine ? 9 : 6,
    i => 0.17 - 0.12 * (i / wound.length),
    i => (i + first) / rings,
    () => 0.25,
    warm
  );

  // Roots: it stands in the water on them.
  const roots = fine ? 7 : 5;
  for (let i = 0; i < roots; i += 1) {
    const a = ((i + 0.4 * rnd()) / roots) * Math.PI * 2;
    const [high, far] = [0.9 + rnd() * 1.5, 1.7 + rnd() * 1.6];
    const { at } = frameAt(nearest(put(-2.6, high), 0, bend * 0.4));
    const line = Array.from({ length: 16 }, (_, k) => {
      const s = k / 15;
      const r = 0.2 + (far - 0.2) * s;
      const drop = at.y * (1 - s) ** 1.9 - 0.75 * s + 0.16 * Math.sin(s * 7 + i * 2) * s;
      const turn = a + 0.35 * Math.sin(s * 3 + i);
      return new Vector3(at.x * (1 - s) + trunkFoot.x * s, drop, at.z * (1 - s) + trunkFoot.z * s)
        .addScaledVector(right, Math.cos(turn) * r)
        .addScaledVector(face, Math.sin(turn) * r);
    });
    sweep(
      out,
      line,
      fine ? 12 : 7,
      k => 0.4 - 0.26 * (k / 15),
      () => 0,
      () => 0.8,
      warm
    );
  }

  // The pin every standing string is tied to: from the neck down to its end, and a bead.
  for (let i = 0; i < from; i += 1) {
    const [u, v] = pegAt(archive, i);
    const { at } = frameAt(place[i]);
    const foot = put(u, v);
    const g = gaugeOf(v);
    const pin = Array.from({ length: 7 }, (_, k) => at.clone().lerp(foot, k / 6));
    const bulb = [0.035, 0.035, 0.05, 0.1, 0.13, 0.1, 0.03].map(r => r * (0.55 + 0.75 * g));
    sweep(
      out,
      pin,
      7,
      k => bulb[k],
      () => place[i],
      () => 0,
      warm
    );
  }

  // Curls: what the vine holds on by, sprung from the upper side.
  const curls = fine ? 13 : 8;
  for (let c = 0; c < curls; c += 1) {
    const share =
      c < 3 ? bend * (0.42 + 0.2 * c) : bend + (rim - bend) * ((c - 2.6) / (curls - 2.6)) ** 1.1;
    const { at, t, over } = frameAt(Math.min(share, rim));
    const size = 0.95 - 0.45 * (c / curls);
    const way = c % 2 ? 1 : -1;
    const turns = 1.5 + rnd();
    const line = Array.from({ length: fine ? 46 : 26 }, (_, k) => {
      const s = k / (fine ? 45 : 25);
      const a = s * turns * Math.PI * 2;
      const r = size * 0.42 * (1 - s) ** 0.8;
      const [cx, cy] = [
        Math.sin(a) * r + size * 0.55 * s,
        size * 1.15 * Math.min(1, s * 2.2) ** 0.8 - Math.cos(a) * r * s,
      ];
      return at
        .clone()
        .addScaledVector(t, way * cx)
        .addScaledVector(over, cy + 0.1)
        .addScaledVector(face, 0.3 * Math.sin(s * 3) * (c % 3 ? 1 : -1));
    });
    sweep(
      out,
      line,
      5,
      k => 0.052 * (1 - 0.7 * (k / line.length)),
      () => share + 0.01,
      () => 0,
      warm
    );
  }

  // ---------------------------------------------------------------- the leaves
  const hours = hoursOf(archive);
  const root: number[] = [];
  const rib: number[] = [];
  const cross: number[] = [];
  const leaf: number[] = [];
  const tint: number[] = [];
  const colour = new Color();
  const grow = (share: number, size: number, species: number, turn: number, lean: number) => {
    const { at, over } = frameAt(share);
    const t = right;
    const start = at.clone().addScaledVector(over, girth(share) * 0.7);
    // The stalk goes up and out; the blade hangs forward from its end.
    const out1 = new Vector3()
      .addScaledVector(over.clone().lerp(new Vector3(0, 1, 0), 0.4), Math.cos(turn))
      .addScaledVector(t, Math.sin(turn))
      .normalize();
    const tip = start
      .clone()
      .addScaledVector(out1, size * 0.42)
      .addScaledVector(face, size * lean * 0.5);
    const stalk = Array.from({ length: 6 }, (_, k) => {
      const s = k / 5;
      return start
        .clone()
        .lerp(tip, s)
        .add(new Vector3(0, size * 0.1 * Math.sin(s * Math.PI), 0));
    });
    sweep(
      out,
      stalk,
      5,
      k => (0.05 - 0.004 * k) * (0.5 + size * 0.45),
      () => share,
      () => 0,
      warm
    );
    const m = out1
      .clone()
      .multiplyScalar(0.8)
      .addScaledVector(face, lean)
      .add(new Vector3(0, -0.25 - 0.3 * rnd(), 0))
      .normalize();
    const n = face
      .clone()
      .addScaledVector(t, (rnd() - 0.5) * 1.1)
      .add(new Vector3(0, 0.35 + rnd() * 0.4, 0));
    const x = m.clone().cross(n).normalize();
    root.push(tip.x, tip.y, tip.z, size);
    rib.push(m.x, m.y, m.z, species);
    cross.push(x.x, x.y, x.z, share);
    leaf.push(rnd(), 0.6 + rnd() * 0.9);
    if (species < 0) colour.set(PLAIN);
    else enamelAt(hours[species], colour);
    tint.push(colour.r, colour.g, colour.b);
  };
  for (let i = 0; i < from; i += 1) {
    const g = gaugeOf(stringHeight(archive.species[i]));
    const way = i % 2 ? 1 : -1;
    grow(
      place[i],
      0.62 + 1.25 * g ** 1.3,
      i,
      way * (0.35 + rnd() * 0.75),
      i % 3 === 0 ? -0.25 : 0.35 + rnd() * 0.3
    );
  }
  // On the trunk they are only leaves.
  const bare = fine ? 9 : 6;
  for (let i = 0; i < bare; i += 1) {
    const share = bend * (0.3 + (0.72 * i) / (bare - 1));
    grow(
      share,
      1 + 0.75 * (i / bare) + rnd() * 0.35,
      -1,
      (i % 2 ? 1 : -1) * (0.7 + rnd() * 0.7),
      0.3 + rnd() * 0.3
    );
  }
  // And a few small ones on the outside of the tendril.
  const young = fine ? 8 : 6;
  for (let i = 0; i < young; i += 1) {
    const share = rim + (1 - rim) * (0.05 + (0.5 * i) / young + 0.02 * rnd());
    grow(share, 0.95 - 0.04 * i, -1, (rnd() - 0.5) * 1.4, 0.3 + rnd() * 0.4);
  }
  const leaves = leafBlade(fine);
  leaves.setAttribute('aRoot', new InstancedBufferAttribute(new Float32Array(root), 4));
  leaves.setAttribute('aRib', new InstancedBufferAttribute(new Float32Array(rib), 4));
  leaves.setAttribute('aCross', new InstancedBufferAttribute(new Float32Array(cross), 4));
  leaves.setAttribute('aLeaf', new InstancedBufferAttribute(new Float32Array(leaf), 2));
  leaves.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tint), 3));
  leaves.instanceCount = leaf.length / 2;

  // --------------------------------------------------------------- the berries
  const spot: number[] = [];
  const berry: number[] = [];
  const skin: number[] = [];
  const doubt = new Color(INK.doubt);
  for (let i = from; i < archive.species.length; i += 1) {
    const s = archive.species[i];
    const [u, v] = pegAt(archive, i);
    for (let k = 0; k < s.count; k += 1) {
      // Two by two down the string, the last alone.
      const alone = k === s.count - 1 && k % 2 === 0;
      const row = Math.floor(k / 2);
      const off = alone ? 0 : (k % 2 ? 1 : -1) * 0.155;
      const p = put(u + off, v - 0.36 - row * 0.25, (k % 2 ? 0.06 : -0.06) + (row % 2) * 0.1);
      const size = (alone && s.count === 1 ? 0.24 : 0.19) * (0.92 + rnd() * 0.16);
      spot.push(p.x, p.y, p.z, size);
      berry.push(i, place[i], rnd());
      const c = s.doubtful ? doubt : enamelAt(hours[i], colour);
      skin.push(c.r, c.g, c.b);
    }
  }
  const ball = new SphereGeometry(1, fine ? 18 : 12, fine ? 12 : 8);
  const berries = new InstancedBufferGeometry();
  berries.setAttribute('position', ball.getAttribute('position'));
  berries.setIndex(ball.getIndex());
  berries.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(spot), 4));
  berries.setAttribute('aBerry', new InstancedBufferAttribute(new Float32Array(berry), 3));
  berries.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(skin), 3));
  berries.instanceCount = berry.length / 3;

  const wood = new BufferGeometry();
  wood.setAttribute('position', new BufferAttribute(new Float32Array(out.position), 3));
  wood.setAttribute('normal', new BufferAttribute(new Float32Array(out.normal), 3));
  wood.setAttribute('aCarve', new BufferAttribute(new Float32Array(out.carve), 4));
  wood.setIndex(out.index);
  return { wood, leaves, berries, place, eye: spine[rings].clone() };
}
