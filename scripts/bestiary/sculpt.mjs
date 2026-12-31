/**
 * The sculptor's bench: signed-distance clay, and the hand that covers it in
 * brush marks.
 *
 * A sculpture is a list of round cones and ellipsoids melted together. Nothing
 * here meshes them. The surface is sampled directly instead — each sample is a
 * dab of paint that knows where it sits, which way it faces, which way the coat
 * grows under it, how thick the limb is there and how much sky it can see — and
 * the piece draws the animal out of those dabs.
 *
 * Units are metres, x forward, y up, z to the animal's left, so every species
 * carries its own real size with it.
 */

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap value noise, for coats that are never one flat colour. */
export function noise3(x, y, z) {
  const h = (i, j, k) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const f = t => t * t * (3 - 2 * t);
  const u = f(x - xi);
  const v = f(y - yi);
  const w = f(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(
      l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u),
      l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u),
      v
    ),
    w
  );
}

export class Clay {
  constructor() {
    this.prims = [];
    this.marks = [];
  }

  /**
   * A limb: a round cone from a to b. `flat` squeezes it across its own width
   * (`side`), which is what turns a sausage into an ear, a wing or a tail fan.
   */
  limb(a, b, ra, rb, o = {}) {
    return this.push({ kind: 0, a, b, ra, rb, ...o });
  }

  /** A mass: an ellipsoid, tipped in the vertical plane by `tilt` radians. */
  mass(c, r, o = {}) {
    return this.push({ kind: 1, a: c, r, tilt: o.tilt ?? 0, ...o });
  }

  push(p) {
    const list = p.mirror
      ? [
          p,
          {
            ...p,
            a: [p.a[0], p.a[1], -p.a[2]],
            b: p.b && [p.b[0], p.b[1], -p.b[2]],
            side: p.side && [p.side[0], p.side[1], -p.side[2]],
            yaw: -(p.yaw ?? 0),
            mirror: false,
          },
        ]
      : [p];
    for (const q of list) {
      const prim = { k: 0.02, tag: 'body', rigA: [0, 0], rigB: null, ...q };
      prim.rigB = prim.rigB ?? prim.rigA;
      if (prim.kind === 0) {
        const axis = V.sub(prim.b, prim.a);
        prim.L = V.len(axis);
        prim.u = V.norm(axis);
        prim.rr = prim.ra - prim.rb;
        prim.minr = Math.min(prim.ra, prim.rb);
        if (prim.flat) {
          const s = V.norm(prim.side ?? [0, 0, 1]);
          const d = V.dot(s, prim.u);
          prim.s = V.norm(V.sub(s, V.mul(prim.u, d)));
        }
        prim.flow = prim.flow ?? prim.u;
      } else {
        prim.c = Math.cos(prim.tilt);
        prim.sn = Math.sin(prim.tilt);
        prim.minr = Math.min(...prim.r);
        prim.flow = prim.flow ?? [-prim.c, -prim.sn, 0];
      }
      // One bad coordinate poisons the whole melted field and leaves an animal
      // with no skin at all, so refuse it here, where the culprit has a name.
      for (const v of [
        prim.a,
        prim.b,
        prim.r,
        prim.flow,
        prim.s,
        [prim.ra, prim.rb, prim.k, prim.tilt],
      ]) {
        if (
          v?.some(x => x !== undefined && !Number.isFinite(x)) ||
          (v && v !== undefined && v.length === 3 && v.includes(undefined))
        ) {
          throw new Error(`clay: non-finite geometry in "${prim.tag}"`);
        }
      }
      this.prims.push(prim);
    }
    return this;
  }

  /**
   * A chain of limbs through points with radii: a neck, a leg, a tail. `curve`
   * bends it through extra points, for the parts that have no joints to show.
   */
  chain(points, radii, { curve = 0, ...o } = {}) {
    if (curve > 1) {
      const at = i => points[clamp(i, 0, points.length - 1)];
      const P = [];
      const R = [];
      for (let i = 0; i + 1 < points.length; i += 1)
        for (let j = 0; j < curve; j += 1) {
          const t = j / curve;
          const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
          P.push(
            b.map(
              (_, n) =>
                0.5 *
                (2 * b[n] +
                  (c[n] - a[n]) * t +
                  (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
                  (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
            )
          );
          R.push(radii[i] + (radii[i + 1] - radii[i]) * t);
        }
      P.push(points.at(-1));
      R.push(radii.at(-1));
      points = P;
      radii = R;
    }
    for (let i = 0; i + 1 < points.length; i += 1) {
      const rigA = o.rig ? o.rig(i / (points.length - 1)) : (o.rigA ?? [0, 0]);
      const rigB = o.rig ? o.rig((i + 1) / (points.length - 1)) : (o.rigB ?? rigA);
      this.limb(points[i], points[i + 1], radii[i], radii[i + 1], {
        ...o,
        rig: undefined,
        rigA,
        rigB,
      });
    }
    return this;
  }

  /** A single deliberate dab: an eye, a glint, a nostril. */
  mark(p, n, size, rgb, o = {}) {
    this.marks.push({
      p,
      n: V.norm(n),
      size,
      rgb,
      rig: o.rig ?? [0, 0],
      flow: o.flow ?? [-1, 0, 0],
    });
    if (o.mirror)
      this.marks.push({
        p: [p[0], p[1], -p[2]],
        n: V.norm([n[0], n[1], -n[2]]),
        size,
        rgb,
        rig: o.rig ?? [0, 0],
        flow: o.flow ?? [-1, 0, 0],
      });
    return this;
  }

  static one(q, p) {
    if (q.kind === 0) {
      let px = p[0] - q.a[0];
      let py = p[1] - q.a[1];
      let pz = p[2] - q.a[2];
      let scale = 1;
      if (q.flat) {
        const m = px * q.s[0] + py * q.s[1] + pz * q.s[2];
        const e = m / q.flat - m;
        px += q.s[0] * e;
        py += q.s[1] * e;
        pz += q.s[2] * e;
        scale = q.flat;
      }
      const t = clamp((px * q.u[0] + py * q.u[1] + pz * q.u[2]) / (q.L || 1));
      const dx = px - q.u[0] * q.L * t;
      const dy = py - q.u[1] * q.L * t;
      const dz = pz - q.u[2] * q.L * t;
      const d = Math.hypot(dx, dy, dz) - (q.ra - q.rr * t);
      return { d: q.flat ? d * (scale + (1 - scale) * 0.35) : d, t };
    }
    let x = p[0] - q.a[0];
    let y = p[1] - q.a[1];
    let z = p[2] - q.a[2];
    const X = x * q.c + y * q.sn;
    const Y = -x * q.sn + y * q.c;
    x = X / q.r[0];
    y = Y / q.r[1];
    z /= q.r[2];
    const k0 = Math.hypot(x, y, z);
    const k1 = Math.hypot(x / q.r[0], y / q.r[1], z / q.r[2]);
    return { d: k1 < 1e-9 ? -q.minr : (k0 * (k0 - 1)) / k1, t: 0.5 };
  }

  dist(p) {
    let d = 1e9;
    for (const q of this.prims) {
      const e = Clay.one(q, p).d;
      const h = Math.max(q.k - Math.abs(d - e), 0) / q.k;
      d = Math.min(d, e) - h * h * q.k * 0.25;
    }
    return d;
  }

  grad(p, e) {
    const d = (x, y, z) => this.dist([p[0] + x, p[1] + y, p[2] + z]);
    return V.norm([d(e, 0, 0) - d(-e, 0, 0), d(0, e, 0) - d(0, -e, 0), d(0, 0, e) - d(0, 0, -e)]);
  }

  /** Which parts a surface point belongs to: tag, coat direction, rig weights. */
  parts(p, reach) {
    let best = null;
    let bestD = 1e9;
    let flow = [0, 0, 0];
    let head = 0;
    let tail = 0;
    let sum = 0;
    let radius = 0;
    for (const q of this.prims) {
      const { d, t } = Clay.one(q, p);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
      const w = Math.exp(-Math.max(0, d) / reach);
      if (w < 0.002) continue;
      flow = V.add(flow, V.mul(q.flow, w));
      head += w * (q.rigA[0] + (q.rigB[0] - q.rigA[0]) * t);
      tail += w * (q.rigA[1] + (q.rigB[1] - q.rigA[1]) * t);
      const r =
        q.kind === 0
          ? (q.ra - q.rr * t) * (q.flat ?? 1) ** 0.4
          : Math.cbrt(q.r[0] * q.r[1] * q.r[2]);
      radius += w * r;
      sum += w;
    }
    return {
      tag: best.tag,
      flow: V.norm(flow),
      rig: [head / sum, tail / sum],
      radius: radius / sum,
    };
  }

  bounds() {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (const q of this.prims) {
      const ends =
        q.kind === 0
          ? [
              [q.a, q.ra],
              [q.b, q.rb],
            ]
          : [[q.a, Math.max(...q.r)]];
      for (const [c, r] of ends)
        for (let i = 0; i < 3; i += 1) {
          lo[i] = Math.min(lo[i], c[i] - r);
          hi[i] = Math.max(hi[i], c[i] + r);
        }
    }
    return { lo, hi };
  }

  /** Covers the clay in about `want` dabs. */
  cover(want, paint, seed = 1) {
    const { lo, hi } = this.bounds();
    const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
    const rand = rng(seed);
    const eps = span * 0.0015;
    const reach = span * 0.012;

    // Candidates: thrown at every primitive in proportion to the paint it will
    // need, then walked down the gradient onto the melted surface.
    const pool = [];
    const areaOf = q => {
      if (q.kind === 0) return (q.L + q.ra + q.rb) * (q.ra + q.rb) * Math.PI;
      const [a, b, c] = q.r;
      return (
        4 * Math.PI * Math.cbrt(((a * b) ** 1.6 + (a * c) ** 1.6 + (b * c) ** 1.6) / 3) ** (3 / 1.6)
      );
    };
    const rOf = q =>
      q.kind === 0
        ? ((q.ra + q.rb) / 2) * (q.flat ?? 1) ** 0.4
        : Math.cbrt(q.r[0] * q.r[1] * q.r[2]);
    const sizeAt = r => clamp((r / (span * 0.09)) ** 0.55, 0.16, 1.25);
    const need = this.prims.map(q => areaOf(q) / sizeAt(rOf(q)) ** 2);
    const total = need.reduce((a, b) => a + b, 0);
    this.prims.forEach((q, qi) => {
      const n = Math.ceil((need[qi] / total) * want * 5) + 30;
      for (let i = 0; i < n; i += 1) {
        const dir = V.norm([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]);
        let p;
        if (q.kind === 0) {
          const t = rand() * 1.1 - 0.05;
          p = V.add(V.add(q.a, V.mul(q.u, q.L * clamp(t))), V.mul(dir, q.ra - q.rr * clamp(t)));
        } else p = V.add(q.a, [dir[0] * q.r[0], dir[1] * q.r[1], dir[2] * q.r[2]]);
        let d = 0;
        for (let step = 0; step < 6; step += 1) {
          d = this.dist(p);
          if (Math.abs(d) < eps * 0.4) break;
          p = V.sub(p, V.mul(this.grad(p, eps), d * 0.9));
        }
        if (Math.abs(d) < eps * 2.5) pool.push(p);
      }
    });

    const info = pool.map(p => ({ p, ...this.parts(p, reach) }));

    // Thin to an even coat. The spacing that lands on `want` is found by
    // bisection rather than by guessing at an area.
    let loS = span * 0.002;
    let hiS = span * 0.08;
    let kept = [];
    let spacing = 0;
    for (let it = 0; it < 11; it += 1) {
      spacing = (loS + hiS) / 2;
      const cell = spacing * 0.7;
      const grid = new Map();
      kept = [];
      for (const s of info) {
        const r = spacing * sizeAt(s.radius);
        const g = s.p.map(v => Math.floor(v / cell));
        const w = Math.ceil(r / cell);
        let ok = true;
        for (let i = -w; i <= w && ok; i += 1)
          for (let j = -w; j <= w && ok; j += 1)
            for (let k = -w; k <= w && ok; k += 1) {
              const b = grid.get(`${g[0] + i},${g[1] + j},${g[2] + k}`);
              if (b)
                for (const o of b)
                  if (V.len(V.sub(o, s.p)) < r) {
                    ok = false;
                    break;
                  }
            }
        if (!ok) continue;
        const key = g.join(',');
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(s.p);
        kept.push({ ...s, size: r });
      }
      if (kept.length > want) loS = spacing;
      else hiS = spacing;
    }

    const dabs = kept.map(s => {
      const n = this.grad(s.p, eps);
      let ao = 0;
      for (let i = 1; i <= 5; i += 1) {
        const h = span * 0.012 * i * i * 0.6;
        ao += Math.max(0, h - this.dist(V.add(s.p, V.mul(n, h)))) / h / (1 + i * 0.35);
      }
      // Hair lies along the limb and falls: a little gravity on every flank.
      let flow = V.add(s.flow, [0, -0.28 * (1 - Math.abs(n[1])), 0]);
      flow = V.norm(V.sub(flow, V.mul(n, V.dot(flow, n))));
      return {
        p: s.p,
        n,
        flow,
        size: s.size,
        rig: s.rig,
        ao: clamp(1 - ao * 0.42),
        rgb: paint(s.p, n, s.tag, rand),
        tag: s.tag,
      };
    });
    for (const m of this.marks)
      dabs.push({
        p: m.p,
        n: m.n,
        flow: m.flow,
        size: m.size,
        rig: m.rig,
        ao: 1,
        rgb: m.rgb,
        mark: true,
      });
    return { dabs, lo, hi, span, spacing };
  }
}
