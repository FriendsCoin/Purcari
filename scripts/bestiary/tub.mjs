/**
 * The tub of Chapter V: low, wide, and heaped to the rim with black grapes.
 * Whoever has been called gets up on it and treads them, and is seen over the
 * heads of the others.
 *
 * Patches like the boat's. Metres, y up from the floor. The grapes lie level at
 * `LEVEL`, which is where the feet go.
 */
import { ball, GRAPE, hex, LEAF, patched, speckle, tube } from './boat.mjs';
import { noise3, rng, smooth, V } from './sculpt.mjs';

const TALL = 0.44;
const LEVEL = 0.43;
const STAVES = 30;
const OAK = hex('#9a6636');
const PALE = hex('#cf9f62');
const WINE = hex('#6d1430');
const IRON = hex('#34323a');
const SHINE = hex('#8d8a96');

const girth = v => 0.53 + 0.075 * v;

const around = (y, r, thick, o) => {
  const line = Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  return tube(
    line,
    line.map(() => thick),
    o
  );
};

export function tub() {
  const rand = rng(77);
  const parts = [
    {
      fine: 1.1,
      at(u, v) {
        const a = u * Math.PI * 2;
        const r = girth(v);
        return {
          p: [Math.cos(a) * r, v * TALL, Math.sin(a) * r],
          n: V.norm([Math.cos(a), -0.16, Math.sin(a)]),
          flow: [0, 1, 0],
        };
      },
      paint(p, u, v, random) {
        const stave = u * STAVES;
        const seam = Math.abs(stave - Math.round(stave));
        let c = V.mix(OAK, PALE, 0.15 + 0.75 * noise3(Math.floor(stave) * 2.7, 3, 1));
        // Where the juice has run over, one year after another.
        const run = noise3(u * 40, 2, 6);
        c = V.mix(c, WINE, smooth(1 - run * 0.75, 1.02, v) * 0.8);
        c = V.mul(c, speckle([p[0] * 4, p[1], p[2] * 4], 0.4, 8) * (0.92 + random() * 0.16));
        return seam < 0.08 ? V.mul(c, 0.5) : c;
      },
      ao: (_, v) => 0.6 + 0.4 * smooth(0, 0.35, v),
    },
    around(TALL, 0.6, 0.017, {
      fine: 0.7,
      share: 1.2,
      paint: p => V.mul(V.mix(PALE, WINE, 0.18), speckle(p, 0.3, 9)),
      ao: () => 1,
    }),
    {
      // The must between the grapes.
      fine: 1.5,
      at(u, v) {
        const a = u * Math.PI * 2;
        const r = Math.sqrt(v) * 0.585;
        return {
          p: [Math.cos(a) * r, LEVEL - 0.05, Math.sin(a) * r],
          n: [0, 1, 0],
          flow: [1, 0, 0],
        };
      },
      paint: () => V.mul(WINE, 0.45),
      ao: () => 0.7,
    },
  ];
  for (const v of [0.14, 0.5, 0.82])
    parts.push(
      around(v * TALL, girth(v) + 0.003, 0.015, {
        fine: 0.66,
        share: 1.3,
        paint: (p, _u, _v, random) => V.mix(IRON, SHINE, random() * 0.45),
        ao: () => 1,
      })
    );
  // Laid like the seeds of a sunflower, which leaves no hole and no row.
  const COUNT = 118;
  for (let i = 0; i < COUNT; i += 1) {
    const r = Math.sqrt((i + 0.5) / COUNT) * 0.55;
    const a = i * 2.39996 + rand() * 0.2;
    const size = 0.046 + rand() * 0.012;
    const tone = GRAPE[Math.floor(rand() * 3)];
    parts.push(
      ball(
        [Math.cos(a) * r, LEVEL - size * 0.85 + rand() * 0.02, Math.sin(a) * r],
        [size, size, size],
        {
          fine: 0.72,
          share: 0.62,
          paint: (p, _u, v) => V.mix(tone, hex('#c3add6'), smooth(0.26, 0.02, v) * 0.42),
          ao: (_, v) => 1 - 0.55 * v,
        }
      )
    );
  }
  // And a few leaves that came with them, over the edge.
  for (let i = 0; i < 9; i += 1) {
    const a = i * 0.71 + rand() * 0.4;
    parts.push(
      ball([Math.cos(a) * 0.59, LEVEL + 0.01, Math.sin(a) * 0.59], [0.075, 0.02, 0.06], {
        fine: 0.95,
        share: 1.4,
        loose: 0.4,
        paint: (p, _u, _v, random) => V.mul(LEAF[i % 4], 0.8 + random() * 0.5),
        ao: () => 0.95,
      })
    );
  }
  return patched(parts, { lo: [-0.62, 0, -0.62], hi: [0.62, 0.46, 0.62] });
}
