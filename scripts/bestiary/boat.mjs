/**
 * The boat of Chapter IV, and the old vine that is its mast.
 *
 * Planks are not clay. A hull is a surface one can write down, so it is: every
 * part here is a patch of two parameters, and the brush marks are thrown on the
 * patches directly. What comes out is what `Clay` gives, the same dabs from the
 * same `cover`, and it is fired, stored and drawn with the animals.
 *
 * Metres, x toward the bow, y up from the waterline, z to starboard. Where the
 * passengers go is written down in `src/installation/scenes/ark.ts`, which has
 * to agree with the arms and the deck of this file.
 */
import { clamp, noise3, rng, smooth, V } from './sculpt.mjs';

/** Half the length, and the height of the deck. */
const HALF = 3.3;
const DECK = 0.4;

/** The arms of the vine: how high, how far out either way. */
export const ARMS = [
  [1.25, 2.52],
  [1.72, 2.55],
  [2.18, 2.18],
  [2.62, 1.78],
  [3.04, 1.38],
  [3.42, 0.6],
];

export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const OAK = hex('#8a5d38');
const PALE = hex('#c79f6c');
const TAR = hex('#33231c');
const WINE = hex('#8c1c38');
const CREAM = hex('#ead9b0');
const MOSS = hex('#4c5a34');
const BARK = hex('#6d4a33');
export const LEAF = [hex('#456b27'), hex('#5b7f2e'), hex('#87913a'), hex('#2f5524')];
export const GRAPE = [hex('#4a1f55'), hex('#6b2a63'), hex('#2f1a48')];

const rail = u => 0.64 + (u > 0 ? 0.66 : 0.5) * Math.abs(u) ** 3.2;
const beam = u => 0.03 + 0.93 * (1 - Math.abs(u) ** 2.7) ** 0.62;
/** The hull at `v` of its height, from the water to the rail. */
const plank = (u, v, side) => [
  u * HALF * (0.85 + 0.15 * v),
  v * rail(u),
  side * beam(u) * (0.72 + 0.28 * v ** 0.7),
];
/** The same planks from inside, at a height above the water. */
const lining = (u, y, side) => {
  const p = plank(u, y / rail(u), side);
  return [p[0] * 0.975, y, side * Math.max(0, Math.abs(p[2]) - 0.05)];
};
export const speckle = (p, by, n) => 1 - by / 2 + by * noise3(p[0] * n, p[1] * n + 9, p[2] * n + 4);

/** A tube along a bent line. */
export function tube(points, radii, o) {
  const at = i => points[clamp(i, 0, points.length - 1)];
  const last = points.length - 1;
  const spine = t => {
    const s = clamp(t) * last;
    const i = Math.min(last - 1, Math.floor(s));
    const f = s - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return {
      p: b.map(
        (_, n) =>
          0.5 *
          (2 * b[n] +
            (c[n] - a[n]) * f +
            (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f +
            (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f ** 3)
      ),
      r: radii[i] + (radii[i + 1] - radii[i]) * f,
    };
  };
  return {
    ...o,
    at(u, v) {
      const { p, r } = spine(u);
      const dir = V.norm(V.sub(spine(u + 0.004).p, spine(u - 0.004).p));
      const side = V.norm(V.cross(dir, Math.abs(dir[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
      const up = V.cross(side, dir);
      const a = v * Math.PI * 2;
      const n = V.add(V.mul(side, Math.cos(a)), V.mul(up, Math.sin(a)));
      const gnarl = 1 + (o.gnarl ?? 0) * (noise3(p[0] * 7 + n[0], p[1] * 7, p[2] * 7 + n[2]) - 0.4);
      return { p: V.add(p, V.mul(n, r * gnarl)), n, flow: dir };
    },
  };
}

/** A round thing: a grape, or what a tuft of leaves fits into. */
export const ball = (c, r, o) => ({
  ...o,
  at(u, v) {
    const y = 1 - 2 * v;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    const n = [Math.cos(u * Math.PI * 2) * s, y, Math.sin(u * Math.PI * 2) * s];
    return { p: V.add(c, [n[0] * r[0], n[1] * r[1], n[2] * r[2]]), n, flow: [n[2], -0.8, -n[0]] };
  },
});

function build() {
  const parts = [];
  const rand = rng(31);

  for (const side of [-1, 1]) {
    parts.push({
      fine: 1.15,
      at(U, v) {
        const u = U * 2 - 1;
        const n = V.norm([u * 0.5 * Math.abs(u), -0.24, side]);
        return { p: plank(u, v, side), n, flow: [1, u * 0.24, 0] };
      },
      paint(p, u, v) {
        // Five strakes, each of a few planks, no two from the same tree.
        const strake = Math.min(4, Math.floor(v * 5));
        const cut = Math.floor(u * 4 + strake * 0.37);
        let c = V.mul(V.mix(TAR, OAK, 0.72 + 0.28 * noise3(strake * 3.1, 2 + cut * 1.7, 7)), 1.05);
        if (strake === 4) c = WINE;
        c = V.mul(c, speckle([p[0] * 0.25, p[1] * 3, p[2]], 0.5, 9));
        return V.mix(c, MOSS, smooth(0.15, 0.02, v) * 0.7);
      },
      ao: (u, v) => 0.72 + 0.28 * smooth(1, 0.8, v),
    });
    // What runs along them: tar in the seams, and a line of white under the red.
    for (const [v, tone] of [
      [0.2, TAR],
      [0.4, TAR],
      [0.6, TAR],
      [0.79, CREAM],
    ]) {
      const line = Array.from({ length: 25 }, (_, i) => plank((i / 24) * 2 - 1, v, side));
      parts.push(
        tube(
          line,
          line.map(() => (tone === CREAM ? 0.02 : 0.012)),
          {
            fine: tone === CREAM ? 0.5 : 0.42,
            share: 0.55,
            paint: p => V.mul(tone, speckle(p, 0.25, 6)),
            ao: () => 0.9,
          }
        )
      );
    }
    // The inside of the same planks, above the deck.
    parts.push({
      fine: 1.3,
      share: 0.7,
      at(U, v) {
        const u = U * 2 - 1;
        return {
          p: lining(u, DECK + v * (rail(u) - DECK), side),
          n: V.norm([-u * 0.3, 0.1, -side]),
          flow: [1, 0, 0],
        };
      },
      paint: p => V.mul(OAK, 0.8 * speckle(p, 0.5, 6)),
      ao: (_, v) => 0.35 + 0.4 * v,
    });
    const edge = Array.from({ length: 25 }, (_, i) => {
      const u = (i / 24) * 2 - 1;
      return [u * HALF, rail(u) + 0.015, side * beam(u)];
    });
    parts.push(
      tube(
        edge,
        edge.map(() => 0.045),
        {
          fine: 0.72,
          paint: p => V.mul(PALE, speckle(p, 0.35, 8)),
          ao: () => 1,
        }
      )
    );
  }

  parts.push({
    fine: 1.25,
    share: 0.9,
    at(U, v) {
      const across = v * 2 - 1;
      const [x, , z] = lining((U * 2 - 1) * 0.97, DECK, 1);
      return {
        p: [x, DECK + 0.02 * (1 - across ** 2), across * z],
        n: [0, 1, 0],
        flow: [1, 0, 0],
      };
    },
    paint(p) {
      const board = p[2] / 0.155 + 40;
      const line = Math.abs(board - Math.round(board));
      const c = V.mul(
        V.mix(PALE, OAK, 0.35 + noise3(Math.round(board - 0.5) * 2.3, 1, 5) * 0.55),
        speckle(p, 0.3, 4)
      );
      return line < 0.08 ? V.mix(c, TAR, 0.45) : c;
    },
    ao: (_, v) => 0.55 + 0.4 * (1 - Math.abs(v * 2 - 1) ** 3),
  });

  // A bottom, for the one who sees it from under the water: the reflection.
  parts.push({
    fine: 1.6,
    at(U, v) {
      const [x, , z] = plank((U * 2 - 1) * 0.985, 0, 1);
      return { p: [x, 0.015, (v * 2 - 1) * z], n: [0, -1, 0], flow: [1, 0, 0] };
    },
    paint: () => V.mul(TAR, 0.8),
    ao: () => 0.6,
  });

  // Stem and stern, each let run up into a scroll like the end of a tendril.
  const scroll = (sx, high, curl) => {
    const top = [sx * 3.36, high];
    const ring = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI * 1.9;
      const r = curl * (1 - (i / 10) * 0.66);
      return [top[0] - sx * (curl - Math.cos(a) * r), top[1] + Math.sin(a) * r, 0];
    });
    return [[sx * 2.74, -0.02, 0], [sx * 3.02, 0.5, 0], [sx * 3.24, high * 0.68, 0], ...ring];
  };
  for (const [sx, high, curl] of [
    [1, 1.62, 0.2],
    [-1, 1.34, 0.17],
  ]) {
    const line = scroll(sx, high, curl);
    parts.push(
      tube(
        line,
        line.map((_, i) => 0.085 - 0.0045 * i),
        {
          fine: 0.75,
          paint: p => V.mul(V.mix(WINE, OAK, smooth(0.95, 0.6, p[1])), speckle(p, 0.35, 8)),
          ao: () => 0.95,
        }
      )
    );
  }

  // The vine: planted amidships, older than anybody aboard.
  parts.push(
    tube(
      [
        [-0.06, 0.3, 0],
        [0.03, 0.7, 0.02],
        [-0.05, 1.25, -0.02],
        [0.05, 1.72, 0.02],
        [-0.03, 2.18, -0.02],
        [0.03, 2.62, 0.02],
        [-0.02, 3.04, 0],
        [0.01, 3.46, 0],
        [0.05, 3.72, 0],
      ],
      [0.23, 0.165, 0.15, 0.135, 0.12, 0.1, 0.08, 0.055, 0.02],
      {
        fine: 0.9,
        gnarl: 0.55,
        paint: p =>
          V.mul(
            V.mix(BARK, PALE, 0.3 * noise3(p[0] * 30, p[1] * 3, p[2] * 30)),
            speckle([p[0] * 5, p[1], p[2] * 5], 0.7, 5)
          ),
        ao: () => 0.85,
      }
    )
  );
  ARMS.forEach(([y, reach], tier) => {
    for (const side of [-1, 1]) {
      const line = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        const wave = Math.sin(t * 9 + tier * 2.1 + side) * 0.018 * smooth(0, 0.3, t);
        return [
          side * reach * t,
          y - 0.1 * (1 - smooth(0, 0.14, t)) + wave,
          Math.cos(t * 7 + tier) * 0.02,
        ];
      });
      parts.push(
        tube(
          line,
          line.map((_, i) => 0.07 - 0.0055 * i - tier * 0.004),
          {
            fine: 0.62,
            gnarl: 0.4,
            paint: p => V.mul(V.mix(BARK, PALE, 0.18), speckle([p[0], p[1] * 5, p[2] * 5], 0.6, 6)),
            ao: () => 0.85,
          }
        )
      );
      // Leaves hang under the arm and behind it, where no one sits.
      for (let x = 0.3; x < reach + 0.12; x += 0.26 + rand() * 0.24) {
        const c = [side * x, y - 0.055 - rand() * 0.09, (rand() - 0.62) * 0.22];
        const green = LEAF[Math.floor(rand() * LEAF.length)];
        const r = 0.04 + rand() * 0.04;
        parts.push(
          ball(c, [r * 1.25, r * 0.8, r], {
            fine: 0.95,
            share: 1.5,
            loose: 0.5,
            paint: (p, _u, _v, random) =>
              V.mul(V.mix(green, LEAF[2], random() * 0.3), 0.75 + random() * 0.5),
            ao: () => 0.8,
          })
        );
      }
      // A few bunches, dark and heavy, on the lower arms.
      const bunches = [3, 3, 2, 2, 1, 0][tier];
      for (let b = 0; b < bunches; b += 1) {
        const x = side * reach * ((b + 0.45 + rand() * 0.35) / bunches);
        for (let g = 0; g < 9; g += 1) {
          const row = Math.floor(g / 3);
          const a = g * 2.1 + b;
          const w = 0.036 * (1 - row * 0.3);
          parts.push(
            ball(
              [x + Math.cos(a) * w, y - 0.075 - row * 0.048, 0.07 + Math.sin(a) * w],
              [0.03, 0.032, 0.03],
              {
                fine: 0.5,
                share: 0.8,
                paint: (p, _u, v) =>
                  V.mix(GRAPE[g % 3], hex('#b9a3cf'), smooth(0.35, 0.05, v) * 0.55),
                ao: () => 0.9,
              }
            )
          );
        }
      }
    }
  });
  // And a tuft at the very top, for a pennant.
  for (let i = 0; i < 9; i += 1)
    parts.push(
      ball(
        [0.05 + (rand() - 0.5) * 0.28, 3.68 + rand() * 0.18, (rand() - 0.5) * 0.16],
        [0.08, 0.055, 0.07],
        {
          fine: 0.95,
          share: 1.5,
          loose: 0.5,
          paint: (p, _u, _v, random) => V.mul(LEAF[i % 4], 0.75 + random() * 0.5),
          ao: () => 0.95,
        }
      )
    );

  // Five irons over the side, one for every recorder's lantern.
  for (const x of [-2, -1, 0, 1, 2]) {
    const z = beam((x / HALF) * 1.0);
    parts.push(
      tube(
        [
          [x, rail(x / HALF) + 0.02, z - 0.02],
          [x, rail(x / HALF) + 0.1, z + 0.1],
          [x, rail(x / HALF) + 0.05, z + 0.2],
        ],
        [0.03, 0.028, 0.024],
        { fine: 0.45, share: 1.6, paint: () => V.mul(OAK, 0.55), ao: () => 1 }
      )
    );
  }
  return parts;
}

export const barque = () =>
  patched(build(), { water: true, lo: [-HALF, 0, -1], hi: [HALF, 3.8, 1] });

/** A thing made of patches, in the shape the kiln knows an animal by. */
export function patched(parts, { lo, hi, water = false }) {
  return {
    headPivot: [0, 1, 0],
    tailPivot: [0, 1, 0],
    water,
    paint: null,
    bounds: () => ({ lo, hi }),
    /** Covers it in about `want` dabs, evenly, the fine parts in finer ones. */
    cover(want, _paint, seed = 1) {
      const rand = rng(seed);
      const area = part => {
        let sum = 0;
        const n = 10;
        for (let i = 0; i < n; i += 1)
          for (let j = 0; j < n; j += 1) {
            const a = part.at(i / n, j / n).p;
            const b = part.at((i + 1) / n, j / n).p;
            const c = part.at(i / n, (j + 1) / n).p;
            sum += V.len(V.cross(V.sub(b, a), V.sub(c, a)));
          }
        return sum;
      };
      const need = parts.map(part => (area(part) * (part.share ?? 1)) / part.fine ** 2);
      const total = need.reduce((a, b) => a + b, 0);
      const pool = [];
      parts.forEach((part, k) => {
        const n = Math.ceil((need[k] / total) * want * 7) + 14;
        for (let i = 0; i < n; i += 1) {
          const u = rand();
          const v = rand();
          pool.push({ part, u, v, ...part.at(u, v) });
        }
      });
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let lo = 0.004;
      let hi = 0.2;
      let kept = [];
      for (let turn = 0; turn < 12; turn += 1) {
        const spacing = (lo + hi) / 2;
        const cell = spacing * 0.7;
        const grid = new Map();
        kept = [];
        for (const s of pool) {
          const r = (spacing * s.part.fine) / Math.sqrt(s.part.share ?? 1);
          const g = s.p.map(v => Math.floor(v / cell));
          const w = Math.ceil(r / cell);
          let ok = true;
          for (let i = -w; i <= w && ok; i += 1)
            for (let j = -w; j <= w && ok; j += 1)
              for (let k = -w; k <= w && ok; k += 1)
                for (const o of grid.get(`${g[0] + i},${g[1] + j},${g[2] + k}`) ?? [])
                  if (o.part === s.part && V.len(V.sub(o.p, s.p)) < r) ok = false;
          if (!ok) continue;
          const key = g.join(',');
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(s);
          kept.push({ ...s, size: spacing * s.part.fine });
        }
        if (kept.length > want) lo = spacing;
        else hi = spacing;
      }
      return {
        dabs: kept.map(s => {
          let n = s.n;
          if (s.part.loose)
            n = V.norm(
              V.add(n, V.mul([rand() - 0.5, rand() - 0.2, rand() - 0.5], s.part.loose * 2))
            );
          return {
            p: s.p,
            n,
            flow: V.norm(V.sub(s.flow, V.mul(n, V.dot(s.flow, n)))),
            size: s.size,
            rig: [0, 0],
            ao: s.part.ao(s.u, s.v),
            rgb: s.part.paint(s.p, s.u, s.v, rand).map(v => clamp(v)),
            tag: 'wood',
          };
        }),
      };
    },
  };
}
