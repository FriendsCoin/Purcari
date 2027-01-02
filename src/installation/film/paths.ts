/**
 * The way the film takes through every scene. It is laid in the picture the camera sees at
 * rest, so that the frame in the gate stands where there is room for it in a window of any
 * shape; from there on it is a real thing in the scene, and goes behind what is nearer.
 */

import { upright, type ActKey, type Framing } from '../acts';

/** Across and up the window, −1…1; how far from the eye, in distances of the gate; its twist. */
export type Knot = [x: number, y: number, far: number, turn?: number];

export interface Way {
  /** From the eye to the gate, scene units. */
  gate: number;
  /** How high the film is there, a share of the window's height. */
  size: number;
  knots: Knot[];
  /** Which of them is the gate. */
  at: number;
}

interface Ways {
  wide: Way;
  tall: Way;
}

/** Length of a frame on the film, and of the picture in it, in widths of the film. */
export const PICTURE = 0.66;
export const RATIO = 1280 / 690;
export const PITCH = PICTURE * RATIO + 0.055;

/** Samples along it, and how many of them are before the gate. */
export const MANY = 190;
export const BEFORE = 126;
/** Frames from one sample to the next. */
export const STEP = 0.14;

/** On a phone the picture is a narrow one: the gate in the middle, above the words. */
const phone = (gate: number, y: number, far: Knot[], near: Knot[], size = 0.22): Way => ({
  gate,
  size,
  at: far.length,
  knots: [...far, [0.02, y, 1, 0], ...near],
});

export const WAYS: Record<ActKey, Ways> = {
  // Out of the dark behind the roof, over the pond, and close by the visitor's shoulder.
  estate: {
    wide: {
      gate: 24,
      size: 0.33,
      at: 3,
      knots: [
        [-1.5, 0.95, 3.9, 0.7],
        [-0.62, 0.86, 3.3, 0.45],
        [-0.28, 0.36, 1.9, 0.2],
        [0.34, -0.2, 1, 0],
        [1.05, -0.42, 0.8, -0.12],
        [2.1, -0.1, 0.9, -0.4],
      ],
    },
    tall: phone(
      20,
      0.24,
      [
        [-1.9, 0.9, 3.6, 0.6],
        [-0.75, 0.72, 2.3, 0.3],
      ],
      [
        [1.5, 0.14, 0.9, -0.12],
        [3, 0.5, 1.5, -0.5],
      ]
    ),
  },
  // Over the valley, and the land under it is left open: there the animals are thrown.
  land: {
    wide: {
      gate: 13,
      size: 0.36,
      at: 4,
      knots: [
        [-1.4, 0.2, 6.4, 0.5],
        [-0.85, 0.5, 4.6, 0.4],
        [-0.42, 0.66, 2.8, 0.3],
        [-0.06, 0.6, 1.6, 0.16],
        [0.44, 0.42, 1, 0],
        [1.2, 0.12, 0.8, -0.15],
        [2.2, 0, 0.8, -0.35],
      ],
    },
    tall: phone(
      11,
      0.56,
      [
        [1.3, 0.82, 5.6, 0.5],
        [-0.1, 0.84, 3.6, 0.35],
        [-0.84, 0.76, 1.9, 0.2],
      ],
      [
        [1.5, 0.5, 0.98, -0.12],
        [3, 0.66, 1.3, -0.45],
      ],
      0.2
    ),
  },
  map: {
    wide: {
      gate: 60,
      size: 0.31,
      at: 3,
      knots: [
        [-1.7, 0.95, 2.2, 0.4],
        [-0.8, 0.84, 2, 0.32],
        [-0.22, 0.2, 1.45, 0.16],
        [0.54, -0.34, 1, 0],
        [1.25, -0.5, 0.86, -0.12],
        [2.2, -0.3, 0.9, -0.3],
      ],
    },
    // Under the map, between it and the words.
    tall: phone(
      60,
      0.08,
      [
        [-3.2, 0.5, 2.6, 0.5],
        [-1.15, 0.2, 1.6, 0.2],
      ],
      [
        [1.5, 0.02, 0.9, -0.1],
        [3, 0.2, 1.3, -0.4],
      ],
      0.21
    ),
  },
  stations: {
    wide: {
      gate: 15,
      size: 0.33,
      at: 3,
      knots: [
        [-1.5, 0.35, 4.4, 0.6],
        [-0.7, 0.66, 3.4, 0.42],
        [-0.12, 0.76, 1.9, 0.2],
        [0.4, 0.5, 1, 0],
        [1.15, 0.16, 0.82, -0.12],
        [2.2, 0.1, 0.85, -0.35],
      ],
    },
    tall: phone(
      13,
      0.64,
      [
        [-3, 0.5, 3.4, 0.6],
        [-1.1, 0.78, 1.8, 0.25],
      ],
      [
        [1.5, 0.5, 0.9, -0.12],
        [3, 0.6, 1.4, -0.45],
      ],
      0.21
    ),
  },
  // Once round the model, as the day goes.
  dial: {
    wide: {
      gate: 38,
      size: 0.3,
      at: 4,
      knots: [
        [0.75, 0.62, 2.1, 0.5],
        [0.05, 0.82, 2.25, 0.55],
        [-0.55, 0.6, 2, 0.5],
        [-0.42, 0.02, 1.35, 0.25],
        [0.3, -0.34, 1, 0],
        [1, -0.12, 1.25, -0.25],
        [1.15, 0.45, 1.8, -0.5],
      ],
    },
    tall: phone(
      44,
      0.06,
      [
        [1.2, 0.72, 1.9, 0.6],
        [-0.3, 0.86, 1.95, 0.5],
        [-1.1, 0.5, 1.5, 0.3],
      ],
      [
        [1.35, 0.2, 1.15, -0.25],
        [2.2, 0.5, 1.6, -0.5],
      ]
    ),
  },
  // Round the record, behind it and in front.
  season: {
    wide: {
      gate: 46,
      size: 0.31,
      at: 4,
      knots: [
        [1.6, 0.8, 4, 0.6],
        [0.55, 0.97, 3.5, 0.5],
        [-0.3, 0.66, 2.4, 0.32],
        [-0.22, -0.02, 1.5, 0.16],
        [0.36, -0.42, 1, 0],
        [1.15, -0.4, 0.84, -0.12],
        [2.2, -0.1, 0.9, -0.35],
      ],
    },
    tall: phone(
      42,
      0.08,
      [
        [1.6, 0.9, 3.6, 0.6],
        [0.1, 0.97, 3, 0.5],
        [-1.15, 0.52, 1.9, 0.25],
      ],
      [
        [1.5, 0, 0.9, -0.12],
        [3, 0.25, 1.3, -0.4],
      ]
    ),
  },
  tail: {
    wide: {
      gate: 17,
      size: 0.31,
      at: 3,
      knots: [
        [-1.4, 0.62, 3.4, 0.5],
        [-0.5, 0.94, 2.9, 0.4],
        [0.06, 0.78, 1.9, 0.2],
        [0.52, 0.28, 1, 0],
        [1.2, 0.06, 0.84, -0.12],
        [2.2, 0.3, 0.95, -0.35],
      ],
    },
    tall: phone(
      15,
      0.26,
      [
        [-1.9, 0.72, 2.8, 0.5],
        [-0.72, 0.8, 1.9, 0.28],
      ],
      [
        [1.5, 0.14, 0.9, -0.12],
        [3, 0.45, 1.4, -0.45],
      ]
    ),
  },
  // A bow round the glade, over the animal.
  red: {
    wide: {
      gate: 19,
      size: 0.31,
      at: 3,
      knots: [
        [-1.5, 0.2, 2.6, 0.5],
        [-0.5, 0.78, 2.7, 0.45],
        [0.3, 0.72, 1.8, 0.25],
        [0.52, 0.08, 1, 0],
        [1.3, -0.3, 0.84, -0.12],
        [2.3, -0.2, 0.9, -0.3],
      ],
    },
    // Behind the animal's back, and in front of its feet.
    tall: phone(
      21,
      0.1,
      [
        [1.7, 0.72, 4.2, 0.5],
        [0.3, 0.92, 3.3, 0.45],
        [-1.2, 0.66, 2, 0.25],
      ],
      [
        [1.5, 0.02, 0.9, -0.12],
        [3, 0.3, 1.4, -0.45],
      ]
    ),
  },
  // From the crowns down to the grass.
  choir: {
    wide: {
      gate: 14,
      size: 0.33,
      at: 3,
      knots: [
        [-1.3, 1.25, 4.4, 0.7],
        [-0.5, 0.8, 3.3, 0.45],
        [-0.16, 0.36, 1.8, 0.2],
        [0.4, -0.1, 1, 0],
        [1.15, -0.36, 0.82, -0.12],
        [2.2, -0.3, 0.85, -0.3],
      ],
    },
    tall: phone(
      13,
      0.26,
      [
        [-1.4, 1.4, 3.4, 0.6],
        [-0.68, 0.8, 2, 0.3],
      ],
      [
        [1.5, 0.14, 0.9, -0.12],
        [3, 0.35, 1.3, -0.4],
      ]
    ),
  },
  // Low over the water, and the bunches hang above it.
  index: {
    wide: {
      gate: 30,
      size: 0.3,
      at: 3,
      knots: [
        [1.5, 0.14, 4.2, 0.5],
        [0.5, 0.13, 3.4, 0.42],
        [-0.24, -0.02, 2.2, 0.25],
        [0.36, -0.46, 1, 0],
        [1.15, -0.5, 0.86, -0.12],
        [2.2, -0.2, 0.95, -0.35],
      ],
    },
    tall: phone(
      30,
      0.08,
      [
        [1.7, 0.36, 3.4, 0.5],
        [0.2, 0.35, 2.8, 0.4],
        [-1.15, 0.3, 1.8, 0.25],
      ],
      [
        [1.5, 0, 0.9, -0.12],
        [3, 0.25, 1.4, -0.45],
      ]
    ),
  },
};

/** The film as it lies, seen from an eye at the origin that looks down −z. */
export interface Laid {
  /** Width of the film, scene units. */
  width: number;
  /** Its middle, MANY × 3. */
  spine: Float32Array;
  /** Unit vector from its lower edge to the upper, MANY × 3. */
  across: Float32Array;
  /** Frames there are of it before the gate and after it. */
  before: number;
  after: number;
}

export const lay = (): Laid => ({
  width: 1,
  spine: new Float32Array(MANY * 3),
  across: new Float32Array(MANY * 3),
  before: 0,
  after: 0,
});

type Vec = [number, number, number];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const long = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => {
  const l = long(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A smooth line through four points, from the second to the third. */
function through(a: number, b: number, c: number, d: number, t: number): number {
  const m = (c - a) / 2;
  const n = (d - b) / 2;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * c + (t3 - t2) * n;
}

/** Points taken between two knots before the line is measured. */
const FINE = 48;

/** Lays the film for a window of this shape: the same length between any two samples. */
export function layFilm(way: Way, framing: Framing, aspect: number, out: Laid): Laid {
  const half = Math.tan((framing.fov * Math.PI) / 360);
  const [ox, oy] = [framing.shift[0] * 2, framing.shift[1] * 2];
  const points = way.knots.map(([x, y, far]): Vec => {
    const d = far * way.gate;
    return [(x - ox) * half * aspect * d, (y - oy) * half * d, -d];
  });
  const turns = way.knots.map(k => k[3] ?? 0);
  // It goes on past the last knots the way it came to them.
  const before = (a: Vec, b: Vec): Vec => [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]];
  const last = points.length - 1;
  const all = [before(points[0], points[1]), ...points, before(points[last], points[last - 1])];
  const bends = [turns[0], ...turns, turns[last]];

  const line: Vec[] = [];
  const twist: number[] = [];
  for (let k = 0; k < last; k += 1)
    for (let i = 0; i < FINE + (k === last - 1 ? 1 : 0); i += 1) {
      const t = i / FINE;
      const [a, b, c, d] = [all[k], all[k + 1], all[k + 2], all[k + 3]];
      line.push([0, 1, 2].map(n => through(a[n], b[n], c[n], d[n], t)) as Vec);
      twist.push(through(bends[k], bends[k + 1], bends[k + 2], bends[k + 3], t));
    }
  const run = [0];
  for (let i = 1; i < line.length; i += 1) run.push(run[i - 1] + long(minus(line[i], line[i - 1])));

  out.width = way.size * 2 * half * way.gate;
  const frame = out.width * PITCH;
  const zero = run[way.at * FINE];
  out.before = zero / frame;
  out.after = (run[run.length - 1] - zero) / frame;

  /** The line `s` units from the gate; past its ends it goes straight on. */
  const at = (s: number): { p: Vec; turn: number } => {
    const want = zero + s;
    let hi = 1;
    while (hi < run.length - 1 && run[hi] < want) hi += 1;
    const t = (want - run[hi - 1]) / (run[hi] - run[hi - 1] || 1);
    const [a, b] = [line[hi - 1], line[hi]];
    const k = Math.min(1, Math.max(0, t));
    return {
      p: [0, 1, 2].map(n => a[n] + (b[n] - a[n]) * t) as Vec,
      turn: twist[hi - 1] + (twist[hi] - twist[hi - 1]) * k,
    };
  };
  const step = STEP * frame;
  const laid = Array.from({ length: MANY + 2 }, (_, i) => at((i - 1 - BEFORE) * step));
  let up: Vec = [0, 1, 0];
  for (let i = 0; i < MANY; i += 1) {
    const along = unit(minus(laid[i + 2].p, laid[i].p));
    // Upright as far as the way it runs allows.
    const lean = dot([0, 1, 0], along);
    const free: Vec = [-lean * along[0], 1 - lean * along[1], -lean * along[2]];
    if (long(free) > 0.05) up = unit(free);
    const side = cross(along, up);
    const { p, turn } = laid[i + 1];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (let n = 0; n < 3; n += 1) {
      out.spine[i * 3 + n] = p[n];
      out.across[i * 3 + n] = up[n] * c + side[n] * s;
    }
  }
  return out;
}

/** How much of a low page, a phone on its side, is taken by the menu at the top, pixels. */
const MENU = 68;
const lowered = new Map<string, Way>();

/** On a low page the film keeps under the menu, where its light would drown the words. */
function under(way: Way, key: ActKey, height: number): Way {
  const name = `${key} ${height}`;
  const had = lowered.get(name);
  if (had) return had;
  const top = 1 - (2 * MENU) / height;
  const made = {
    ...way,
    knots: way.knots.map(([x, y, far, turn]): Knot => {
      const free = x > -0.2 && x < 1.3 ? top - way.size / far : Infinity;
      return [x, Math.min(y, free), far, turn];
    }),
  };
  lowered.set(name, made);
  return made;
}

export const wayOf = (key: ActKey, width: number, height: number): Way => {
  if (upright(width, height)) return WAYS[key].tall;
  return height < 480 ? under(WAYS[key].wide, key, height) : WAYS[key].wide;
};
