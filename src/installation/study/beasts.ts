/**
 * The four-footed ones, in metres, standing and looking along x. The numbers are read off
 * the animals themselves; one frame does for all of them, from a vole to a horse.
 */

import { ink, mottle, over, step, type Ink } from './ink';
import type { Ear } from './ears';
import type { Horn, Plan } from './rig';
import { surface, type P3, type Paint, type Piece, type Place } from './sculpt';

export const PART = {
  body: 0,
  neck: 1,
  head: 2,
  muzzle: 3,
  ear: 4,
  thigh: 5,
  shin: 6,
  paw: 7,
  tail: 8,
  belly: 9,
  nose: 10,
};
/** Bones by number: the same in every one of them. */
export const BONE = {
  hips: 0,
  chest: 1,
  neck: 2,
  head: 3,
  earL: 4,
  earR: 5,
  tail: 6,
  /** Three to a leg: fore left, fore right, hind left, hind right. */
  legs: [9, 12, 15, 18],
};

type P2 = [number, number];
interface Frame {
  /** Across the hips and shoulders, half. */
  wide: [fore: number, hind: number];
  fore: [shoulder: P2, elbow: P2, wrist: P2, paw: P2];
  foreR: [number, number, number, number];
  hind: [hip: P2, knee: P2, hock: P2, paw: P2];
  hindR: [number, number, number, number];
  /** Where the paw ends, forward of the ankle. */
  toe: [long: number, r: number];
  chest: [at: P2, r: number];
  loin: [at: P2, r: number];
  rump: [at: P2, r: number];
  belly?: [from: P2, to: P2, r: number];
  /** Narrower than it is deep. */
  slim: number;
  neck: [from: P2, r0: number, to: P2, r1: number];
  skull: [at: P2, r: number];
  muzzle: [from: P2, r0: number, to: P2, r1: number];
  cheek?: [at: P2, z: number, r: number];
  ear: [at: P2, z: number, tip: P2, tipZ: number, r0: number, r1: number];
  /** Which way the inside of an ear looks: forward, and out. */
  hark?: P2;
  eye: [at: P2, z: number, r: number];
  nose: number;
  tail: Array<[...P2, number]>;
  extra?: Piece[];
  /** Tusks and antlers. */
  horns?: Horn[];
  hair: { body: number; leg: number; head: number; ear: number; tail: number };
  cell: number;
  soft: number;
  dense: number;
  /** A blunt end to it, bare, with nostrils. */
  disc?: number;
  eyeColour?: string;
  /** A pupil upright like a cat's. */
  slit?: boolean;
  noseColour?: string;
  paint: Paint;
}

const at = (p: P2, z = 0): P3 => [p[0], p[1], z];

function frame(f: Frame): Plan {
  const { wide, fore, hind, hair } = f;
  const mid: P2 = [(f.chest[0][0] + f.loin[0][0]) / 2, (f.chest[0][1] + f.loin[0][1]) / 2];
  const joints = [
    { name: 'hips', parent: -1, at: at(hind[0]) },
    { name: 'chest', parent: 0, at: at(mid) },
    { name: 'neck', parent: 1, at: at(f.neck[0]) },
    { name: 'head', parent: 2, at: at(f.neck[2]) },
    { name: 'earL', parent: 3, at: at(f.ear[0], f.ear[1]) },
    { name: 'earR', parent: 3, at: at(f.ear[0], -f.ear[1]) },
    ...[0, 1, 2].map(i => ({
      name: `tail${i}`,
      parent: i ? 5 + i : 0,
      at: at([f.tail[i]?.[0] ?? f.tail[0][0], f.tail[i]?.[1] ?? f.tail[0][1]]),
    })),
    ...[1, -1].flatMap((s, i) =>
      ['shoulder', 'elbow', 'wrist'].map((name, k) => ({
        name: `${name}${i}`,
        parent: k ? 8 + i * 3 + k : 1,
        at: at(fore[k], s * wide[0]),
      }))
    ),
    ...[1, -1].flatMap((s, i) =>
      ['hip', 'knee', 'hock'].map((name, k) => ({
        name: `${name}${i}`,
        parent: k ? 14 + i * 3 + k : 0,
        at: at(hind[k], s * wide[1]),
      }))
    ),
  ];
  const back: P3 = [-1, -0.25, 0];
  const down: P3 = [-0.25, -1, 0];
  const thin = { along: [0, 0, 1] as P3, to: f.slim };
  const ears: Ear[] = [];
  const pieces: Piece[] = [
    // The trunk.
    {
      bone: 1,
      a: at(f.chest[0]),
      b: at(mid),
      ra: f.chest[1],
      rb: (f.chest[1] + f.loin[1]) / 2,
      thin,
      part: PART.body,
      hair: hair.body,
      lie: back,
    },
    {
      bone: 0,
      a: at(mid),
      b: at(f.loin[0]),
      ra: (f.chest[1] + f.loin[1]) / 2,
      rb: f.loin[1],
      thin,
      part: PART.body,
      hair: hair.body,
      lie: back,
    },
    {
      bone: 0,
      a: at(f.loin[0]),
      b: at(f.rump[0]),
      ra: f.loin[1],
      rb: f.rump[1],
      thin,
      part: PART.body,
      hair: hair.body,
      lie: back,
    },
    ...(f.belly
      ? [
          {
            bone: 1,
            a: at(f.belly[0]),
            b: at(f.belly[1]),
            ra: f.belly[2],
            rb: f.belly[2] * 0.9,
            part: PART.belly,
            hair: hair.body,
            lie: back,
          },
        ]
      : []),
    {
      bone: 2,
      a: at(f.neck[0]),
      b: at(f.neck[2]),
      ra: f.neck[1],
      rb: f.neck[3],
      thin: { along: [0, 0, 1], to: Math.min(1, f.slim + 0.08) },
      part: PART.neck,
      hair: hair.body * 1.1,
      lie: down,
    },
    {
      bone: 3,
      a: at(f.neck[2]),
      b: at(f.skull[0]),
      ra: f.neck[3] * 0.92,
      rb: f.skull[1],
      part: PART.head,
      hair: hair.head,
      lie: back,
    },
    {
      bone: 3,
      a: at(f.muzzle[0]),
      b: at(f.muzzle[2]),
      ra: f.muzzle[1],
      rb: f.muzzle[3],
      part: PART.muzzle,
      hair: hair.head * 0.5,
      lie: back,
      soft: f.soft * 0.8,
    },
  ];
  for (const s of [1, -1]) {
    if (f.cheek) {
      const [c, z, r] = f.cheek;
      pieces.push({
        bone: 3,
        a: at(c, s * z),
        b: at([c[0] - r * 0.8, c[1] - r * 0.3], s * z),
        ra: r,
        rb: r * 0.8,
        part: PART.head,
        hair: hair.head * 1.5,
        lie: [-1, -0.7, 0.4 * s],
      });
    }
    const [e, z, tip, tz, r0, r1] = f.ear;
    const lean: P3 = [tip[0] - e[0], tip[1] - e[1], s * (tz - z)];
    // An ear is a leaf: flat, and its flat side looks forward and out.
    const [ahead, out] = f.hark ?? [0.75, 0.66];
    const face: P3 = [ahead, -(lean[0] * ahead + lean[2] * out * s) / (lean[1] || 1e-3), out * s];
    const long = Math.hypot(...lean);
    const go = (k: number): P3 => [e[0] + lean[0] * k, e[1] + lean[1] * k, s * z + lean[2] * k];
    ears.push({
      bone: s > 0 ? 4 : 5,
      head: 3,
      part: PART.ear,
      from: go(-0.08),
      tip: go(1 + r1 / long),
      face,
      wide: r0 * 1.06,
      round: r1 / r0,
      hair: hair.ear,
    });
    // The muscle it sits on.
    pieces.push({
      bone: s > 0 ? 4 : 5,
      a: at(e, s * z),
      b: go(0.12),
      ra: r0 * 0.74,
      rb: r0 * 0.5,
      part: PART.head,
      hair: hair.head,
      lie: lean,
      soft: f.soft * 0.6,
    });
    const leg = (p: P2[], r: number[], bone: number, w: number, first: number) => {
      p.slice(0, 3).forEach((q, k) => {
        // The first piece starts inside the body, the rest come out from under it.
        const z0 = s * w * (k === 0 ? 0.86 : 1);
        pieces.push({
          bone: bone + k,
          a: at(q, z0),
          b: at(p[k + 1], s * w),
          ra: r[k] * (k === 0 ? first : 1),
          rb: r[k + 1],
          part: k === 0 ? PART.thigh : PART.shin,
          hair: k === 0 ? hair.body * 0.45 : hair.leg,
          lie: down,
          soft: k === 0 ? f.soft * 1.2 : f.soft * 0.6,
        });
      });
      const [px, py] = p[3];
      pieces.push({
        bone: bone + 2,
        a: at([px - f.toe[1] * 0.3, py], s * w),
        b: at([px + f.toe[0], f.toe[1] * 0.8], s * w),
        ra: f.toe[1],
        rb: f.toe[1] * 0.8,
        part: PART.paw,
        hair: hair.leg * 0.6,
        lie: [1, -0.4, 0],
        soft: f.soft * 0.5,
      });
    };
    leg(fore, f.foreR, s > 0 ? 9 : 12, wide[0], 1);
    leg(hind, f.hindR, s > 0 ? 15 : 18, wide[1], 1);
  }
  f.tail.slice(0, -1).forEach(([x, y, r], i) => {
    const [x1, y1, r1] = f.tail[i + 1];
    pieces.push({
      bone: 6 + Math.min(i, 2),
      a: at([x, y]),
      b: at([x1, y1]),
      ra: r,
      rb: r1,
      part: PART.tail,
      hair: hair.tail,
      lie: [x1 - x, y1 - y, 0],
    });
  });
  pieces.push(...(f.extra ?? []));
  // Eyes and nose sit on the skin, wherever the clay has put it.
  const [[ex, ey], ez, er] = f.eye;
  const [from, , end, tip] = f.muzzle;
  const ahead: P3 = [end[0] - from[0], end[1] - from[1], 0];
  const long = Math.hypot(...ahead);
  const eyes = [1, -1].map(s =>
    surface(pieces, f.soft, [ex - er, ey - er * 0.4, s * ez * 0.3], [0.32, 0.12, s])
  );
  const nose = surface(pieces, f.soft, at(end), [ahead[0], ahead[1] + long * 0.55, 0]);
  if (f.disc) {
    const [nx, ny] = [ahead[0] / long, ahead[1] / long];
    pieces.push({
      bone: 3,
      a: [end[0] + nx * tip * 0.8, end[1] + ny * tip * 0.8, 0],
      b: [end[0] + nx * tip * 0.8, end[1] + ny * tip * 0.8 + 0.004, 0],
      ra: f.disc,
      rb: f.disc,
      thin: { along: [nx, ny, 0], to: 0.36 },
      part: PART.nose,
      soft: f.soft * 0.25,
    });
  }
  const lid = ink('#120c0a');
  const bare = ink(f.noseColour ?? '#14100f');
  /** The mouth: a dark line under the muzzle's edge, from the nose back to the cheek. */
  const mouth = (p: Place) => {
    const t = ((p.x - from[0]) * ahead[0] + (p.y - from[1]) * ahead[1]) / (long * long);
    if (t < 0.05 || t > 1.12) return 0;
    const r = f.muzzle[1] + (tip - f.muzzle[1]) * t;
    const y = from[1] + ahead[1] * t - r * (0.42 + 0.16 * (1 - t));
    return step(r * 0.16, r * 0.05, Math.abs(p.y - y)) * step(0.05, 0.3, t);
  };
  return {
    joints,
    pieces,
    horns: f.horns,
    ears,
    soles: [fore, hind].flatMap((p, i) => [1, -1].map(s => at(p[3], s * wide[i]))),
    cell: f.cell,
    soft: f.soft,
    wear: { dense: f.dense },
    paint: (p, o) => {
      f.paint(p, o);
      const q = eyes[p.z > 0 ? 0 : 1];
      // Longer to the back, as the corner of an eye is.
      const gap =
        Math.hypot((p.x - q[0]) * (p.x < q[0] ? 0.62 : 0.85), (p.y - q[1]) * 1.15, p.z - q[2]) / er;
      over(o, lid, step(1.75, 1.2, gap) * 0.94);
      o.hair *= step(0.9, 2.6, gap);
      const face = p.of[PART.muzzle] + p.of[PART.head];
      over(o, lid, mouth(p) * face * 0.8);
      const near = Math.hypot(p.x - nose[0], p.y - nose[1], p.z) / f.nose;
      o.hair *= step(0.8, 3.2, near);
      if (p.of[PART.nose] > 0) {
        over(o, bare, p.of[PART.nose] * 1.5);
        o.hair *= 1 - p.of[PART.nose];
      }
    },
    beads: [
      ...eyes.map((q, i) => ({
        bone: 3,
        at: [q[0] - er * 0.1, q[1], q[2] - (i ? -1 : 1) * er * 0.42] as P3,
        r: er,
        colour: f.eyeColour ?? '#3a1f0c',
        looks: [0.42, 0.1, i ? -1 : 1] as P3,
        slit: f.slit,
      })),
      ...(f.disc
        ? [1, -1].map(s => ({
            bone: 3,
            at: [
              end[0] + (ahead[0] / long) * (tip * 0.8 + f.disc! * 0.33),
              end[1] + (ahead[1] / long) * (tip * 0.8 + f.disc! * 0.33) + 0.004,
              s * f.disc! * 0.38,
            ] as P3,
            r: f.disc! * 0.2,
            colour: '#0b0706',
            rough: 0.9,
            squash: [0.5, 1.2, 0.8] as P3,
          }))
        : [
            {
              bone: 3,
              at: [nose[0] - f.nose * 0.35, nose[1] - f.nose * 0.2, 0] as P3,
              r: f.nose,
              colour: f.noseColour ?? '#14100f',
              rough: 0.35,
              squash: [0.75, 0.8, 1.05] as P3,
            },
          ]),
    ],
  };
}

/** Same creature, bigger or smaller. */
function scaled(f: Frame, k: number): Frame {
  const go = (v: unknown): unknown =>
    typeof v === 'number' ? v * k : Array.isArray(v) ? v.map(go) : v;
  const { slim, dense, paint, extra, horns, hair, hark, ...rest } = f;
  const out = Object.fromEntries(
    Object.entries(rest).map(([key, v]) => [key, go(v)])
  ) as unknown as Frame;
  return {
    ...out,
    slim,
    ...(hark ? { hark } : {}),
    dense: dense / k,
    hair: Object.fromEntries(Object.entries(hair).map(([a, v]) => [a, v * k])) as Frame['hair'],
    horns: horns?.map(h => ({ ...h, along: go(h.along) as Horn['along'] })),
    extra: extra?.map(p => ({
      ...p,
      a: go(p.a) as P3,
      b: go(p.b) as P3,
      ra: p.ra * k,
      rb: p.rb * k,
    })),
    paint: (p, o) => {
      paint({ ...p, x: p.x / k, y: p.y / k, z: p.z / k }, o);
    },
  };
}

type Coat = (p: Place, o: Ink & { hair: number }) => void;
const base = (hex: string, rest: Coat): Paint => {
  const c = ink(hex);
  return (p, o) => {
    o.r = c.r;
    o.g = c.g;
    o.b = c.b;
    rest(p, o);
  };
};
const leg = (p: Place) => p.of[PART.shin] + p.of[PART.paw] + p.of[PART.thigh] * 0.3;
const snout = (p: Place) => p.of[PART.muzzle];

/** A dog of the wild sort: a fox, a jackal, and a dog as well. */
const canine = (own: Partial<Frame> & Pick<Frame, 'paint'>): Frame => ({
  wide: [0.05, 0.05],
  fore: [
    [0.165, 0.315],
    [0.12, 0.2],
    [0.15, 0.08],
    [0.158, 0.02],
  ],
  foreR: [0.046, 0.025, 0.0155, 0.0145],
  hind: [
    [-0.2, 0.325],
    [-0.152, 0.222],
    [-0.256, 0.116],
    [-0.228, 0.02],
  ],
  hindR: [0.064, 0.031, 0.0155, 0.0145],
  toe: [0.03, 0.0165],
  chest: [[0.13, 0.315], 0.092],
  loin: [[-0.09, 0.335], 0.072],
  rump: [[-0.215, 0.335], 0.07],
  slim: 0.76,
  neck: [[0.195, 0.35], 0.072, [0.275, 0.432], 0.055],
  skull: [[0.323, 0.461], 0.05],
  muzzle: [[0.34, 0.451], 0.035, [0.444, 0.424], 0.0135],
  cheek: [[0.313, 0.438], 0.031, 0.033],
  ear: [[0.3, 0.491], 0.03, [0.288, 0.586], 0.047, 0.033, 0.005],
  eye: [[0.364, 0.473], 0.026, 0.0082],
  nose: 0.0115,
  tail: [
    [-0.265, 0.345, 0.03],
    [-0.4, 0.27, 0.05],
    [-0.56, 0.18, 0.055],
    [-0.69, 0.14, 0.02],
  ],
  hair: { body: 0.03, leg: 0.006, head: 0.012, ear: 0.006, tail: 0.042 },
  cell: 0.0085,
  soft: 0.03,
  dense: 260,
  ...own,
});

const FOX: Frame = canine({
  eyeColour: '#b8741c',
  slit: true,
  paint: (() => {
    const [white, black, rust, deep] = ['#efe6d8', '#1d1512', '#a9592a', '#8a4520'].map(ink);
    return base('#b9672f', (p, o) => {
      over(o, deep, 0.55 * step(0.6, 1, p.ny) * (p.of[PART.body] + p.of[PART.neck]));
      over(o, rust, 0.3 * mottle(p.x * 30, p.y * 30, p.z * 30));
      // Chin, throat, chest and the inside of it all.
      over(o, white, step(0.25, 0.75, -p.ny) * (p.of[PART.body] + p.of[PART.belly]) * 0.75);
      over(o, white, step(-0.1, 0.55, -p.ny * 0.6 + p.nx * 0.7) * p.of[PART.neck]);
      const face = p.of[PART.head] + snout(p);
      over(o, white, face * step(0.448, 0.432, p.y - (p.x - 0.323) * -0.15));
      over(
        o,
        black,
        0.8 *
          snout(p) *
          step(0.02, 0.012, Math.abs(p.z) + Math.abs(p.y - 0.448) * 0.6) *
          step(0.376, 0.416, p.x) *
          0.5
      );
      // Black stockings, black backs of the ears, a white end to the brush.
      over(o, black, leg(p) * step(0.2, 0.11, p.y) * (p.x > 0 ? 1 : 0.85));
      over(o, black, p.of[PART.ear] * step(0.15, -0.25, p.nx) * step(0.501, 0.536, p.y));
      over(o, white, p.of[PART.ear] * step(0.1, 0.5, p.nx) * 0.7);
      over(o, black, p.of[PART.tail] * 0.45 * step(0.1, -0.5, p.ny));
      over(o, white, p.of[PART.tail] * step(-0.61, -0.66, p.x));
    });
  })(),
});

const JACKAL: Frame = {
  ...canine({
    fore: [
      [0.17, 0.365],
      [0.125, 0.235],
      [0.155, 0.095],
      [0.163, 0.02],
    ],
    foreR: [0.048, 0.023, 0.014, 0.0135],
    hind: [
      [-0.21, 0.375],
      [-0.158, 0.252],
      [-0.268, 0.136],
      [-0.238, 0.02],
    ],
    hindR: [0.066, 0.031, 0.0145, 0.0135],
    chest: [[0.13, 0.36], 0.098],
    loin: [[-0.1, 0.385], 0.075],
    rump: [[-0.225, 0.385], 0.073],
    neck: [[0.195, 0.4], 0.078, [0.285, 0.482], 0.06],
    skull: [[0.33, 0.508], 0.053],
    muzzle: [[0.35, 0.496], 0.038, [0.463, 0.466], 0.016],
    cheek: [[0.317, 0.483], 0.032, 0.033],
    ear: [[0.305, 0.54], 0.032, [0.293, 0.624], 0.05, 0.034, 0.007],
    eye: [[0.374, 0.52], 0.028, 0.008],
    tail: [
      [-0.275, 0.39, 0.03],
      [-0.37, 0.3, 0.044],
      [-0.47, 0.19, 0.046],
      [-0.54, 0.12, 0.018],
    ],
    hair: { body: 0.028, leg: 0.006, head: 0.011, ear: 0.006, tail: 0.034 },
    paint: (() => {
      const [white, black, gold, grey] = ['#e6d8bd', '#1f1a16', '#b98244', '#7b7060'].map(ink);
      return base('#b08a55', (p, o) => {
        // A cloak of grey and black hairs over the back, gold below it.
        const cloak = step(0.05, 0.7, p.ny) * (p.of[PART.body] + p.of[PART.neck] * 0.8);
        over(o, grey, 0.75 * cloak);
        over(o, black, cloak * step(0.05, 0.6, mottle(p.x * 55, p.y * 30, p.z * 50)) * 0.62);
        over(o, gold, leg(p) * 0.9);
        over(o, gold, (p.of[PART.head] + snout(p)) * 0.5);
        over(o, white, step(0.2, 0.7, -p.ny) * (p.of[PART.body] + p.of[PART.belly]) * 0.7);
        over(o, white, step(0, 0.6, -p.ny * 0.6 + p.nx * 0.7) * p.of[PART.neck]);
        over(
          o,
          white,
          (p.of[PART.head] + snout(p)) * step(0.49, 0.474, p.y - (p.x - 0.33) * -0.17)
        );
        over(o, gold, p.of[PART.ear] * 0.7);
        over(o, black, p.of[PART.tail] * step(-0.47, -0.52, p.x));
        over(o, grey, p.of[PART.tail] * 0.4 * step(0, 0.6, p.ny));
      });
    })(),
  }),
};

const BADGER: Frame = {
  wide: [0.075, 0.075],
  fore: [
    [0.17, 0.205],
    [0.14, 0.13],
    [0.165, 0.055],
    [0.175, 0.022],
  ],
  foreR: [0.056, 0.04, 0.03, 0.024],
  hind: [
    [-0.2, 0.2],
    [-0.145, 0.13],
    [-0.235, 0.07],
    [-0.205, 0.022],
  ],
  hindR: [0.07, 0.045, 0.027, 0.023],
  toe: [0.045, 0.022],
  chest: [[0.12, 0.205], 0.098],
  loin: [[-0.08, 0.225], 0.118],
  rump: [[-0.2, 0.21], 0.1],
  belly: [[0.08, 0.15], [-0.14, 0.15], 0.08],
  slim: 0.98,
  neck: [[0.18, 0.215], 0.078, [0.295, 0.215], 0.056],
  skull: [[0.335, 0.21], 0.05],
  muzzle: [[0.36, 0.2], 0.035, [0.455, 0.165], 0.016],
  cheek: [[0.325, 0.19], 0.028, 0.034],
  ear: [[0.305, 0.248], 0.038, [0.297, 0.272], 0.048, 0.016, 0.01],
  eye: [[0.39, 0.213], 0.022, 0.0058],
  nose: 0.0155,
  tail: [
    [-0.28, 0.21, 0.03],
    [-0.34, 0.185, 0.026],
    [-0.4, 0.16, 0.012],
  ],
  hair: { body: 0.04, leg: 0.008, head: 0.007, ear: 0.004, tail: 0.04 },
  cell: 0.0082,
  soft: 0.034,
  dense: 200,
  paint: (() => {
    const [white, black, pale] = ['#f2ede2', '#15110f', '#a8a299'].map(ink);
    return base('#7f7a73', (p, o) => {
      over(o, pale, 0.5 + 0.5 * mottle(p.x * 60, p.y * 45, p.z * 60));
      over(o, black, step(-0.1, 0.5, -p.ny) * (p.of[PART.body] + p.of[PART.belly]));
      over(o, black, leg(p) + p.of[PART.thigh]);
      over(o, black, p.of[PART.neck] * step(0.05, 0.5, -p.ny));
      // White face, and a black stripe from the nose through each eye to the ear.
      const face = p.of[PART.head] + snout(p) + p.of[PART.neck] * step(0.24, 0.28, p.x);
      over(o, white, face);
      const middle = 0.027 + (0.4 - p.x) * 0.06;
      over(
        o,
        black,
        face *
          step(0.0145, 0.008, Math.abs(Math.abs(p.z) - middle)) *
          step(-0.35, 0.05, p.ny) *
          step(0.452, 0.43, p.x)
      );
      over(o, black, face * step(0.55, 0.9, -p.ny) * step(0.4, 0.33, p.x));
      over(o, black, p.of[PART.ear] * step(0.268, 0.255, p.y));
      over(o, white, p.of[PART.ear] * step(0.26, 0.268, p.y));
      over(o, pale, p.of[PART.tail] * 0.8);
    });
  })(),
};

const HARE: Frame = {
  wide: [0.032, 0.045],
  fore: [
    [0.135, 0.2],
    [0.095, 0.135],
    [0.125, 0.055],
    [0.132, 0.012],
  ],
  foreR: [0.034, 0.018, 0.0115, 0.0105],
  hind: [
    [-0.135, 0.215],
    [-0.045, 0.125],
    [-0.19, 0.055],
    [-0.13, 0.012],
  ],
  hindR: [0.072, 0.036, 0.015, 0.0125],
  toe: [0.045, 0.012],
  chest: [[0.105, 0.21], 0.062],
  loin: [[-0.06, 0.255], 0.07],
  rump: [[-0.15, 0.235], 0.07],
  slim: 0.86,
  neck: [[0.128, 0.232], 0.055, [0.166, 0.286], 0.045],
  skull: [[0.188, 0.316], 0.0375],
  muzzle: [[0.198, 0.31], 0.033, [0.243, 0.288], 0.0225],
  cheek: [[0.2, 0.294], 0.018, 0.024],
  ear: [[0.174, 0.344], 0.014, [0.122, 0.458], 0.036, 0.02, 0.0145],
  hark: [0.45, 0.9],
  eye: [[0.205, 0.328], 0.031, 0.0102],
  nose: 0.0075,
  noseColour: '#5b3a32',
  tail: [
    [-0.21, 0.215, 0.018],
    [-0.236, 0.218, 0.02],
    [-0.252, 0.226, 0.012],
  ],
  hair: { body: 0.02, leg: 0.007, head: 0.007, ear: 0.003, tail: 0.02 },
  cell: 0.0056,
  soft: 0.022,
  dense: 330,
  eyeColour: '#3a1d08',
  paint: (() => {
    const [white, black, grey, rust] = ['#efe8da', '#1c1613', '#8b7a62', '#a9713c'].map(ink);
    return base('#947350', (p, o) => {
      over(o, grey, 0.5 * step(0, 0.8, p.ny) * (p.of[PART.body] + p.of[PART.neck]));
      over(
        o,
        black,
        0.5 *
          step(0.2, 0.75, mottle(p.x * 120, p.y * 90, p.z * 120)) *
          step(-0.2, 0.5, p.ny) *
          (1 - leg(p))
      );
      over(o, rust, (p.of[PART.neck] + leg(p)) * 0.35);
      over(o, white, step(0.35, 0.8, -p.ny) * (p.of[PART.body] + p.of[PART.thigh] * 0.6));
      over(o, white, (snout(p) + p.of[PART.head]) * step(0.296, 0.286, p.y) * 0.7);
      over(o, black, p.of[PART.ear] * step(0.425, 0.442, p.y));
      over(o, grey, p.of[PART.ear] * 0.45);
      over(o, white, p.of[PART.tail] * step(0.3, -0.2, p.ny));
      over(o, black, p.of[PART.tail] * step(0.1, 0.5, p.ny) * 0.9);
    });
  })(),
};

const BOAR: Frame = {
  wide: [0.1, 0.095],
  fore: [
    [0.3, 0.5],
    [0.25, 0.31],
    [0.29, 0.14],
    [0.3, 0.04],
  ],
  foreR: [0.11, 0.058, 0.034, 0.03],
  hind: [
    [-0.36, 0.52],
    [-0.25, 0.34],
    [-0.43, 0.19],
    [-0.375, 0.045],
  ],
  hindR: [0.125, 0.07, 0.035, 0.03],
  toe: [0.035, 0.032],
  chest: [[0.23, 0.56], 0.235],
  loin: [[-0.15, 0.52], 0.19],
  rump: [[-0.35, 0.5], 0.155],
  belly: [[0.15, 0.47], [-0.2, 0.47], 0.16],
  slim: 0.74,
  neck: [[0.36, 0.58], 0.2, [0.56, 0.53], 0.15],
  skull: [[0.64, 0.52], 0.122],
  muzzle: [[0.68, 0.48], 0.095, [0.925, 0.375], 0.05],
  cheek: [[0.66, 0.44], 0.045, 0.075],
  ear: [[0.58, 0.63], 0.085, [0.575, 0.775], 0.13, 0.062, 0.018],
  hark: [0.55, 0.8],
  eye: [[0.735, 0.545], 0.066, 0.0115],
  nose: 0.03,
  disc: 0.062,
  noseColour: '#5a3d38',
  tail: [
    [-0.49, 0.56, 0.018],
    [-0.53, 0.44, 0.014],
    [-0.55, 0.32, 0.014],
    [-0.55, 0.26, 0.02],
  ],
  // The lower tusk comes out of the lip and turns up and back; the upper one rubs on it.
  horns: [1, -1].flatMap((s): Horn[] => [
    {
      bone: 3,
      along: [
        [0.85, 0.366, 0.044 * s, 0.0095],
        [0.862, 0.384, 0.066 * s, 0.0092],
        [0.866, 0.41, 0.079 * s, 0.0078],
        [0.859, 0.437, 0.085 * s, 0.0052],
        [0.846, 0.458, 0.085 * s, 0.0014],
      ],
      colour: '#a8946c',
      end: '#efe6cf',
      rough: 0.32,
    },
    {
      bone: 3,
      along: [
        [0.822, 0.372, 0.05 * s, 0.0085],
        [0.827, 0.386, 0.07 * s, 0.0078],
        [0.826, 0.406, 0.078 * s, 0.0034],
      ],
      colour: '#a8946c',
      end: '#e2d6b8',
      rough: 0.32,
    },
  ]),
  hair: { body: 0.05, leg: 0.012, head: 0.02, ear: 0.014, tail: 0.02 },
  cell: 0.0155,
  soft: 0.06,
  dense: 150,
  paint: (() => {
    const [pale, black, brown] = ['#a8937a', '#1c1613', '#6a5340'].map(ink);
    return base('#4c3d31', (p, o) => {
      over(o, brown, 0.6 + 0.4 * mottle(p.x * 22, p.y * 18, p.z * 22));
      over(o, pale, 0.16 * mottle(p.x * 90, p.y * 24, p.z * 90) + 0.12 * step(0.1, 0.9, p.ny));
      over(o, black, leg(p) * 0.75);
      over(o, black, step(0.2, 0.8, -p.ny) * 0.4);
      over(o, pale, (snout(p) + p.of[PART.head]) * 0.3 * step(0.52, 0.42, p.y));
      over(o, black, p.of[PART.ear] * 0.6);
      // The crest along the back stands up when it is uneasy.
      const crest =
        step(0.8, 0.98, p.ny) * (p.of[PART.body] + p.of[PART.neck]) * step(-0.35, 0.1, p.x);
      o.hair *= 1 + 0.9 * crest;
      over(o, black, crest * 0.8);
    });
  })(),
};

const ROE: Frame = {
  wide: [0.062, 0.062],
  fore: [
    [0.24, 0.6],
    [0.19, 0.43],
    [0.22, 0.235],
    [0.225, 0.035],
  ],
  foreR: [0.062, 0.031, 0.0165, 0.013],
  hind: [
    [-0.27, 0.62],
    [-0.17, 0.44],
    [-0.335, 0.285],
    [-0.285, 0.035],
  ],
  hindR: [0.09, 0.045, 0.0175, 0.013],
  toe: [0.022, 0.015],
  chest: [[0.19, 0.6], 0.125],
  loin: [[-0.1, 0.625], 0.112],
  rump: [[-0.27, 0.64], 0.1],
  slim: 0.74,
  neck: [[0.27, 0.66], 0.078, [0.405, 0.9], 0.046],
  skull: [[0.44, 0.93], 0.048],
  muzzle: [[0.46, 0.918], 0.038, [0.57, 0.868], 0.0195],
  ear: [[0.412, 0.965], 0.038, [0.37, 1.07], 0.105, 0.031, 0.009],
  eye: [[0.476, 0.944], 0.034, 0.0105],
  nose: 0.0145,
  tail: [
    [-0.355, 0.66, 0.02],
    [-0.372, 0.64, 0.016],
    [-0.38, 0.62, 0.01],
  ],
  // A buck's antlers in summer: rough and dark below, a point forward, a point back, pale ends.
  horns: [1, -1].flatMap((s): Horn[] => {
    const [low, high] = ['#4a3626', '#cdb894'];
    const beam: Array<[number, number, number, number]> = [
      [0.43, 0.966, 0.018, 0.0125],
      [0.426, 0.984, 0.022, 0.0135],
      [0.423, 1.0, 0.026, 0.0092],
      [0.415, 1.05, 0.036, 0.0082],
      [0.41, 1.1, 0.044, 0.0074],
      [0.403, 1.15, 0.049, 0.0058],
      [0.398, 1.205, 0.05, 0.0012],
    ];
    const point = (k: number, x: number, y: number): Horn => ({
      bone: 3,
      along: [
        [beam[k][0], beam[k][1], beam[k][2] * s, 0.0062],
        [beam[k][0] + x * 0.55, beam[k][1] + y * 0.3, beam[k][2] * s * 1.04, 0.0052],
        [beam[k][0] + x, beam[k][1] + y, beam[k][2] * s * 1.08, 0.001],
      ],
      colour: low,
      end: high,
      rough: 0.6,
    });
    return [
      {
        bone: 3,
        along: beam.map(([x, y, z, r]) => [x, y, z * s, r] as [...P3, number]),
        colour: low,
        end: high,
        rough: 0.62,
      },
      point(3, 0.048, 0.056),
      point(5, -0.036, 0.034),
    ];
  }),
  hair: { body: 0.014, leg: 0.004, head: 0.006, ear: 0.006, tail: 0.012 },
  cell: 0.0098,
  soft: 0.04,
  dense: 280,
  paint: (() => {
    const [white, black, deep] = ['#f0e8da', '#191311', '#7c4a26'].map(ink);
    return base('#9a6440', (p, o) => {
      over(o, deep, 0.45 * step(0.3, 1, p.ny) * (p.of[PART.body] + p.of[PART.neck]));
      over(o, deep, 0.2 * mottle(p.x * 30, p.y * 25, p.z * 30));
      over(o, white, step(0.45, 0.9, -p.ny) * p.of[PART.body] * 0.6);
      over(o, white, step(-0.325, -0.35, p.x) * step(0.52, 0.56, p.y) * 0.95);
      over(o, white, snout(p) * step(0.885, 0.872, p.y) * 0.9);
      over(o, black, snout(p) * step(0.545, 0.556, p.x) * 0.9);
      over(o, white, p.of[PART.ear] * step(0, 0.5, p.nx) * 0.75);
      over(o, black, p.of[PART.paw] * step(0.03, 0.02, p.y) * 0.9);
    });
  })(),
};

const feline = (own: Partial<Frame> & Pick<Frame, 'paint'>): Frame => ({
  wide: [0.045, 0.048],
  fore: [
    [0.155, 0.255],
    [0.11, 0.165],
    [0.14, 0.065],
    [0.148, 0.018],
  ],
  foreR: [0.044, 0.027, 0.019, 0.017],
  hind: [
    [-0.18, 0.265],
    [-0.105, 0.17],
    [-0.225, 0.095],
    [-0.19, 0.018],
  ],
  hindR: [0.062, 0.034, 0.0185, 0.0165],
  toe: [0.03, 0.018],
  chest: [[0.125, 0.262], 0.076],
  loin: [[-0.07, 0.275], 0.07],
  rump: [[-0.185, 0.272], 0.065],
  slim: 0.84,
  neck: [[0.175, 0.3], 0.058, [0.25, 0.355], 0.048],
  skull: [[0.292, 0.375], 0.05],
  muzzle: [[0.312, 0.362], 0.034, [0.342, 0.352], 0.0225],
  cheek: [[0.292, 0.352], 0.026, 0.029],
  ear: [[0.274, 0.41], 0.03, [0.268, 0.462], 0.041, 0.024, 0.004],
  eye: [[0.328, 0.381], 0.0225, 0.0088],
  nose: 0.0075,
  noseColour: '#8a4f48',
  eyeColour: '#a8b04a',
  slit: true,
  tail: [
    [-0.24, 0.285, 0.024],
    [-0.36, 0.22, 0.03],
    [-0.48, 0.17, 0.031],
    [-0.55, 0.165, 0.024],
  ],
  hair: { body: 0.022, leg: 0.006, head: 0.011, ear: 0.005, tail: 0.024 },
  cell: 0.0072,
  soft: 0.027,
  dense: 290,
  ...own,
});
const tabby = (ground: string, ringed: boolean): Paint => {
  const [white, black, warm] = ['#e9dfcb', '#1b1512', '#9b7b52'].map(ink);
  return base(ground, (p, o) => {
    over(o, warm, 0.4 * step(0.3, -0.5, p.ny));
    over(o, black, 0.18 * mottle(p.x * 70, p.y * 60, p.z * 70));
    // Stripes down the sides from the dark line on the back.
    const bend = p.x * 78 + Math.sin(p.y * 40) * 0.8;
    over(
      o,
      black,
      0.62 *
        step(0.35, 0.95, Math.sin(bend)) *
        step(-0.5, 0.3, p.ny + 0.3) *
        (p.of[PART.body] + p.of[PART.thigh] * 0.8)
    );
    over(
      o,
      black,
      0.8 * step(0.012, 0.004, Math.abs(p.z)) * step(0.5, 0.9, p.ny) * p.of[PART.body]
    );
    over(o, black, 0.55 * step(0.5, 0.95, Math.sin(p.y * 170)) * p.of[PART.shin]);
    over(
      o,
      black,
      0.6 * step(0.4, 0.9, Math.cos(p.z * 330)) * p.of[PART.head] * step(0.385, 0.4, p.y)
    );
    over(o, white, (snout(p) + p.of[PART.head]) * step(0.358, 0.345, p.y) * 0.85);
    over(o, white, step(0.4, 0.9, -p.ny) * p.of[PART.body] * 0.6);
    const ring = ringed
      ? step(0.2, 0.5, Math.sin(p.x * 92 + 0.6))
      : 0.4 * step(0.2, 0.7, Math.sin(p.x * 80));
    over(
      o,
      black,
      p.of[PART.tail] * Math.max(ring * step(-0.3, -0.34, p.x), step(-0.5, -0.515, p.x))
    );
  });
};
const WILDCAT = feline({ paint: tabby('#8c7a60', true) });
const HOUSECAT = feline({
  hair: { body: 0.012, leg: 0.004, head: 0.006, ear: 0.004, tail: 0.012 },
  tail: [
    [-0.24, 0.285, 0.017],
    [-0.36, 0.25, 0.016],
    [-0.48, 0.25, 0.015],
    [-0.56, 0.3, 0.008],
  ],
  paint: tabby('#a08a6c', false),
});

const MARTEN: Frame = {
  wide: [0.036, 0.038],
  fore: [
    [0.155, 0.135],
    [0.12, 0.09],
    [0.14, 0.038],
    [0.148, 0.014],
  ],
  foreR: [0.034, 0.023, 0.0165, 0.0145],
  hind: [
    [-0.16, 0.14],
    [-0.105, 0.09],
    [-0.18, 0.05],
    [-0.15, 0.014],
  ],
  hindR: [0.043, 0.027, 0.0165, 0.0145],
  toe: [0.03, 0.0145],
  chest: [[0.13, 0.145], 0.047],
  loin: [[-0.04, 0.165], 0.046],
  rump: [[-0.16, 0.15], 0.047],
  slim: 0.92,
  neck: [[0.165, 0.165], 0.041, [0.24, 0.215], 0.034],
  skull: [[0.27, 0.23], 0.034],
  muzzle: [[0.285, 0.224], 0.023, [0.323, 0.212], 0.0125],
  cheek: [[0.264, 0.216], 0.018, 0.019],
  ear: [[0.256, 0.252], 0.024, [0.252, 0.28], 0.033, 0.0165, 0.011],
  eye: [[0.297, 0.235], 0.0165, 0.0055],
  nose: 0.0075,
  tail: [
    [-0.2, 0.155, 0.018],
    [-0.3, 0.13, 0.026],
    [-0.4, 0.105, 0.027],
    [-0.46, 0.1, 0.014],
  ],
  hair: { body: 0.016, leg: 0.006, head: 0.007, ear: 0.004, tail: 0.03 },
  cell: 0.0055,
  soft: 0.02,
  dense: 340,
  paint: (() => {
    const [bib, black, pale, deep] = ['#f4eee2', '#1f1613', '#d8cdbb', '#463428'].map(ink);
    return base('#6f5844', (p, o) => {
      over(o, deep, 0.5 * step(0.2, 0.9, p.ny));
      over(o, deep, 0.25 * mottle(p.x * 60, p.y * 50, p.z * 60));
      over(o, black, leg(p) * 0.75);
      over(o, black, p.of[PART.tail] * 0.45);
      // The white bib of a stone marten, that parts and runs down on to its forelegs.
      over(
        o,
        bib,
        step(0, 0.5, -p.ny * 0.7 + p.nx * 0.6) *
          (p.of[PART.neck] + p.of[PART.body] * step(0.1, 0.15, p.x))
      );
      over(o, pale, p.of[PART.ear] * step(0.268, 0.276, p.y));
    });
  })(),
};

const DOG: Frame = scaled(
  canine({
    muzzle: [[0.362, 0.465], 0.038, [0.468, 0.438], 0.02],
    ear: [[0.325, 0.5], 0.036, [0.3, 0.565], 0.056, 0.03, 0.008],
    tail: [
      [-0.265, 0.35, 0.022],
      [-0.36, 0.42, 0.026],
      [-0.4, 0.51, 0.026],
      [-0.36, 0.58, 0.012],
    ],
    hair: { body: 0.016, leg: 0.005, head: 0.007, ear: 0.005, tail: 0.026 },
    paint: (() => {
      const [white, black] = ['#ece2d2', '#221a16'].map(ink);
      return base('#a5784a', (p, o) => {
        over(o, black, 0.75 * step(0.1, 0.6, p.ny) * p.of[PART.body]);
        over(
          o,
          white,
          step(0.1, 0.6, -p.ny * 0.6 + p.nx * 0.7) * (p.of[PART.neck] + p.of[PART.body] * 0.5)
        );
        over(o, black, snout(p) * 0.55);
        over(o, white, p.of[PART.paw] * 0.8);
      });
    })(),
  }),
  1.45
);

const HORSE: Frame = {
  wide: [0.15, 0.16],
  fore: [
    [0.55, 1.05],
    [0.47, 0.8],
    [0.52, 0.42],
    [0.53, 0.07],
  ],
  foreR: [0.16, 0.085, 0.048, 0.045],
  hind: [
    [-0.6, 1.1],
    [-0.45, 0.78],
    [-0.72, 0.5],
    [-0.65, 0.07],
  ],
  hindR: [0.22, 0.12, 0.052, 0.046],
  toe: [0.05, 0.055],
  chest: [[0.42, 1.12], 0.29],
  loin: [[-0.2, 1.15], 0.27],
  rump: [[-0.55, 1.16], 0.24],
  slim: 0.8,
  neck: [[0.62, 1.25], 0.19, [0.98, 1.62], 0.1],
  skull: [[1.05, 1.62], 0.1],
  muzzle: [[1.09, 1.58], 0.09, [1.32, 1.3], 0.058],
  ear: [[0.99, 1.7], 0.05, [0.985, 1.84], 0.065, 0.028, 0.006],
  eye: [[1.13, 1.61], 0.078, 0.02],
  nose: 0.012,
  tail: [
    [-0.78, 1.24, 0.05],
    [-0.86, 1.02, 0.06],
    [-0.87, 0.75, 0.065],
    [-0.86, 0.5, 0.03],
  ],
  extra: [0, 1, 2, 3].map(i => ({
    bone: i < 3 ? 2 : 3,
    a: [0.62 + i * 0.105, 1.42 + i * 0.1, 0] as P3,
    b: [0.72 + i * 0.105, 1.52 + i * 0.1, 0] as P3,
    ra: 0.045,
    rb: 0.045,
    thin: { along: [0, 0, 1] as P3, to: 0.6 },
    part: PART.tail,
    hair: 0.09,
    lie: [-0.4, -1, 0.5] as P3,
  })),
  hair: { body: 0.01, leg: 0.006, head: 0.006, ear: 0.006, tail: 0.09 },
  cell: 0.026,
  soft: 0.1,
  dense: 170,
  paint: (() => {
    const [black, dark] = ['#191210', '#4c2a18'].map(ink);
    return base('#7a4526', (p, o) => {
      over(o, dark, 0.4 * step(-0.2, 0.8, p.ny));
      over(o, black, leg(p) * step(0.6, 0.35, p.y));
      over(o, black, p.of[PART.tail] * 1.2);
      over(o, black, snout(p) * step(1.42, 1.34, p.y) * 0.7);
    });
  })(),
};

/** A vole: what half of the others are here for. */
const VOLE: Frame = scaled(
  {
    wide: [0.18, 0.2],
    fore: [
      [0.4, 0.25],
      [0.34, 0.17],
      [0.4, 0.08],
      [0.42, 0.03],
    ],
    foreR: [0.13, 0.07, 0.045, 0.036],
    hind: [
      [-0.32, 0.27],
      [-0.2, 0.18],
      [-0.38, 0.09],
      [-0.3, 0.03],
    ],
    hindR: [0.2, 0.1, 0.05, 0.036],
    toe: [0.1, 0.034],
    chest: [[0.28, 0.32], 0.25],
    loin: [[-0.1, 0.37], 0.31],
    rump: [[-0.3, 0.33], 0.27],
    slim: 0.95,
    neck: [[0.42, 0.36], 0.23, [0.58, 0.38], 0.2],
    skull: [[0.68, 0.38], 0.185],
    muzzle: [[0.76, 0.36], 0.14, [0.93, 0.32], 0.07],
    ear: [[0.56, 0.53], 0.13, [0.54, 0.62], 0.17, 0.085, 0.07],
    eye: [[0.81, 0.44], 0.115, 0.034],
    nose: 0.04,
    noseColour: '#6e4440',
    tail: [
      [-0.55, 0.28, 0.04],
      [-0.75, 0.2, 0.032],
      [-0.95, 0.12, 0.02],
    ],
    hair: { body: 0.09, leg: 0.02, head: 0.05, ear: 0.03, tail: 0.012 },
    cell: 0.045,
    soft: 0.11,
    dense: 60,
    paint: (() => {
      const [grey, pale] = ['#6b5a4a', '#c9bba4'].map(ink);
      return base('#7f5f42', (p, o) => {
        over(o, grey, 0.5 + 0.5 * mottle(p.x * 14, p.y * 14, p.z * 14));
        over(o, pale, step(0.2, 0.7, -p.ny) * 0.9);
      });
    })(),
  },
  0.075
);

const FRAMES = {
  FOX,
  JACKAL,
  BADGER,
  HARE,
  BOAR,
  ROE,
  WILDCAT,
  HOUSECAT,
  MARTEN,
  DOG,
  HORSE,
  VOLE,
};
export type BeastName = keyof typeof FRAMES;
export const beast = (name: BeastName): Plan => frame(FRAMES[name]);

export const BEAST_OF: Record<string, BeastName> = {
  'Vulpes vulpes': 'FOX',
  'Lepus europaeus': 'HARE',
  'Canis aureus': 'JACKAL',
  'Meles meles': 'BADGER',
  'Sus scrofa': 'BOAR',
  'Capreolus capreolus': 'ROE',
  'Martes foina': 'MARTEN',
  'Felis silvestris': 'WILDCAT',
  'Felis catus': 'HOUSECAT',
  'Canis familiaris': 'DOG',
  'Equus caballus': 'HORSE',
};
