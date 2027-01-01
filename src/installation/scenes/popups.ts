import type { BufferGeometry } from 'three';
import { hash } from './callSky';
import {
  blades,
  box,
  crag,
  crests,
  Cutter,
  disc,
  fir,
  leaf,
  moon,
  Paint,
  type Point,
  ridge,
  ROOT,
  scallop,
  star,
  stroke,
} from './paper';

/**
 * The paper places of the Red Book: twelve spreads, one for each animal, each cut
 * out of a dozen or so boards that stand one behind another across the page.
 *
 * They are drawn for whoever lives there. What is in them besides is either its
 * food, its house or its neighbour, and the black woodpecker, the stock dove and
 * the marten share a tree because in life they share its holes.
 */

/** Where the animal is: across the page, up from it, and toward the reader. */
export interface Place {
  x: number;
  y: number;
  z: number;
  size: number;
  /** Which way a cut-out of it is turned: in profile unless it says so. */
  turn?: number;
}

export interface Popup {
  place: Place;
  /** What the page under it is washed with. */
  ground: string;
  /** The hour of the land outside, one at which this animal was recorded. */
  hour: number;
  build: (c: Cutter) => void;
}

// ------------------------------------------------------------- shared pieces --

const BARK: [string, string] = ['#3a2418', '#7a5236'];
const GREENS: [string, string][] = [
  ['#16301f', '#2c5a33'],
  ['#2b5a2e', '#5b8a3c'],
  ['#5c8c34', '#a3b64a'],
];
const AUTUMN: [string, string][] = [
  ['#3d1f12', '#8a3f1c'],
  ['#8a431a', '#c9762a'],
  ['#c47a26', '#eab04a'],
];
const NIGHTS: [string, string][] = [
  ['#0d1f2b', '#1d4450'],
  ['#1b4149', '#37706a'],
  ['#3c7a6c', '#7fae86'],
];

function tree(
  c: Cutter,
  x: number,
  tall: number,
  wide: number,
  tones: [string, string][] = GREENS,
  bark: [string, string] = BARK,
  seed = x * 3.1
): void {
  const s = hash(seed + 4);
  c.cut(
    stroke(
      [
        [x, ROOT],
        [x + 0.05 * (s - 0.5), tall * 0.34],
        [x + 0.16 * (s - 0.5), tall * 0.8],
      ],
      [wide * 0.17, wide * 0.05]
    ),
    bark,
    Paint.Wood
  );
  for (const side of [-1, 1])
    c.cut(
      stroke(
        [
          [x, tall * (0.34 + 0.06 * side)],
          [x + side * wide * 0.16, tall * 0.5],
          [x + side * wide * 0.3, tall * 0.62],
        ],
        [wide * 0.07, wide * 0.025]
      ),
      bark,
      Paint.Wood,
      true
    );
  c.cut(scallop(x, tall * 0.72, wide * 0.5, tall * 0.28, 12, 0.2, seed), tones[0], Paint.Leaf);
  c.cut(
    scallop(x - wide * 0.1, tall * 0.76, wide * 0.36, tall * 0.2, 9, 0.22, seed + 2),
    tones[1],
    Paint.Leaf
  );
  c.cut(
    scallop(x - wide * 0.17, tall * 0.82, wide * 0.19, tall * 0.1, 7, 0.24, seed + 5),
    tones[2],
    Paint.Leaf
  );
}

/** Something in the sky has to be held up by something. */
function wire(c: Cutter, x: number, tall: number): void {
  c.cut(box(x - 0.008, ROOT, x + 0.008, tall), '#b9a98c');
}

function cloud(c: Cutter, x: number, y: number, size: number, tones: [string, string]): void {
  wire(c, x, y);
  const puff = (dx: number, dy: number, r: number, seed: number): Point[] =>
    scallop(x + dx * size, y + dy * size, r * size, r * size * 0.56, 7, 0.2, seed);
  c.cut(puff(0.18, 0.02, 0.5, x + 1), tones);
  c.cut(puff(-0.2, -0.03, 0.42, x + 3), [tones[0], '#e3d9c4']);
}

function sun(c: Cutter, x: number, y: number, r: number): void {
  wire(c, x, y);
  c.cut(star(x, y, r * 1.62, 16, 0.66), ['#c9741f', '#e8a63a']);
  c.cut(disc(x, y, r), ['#e89a2e', '#ffd978']);
  c.cut(disc(x - r * 0.1, y + r * 0.1, r * 0.66), ['#f2b347', '#ffe9a8']);
}

function luna(c: Cutter, x: number, y: number, r: number, full: number): void {
  wire(c, x, y - r * 0.9);
  c.cut(moon(x, y, r, full), ['#b8b199', '#f7efd6'], Paint.Window);
  if (full < 0.97) return;
  c.cut(disc(x - r * 0.3, y + r * 0.2, r * 0.2, 14), '#c4bda4');
  c.cut(disc(x + r * 0.3, y - r * 0.25, r * 0.15, 12), '#c9c2aa', Paint.Wash, true);
}

/** Stars, on a thread each. */
function stars(c: Cutter, list: [x: number, y: number, r: number][]): void {
  for (const [x, y, r] of list) {
    wire(c, x, y);
    c.cut(star(x, y, r, 5), ['#c9a24a', '#ffe9ae'], Paint.Window);
  }
}

/** The house on the ridge, as the land behind has it. */
function chateau(c: Cutter, x: number, y: number, s: number): void {
  const at = (line: Point[]): Point[] => line.map(([a, b]) => [x + a * s, y + b * s]);
  const wall: [string, string] = ['#c8b08a', '#f0dfbd'];
  const roof: [string, string] = ['#5a2a26', '#9a4a38'];
  c.cut(at(box(0.92, 0, 1.52, 0.38)), wall);
  c.cut(
    at([
      [0.86, 0.36],
      [1.58, 0.36],
      [1.38, 0.6],
      [1.04, 0.6],
    ]),
    roof
  );
  c.cut(at(box(-0.87, 0, 0.97, 0.56)), wall);
  for (const stack of [-0.12, 0.42])
    c.cut(at(box(stack - 0.05, 0.7, stack + 0.05, 1.06)), wall, Paint.Wash, true);
  c.cut(
    at([
      [-0.95, 0.54],
      [1.05, 0.54],
      [0.72, 0.92],
      [-0.62, 0.92],
    ]),
    roof
  );
  c.cut(at(box(-0.84, 0, -0.4, 1.12)), wall);
  c.cut(
    at([
      [-0.91, 1.1],
      [-0.33, 1.1],
      [-0.62, 1.78],
    ]),
    roof
  );
  const pane = (px: number, py: number, same: boolean): void => {
    c.cut(at(box(px - 0.05, py, px + 0.05, py + 0.14)), ['#f0a540', '#ffd98a'], Paint.Window, same);
  };
  pane(-0.62, 0.72, false);
  for (const px of [-0.22, 0.02, 0.26, 0.5, 0.74])
    for (const py of [0.08, 0.32]) pane(px, py, true);
  for (const px of [1.1, 1.34]) pane(px, 0.12, true);
}

function poplar(c: Cutter, x: number, y: number, tall: number, tones = GREENS[0]): void {
  c.cut(
    scallop(x, y + tall * 0.52, tall * 0.13, tall * 0.5, 14, 0.14, x * 7),
    tones,
    Paint.Leaf,
    true
  );
}

function reeds(c: Cutter, from: number, to: number, tall: number, seed: number): void {
  const count = Math.round((to - from) / 0.1);
  for (let i = 0; i < count; i += 1) {
    const s = hash(i * 3.3 + seed);
    const x = from + ((i + s * 0.7) / count) * (to - from);
    const high = tall * (0.55 + 0.5 * hash(i * 1.9 + seed * 2));
    const lean = (hash(i * 4.7 + seed) - 0.5) * 0.5 * tall;
    c.cut(
      stroke(
        [
          [x, ROOT],
          [x + lean * 0.25, high * 0.55],
          [x + lean, high],
        ],
        [0.06, 0.008],
        7
      ),
      i % 3 ? ['#2f4f22', '#8fa648'] : ['#4d6b2c', '#c7c062'],
      Paint.Leaf,
      i % 4 !== 0
    );
    if (i % 4 !== 1) continue;
    // A bulrush among them.
    c.cut(box(x + 0.02, ROOT, x + 0.04, high * 1.02), '#8a8a4a', Paint.Wash, true);
    c.cut(
      scallop(x + 0.03, high * 0.94, 0.045, 0.16, 3, 0.03),
      ['#3a1f12', '#7a4424'],
      Paint.Wood,
      true
    );
  }
}

/** A row of vines on its posts and wires, with what hangs in it. */
function vines(c: Cutter, from: number, to: number, tall: number, seed: number, ripe = true): void {
  const each = 0.62;
  const count = Math.round((to - from) / each);
  for (let i = 0; i <= count; i += 1) {
    const x = from + (i / count) * (to - from);
    c.cut(box(x - 0.03, ROOT, x + 0.03, tall * 1.04), ['#6a4a30', '#b08a5c'], Paint.Wood, i > 0);
  }
  for (const y of [0.45, 0.78])
    c.cut(box(from, tall * y, to, tall * y + 0.014), '#8d8578', Paint.Wash, true);
  for (let i = 0; i < count; i += 1) {
    const x = from + ((i + 0.5) / count) * (to - from);
    c.cut(
      stroke(
        [
          [x - 0.04, ROOT],
          [x + 0.05, tall * 0.3],
          [x - 0.02, tall * 0.55],
        ],
        [0.09, 0.05]
      ),
      BARK,
      Paint.Wood,
      i > 0
    );
  }
  for (let i = 0; i < count * 2; i += 1) {
    const x = from + ((i + 0.5) / (count * 2)) * (to - from);
    const s = hash(i * 2.9 + seed);
    c.cut(
      scallop(x, tall * (0.68 + 0.14 * s), 0.25, tall * (0.2 + 0.08 * s), 8, 0.26, i + seed),
      GREENS[i % 2],
      Paint.Leaf,
      i % 2 === 1
    );
  }
  if (!ripe) return;
  for (let i = 0; i < count; i += 1) {
    const x = from + ((i + 0.3 + 0.4 * hash(i + seed)) / count) * (to - from);
    bunch(c, x, tall * 0.56, 0.055, i > 0);
  }
}

function bunch(c: Cutter, x: number, y: number, r: number, same = false): void {
  const rows = [3, 4, 3, 2, 1];
  rows.forEach((n, row) => {
    for (let k = 0; k < n; k += 1)
      c.cut(
        disc(x + (k - (n - 1) / 2) * r * 1.7, y - row * r * 1.5, r * 1.05, 10),
        (row + k) % 2 ? ['#3b1440', '#7a3a7e'] : ['#4f1d52', '#a05a9a'],
        Paint.Wash,
        same || row + k > 0
      );
  });
}

function sunflower(c: Cutter, x: number, tall: number, r: number, same: boolean): void {
  c.cut(
    stroke(
      [
        [x + 0.06, ROOT],
        [x - 0.02, tall * 0.5],
        [x, tall],
      ],
      [0.05, 0.035]
    ),
    ['#3a5a24', '#7c9a3c'],
    Paint.Leaf,
    same
  );
  for (const [side, at] of [
    [1, 0.4],
    [-1, 0.56],
  ])
    c.cut(
      leaf(x, tall * at, side > 0 ? 0.5 : Math.PI - 0.5, 0.3, 0.085),
      GREENS[1],
      Paint.Leaf,
      true
    );
  c.cut(star(x, tall, r, 15, 0.66), ['#c77a16', '#ffce4a'], Paint.Wash);
  c.cut(disc(x, tall, r * 0.5, 18), ['#2c1710', '#6a3a1c'], Paint.Wood);
}

function fern(c: Cutter, x: number, tall: number, tones: [string, string], same = false): void {
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI * (0.16 + (0.68 * i) / 4);
    const tip: Point = [x + Math.cos(a) * tall * 0.95, Math.sin(a) * tall];
    const mid: Point = [x + Math.cos(a) * tall * 0.42, Math.sin(a) * tall * 0.66];
    c.cut(stroke([[x, ROOT], mid, tip], [0.022, 0.006]), tones, Paint.Leaf, same || i > 0);
    for (let k = 2; k < 9; k += 1) {
      const t = k / 9;
      const px = x + Math.cos(a) * tall * (0.9 * t) * (0.9 + 0.1 * t);
      const py = Math.sin(a) * tall * (1.3 * t - 0.3 * t * t);
      for (const side of [-1, 1])
        c.cut(
          leaf(px, py, a + side * 1.05, tall * 0.24 * (1.1 - t), 0.022),
          tones,
          Paint.Leaf,
          true
        );
    }
  }
}

function mushroom(c: Cutter, x: number, tall: number, same = false): void {
  c.cut(box(x - tall * 0.13, ROOT, x + tall * 0.13, tall * 0.7), '#e6d8bd', Paint.Wash, same);
  const cap: Point[] = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return [x + Math.cos(a) * tall * 0.5, tall * 0.6 + Math.sin(a) * tall * 0.42];
  });
  c.cut(cap, ['#8a1c1c', '#d8452e']);
  for (const [dx, dy, r] of [
    [-0.2, 0.75, 0.06],
    [0.08, 0.86, 0.07],
    [0.26, 0.7, 0.05],
  ])
    c.cut(disc(x + dx * tall, dy * tall, r * tall, 9), '#f5ead2', Paint.Wash, dx > -0.2);
}

/** A field mouse, all nose and tail. */
function mouse(c: Cutter, x: number, size: number, flip: boolean, same: boolean): void {
  const way = flip ? -1 : 1;
  const at = (a: number, b: number): Point => [x + a * size * way, b * size];
  c.cut(
    stroke([at(-0.4, 0.08), at(-0.8, 0.05), at(-1.1, 0.28), at(-1.35, 0.2)], [0.05 * size, 0.02]),
    '#c98f7a',
    Paint.Wash,
    same
  );
  const body: Point[] = [
    [-0.5, 0.02],
    [-0.55, 0.28],
    [-0.35, 0.5],
    [0, 0.55],
    [0.3, 0.44],
    [0.62, 0.2],
    [0.66, 0.13],
    [0.5, 0.04],
  ];
  c.cut(
    body.map(([a, b]) => at(a, b)),
    ['#6b4a34', '#b98a5e']
  );
  c.cut(
    disc(x + 0.2 * size * way, 0.5 * size, 0.15 * size, 12),
    ['#a87a5a', '#dba98a'],
    Paint.Wash,
    true
  );
  c.cut(disc(x + 0.43 * size * way, 0.3 * size, 0.035 * size, 7), '#140c0a');
}

/** Birds a long way off, as everybody draws them. */
function flock(c: Cutter, x: number, y: number, count: number, size: number, seed: number): void {
  wire(c, x, y);
  for (let i = 0; i < count; i += 1) {
    const px = x + (hash(i * 3.1 + seed) - 0.5) * size * 5.2;
    const py = y + (hash(i * 5.3 + seed) - 0.5) * size * 2.4;
    const s = size * (0.3 + 0.16 * hash(i + seed));
    c.cut(
      [
        [px - s, py + s * 0.42],
        [px - s * 0.45, py + s * 0.5],
        [px, py + s * 0.06],
        [px + s * 0.5, py + s * 0.56],
        [px + s, py + s * 0.36],
        [px + s * 0.42, py + s * 0.24],
        [px, py - s * 0.2],
        [px - s * 0.4, py + s * 0.2],
      ],
      ['#2b2026', '#6d5a58'],
      Paint.Wash,
      i > 0
    );
  }
}

/** The three seas of a paper theatre, each of which goes its own way. */
function sea(
  c: Cutter,
  tones: [string, string][],
  rows: [z: number, tall: number, each: number][],
  lag = 0.45
): void {
  rows.forEach(([z, tall, each], i) => {
    c.on({ z, lag: lag + i * 0.1, slide: (i % 2 ? -1 : 1) * 0.075, bob: 0.015 });
    c.cut(crests(-2.5, 2.5, tall * 0.72, tall * 0.42, each), tones[i % tones.length], Paint.Water);
    c.cut(
      crests(-2.44, 2.44, tall * 0.3, tall * 0.3, each * 0.72),
      tones[(i + 1) % tones.length],
      Paint.Water
    );
  });
}

/** A hole in a trunk, and whoever looks out of it. */
function hollow(c: Cutter, x: number, y: number, r: number, looks = false): void {
  c.cut(scallop(x, y, r * 1.28, r * 1.5, 7, 0.08, x), ['#7a5436', '#b98a58'], Paint.Wood);
  c.cut(scallop(x, y, r, r * 1.2, 6, 0.04, x), '#120a0a');
  if (!looks) return;
  for (const side of [-1, 1]) {
    c.cut(disc(x + side * r * 0.36, y + r * 0.08, r * 0.27, 12), '#f2b63a', Paint.Window, side > 0);
    c.cut(disc(x + side * r * 0.36, y + r * 0.08, r * 0.13, 9), '#120a0a', Paint.Wash, side > 0);
  }
}

/** One old trunk that fills the page, with its bark in plates. */
function giant(c: Cutter, x: number, wide: number, tall: number, tones: [string, string]): void {
  const lean = 0.05;
  const half = (y: number): number =>
    (wide / 2) * (1 + 0.55 * Math.max(0, 1 - y / 0.7) ** 2 - 0.12 * (y / tall));
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= 16; i += 1) {
    const y = ROOT + ((tall - ROOT) * i) / 16;
    const up = Math.max(0, y);
    left.push([x + up * lean - half(up) - 0.03 * hash(i * 3.3), y]);
    right.unshift([x + up * lean + half(up) + 0.03 * hash(i * 5.1 + 2), y]);
  }
  c.cut([...left, ...right], tones, Paint.Wood);
}

// --------------------------------------------------------------- the spreads --

const POND: [string, string][] = [
  ['#123a52', '#2f7f8f'],
  ['#1c5a70', '#6cb3ae'],
  ['#17475f', '#8cc9bd'],
];
const SEA: [string, string][] = [
  ['#0f3350', '#2a6a8f'],
  ['#1a4f74', '#79aebf'],
  ['#123f60', '#a7cdd0'],
];
const DUSK: [string, string] = ['#8a5a6a', '#e0a892'];

/** Keyed by scientific name. */
export const POPUPS: Record<string, Popup> = {
  // A pond under the house, in the last hour before sunrise.
  'Cygnus cygnus': {
    place: { x: 0.12, y: 0.16, z: 0.12, size: 1.95 },
    ground: '#2c6f7c',
    hour: 5.55,
    build: c => {
      c.on({ z: -1.46, lag: 0 });
      c.cut(
        ridge(-2.5, 2.5, x => 0.95 + 0.34 * Math.cos(x * 1.1 - 1.1) + 0.05 * Math.sin(x * 5)),
        ['#20403c', '#4d7a5a'],
        Paint.Leaf
      );
      chateau(c, 1.0, 1.2, 0.78);
      for (const [x, y, tall] of [
        [-0.3, 1.1, 0.95],
        [-0.02, 1.15, 1.15],
        [2.1, 1.05, 0.9],
      ] as const)
        poplar(c, x, y, tall);
      c.on({ z: -1.26, lag: 0.1, slide: 0.05 });
      cloud(c, -0.9, 2.9, 0.9, DUSK);
      c.on({ z: -1.1, lag: 0.14, slide: -0.06 });
      cloud(c, 1.95, 3.05, 0.66, DUSK);

      // A willow over the water.
      c.on({ z: -0.95, lag: 0.2 });
      c.cut(
        stroke(
          [
            [-2.15, ROOT],
            [-2.05, 1.0],
            [-1.72, 2.15],
          ],
          [0.34, 0.12]
        ),
        BARK,
        Paint.Wood
      );
      c.cut(scallop(-1.75, 2.35, 0.95, 0.52, 12, 0.2, 3), GREENS[0], Paint.Leaf);
      c.cut(scallop(-1.9, 2.5, 0.62, 0.34, 9, 0.2, 5), GREENS[1], Paint.Leaf);
      for (let i = 0; i < 15; i += 1) {
        const x = -2.6 + i * 0.125;
        const s = hash(i * 2.2 + 1);
        c.cut(
          stroke(
            [
              [x + 0.06, 2.35 - Math.abs(i - 7) * 0.02],
              [x - 0.02, 1.7],
              [x + 0.05 * (s - 0.5), 0.75 + 0.55 * s],
            ],
            [0.085, 0.02]
          ),
          GREENS[1 + (i % 2)],
          Paint.Leaf,
          i % 2 === 1
        );
      }
      c.on({ z: -0.62, lag: 0.34 });
      reeds(c, 1.0, 2.5, 1.75, 2);
      reeds(c, -2.45, -1.35, 1.0, 9);
      sea(
        c,
        POND,
        [
          [-0.3, 0.34, 0.42],
          [0.42, 0.26, 0.36],
          [0.86, 0.2, 0.3],
        ],
        0.42
      );
      // Water lilies, and the near bank.
      c.on({ z: 1.02, lag: 0.72, slide: 0.05 });
      for (const [x, r] of [
        [-0.95, 0.17],
        [0.72, 0.2],
        [1.32, 0.15],
      ]) {
        c.cut(scallop(x, 0.05, r * 1.5, r * 0.5, 5, 0.06, x), GREENS[1], Paint.Leaf);
        c.cut(star(x, 0.2, r, 9, 0.6), ['#d98aa6', '#fbe9ea']);
        c.cut(disc(x, 0.2, r * 0.28, 9), '#f0b93c');
      }
      c.on({ z: 1.36, lag: 0.84 });
      c.cut(blades(-2.5, -1.0, 0.62, 3), GREENS[1], Paint.Leaf);
      c.cut(blades(-2.5, -1.35, 0.42, 7), GREENS[2], Paint.Leaf);
      c.cut(blades(1.5, 2.5, 0.5, 5), GREENS[1], Paint.Leaf, true);
    },
  },

  // Rock and a full moon.
  'Bubo bubo': {
    place: { x: 0.1, y: 0.62, z: -0.02, size: 1.9 },
    ground: '#3b4460',
    hour: 21.3,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      luna(c, -0.95, 2.85, 0.62, 1);
      c.on({ z: -1.44, lag: 0.05 });
      stars(c, [
        [-1.95, 3.05, 0.13],
        [0.62, 3.35, 0.09],
        [1.55, 3.25, 0.12],
        [2.2, 2.7, 0.08],
      ]);
      c.on({ z: -1.3, lag: 0.1 });
      c.cut(
        crag(-2.55, 2.55, t => 1.35 + 0.9 * Math.abs(t - 0.5) * 2, 3, 15),
        ['#1f2a44', '#4c5d83'],
        Paint.Stone
      );
      c.on({ z: -1.0, lag: 0.18 });
      c.cut(
        crag(-2.55, -0.85, t => 2.5 - 1.5 * t, 5, 8),
        ['#2b2f4a', '#77799a'],
        Paint.Stone
      );
      c.cut(
        crag(-2.5, -1.45, t => 1.7 - 0.9 * t, 8, 6),
        ['#3d3c58', '#a09bb0'],
        Paint.Stone
      );
      c.on({ z: -0.9, lag: 0.24 });
      c.cut(
        crag(1.0, 2.55, t => 1.0 + 1.3 * t, 11, 8),
        ['#2b2f4a', '#77799a'],
        Paint.Stone
      );
      c.cut(
        crag(1.55, 2.5, t => 0.8 + 0.7 * t, 15, 6),
        ['#3d3c58', '#a09bb0'],
        Paint.Stone
      );
      c.on({ z: -0.72, lag: 0.32 });
      for (const [x, tall, wide] of [
        [-2.2, 2.1, 0.9],
        [-1.6, 1.5, 0.7],
        [2.15, 1.9, 0.85],
      ] as const) {
        c.cut(box(x - 0.05, ROOT, x + 0.05, tall * 0.2), BARK, Paint.Wood);
        c.cut(fir(x, tall, wide), NIGHTS[0], Paint.Leaf);
        c.cut(
          fir(x - 0.04, tall * 0.96, wide * 0.55).map(([a, b]): Point => [a, b]),
          NIGHTS[1],
          Paint.Leaf
        );
      }
      // The ledge it stands on.
      c.on({ z: -0.06, lag: 0.45 });
      c.cut(
        [
          [-1.3, ROOT],
          [-1.22, 0.38],
          [-0.86, 0.5],
          [-0.7, 0.72],
          [0.84, 0.76],
          [1.0, 0.52],
          [1.28, 0.44],
          [1.42, ROOT],
        ],
        ['#35334c', '#8f88a0'],
        Paint.Stone
      );
      c.cut(
        [
          [-0.62, ROOT],
          [-0.5, 0.5],
          [-0.12, 0.66],
          [0.3, 0.6],
          [0.52, ROOT],
        ],
        ['#4a4560', '#c0b5bd'],
        Paint.Stone
      );
      c.cut(
        [
          [0.66, ROOT],
          [0.7, 0.42],
          [0.98, 0.46],
          [1.2, ROOT],
        ],
        ['#433f5a', '#a89fb0'],
        Paint.Stone,
        true
      );
      c.on({ z: 0.62, lag: 0.66 });
      c.cut(blades(-2.5, -0.9, 0.5, 4), NIGHTS[1], Paint.Leaf);
      c.cut(blades(1.05, 2.5, 0.56, 6), NIGHTS[1], Paint.Leaf, true);
      c.on({ z: 1.05, lag: 0.8 });
      c.cut(
        crag(-2.5, -1.3, () => 0.34, 21, 7),
        ['#2b2f4a', '#77799a'],
        Paint.Stone
      );
      c.cut(
        crag(1.5, 2.5, () => 0.28, 25, 6),
        ['#2b2f4a', '#77799a'],
        Paint.Stone,
        true
      );
      c.cut(blades(-1.5, 1.7, 0.24, 9), NIGHTS[2], Paint.Leaf);
    },
  },

  // Ten in the morning, over the whole estate.
  'Hieraaetus pennatus': {
    place: { x: 0.15, y: 1.0, z: 0.1, size: 1.6, turn: 0.95 },
    ground: '#7d8f42',
    hour: 10.2,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      sun(c, -1.35, 2.95, 0.42);
      c.on({ z: -1.4, lag: 0.08, slide: 0.06 });
      cloud(c, 1.35, 3.15, 1.15, ['#9db8c4', '#f2ece0']);
      c.on({ z: -1.25, lag: 0.14, slide: -0.07 });
      cloud(c, -2.05, 2.1, 0.8, ['#9db8c4', '#f2ece0']);
      c.on({ z: -1.16, lag: 0.16 });
      c.cut(
        ridge(-2.55, 2.55, x => 1.35 + 0.3 * Math.sin(x * 1.7 + 0.6) + 0.1 * Math.sin(x * 4.1)),
        ['#3f6a74', '#8fb3a8']
      );
      c.on({ z: -0.9, lag: 0.24 });
      c.cut(
        ridge(-2.55, 2.55, x => 0.92 + 0.26 * Math.cos(x * 1.3 - 0.4)),
        ['#33603f', '#8aa85a'],
        Paint.Leaf
      );
      chateau(c, 1.15, 1.0, 0.5);
      for (const [x, tall] of [
        [0.35, 0.62],
        [0.52, 0.75],
        [2.1, 0.6],
      ])
        poplar(c, x, 0.98, tall);
      // Rows of vines over the slopes.
      c.on({ z: -0.5, lag: 0.38 });
      c.cut(
        ridge(-2.55, 2.55, x => 0.62 + 0.16 * Math.sin(x * 1.5 + 2)),
        ['#4a6a2c', '#a8b04e'],
        Paint.Leaf
      );
      for (let i = 0; i < 13; i += 1) {
        const x = -2.3 + i * 0.385;
        c.cut(
          stroke(
            [
              [x * 1.05, ROOT],
              [x * 0.97, 0.3],
              [x * 0.9, 0.55 + 0.14 * Math.sin(x * 1.4 + 2)],
            ],
            [0.13, 0.035]
          ),
          GREENS[1],
          Paint.Leaf,
          i > 0
        );
      }
      c.on({ z: 0.05, lag: 0.52 });
      vines(c, -2.5, -0.75, 0.74, 3, false);
      vines(c, 1.0, 2.5, 0.68, 8, false);
      c.on({ z: 0.75, lag: 0.7 });
      vines(c, -2.5, -1.1, 0.66, 5);
      vines(c, 1.35, 2.5, 0.6, 2);
      c.on({ z: 1.2, lag: 0.84 });
      c.cut(blades(-2.5, 2.5, 0.26, 4), GREENS[2], Paint.Leaf);
    },
  },

  // The loft, with the door open for it.
  'Tyto alba': {
    place: { x: 0.02, y: 0.98, z: -0.3, size: 1.62 },
    ground: '#8a6a34',
    hour: 23.3,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      luna(c, 1.85, 3.05, 0.42, 0.3);
      c.on({ z: -1.42, lag: 0.05 });
      stars(c, [
        [-2.1, 3.0, 0.12],
        [-1.5, 3.45, 0.08],
        [1.15, 3.5, 0.09],
      ]);
      // The barn: what is dark inside it first, the boards after.
      c.on({ z: -0.95, lag: 0.15 });
      c.cut(
        [
          [-1.5, ROOT],
          [1.5, ROOT],
          [1.5, 1.95],
          [0, 3.15],
          [-1.5, 1.95],
        ],
        ['#1a0f12', '#2a1716'],
        Paint.Wood
      );
      c.cut(scallop(0, 1.4, 0.85, 0.95, 9, 0.02), ['#5a2c14', '#a85c22'], Paint.Window);
      for (let i = 0; i < 12; i += 1) {
        const x = -1.5 + i * 0.25;
        const roofAt = (v: number): number => 1.95 + 1.2 * (1 - Math.abs(v) / 1.5);
        const tones: [string, string] = i % 2 ? ['#5a3422', '#a06a42'] : ['#4c2b1e', '#8c5936'];
        if (i < 3 || i > 8)
          c.cut(
            [
              [x + 0.008, ROOT],
              [x + 0.242, ROOT],
              [x + 0.242, roofAt(x + 0.242)],
              [x + 0.008, roofAt(x + 0.008)],
            ],
            tones,
            Paint.Wood,
            i > 0
          );
        else {
          c.cut(box(x + 0.008, ROOT, x + 0.242, 0.72), tones, Paint.Wood, true);
          c.cut(
            [
              [x + 0.008, 2.3],
              [x + 0.242, 2.3],
              [x + 0.242, roofAt(x + 0.242)],
              [x + 0.008, roofAt(x + 0.008)],
            ],
            tones,
            Paint.Wood,
            true
          );
        }
      }
      for (const side of [-1, 1])
        c.cut(
          [
            [0, 3.36],
            [side * 1.78, 1.94],
            [side * 1.66, 1.78],
            [0, 3.12],
          ],
          ['#7a2f22', '#b8523a'],
          Paint.Wood,
          side > 0
        );
      c.cut(box(-0.82, 2.26, 0.82, 2.38), BARK, Paint.Wood);
      for (const side of [-1, 1])
        c.cut(box(side * 0.79 - 0.05, 0.7, side * 0.79 + 0.05, 2.3), BARK, Paint.Wood, true);
      // The beam it sits on.
      c.on({ z: -0.38, lag: 0.34 });
      c.cut(box(-1.18, 0.82, 1.18, 0.98), ['#4a2c1c', '#a87a4c'], Paint.Wood);
      for (const side of [-1, 1])
        c.cut(box(side * 1.0 - 0.07, ROOT, side * 1.0 + 0.07, 0.84), BARK, Paint.Wood, true);
      c.cut(scallop(0.86, 0.62, 0.14, 0.17, 5, 0.03), ['#c9762a', '#ffd98a'], Paint.Window);
      c.cut(box(0.84, 0.76, 0.88, 0.86), '#2a2024', Paint.Wash, true);
      c.on({ z: -0.1, lag: 0.48 });
      c.cut(scallop(-1.75, 0.34, 0.66, 0.46, 9, 0.12, 2), ['#8a5c1e', '#e0b25a'], Paint.Leaf);
      c.cut(blades(-2.35, -1.15, 0.8, 6, 0.1), ['#a8742a', '#f0cc7c'], Paint.Leaf);
      c.on({ z: 0.12, lag: 0.54 });
      vines(c, 1.35, 2.5, 1.0, 4);
      // Those it keeps out of the vines.
      c.on({ z: 0.78, lag: 0.7 });
      mouse(c, -0.72, 0.46, false, false);
      mouse(c, 0.55, 0.36, true, true);
      c.on({ z: 1.04, lag: 0.8 });
      mouse(c, 1.35, 0.42, true, false);
      c.cut(blades(-2.5, -1.35, 0.44, 3), ['#6a5a24', '#c9b25a'], Paint.Leaf);
      c.cut(blades(1.75, 2.5, 0.4, 8), ['#6a5a24', '#c9b25a'], Paint.Leaf, true);
    },
  },

  // The edge of the wood, half past midnight.
  'Felis silvestris': {
    place: { x: 0.1, y: 0.36, z: 0.24, size: 1.95 },
    ground: '#2f5a4a',
    hour: 0.5,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      luna(c, 0.75, 2.85, 0.5, 0.72);
      c.on({ z: -1.4, lag: 0.05 });
      c.cut(
        ridge(-2.55, 2.55, x => 1.2 + 0.2 * Math.sin(x * 2.3), 40),
        ['#12262f', '#2c5158'],
        Paint.Leaf
      );
      const trunks: [number, number, number, number, number][] = [
        // z, x, width, lean, lag
        [-1.18, -1.1, 0.24, 0.12, 0.1],
        [-1.18, 1.55, 0.26, -0.1, 0.12],
        [-0.82, -1.85, 0.4, 0.2, 0.2],
        [-0.78, 2.1, 0.42, -0.18, 0.24],
      ];
      for (const [z, x, wide, lean, lag] of trunks) {
        c.on({ z, lag });
        c.cut(
          stroke(
            [
              [x, ROOT],
              [x + lean * 0.3, 1.4],
              [x + lean, 3.1],
            ],
            [wide * 1.15, wide * 0.7]
          ),
          ['#1c1a24', '#5b5560'],
          Paint.Wood
        );
        c.cut(
          stroke(
            [
              [x + lean * 0.5, 1.7],
              [x + lean + 0.5 * Math.sign(lean), 2.2],
              [x + lean + 0.95 * Math.sign(lean), 2.35],
            ],
            [wide * 0.4, 0.03]
          ),
          ['#1c1a24', '#5b5560'],
          Paint.Wood,
          true
        );
        c.cut(scallop(x + lean, 3.05, 0.95, 0.46, 12, 0.22, x), NIGHTS[0], Paint.Leaf);
        c.cut(scallop(x + lean - 0.15, 3.16, 0.6, 0.28, 9, 0.22, x + 2), NIGHTS[1], Paint.Leaf);
      }
      c.on({ z: -0.42, lag: 0.38 });
      fern(c, -1.55, 0.95, NIGHTS[1]);
      fern(c, 1.5, 1.05, NIGHTS[1], true);
      // The log it walks along.
      c.on({ z: 0.16, lag: 0.48 });
      c.cut(
        stroke(
          [
            [-1.72, 0.1],
            [-0.6, 0.2],
            [0.7, 0.16],
            [1.68, 0.14],
          ],
          [0.5, 0.42],
          14
        ),
        ['#2a1c16', '#7c5c40'],
        Paint.Wood
      );
      c.cut(scallop(-1.68, 0.12, 0.19, 0.24, 6, 0.03), ['#a87a4c', '#dcb47e'], Paint.Wood);
      c.cut(scallop(-1.68, 0.12, 0.1, 0.13, 5, 0.03), ['#7c5230', '#b98a58'], Paint.Wood);
      c.cut(
        ridge(0.35, 1.7, x => 0.3 + 0.08 * Math.sin(x * 9), 20),
        ['#2f5a34', '#8fae4e'],
        Paint.Leaf,
        true
      );
      c.on({ z: 0.74, lag: 0.68 });
      mushroom(c, 1.1, 0.46);
      mushroom(c, 1.46, 0.32, true);
      fern(c, -1.95, 0.72, NIGHTS[2]);
      c.on({ z: 1.12, lag: 0.82 });
      c.cut(blades(-2.5, -0.5, 0.36, 2), NIGHTS[1], Paint.Leaf);
      c.cut(blades(0.6, 2.5, 0.38, 4), NIGHTS[1], Paint.Leaf, true);
      for (let i = 0; i < 7; i += 1)
        c.cut(
          leaf(-2.1 + i * 0.68, 0.04, hash(i * 3) * 0.9, 0.26, 0.07),
          AUTUMN[1 + (i % 2)],
          Paint.Leaf,
          i > 0
        );
    },
  },

  // Seven in the evening, and a carpenter still at work.
  'Dryocopus martius': {
    place: { x: 0.28, y: 0.34, z: 0.16, size: 2.25 },
    ground: '#8a5a2c',
    hour: 19.2,
    build: c => {
      c.on({ z: -1.45, lag: 0 });
      c.cut(
        ridge(-2.55, 2.55, x => 1.5 + 0.22 * Math.sin(x * 2.9) + 0.1 * Math.sin(x * 7), 44),
        ['#5a2f2c', '#c07848'],
        Paint.Leaf
      );
      c.on({ z: -1.15, lag: 0.1 });
      tree(c, 1.95, 2.9, 1.25, AUTUMN);
      tree(c, 0.55, 2.3, 0.9, AUTUMN);
      // Its old doors. Somebody has moved in.
      c.on({ z: -0.72, lag: 0.22 });
      giant(c, -1.35, 1.02, 3.35, ['#2e1c1a', '#8a5f48']);
      hollow(c, -1.3, 2.35, 0.19);
      hollow(c, -1.22, 1.42, 0.23, true);
      c.cut(
        stroke(
          [
            [-1.0, 2.0],
            [-0.45, 2.42],
            [0.15, 2.5],
          ],
          [0.24, 0.05]
        ),
        ['#2e1c1a', '#8a5f48'],
        Paint.Wood
      );
      c.cut(scallop(-0.05, 2.62, 0.52, 0.3, 9, 0.24, 2), AUTUMN[1], Paint.Leaf);
      c.cut(scallop(-1.5, 3.25, 1.0, 0.42, 13, 0.24, 4), AUTUMN[0], Paint.Leaf);
      c.cut(scallop(-1.65, 3.35, 0.66, 0.28, 10, 0.24, 7), AUTUMN[1], Paint.Leaf);
      c.cut(scallop(-1.75, 3.43, 0.32, 0.15, 7, 0.24, 9), AUTUMN[2], Paint.Leaf);
      c.on({ z: -0.3, lag: 0.4 });
      tree(c, 2.15, 1.45, 0.95, AUTUMN, BARK, 12);
      // The stump under it, and the chips.
      c.on({ z: 0.1, lag: 0.5 });
      c.cut(
        [
          [-0.3, ROOT],
          [-0.16, 0.2],
          [-0.1, 0.42],
          [0.72, 0.42],
          [0.8, 0.18],
          [0.98, ROOT],
        ],
        BARK,
        Paint.Wood
      );
      c.on({ z: 0.66, lag: 0.7 });
      c.cut(blades(-2.5, -0.75, 0.5, 2), ['#5a4a22', '#b9a04a'], Paint.Leaf);
      c.cut(blades(1.15, 2.5, 0.46, 5), ['#5a4a22', '#b9a04a'], Paint.Leaf, true);
      c.on({ z: 1.0, lag: 0.82 });
      for (let i = 0; i < 12; i += 1)
        c.cut(
          leaf(-0.9 + i * 0.2, 0.02 + 0.06 * hash(i), hash(i * 7) * 3, 0.2, 0.035),
          i % 3 ? ['#c9a06a', '#f2d9a8'] : AUTUMN[2],
          Paint.Wood,
          i > 0
        );
      mushroom(c, -1.55, 0.36);
    },
  },

  // The next page of the same wood: the tenant of the second floor.
  'Columba oenas': {
    place: { x: 0.34, y: 0.92, z: 0.0, size: 1.7 },
    ground: '#7a5548',
    hour: 20.15,
    build: c => {
      c.on({ z: -1.45, lag: 0 });
      sun(c, 1.55, 2.3, 0.4);
      c.on({ z: -1.34, lag: 0.06 });
      c.cut(
        ridge(-2.55, 2.55, x => 1.25 + 0.3 * Math.cos(x * 1.6 + 1) + 0.06 * Math.sin(x * 8), 44),
        ['#4a2f4a', '#a8657a'],
        Paint.Leaf
      );
      c.on({ z: -1.05, lag: 0.14 });
      tree(c, 2.1, 2.5, 1.1, AUTUMN);
      c.on({ z: -0.62, lag: 0.24 });
      giant(c, -1.05, 1.5, 3.4, ['#33211c', '#96705a']);
      hollow(c, -0.92, 1.95, 0.34);
      c.cut(scallop(-0.92, 1.7, 0.27, 0.12, 9, 0.2, 4), ['#8a6a3a', '#dcc28a'], Paint.Leaf);
      for (const side of [-1, 1])
        c.cut(
          scallop(-0.92 + side * 0.1, 1.82, 0.075, 0.1, 3, 0.02),
          ['#d8cfc0', '#fbf6ea'],
          Paint.Wash,
          side > 0
        );
      hollow(c, -1.28, 2.85, 0.16);
      c.cut(scallop(-1.2, 3.35, 1.25, 0.42, 14, 0.24, 3), AUTUMN[0], Paint.Leaf);
      c.cut(scallop(-1.45, 3.44, 0.8, 0.28, 11, 0.24, 8), AUTUMN[1], Paint.Leaf);
      // The bough in front of the door.
      c.on({ z: -0.06, lag: 0.44 });
      c.cut(
        stroke(
          [
            [-2.3, 0.62],
            [-1.2, 0.86],
            [0.2, 0.86],
            [1.35, 1.02],
            [2.0, 1.3],
          ],
          [0.32, 0.06],
          18
        ),
        ['#3a2620', '#a47e62'],
        Paint.Wood
      );
      c.cut(box(-1.98, ROOT, -1.78, 0.72), ['#3a2620', '#8a6650'], Paint.Wood, true);
      for (const [x, y, a] of [
        [1.0, 1.0, 1.2],
        [1.45, 1.1, 0.5],
        [1.9, 1.28, 0.9],
        [1.62, 1.14, -0.7],
        [1.2, 1.0, -1.1],
        [-0.55, 0.8, -1.3],
      ])
        c.cut(leaf(x, y, a, 0.4, 0.11), AUTUMN[2], Paint.Leaf, x !== 1);
      c.on({ z: 0.64, lag: 0.68 });
      c.cut(blades(-2.5, -0.8, 0.5, 9), ['#4a3f2a', '#a89350'], Paint.Leaf);
      c.cut(blades(1.0, 2.5, 0.56, 7), ['#4a3f2a', '#a89350'], Paint.Leaf, true);
      c.on({ z: 1.08, lag: 0.82 });
      for (let i = 0; i < 9; i += 1)
        c.cut(
          leaf(-1.9 + i * 0.46, 0.03, hash(i * 5) * 2.6, 0.28, 0.08),
          AUTUMN[i % 3],
          Paint.Leaf,
          i > 0
        );
    },
  },

  // Eight in the morning, on a post in the vineyard.
  'Streptopelia turtur': {
    place: { x: 0.14, y: 0.98, z: 0.06, size: 1.75 },
    ground: '#a08a3e',
    hour: 8.2,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      sun(c, 1.0, 2.9, 0.52);
      c.on({ z: -1.38, lag: 0.08, slide: 0.06 });
      cloud(c, -1.3, 3.05, 1.0, ['#d0b6a0', '#fbf0da']);
      c.on({ z: -1.2, lag: 0.12 });
      c.cut(
        ridge(-2.55, 2.55, x => 1.15 + 0.25 * Math.sin(x * 1.5 + 0.4)),
        ['#4a7048', '#b9bd66'],
        Paint.Leaf
      );
      chateau(c, -1.35, 1.05, 0.56);
      poplar(c, -2.15, 1.05, 0.8);
      poplar(c, -0.45, 1.25, 0.8);
      c.on({ z: -0.86, lag: 0.22 });
      vines(c, -2.5, 2.5, 1.12, 2);
      c.on({ z: -0.4, lag: 0.34 });
      sunflower(c, -2.1, 1.95, 0.36, false);
      sunflower(c, -1.5, 1.6, 0.3, true);
      sunflower(c, 2.12, 1.85, 0.35, true);
      c.on({ z: 0.0, lag: 0.46 });
      c.cut(box(0.02, ROOT, 0.26, 0.98), ['#5a3c26', '#c09a68'], Paint.Wood);
      c.cut(box(-2.5, 0.72, 2.5, 0.735), '#8d8578');
      vines(c, 0.72, 2.5, 0.86, 6);
      vines(c, -2.5, -0.5, 0.8, 9);
      c.on({ z: 0.72, lag: 0.7 });
      c.cut(blades(-2.5, -0.35, 0.62, 3, 0.1), ['#9a6a22', '#f0c868'], Paint.Leaf);
      c.cut(blades(0.95, 2.5, 0.56, 5, 0.1), ['#9a6a22', '#f0c868'], Paint.Leaf, true);
      // Poppies in the wheat.
      c.on({ z: 1.06, lag: 0.82 });
      for (const [x, tall] of [
        [-2.1, 0.46],
        [-1.45, 0.34],
        [-0.85, 0.26],
        [1.3, 0.3],
        [1.85, 0.44],
        [2.25, 0.32],
      ]) {
        c.cut(box(x - 0.01, ROOT, x + 0.01, tall), '#4a6a2c', Paint.Wash, x > -2.1);
        c.cut(scallop(x, tall, 0.14, 0.11, 4, 0.14, x), ['#9a1620', '#ee4a34']);
        c.cut(disc(x, tall, 0.035, 8), '#1c0d10');
      }
    },
  },

  // Ten at night, twelve metres up.
  'Martes martes': {
    place: { x: 0.05, y: 1.06, z: 0.1, size: 1.95 },
    ground: '#2c5558',
    hour: 22.25,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      luna(c, -0.85, 2.95, 0.46, 0.55);
      c.on({ z: -1.42, lag: 0.04 });
      stars(c, [
        [0.3, 3.4, 0.1],
        [1.3, 3.1, 0.13],
        [-2.2, 3.2, 0.1],
      ]);
      // The tops of the other trees.
      c.on({ z: -1.2, lag: 0.1 });
      for (const [x, tall, wide] of [
        [-2.15, 2.2, 0.95],
        [-1.25, 1.75, 0.85],
        [-0.3, 2.0, 0.85],
        [0.65, 1.7, 0.8],
        [1.55, 2.35, 1.0],
        [2.3, 1.8, 0.7],
      ])
        c.cut(
          fir(x, tall, wide).map(([a, b]): Point => [Math.max(-2.55, Math.min(2.55, a)), b]),
          x > 0 === tall > 1.9 ? NIGHTS[0] : ['#16303a', '#2f5f62'],
          Paint.Leaf,
          x > -2
        );
      c.on({ z: -0.7, lag: 0.24 });
      giant(c, 1.6, 0.92, 3.35, ['#2a1a1a', '#8a5a44']);
      hollow(c, 1.64, 2.2, 0.24);
      c.cut(
        stroke(
          [
            [1.4, 2.5],
            [0.7, 2.86],
            [-0.2, 2.8],
          ],
          [0.2, 0.04]
        ),
        ['#2a1a1a', '#8a5a44'],
        Paint.Wood
      );
      for (const [x, y] of [
        [0.9, 2.78],
        [0.35, 2.86],
        [-0.1, 2.78],
        [1.75, 3.2],
      ])
        c.cut(scallop(x, y + 0.16, 0.46, 0.2, 9, 0.3, x), NIGHTS[x > 0.5 ? 1 : 2], Paint.Leaf);
      // The bough it runs along.
      c.on({ z: 0.02, lag: 0.42 });
      c.cut(
        stroke(
          [
            [2.45, 0.66],
            [1.3, 0.86],
            [-0.2, 0.92],
            [-1.5, 1.0],
            [-2.4, 1.3],
          ],
          [0.36, 0.06],
          18
        ),
        ['#2a1a1a', '#96664c'],
        Paint.Wood
      );
      c.cut(box(2.14, ROOT, 2.36, 0.76), ['#2a1a1a', '#6a4434'], Paint.Wood, true);
      // Rowan, which it is fond of.
      for (const [x, y, a] of [
        [-1.3, 0.96, -1.2],
        [-1.75, 1.05, -1.0],
        [-2.1, 1.2, 0.6],
        [-1.6, 1.05, 1.7],
        [-2.25, 1.26, 1.5],
      ])
        for (let k = 0; k < 4; k += 1)
          for (const side of [-1, 1])
            c.cut(
              leaf(
                x + Math.cos(a) * (0.08 + k * 0.11),
                y + Math.sin(a) * (0.08 + k * 0.11),
                a + side * 0.9,
                0.19,
                0.042
              ),
              NIGHTS[1 + (k % 2)],
              Paint.Leaf,
              k > 0 || side > 0
            );
      for (const [x, y] of [
        [-1.5, 0.62],
        [-2.05, 0.82],
      ])
        for (let k = 0; k < 11; k += 1)
          c.cut(
            disc(
              x + (hash(k * 3.1 + x) - 0.5) * 0.32,
              y + (hash(k * 5.3 + x) - 0.5) * 0.24,
              0.05,
              9
            ),
            k % 2 ? ['#a81c1c', '#f0553a'] : ['#8a1420', '#d83c30'],
            Paint.Wash,
            k > 0
          );
      c.on({ z: 0.62, lag: 0.64 });
      c.cut(fir(-1.75, 0.78, 0.7), NIGHTS[1], Paint.Leaf);
      c.cut(fir(1.85, 0.62, 0.62), NIGHTS[1], Paint.Leaf, true);
      c.on({ z: 1.02, lag: 0.8 });
      c.cut(fir(-2.1, 0.66, 0.66), NIGHTS[2], Paint.Leaf);
      c.cut(fir(2.1, 0.72, 0.68), NIGHTS[2], Paint.Leaf, true);
      c.cut(fir(1.35, 0.4, 0.42), NIGHTS[0], Paint.Leaf, true);
      c.cut(blades(-1.6, 1.3, 0.2, 5), NIGHTS[1], Paint.Leaf);
    },
  },

  // Noon at the water's edge, on the way somewhere else.
  'Numenius arquata': {
    place: { x: 0.0, y: 0.05, z: 0.18, size: 2.05 },
    ground: '#9a7a50',
    hour: 12.4,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      sun(c, 1.3, 3.0, 0.4);
      c.on({ z: -1.4, lag: 0.06, slide: 0.07 });
      cloud(c, -0.35, 3.1, 1.2, ['#a9c0c4', '#fbf4e4']);
      c.on({ z: -1.28, lag: 0.12, slide: -0.05 });
      flock(c, -1.75, 2.55, 7, 0.4, 3);
      c.on({ z: -1.2, lag: 0.14 });
      c.cut(
        ridge(-2.55, 2.55, x => 0.9 + 0.12 * Math.sin(x * 1.9), 30),
        ['#4f7a78', '#a8c0a4']
      );
      c.on({ z: -1.0, lag: 0.2 });
      c.cut(
        ridge(-2.55, 2.55, x => 0.56 + 0.34 * Math.exp(-((x - 1.7) ** 2) * 1.6)),
        ['#a8803e', '#ecd08a']
      );
      c.cut(blades(1.0, 2.5, 1.3, 7, 0.1), ['#6a7a32', '#d0c468'], Paint.Leaf);
      c.cut(blades(-2.5, -1.5, 0.95, 5, 0.1), ['#6a7a32', '#d0c468'], Paint.Leaf, true);
      sea(
        c,
        [
          ['#2a6a80', '#8cc4bc'],
          ['#3d8490', '#b9dccb'],
        ],
        [
          [-0.66, 0.34, 0.5],
          [-0.24, 0.24, 0.4],
        ],
        0.3
      );
      c.on({ z: 0.3, lag: 0.52 });
      c.cut(
        ridge(-2.5, 2.5, x => 0.05 + 0.1 * Math.max(0, Math.sin(x * 2.2 + 2.4)), 40),
        ['#8a6a44', '#cfae7a'],
        Paint.Stone
      );
      c.on({ z: 0.62, lag: 0.62, slide: 0.06 });
      c.cut(crests(-2.5, 2.5, 0.07, 0.08, 0.34), ['#3d8490', '#b9dccb'], Paint.Water);
      // Worms have names for that beak.
      c.on({ z: 0.95, lag: 0.74 });
      c.cut(
        ridge(-2.5, 2.5, x => 0.1 + 0.08 * Math.max(0, Math.sin(x * 1.9 + 0.6)), 40),
        ['#7a5a3a', '#c49e6a'],
        Paint.Stone
      );
      for (const x of [-1.35, 1.5]) {
        const coil: Point[] = [
          [x - 0.26, 0.1],
          [x - 0.14, 0.3],
          [x, 0.14],
          [x + 0.12, 0.34],
          [x + 0.24, 0.3],
        ];
        c.cut(stroke(coil, [0.075, 0.045], 16), ['#a8483e', '#f09a80'], Paint.Wash, x > 0);
      }
      c.on({ z: 1.3, lag: 0.86 });
      c.cut(blades(-2.5, -1.5, 0.56, 4), ['#6a7a32', '#d0c468'], Paint.Leaf);
      c.cut(blades(1.75, 2.5, 0.5, 8), ['#6a7a32', '#d0c468'], Paint.Leaf, true);
    },
  },

  // Four in the morning, somewhere between the Arctic and Africa.
  'Calidris alpina': {
    place: { x: 0.08, y: 0.1, z: 0.34, size: 1.45 },
    ground: '#a98a5e',
    hour: 4.9,
    build: c => {
      c.on({ z: -1.5, lag: 0 });
      luna(c, 1.65, 2.85, 0.42, 0.24);
      // The rest of them.
      c.on({ z: -1.38, lag: 0.06, slide: 0.12, bob: 0.05 });
      flock(c, -0.9, 2.9, 16, 0.58, 4);
      c.on({ z: -1.2, lag: 0.12, slide: -0.1, bob: 0.05 });
      flock(c, 0.9, 2.2, 11, 0.5, 9);
      c.on({ z: -1.05, lag: 0.16, slide: 0.14, bob: 0.04 });
      flock(c, -1.7, 1.9, 9, 0.44, 15);
      sea(
        c,
        SEA,
        [
          [-0.95, 0.92, 0.84],
          [-0.55, 0.62, 0.62],
          [-0.15, 0.36, 0.46],
        ],
        0.22
      );
      c.on({ z: 0.2, lag: 0.54 });
      c.cut(
        ridge(-2.5, 2.5, x => 0.1 + 0.07 * Math.sin(x * 1.3 + 0.5), 36),
        ['#8a6a4a', '#e0bd8a'],
        Paint.Stone
      );
      for (const [x, r] of [
        [-1.75, 0.3],
        [-1.3, 0.2],
        [1.55, 0.26],
        [1.95, 0.36],
      ])
        c.cut(scallop(x, 0.1, r, r * 0.66, 4, 0.05, x), ['#4a4a5c', '#a39aa4'], Paint.Stone);
      c.on({ z: 0.86, lag: 0.72 });
      c.cut(
        ridge(-2.5, 2.5, x => 0.08 + 0.05 * Math.sin(x * 2.1 + 1.5), 36),
        ['#a07c52', '#f0d3a0'],
        Paint.Stone
      );
      // Shells.
      for (const [x, r] of [
        [-0.95, 0.15],
        [0.85, 0.18],
        [1.6, 0.13],
      ]) {
        const fan: Point[] = [[x, 0.02]];
        for (let i = 0; i <= 14; i += 1) {
          const a = 0.35 + (i / 14) * 2.44;
          const far = r * (1.45 + 0.16 * Math.abs(Math.sin((i / 14) * Math.PI * 5)));
          fan.push([x + Math.cos(a) * far, 0.02 + Math.sin(a) * far]);
        }
        c.cut(fan, ['#c9786a', '#fbe0cc'], Paint.Wash, x > -0.9);
      }
      c.on({ z: 1.25, lag: 0.86 });
      c.cut(blades(-2.5, -1.7, 0.56, 4), ['#4a6a5a', '#a9bd8a'], Paint.Leaf);
      c.cut(blades(1.9, 2.5, 0.46, 8), ['#4a6a5a', '#a9bd8a'], Paint.Leaf, true);
    },
  },

  // A sea duck, at three in the afternoon.
  'Somateria mollissima': {
    place: { x: 0.06, y: 0.34, z: 0.1, size: 1.85 },
    ground: '#2a5f86',
    hour: 15.3,
    build: c => {
      c.on({ z: -1.5, lag: 0, slide: 0.05 });
      cloud(c, -1.35, 3.0, 1.25, ['#7f98a8', '#ccd6d8']);
      c.on({ z: -1.4, lag: 0.06, slide: -0.06 });
      cloud(c, 1.5, 3.2, 1.05, ['#7f98a8', '#ccd6d8']);
      // Ice.
      c.on({ z: -1.25, lag: 0.1 });
      c.cut(
        crag(-2.5, -0.3, t => 1.75 * Math.sin(Math.PI * (0.15 + 0.75 * t)), 4, 9),
        ['#47809a', '#a9cad3'],
        Paint.Stone
      );
      c.cut(
        crag(-2.0, -1.1, t => 1.2 * Math.sin(Math.PI * (0.2 + 0.7 * t)), 9, 6),
        ['#6fa3b4', '#cfe3e6'],
        Paint.Stone
      );
      c.cut(
        crag(0.95, 2.5, t => 1.25 * Math.sin(Math.PI * (0.2 + 0.7 * t)), 13, 7),
        ['#47809a', '#a9cad3'],
        Paint.Stone,
        true
      );
      sea(
        c,
        SEA,
        [
          [-0.85, 0.86, 0.78],
          [-0.4, 0.58, 0.6],
          [0.36, 0.44, 0.5],
          [0.78, 0.32, 0.42],
          [1.16, 0.2, 0.34],
        ],
        0.24
      );
      // Down, the warmest there is.
      c.on({ z: -0.1, lag: 0.7, slide: 0.16, bob: 0.13 });
      for (const [x, y, a] of [
        [-1.7, 1.75, 0.7],
        [-1.1, 2.35, 2.2],
        [1.35, 2.0, 1.2],
        [1.95, 1.5, 2.5],
        [0.95, 2.6, 0.4],
      ]) {
        c.cut(leaf(x, y, a, 0.42, 0.1), ['#c9c2b8', '#ffffff'], Paint.Leaf, x > -1.7);
        c.cut(
          stroke(
            [
              [x, y],
              [x + Math.cos(a) * 0.25, y + Math.sin(a) * 0.25],
              [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4],
            ],
            [0.016, 0.006],
            4
          ),
          '#a89a8a',
          Paint.Wash,
          x > -1.7
        );
      }
    },
  },
};

const made = new Map<string, BufferGeometry>();

/** The boards of one spread. Cut once, and kept. */
export function popup(scientific: string): BufferGeometry {
  let found = made.get(scientific);
  if (!found) {
    const cutter = new Cutter();
    POPUPS[scientific].build(cutter);
    found = cutter.geometry();
    made.set(scientific, found);
  }
  return found;
}

/** Hands the card back. */
export function clearPopups(): void {
  for (const geometry of made.values()) geometry.dispose();
  made.clear();
}
