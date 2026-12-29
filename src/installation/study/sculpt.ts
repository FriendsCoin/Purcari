/**
 * Bodies out of clay. A body is a handful of rounded pieces, each on its own bone, that
 * run into one another; what is on the outside of all of them together is the skin. A
 * place on it moves with the bones whose pieces are near it.
 */

import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

export type P3 = [number, number, number];

export interface Piece {
  bone: number;
  /** Round cone from `a` to `b`, thick `ra` and `rb` at its ends. */
  a: P3;
  b: P3;
  ra: number;
  rb: number;
  /** Squeezed along this direction to such a share: an ear, a folded wing. */
  thin?: { along: P3; to: number };
  /** How softly it runs into the rest, in the same units as the body. */
  soft?: number;
  /** Length of the hair on it. */
  hair?: number;
  /** Which way the hair lies. */
  lie?: P3;
  /** What it is, for the painter. */
  part: number;
  /** Taken away instead of added. */
  carve?: boolean;
}

/** Everything the painter may ask about a place on the skin. */
export interface Place {
  x: number;
  y: number;
  z: number;
  /** Outward. */
  nx: number;
  ny: number;
  nz: number;
  /** Nearest piece, and how far along it. */
  part: number;
  along: number;
  /** Share of each part here, by its number. */
  of: Float32Array;
}
export type Paint = (at: Place, out: { r: number; g: number; b: number; hair: number }) => void;

export interface Clay {
  geometry: BufferGeometry;
  count: number;
}

/** Baked numbers of a piece, so that the inner loop has nothing to look up. */
interface Baked {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  ra: number;
  rb: number;
  l2: number;
  rr: number;
  a2: number;
  il2: number;
  tx: number;
  ty: number;
  tz: number;
  /** One over the squeeze, less one; and the squeeze. */
  tk: number;
  shrink: number;
  soft: number;
  carve: boolean;
}

function bake(p: Piece, soft: number): Baked {
  const [ax, ay, az] = p.a;
  const t = p.thin ? new Vector3(...p.thin.along).normalize() : new Vector3();
  const tk = p.thin ? 1 / p.thin.to - 1 : 0;
  let [bx, by, bz] = [p.b[0] - ax, p.b[1] - ay, p.b[2] - az];
  // The squeeze is a stretch of the space round the first end.
  const off = (bx * t.x + by * t.y + bz * t.z) * tk;
  bx += t.x * off;
  by += t.y * off;
  bz += t.z * off;
  const l2 = Math.max(bx * bx + by * by + bz * bz, 1e-9);
  const rr = p.ra - p.rb;
  return {
    ax,
    ay,
    az,
    bx,
    by,
    bz,
    ra: p.ra,
    rb: p.rb,
    l2,
    rr,
    a2: Math.max(l2 - rr * rr, 1e-9),
    il2: 1 / l2,
    tx: t.x,
    ty: t.y,
    tz: t.z,
    tk,
    shrink: p.thin ? Math.max(p.thin.to, 0.35) : 1,
    soft: p.soft ?? soft,
    carve: Boolean(p.carve),
  };
}

/** Distance to a round cone, after Inigo Quilez. */
function reach(q: Baked, x: number, y: number, z: number): number {
  let px = x - q.ax;
  let py = y - q.ay;
  let pz = z - q.az;
  if (q.tk) {
    const off = (px * q.tx + py * q.ty + pz * q.tz) * q.tk;
    px += q.tx * off;
    py += q.ty * off;
    pz += q.tz * off;
  }
  const yy = px * q.bx + py * q.by + pz * q.bz;
  const zz = yy - q.l2;
  const vx = px * q.l2 - q.bx * yy;
  const vy = py * q.l2 - q.by * yy;
  const vz = pz * q.l2 - q.bz * yy;
  const x2 = vx * vx + vy * vy + vz * vz;
  const y2 = yy * yy * q.l2;
  const z2 = zz * zz * q.l2;
  const k = Math.sign(q.rr) * q.rr * q.rr * x2;
  let d: number;
  if (Math.sign(zz) * q.a2 * z2 > k) d = Math.sqrt(x2 + z2) * q.il2 - q.rb;
  else if (Math.sign(yy) * q.a2 * y2 < k) d = Math.sqrt(x2 + y2) * q.il2 - q.ra;
  else d = (Math.sqrt(x2 * q.a2 * q.il2) + yy * q.rr) * q.il2 - q.ra;
  return d * q.shrink;
}

/** How far a place is from the skin of all the pieces together; below 0 inside. */
function fieldOf(baked: Baked[]) {
  return (x: number, y: number, z: number): number => {
    let d = 1e3;
    for (const q of baked) {
      const e = reach(q, x, y, z);
      if (q.carve) {
        const h = Math.max(q.soft - Math.abs(-e - d), 0) / q.soft;
        d = Math.max(d, -e) + h * h * q.soft * 0.25;
      } else {
        const h = Math.max(q.soft - Math.abs(e - d), 0) / q.soft;
        d = Math.min(d, e) - h * h * q.soft * 0.25;
      }
    }
    return d;
  };
}

/** Where a line from inside the body comes out of it. */
export function surface(pieces: Piece[], soft: number, from: P3, along: P3): P3 {
  const field = fieldOf(pieces.map(p => bake(p, soft)));
  const long = Math.hypot(...along) || 1;
  const [dx, dy, dz] = along.map(v => v / long);
  let t = 0;
  for (let i = 0; i < 60; i += 1) {
    const d = -field(from[0] + dx * t, from[1] + dy * t, from[2] + dz * t);
    if (d < 1e-5) break;
    t += d;
  }
  return [from[0] + dx * t, from[1] + dy * t, from[2] + dz * t];
}

/** The skin of all the pieces together, `cell` fine. */
export function sculpt(pieces: Piece[], cell: number, soft: number, paint: Paint): Clay {
  return finished(sculpting(pieces, cell, soft, paint));
}

/** Goes through with something that could have been done a little at a time. */
export function finished<T>(work: Generator<void, T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/**
 * Milliseconds of a frame that took `delta` seconds that may go into it: a share of the
 * frame, so that a slow device, which has few of them, is not kept waiting the longest.
 */
export const spareOf = (delta: number) => Math.min(40, Math.max(3.5, 250 * delta));

/** The same a little at a time: between two steps of it a frame can be drawn. */
export function* sculpting(
  pieces: Piece[],
  cell: number,
  soft: number,
  paint: Paint
): Generator<void, Clay> {
  const baked = pieces.map(p => bake(p, soft));
  const n = pieces.length;
  const field = fieldOf(baked);

  const low = new Vector3(1e9, 1e9, 1e9);
  const high = low.clone().negate();
  for (const p of pieces) {
    if (p.carve) continue;
    for (const [q, r] of [
      [p.a, p.ra],
      [p.b, p.rb],
    ] as const) {
      low.min(new Vector3(q[0] - r, q[1] - r, q[2] - r));
      high.max(new Vector3(q[0] + r, q[1] + r, q[2] + r));
    }
  }
  const B = 4;
  low.addScalar(-cell * 2);
  const blocks = high
    .clone()
    .sub(low)
    .divideScalar(cell * B)
    .addScalar(1.2)
    .floor();
  const [bx, by, bz] = [blocks.x, blocks.y, blocks.z];
  const nx = bx * B + 1;
  const ny = by * B + 1;
  const nz = bz * B + 1;
  const values = new Float32Array(nx * ny * nz).fill(1);
  const live = new Uint8Array(bx * by * bz);
  // Only the blocks the skin may pass through are gone into.
  const near = cell * B * 0.87 * 1.25 + soft * 0.3;
  const half = (cell * B) / 2;
  for (let k = 0; k < bz; k += 1) {
    yield;
    for (let j = 0; j < by; j += 1)
      for (let i = 0; i < bx; i += 1) {
        const x = low.x + i * cell * B + half;
        const y = low.y + j * cell * B + half;
        const z = low.z + k * cell * B + half;
        const d = field(x, y, z);
        const to = i + j * bx + k * bx * by;
        if (Math.abs(d) < near) live[to] = 1;
        else if (d < 0)
          // Deep inside: the block is full.
          for (let c = 0; c <= B; c += 1)
            for (let b = 0; b <= B; b += 1)
              for (let a = 0; a <= B; a += 1)
                values[i * B + a + (j * B + b) * nx + (k * B + c) * nx * ny] = -1;
      }
  }
  for (let k = 0; k < bz; k += 1)
    for (let j = 0; j < by; j += 1)
      for (let i = 0; i < bx; i += 1) {
        if (!live[i + j * bx + k * bx * by]) continue;
        yield;
        for (let c = 0; c <= B; c += 1)
          for (let b = 0; b <= B; b += 1)
            for (let a = 0; a <= B; a += 1) {
              const gx = i * B + a;
              const gy = j * B + b;
              const gz = k * B + c;
              values[gx + gy * nx + gz * nx * ny] = field(
                low.x + gx * cell,
                low.y + gy * cell,
                low.z + gz * cell
              );
            }
      }

  // Surface nets: one vertex to a cell the skin passes through, a quad to an edge it cuts.
  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const at: number[] = [];
  const index: number[] = [];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  for (let z = 0; z < nz - 1; z += 1) {
    yield;
    for (let y = 0; y < ny - 1; y += 1)
      for (let x = 0; x < nx - 1; x += 1) {
        const o = x + y * nx + z * nx * ny;
        let mask = 0;
        for (let c = 0; c < 8; c += 1) if (values[o + corner[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let [sx, sy, sz, s] = [0, 0, 0, 0];
        for (let c = 0; c < 8; c += 1)
          for (let axis = 1; axis < 8; axis <<= 1) {
            if (c & axis) continue;
            const e = c | axis;
            if (((mask >> c) & 1) === ((mask >> e) & 1)) continue;
            const v0 = values[o + corner[c]];
            const t = v0 / (v0 - values[o + corner[e]]);
            sx += (c & 1) + (axis === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (axis === 2 ? t : 0);
            sz += ((c >> 2) & 1) + (axis === 4 ? t : 0);
            s += 1;
          }
        ids[o] = at.length / 3;
        at.push(
          low.x + (x + sx / s) * cell,
          low.y + (y + sy / s) * cell,
          low.z + (z + sz / s) * cell
        );
        const inside = values[o] < 0;
        const quad = (step: number, u: number, v: number) => {
          if (values[o + step] < 0 === inside) return;
          const [a, b, c, d] = [ids[o], ids[o - u], ids[o - v], ids[o - u - v]];
          if (a < 0 || b < 0 || c < 0 || d < 0) return;
          if (inside) index.push(a, b, d, a, d, c);
          else index.push(a, d, b, a, c, d);
        };
        if (y > 0 && z > 0) quad(1, nx, nx * ny);
        if (x > 0 && z > 0) quad(nx, nx * ny, 1);
        if (x > 0 && y > 0) quad(nx * ny, 1, nx);
      }
  }

  const count = at.length / 3;
  const position = new Float32Array(at);
  const normal = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const coat = new Float32Array(count * 4);
  const joints = new Uint8Array(count * 4);
  const shares = new Float32Array(count * 4);
  const parts = 16;
  const bones = Math.max(...pieces.map(p => p.bone)) + 1;
  const pull = new Float32Array(bones);
  const place: Place = {
    x: 0,
    y: 0,
    z: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    part: 0,
    along: 0,
    of: new Float32Array(parts),
  };
  const ink = { r: 1, g: 1, b: 1, hair: 0 };
  const e = cell * 0.5;
  const ds = new Float32Array(n);
  for (let v = 0; v < count; v += 1) {
    if (v % 64 === 0) yield;
    let x = position[v * 3];
    let y = position[v * 3 + 1];
    let z = position[v * 3 + 2];
    let [gx, gy, gz] = [0, 0, 0];
    for (let pass = 0; pass < 2; pass += 1) {
      const a = field(x + e, y - e, z - e);
      const b = field(x - e, y - e, z + e);
      const c = field(x - e, y + e, z - e);
      const d = field(x + e, y + e, z + e);
      gx = a - b - c + d;
      gy = -a - b + c + d;
      gz = -a + b - c + d;
      const long = Math.hypot(gx, gy, gz) || 1;
      gx /= long;
      gy /= long;
      gz /= long;
      if (pass) break;
      const off = Math.max(-cell, Math.min(cell, field(x, y, z)));
      x -= gx * off;
      y -= gy * off;
      z -= gz * off;
    }
    position.set([x, y, z], v * 3);
    normal.set([gx, gy, gz], v * 3);

    let least = 1e9;
    let nearest = 0;
    for (let i = 0; i < n; i += 1) {
      ds[i] = pieces[i].carve ? 1e3 : reach(baked[i], x, y, z);
      if (ds[i] < least) {
        least = ds[i];
        nearest = i;
      }
    }
    pull.fill(0);
    place.of.fill(0);
    let whole = 0;
    let hair = 0;
    let [lx, ly, lz] = [0, 0, 0];
    for (let i = 0; i < n; i += 1) {
      const w = Math.exp(-(ds[i] - least) / (soft * 0.32));
      if (w < 0.002) continue;
      const p = pieces[i];
      pull[p.bone] += w;
      place.of[p.part] += w;
      whole += w;
      hair += w * (p.hair ?? 0);
      if (p.lie) {
        lx += p.lie[0] * w;
        ly += p.lie[1] * w;
        lz += p.lie[2] * w;
      }
    }
    for (let i = 0; i < parts; i += 1) place.of[i] /= whole;
    let sum = 0;
    for (let k = 0; k < 4; k += 1) {
      let best = 0;
      for (let b = 1; b < bones; b += 1) if (pull[b] > pull[best]) best = b;
      joints[v * 4 + k] = best;
      shares[v * 4 + k] = pull[best];
      sum += pull[best];
      pull[best] = 0;
    }
    for (let k = 0; k < 4; k += 1) shares[v * 4 + k] /= sum;
    const q = baked[nearest];
    const along = ((x - q.ax) * q.bx + (y - q.ay) * q.by + (z - q.az) * q.bz) / q.l2;
    Object.assign(place, { x, y, z, nx: gx, ny: gy, nz: gz, part: pieces[nearest].part, along });
    ink.hair = hair / whole;
    paint(place, ink);
    tint.set([ink.r, ink.g, ink.b], v * 3);
    // The hair lies along the skin, whatever way it was combed.
    const into = lx * gx + ly * gy + lz * gz;
    lx -= gx * into;
    ly -= gy * into;
    lz -= gz * into;
    const comb = Math.hypot(lx, ly, lz) || 1;
    coat.set([lx / comb, ly / comb, lz / comb, ink.hair], v * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('aTint', new BufferAttribute(tint, 3));
  geometry.setAttribute('aCoat', new BufferAttribute(coat, 4));
  geometry.setAttribute('skinIndex', new BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(shares, 4));
  geometry.setIndex(index);
  return { geometry, count };
}
