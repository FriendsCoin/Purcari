/**
 * The ground of the map: the relief on its table, and every parcel laid on it as a piece of
 * its own, with a narrow joint round it. The geometry is plain triangles on the terrain
 * model; what each zone is made of is the shader's business.
 */

import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Archive } from '../data';
import { PLINTH, planOf, type Parcel } from '../zones';

type P2 = [number, number];

/** What a piece of the map is, for the shader. */
export const PART = { top: 0, side: 1, rim: 2, house: 3 } as const;
/** How high each zone's pieces stand out of the table, in the order of `ZONES`. */
const RAISED = [0.27, 0.25, 0.26, 0.24, 0.14, 0.28];
export const raisedAt = (zone: number) => RAISED[zone];
/** A stream runs over whatever it crosses. */
const OVER = 0.3;
/** Square units from which a tile is laid from one end to the other, not at once. */
export const WIDE = 14;
const EDGE = 1.3;
/** Room for the wire round a tile, and how much of that room it takes seen close by. */
const RIM = 0.6;
export const WIRE = 0.1;

class Heap {
  position: number[] = [];
  normal: number[] = [];
  /** Middle of the parcel, a number of its own, and its zone, with a half added if it is
   *  too wide to move as one piece. */
  spot: number[] = [];
  /** Way of its rows, what the piece is, and how far down the side it is. */
  grain: number[] = [];
  index: number[] = [];

  get count() {
    return this.position.length / 3;
  }
  add(x: number, y: number, z: number, n: number[], spot: number[], grain: number[]) {
    this.position.push(x, y, z);
    this.normal.push(...n);
    this.spot.push(...spot);
    this.grain.push(...grain);
    return this.count - 1;
  }
  build() {
    const g = new BufferGeometry();
    const set = (name: string, list: number[], size: number) =>
      g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
    set('position', this.position, 3);
    set('normal', this.normal, 3);
    set('aSpot', this.spot, 4);
    set('aGrain', this.grain, 4);
    g.setIndex(this.index);
    return g;
  }
}

/** The outline with no side longer than `most`. */
function finer(ring: P2[], most: number): P2[] {
  return ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / most));
    return Array.from(
      { length: n },
      (_, k): P2 => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]
    );
  });
}

/** Way of the long side of a parcel, which is the way its rows run. */
export function alongOf({ rings: [ring], x, z }: Parcel): P2 {
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (const [px, pz] of ring) {
    xx += (px - x) ** 2;
    zz += (pz - z) ** 2;
    xz += (px - x) * (pz - z);
  }
  const a = 0.5 * Math.atan2(2 * xz, xx - zz);
  return [Math.cos(a), Math.sin(a)];
}

type Ground = (x: number, z: number) => number;

function slopeAt(ground: Ground, x: number, z: number): number[] {
  const d = 0.7;
  const nx = ground(x - d, z) - ground(x + d, z);
  const nz = ground(x, z - d) - ground(x, z + d);
  const long = Math.hypot(nx, 2 * d, nz);
  return [nx / long, (2 * d) / long, nz / long];
}

const flat = (ring: P2[]) => ring.map(([x, z]) => new Vector2(x, z));

/** Triangles of an outline, cut until they can lie on the hills. */
function drape(rings: P2[][], put: (x: number, z: number) => number, index: number[]) {
  const points = rings.flat();
  const at = points.map(([x, z]) => put(x, z));
  const mids = new Map<string, number>();
  const long = (a: number, b: number) =>
    Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]);
  const half = (a: number, b: number) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    const had = mids.get(key);
    if (had !== undefined) return had;
    const p: P2 = [(points[a][0] + points[b][0]) / 2, (points[a][1] + points[b][1]) / 2];
    points.push(p);
    at.push(put(...p));
    mids.set(key, points.length - 1);
    return points.length - 1;
  };
  const cut = (a: number, b: number, c: number, depth: number) => {
    const [ab, bc, ca] = [long(a, b), long(b, c), long(c, a)];
    const most = Math.max(ab, bc, ca);
    if (most <= EDGE * 1.25 || depth > 14) {
      index.push(at[a], at[c], at[b]);
      return;
    }
    if (most === ab) {
      const m = half(a, b);
      cut(a, m, c, depth + 1);
      cut(m, b, c, depth + 1);
    } else if (most === bc) {
      const m = half(b, c);
      cut(a, b, m, depth + 1);
      cut(a, m, c, depth + 1);
    } else {
      const m = half(c, a);
      cut(a, b, m, depth + 1);
      cut(m, b, c, depth + 1);
    }
  };
  const [outer, ...holes] = rings.map(flat);
  for (const [a, b, c] of ShapeUtils.triangulateShape(outer, holes)) cut(a, b, c, 0);
}

/** One parcel: the face of the tile, its sides, and the gold round it. */
function layTile(h: Heap, parcel: Parcel, seed: number, ground: Ground) {
  const rings = parcel.rings.map(r => finer(r, EDGE));
  const high = parcel.kind === 'stream' ? OVER : RAISED[parcel.zone];
  const spot = [parcel.x, parcel.z, seed, parcel.zone + (parcel.area > WIDE ? 0.5 : 0)];
  const [ux, uz] = alongOf(parcel);
  drape(
    rings,
    (x, z) => h.add(x, ground(x, z) + high, z, slopeAt(ground, x, z), spot, [ux, uz, PART.top, 0]),
    h.index
  );
  // A tile narrower than its own frame would be nothing but frame.
  const round = rings.reduce((n, r) => n + r.length, 0);
  const rim = Math.min(RIM, (parcel.area / (round * EDGE)) * 0.5);
  for (const ring of rings) {
    const n = ring.length;
    const normals = ring.map((_, i): P2 => {
      const a = ring[(i + n - 1) % n];
      const b = ring[(i + 1) % n];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
    });
    const wall = h.count;
    ring.forEach(([x, z], i) => {
      const y = ground(x, z);
      const out = [normals[i][0], 0, normals[i][1]];
      h.add(x, y + high, z, out, spot, [ux, uz, PART.side, 0]);
      h.add(x, parcel.kind === 'stream' ? y + high - 0.3 : y - 0.4, z, out, spot, [
        ux,
        uz,
        PART.side,
        1,
      ]);
    });
    const gold = h.count;
    ring.forEach(([x, z], i) => {
      const y = high + 0.03;
      const [ox, oz] = normals[i];
      const [ix, iz] = [x - ox * rim, z - oz * rim];
      h.add(x, y + ground(x, z), z, [0, 1, 0], spot, [ox, oz, PART.rim, 0]);
      h.add(ix, y + ground(ix, iz), iz, [0, 1, 0], spot, [ox, oz, PART.rim, 1]);
    });
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      for (const from of [wall, gold]) {
        const [a, b, c, d] = [from + i * 2, from + i * 2 + 1, from + j * 2, from + j * 2 + 1];
        h.index.push(a, c, b, b, c, d);
      }
    }
  }
}

/** A plain house: four walls and a roof with its ridge along the longer side. */
function layGabled(
  h: Heap,
  { x, z }: Parcel,
  ring: P2[],
  foot: number,
  high: number,
  spot: number[]
) {
  const edges = ring.map(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    return [bx - ax, bz - az, Math.hypot(bx - ax, bz - az)];
  });
  const [ex, ez, long] = edges.reduce((a, b) => (b[2] > a[2] ? b : a));
  const [ux, uz] = [ex / long, ez / long];
  const half = [0, 0];
  for (const [px, pz] of ring) {
    half[0] = Math.max(half[0], Math.abs((px - x) * ux + (pz - z) * uz));
    half[1] = Math.max(half[1], Math.abs((pz - z) * ux - (px - x) * uz));
  }
  const [a, b] = half;
  const ridge = high + Math.min(0.24, b * 0.75);
  const at = (u: number, v: number): P2 => [x + u * ux - v * uz, z + u * uz + v * ux];
  const face = (n: number[], list: Array<[number, number, number, number]>) => {
    const way = [n[0] * ux - n[2] * uz, n[1], n[0] * uz + n[2] * ux];
    const k = list.map(([u, v, y, down]) => {
      const [px, pz] = at(u, v);
      return h.add(px, foot + y, pz, way, spot, [1, 0, PART.house, down]);
    });
    for (let i = 2; i < k.length; i += 1) h.index.push(k[0], k[i - 1], k[i]);
  };
  const tilt = Math.hypot(ridge - high, b);
  const [ny, nv] = [b / tilt, (ridge - high) / tilt];
  for (const s of [1, -1]) {
    face([0, 0, s], [[-a, s * b, high, 0], [-a, s * b, -0.4, 1.6], [a, s * b, -0.4, 1.6], [a, s * b, high, 0]]); // prettier-ignore
    face([s, 0, 0], [[s * a, -b, high, 0], [s * a, -b, -0.4, 1.6], [s * a, b, -0.4, 1.6], [s * a, b, high, 0], [s * a, 0, ridge, -0.4]]); // prettier-ignore
    face([0, ny, s * nv], [[-a, s * b, high, 0], [a, s * b, high, 0], [a, 0, ridge, 0], [-a, 0, ridge, 0]]); // prettier-ignore
  }
}

/** A house, larger than life, or the village would be a grey patch. */
function layHouse(h: Heap, parcel: Parcel, seed: number, ground: Ground) {
  const grown = 1.45;
  const ring = parcel.rings[0].map(
    ([x, z]): P2 => [parcel.x + (x - parcel.x) * grown, parcel.z + (z - parcel.z) * grown]
  );
  const foot = ground(parcel.x, parcel.z) + RAISED[parcel.zone];
  const big = Math.sqrt(parcel.area);
  const high = 0.2 + Math.min(0.42, big * 0.4) + seed * 0.05;
  const spot = [parcel.x, parcel.z, seed, parcel.zone];
  if (ring.length < 6 && big < 0.9) {
    layGabled(h, parcel, ring, foot, high, spot);
    return;
  }
  const top = ring.map(([x, z]) =>
    h.add(x, foot + high, z, [0, 1, 0], spot, [1, 0, PART.house, 0])
  );
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat(ring), []))
    h.index.push(top[a], top[c], top[b]);
  ring.forEach(([x, z], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const long = Math.hypot(bx - x, bz - z) || 1;
    const out = [(bz - z) / long, 0, -(bx - x) / long];
    const k = [
      h.add(x, foot + high, z, out, spot, [1, 0, PART.house, 0]),
      h.add(x, foot - 0.4, z, out, spot, [1, 0, PART.house, 1.6]),
      h.add(bx, foot + high, bz, out, spot, [1, 0, PART.house, 0]),
      h.add(bx, foot - 0.4, bz, out, spot, [1, 0, PART.house, 1.6]),
    ];
    h.index.push(k[0], k[2], k[1], k[1], k[2], k[3]);
  });
}

/** Corners that go to the card at one time. */
const LOAD = 9000;

/**
 * All the tiles of the map, a load at a time. There are fifteen hundred of them, and laid at
 * one go they would hold up a phone for the better part of a second: whoever lays them may
 * stop after any tile, which is when nothing comes.
 */
export function* layTiles(archive: Archive): Generator<BufferGeometry | null, void> {
  const ground: Ground = archive.projection.groundAt;
  const { parcels } = planOf(archive);
  let h = new Heap();
  for (let i = 0; i < parcels.length; i += 1) {
    const seed = (i * 0.6180339887) % 1;
    if (parcels[i].kind === 'house') layHouse(h, parcels[i], seed, ground);
    else layTile(h, parcels[i], seed, ground);
    if (h.count > LOAD || i === parcels.length - 1) {
      yield h.build();
      h = new Heap();
    } else yield null;
  }
}

/** The basalt under them, with its own cut sides. */
export function buildBase(archive: Archive): BufferGeometry {
  const { width, depth } = archive.projection.extent;
  const { groundAt } = archive.projection;
  const [nx, nz] = [132, 180];
  const h = new Heap();
  const at = (i: number, j: number): P2 => [(i / nx - 0.5) * width, (j / nz - 0.5) * depth];
  for (let j = 0; j <= nz; j += 1)
    for (let i = 0; i <= nx; i += 1) {
      const [x, z] = at(i, j);
      h.add(x, groundAt(x, z), z, slopeAt(groundAt, x, z), [x, z, 0, -1], [1, 0, PART.top, 0]);
    }
  for (let j = 0; j < nz; j += 1)
    for (let i = 0; i < nx; i += 1) {
      const k = j * (nx + 1) + i;
      h.index.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  // Round the edge once: north, east, south, west.
  const side = (list: P2[], out: number[]) => {
    list.forEach(([x, z], i) => {
      const a = h.add(x, groundAt(x, z), z, out, [x, z, 0, -1], [1, 0, PART.side, 0]);
      h.add(x, -PLINTH, z, out, [x, z, 0, -1], [1, 0, PART.side, 1]);
      if (i) h.index.push(a - 2, a, a - 1, a - 1, a, a + 1);
    });
  };
  const run = (n: number, f: (k: number) => P2) => Array.from({ length: n + 1 }, (_, k) => f(k));
  side(
    run(nx, k => at(nx - k, 0)),
    [0, 0, -1]
  );
  side(
    run(nz, k => at(nx, nz - k)),
    [1, 0, 0]
  );
  side(
    run(nx, k => at(k, nz)),
    [0, 0, 1]
  );
  side(
    run(nz, k => at(0, k)),
    [-1, 0, 0]
  );
  return h.build();
}
