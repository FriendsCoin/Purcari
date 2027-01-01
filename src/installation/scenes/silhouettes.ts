import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { beastGeometry } from '../data/bestiary';
import { hash } from './callSky';
import { disc, type Point, scallop, star, stroke } from './paper';

/**
 * Everybody's outline, on one sheet: the thirteen that are sewn on the bookmarks in
 * the first two rows, and under them the forty-four that are cut out of the last
 * spread.
 *
 * Whoever has been sculpted casts its own. For the rest there are scissors.
 */
export const MARKS = { across: 11, up: 6, absent: 4, cell: 176 } as const;

/** An outline: of a sculpture, or of one of the kinds nobody has sculpted. */
export interface Shape {
  beast?: string;
  /** How much longer than it was made. */
  across?: number;
  raptor?: Raptor;
  bat?: { ears: number; wide: number; long?: number };
  bustard?: number;
  pelican?: number;
  cormorant?: boolean;
  spoonbill?: boolean;
  otter?: boolean;
  shrew?: boolean;
  souslik?: boolean;
  /** The sign on the last bookmark, for those who have none of their own. */
  blank?: boolean;
  flip?: boolean;
  /** Turned on the spot, in radians. */
  lean?: number;
}

/** A bird of prey from below, in halves of its own span. */
interface Raptor {
  /** How deep the wing is, and how long the tail. */
  chord: number;
  tail: number;
  /** How far back the tips are, and whether they come to a point. */
  sweep?: number;
  sharp?: boolean;
  /** A tail cut in, or out. */
  fork?: number;
  wedge?: number;
}

/** Cells drawn in a frame: a few, so that nobody sees it being done. */
const AT_ONCE = 3;

export class Silhouettes {
  readonly texture: CanvasTexture;
  private readonly pen: CanvasRenderingContext2D;
  private readonly todo: { cell: number; shape: Shape }[];
  private busy = false;

  constructor(shapes: (Shape | null)[]) {
    const canvas = document.createElement('canvas');
    canvas.width = MARKS.across * MARKS.cell;
    canvas.height = MARKS.up * MARKS.cell;
    this.pen = canvas.getContext('2d')!;
    this.pen.fillRect(0, 0, canvas.width, canvas.height);
    this.texture = new CanvasTexture(canvas);
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.anisotropy = 4;
    this.todo = shapes.flatMap((shape, cell) => (shape ? [{ cell, shape }] : []));
  }

  get done(): boolean {
    return this.todo.length === 0 && !this.busy;
  }

  /** Cuts the next few. To be called once a frame until they are `done`. */
  step(): void {
    if (this.busy || this.todo.length === 0) return;
    this.busy = true;
    const now = this.todo.splice(0, AT_ONCE);
    Promise.all(
      now.map(async ({ cell, shape }) => this.cut(cell, shape, await points(shape)))
    ).then(
      () => {
        this.busy = false;
        this.texture.needsUpdate = true;
      },
      error => {
        this.busy = false;
        console.error(error);
      }
    );
  }

  private cut(cell: number, shape: Shape, marks: Marks | null): void {
    const { pen } = this;
    const { cell: size, across } = MARKS;
    pen.save();
    pen.beginPath();
    pen.rect((cell % across) * size, Math.floor(cell / across) * size, size, size);
    pen.clip();
    pen.translate(((cell % across) + 0.5) * size, (Math.floor(cell / across) + 0.5) * size);
    pen.fillStyle = '#fff';
    const lines = marks ? [] : outline(shape);
    const all = marks ? marks.at : lines.flat();
    const turned = (p: Point): Point => {
      const [c, s] = [Math.cos(shape.lean ?? 0), Math.sin(shape.lean ?? 0)];
      const x = p[0] * (shape.across ?? 1);
      return [(x * c - p[1] * s) * (shape.flip ? -1 : 1), x * s + p[1] * c];
    };
    // As large as the cell allows, whatever its own size: a hole is a hole.
    const edge = [Infinity, Infinity, -Infinity, -Infinity];
    for (const point of all) {
      const [x, y] = turned(point);
      edge[0] = Math.min(edge[0], x);
      edge[1] = Math.min(edge[1], y);
      edge[2] = Math.max(edge[2], x);
      edge[3] = Math.max(edge[3], y);
    }
    const room = size * 0.84;
    const scale = Math.min(room / (edge[2] - edge[0]), (room * 0.92) / (edge[3] - edge[1]));
    const put = (p: Point): Point => {
      const [x, y] = turned(p);
      return [(x - (edge[0] + edge[2]) / 2) * scale, -(y - (edge[1] + edge[3]) / 2) * scale];
    };
    if (marks) {
      const r = Math.max(1.6, marks.dab * scale);
      for (const point of marks.at) {
        const [x, y] = put(point);
        pen.beginPath();
        pen.arc(x, y, r, 0, Math.PI * 2);
        pen.fill();
      }
    }
    for (const line of lines) {
      pen.beginPath();
      line.forEach((point, i) => {
        const [x, y] = put(point);
        if (i === 0) pen.moveTo(x, y);
        else pen.lineTo(x, y);
      });
      pen.fill();
    }
    pen.restore();
  }

  dispose(): void {
    this.texture.dispose();
  }
}

interface Marks {
  at: Point[];
  dab: number;
}

/** A sculpture from the side, as the places its paint was laid on. */
async function points(shape: Shape): Promise<Marks | null> {
  if (!shape.beast) return null;
  const { position } = (await beastGeometry(shape.beast)).attributes;
  const count = Math.min(position.count, 2600);
  const at: Point[] = [];
  let long = 0;
  for (let i = 0; i < count; i += 1) {
    at.push([position.getX(i), position.getY(i)]);
    long = Math.max(long, Math.abs(position.getX(i)), Math.abs(position.getY(i)));
  }
  return { at, dab: long * 0.016 };
}

// -------------------------------------------------------------- the scissors --

/** Through its points, and round its corners. */
function soft(line: Point[], steps = 6): Point[] {
  const out: Point[] = [];
  const count = line.length;
  for (let i = 0; i < count; i += 1) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => line[(i + k + count) % count]);
    for (let k = 0; k < steps; k += 1) {
      const u = k / steps;
      out.push(
        [0, 1].map(
          j =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * u +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)
        ) as Point
      );
    }
  }
  return out;
}

const both = (line: Point[]): Point[][] => [line, line.map(([x, y]): Point => [-x, y])];
/** Half of something the same on either side of x = 0, made whole. */
const whole = (half: Point[]): Point[] => [
  ...half,
  ...half
    .slice()
    .reverse()
    .map(([x, y]): Point => [-x, y]),
];

function raptor({ chord, tail, sweep = 0, sharp, fork = 0, wedge = 0 }: Raptor): Point[][] {
  const back = (x: number): number => -sweep * x * x;
  const wing: Point[] = [
    [0, 0.14],
    [0.14, 0.15],
    [0.34, 0.22 + back(0.2)],
    [0.5, 0.21 + back(0.44)],
    ...(sharp
      ? ([
          [0.76, 0.06 + back(0.8)],
          [1, -0.16 + back(1)],
          [0.72, -0.1 + back(0.75)],
        ] as Point[])
      : ([
          [0.74, 0.14 + back(0.74)],
          [0.8, -0.04 + back(0.8)],
        ] as Point[])),
    [0.56, 0.14 - chord + back(0.5)],
    [0.3, 0.13 - chord],
    [0.1, 0.1 - chord * 0.86],
    [0, 0.02 - chord],
  ];
  const parts = both(soft(wing, 5));
  if (!sharp)
    for (let i = 0; i < 6; i += 1) {
      // The fingers.
      const a = 0.52 - i * 0.24;
      const from: Point = [0.72, 0.06 + back(0.76) - i * 0.026];
      const long = 0.3 - Math.abs(i - 1.6) * 0.03;
      parts.push(
        ...both(
          stroke(
            [
              from,
              [from[0] + Math.cos(a) * long * 0.5, from[1] + Math.sin(a) * long * 0.5 + 0.01],
              [from[0] + Math.cos(a) * long, from[1] + Math.sin(a) * long + 0.03],
            ],
            [0.07, 0.022]
          )
        )
      );
    }
  parts.push(
    soft(
      whole([
        [0, 0.4],
        [0.035, 0.34],
        [0.062, 0.27],
        [0.085, 0.1],
        [0.085, -0.16],
        [0.05, -0.3],
      ]),
      5
    )
  );
  const wide = 0.1 + tail * 0.16;
  parts.push([
    [-0.05, -0.16],
    [0.05, -0.16],
    [wide, -0.2 - tail + fork * -0.35],
    [wide * 0.5, -0.21 - tail + fork * 0.3 - wedge * 0.5],
    [0, -0.21 - tail + fork * 0.72 - wedge],
    [-wide * 0.5, -0.21 - tail + fork * 0.3 - wedge * 0.5],
    [-wide, -0.2 - tail + fork * -0.35],
  ]);
  return parts;
}

function bat({ ears, wide, long = 1 }: NonNullable<Shape['bat']>): Point[][] {
  const arch = (from: Point, to: Point, lift: number): Point[] =>
    Array.from({ length: 7 }, (_, i) => {
      const t = i / 7;
      return [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI) * lift,
      ];
    });
  const tips: Point[] = [
    [1 * long, -0.04],
    [0.74 * long, -0.34],
    [0.44 * long, -0.38],
    [0.13, -0.36],
  ];
  const wing: Point[] = [
    [0, 0.06],
    [0.1, 0.12],
    ...arch([0.1, 0.12], [0.4 * long, 0.4], -0.04),
    [0.44 * long, 0.43],
    ...arch([0.44 * long, 0.4], tips[0], 0.12),
    ...arch(tips[0], tips[1], 0.13),
    ...arch(tips[1], tips[2], 0.15),
    ...arch(tips[2], tips[3], 0.13),
    tips[3],
    [0, -0.42],
  ];
  return [
    ...both(wing),
    scallop(0, -0.06, 0.13, 0.27, 3, 0.02),
    disc(0, 0.22, 0.115),
    ...both(
      soft(
        [
          [0.02, 0.26],
          [0.05 + wide * 0.2, 0.3 + ears],
          [0.07 + wide * 0.75, 0.28 + ears * 0.72],
          [0.1, 0.22],
        ],
        5
      )
    ),
  ];
}

function legs(pairs: [Point, Point, Point][], thick: [number, number]): Point[][] {
  return pairs.flatMap(line => [
    stroke(line, thick),
    stroke(
      [line[2], [line[2][0] + 0.06, line[2][1] - 0.005], [line[2][0] + 0.13, line[2][1] - 0.01]],
      [thick[1], thick[1] * 0.5]
    ),
  ]);
}

function outline(shape: Shape): Point[][] {
  if (shape.raptor) return raptor(shape.raptor);
  if (shape.bat) return bat(shape.bat);
  if (shape.bustard !== undefined) {
    const big = shape.bustard;
    return [
      soft([
        [-0.62, 0.72],
        [-0.3, 0.98],
        [0.1, 0.98],
        [0.4, 0.82],
        [0.42, 0.6],
        [0.2, 0.42],
        [-0.15, 0.38],
        [-0.45, 0.5],
        [-0.72, 0.56],
        [-0.86, 0.74],
      ]),
      // The tail, which the great one turns up when it is pleased with itself.
      soft([
        [-0.5, 0.62],
        [-0.84, 0.6],
        [-0.98, 0.8 + 0.22 * big],
        [-0.84, 0.94 + 0.16 * big],
        [-0.45, 0.92],
      ]),
      stroke(
        [
          [0.2, 0.76],
          [0.42, 1.12],
          [0.45, 1.42],
        ],
        [0.42, 0.15 * big + 0.04]
      ),
      scallop(0.5, 1.47, 0.13, 0.1, 3, 0.02),
      stroke(
        [
          [0.56, 1.48],
          [0.68, 1.46],
          [0.78, 1.43],
        ],
        [0.07, 0.015]
      ),
      ...legs(
        [
          [
            [-0.05, 0.45],
            [-0.1, 0.22],
            [-0.02, 0.01],
          ],
          [
            [0.14, 0.45],
            [0.12, 0.22],
            [0.24, 0.01],
          ],
        ],
        [0.1, 0.045]
      ),
    ];
  }
  if (shape.pelican !== undefined)
    return [
      soft([
        [-0.95, 0.32],
        [-0.7, 0.52],
        [-0.3, 0.62],
        [0.12, 0.56],
        [0.36, 0.34],
        [0.32, 0.1],
        [0, -0.02],
        [-0.5, -0.02],
        [-0.82, 0.12],
      ]),
      stroke(
        [
          [0.16, 0.26],
          [0.4, 0.5],
          [0.18, 0.84],
          [0.3, 1.12],
        ],
        [0.36, 0.17],
        16
      ),
      scallop(0.34, 1.14, 0.16, 0.13, 3, 0.02),
      // And the bag.
      soft([
        [0.38, 1.18],
        [0.75, 1.02],
        [1.16, 0.74],
        [1.12, 0.68],
        [0.86, 0.68 - 0.06 * shape.pelican],
        [0.6, 0.76 - 0.1 * shape.pelican],
        [0.4, 0.98],
      ]),
      ...(shape.pelican
        ? [0, 1, 2].map(i =>
            stroke(
              [
                [0.26, 1.16],
                [0.16 - i * 0.02, 1.26 - i * 0.04],
                [0.04 - i * 0.03, 1.24 - i * 0.08],
              ],
              [0.06, 0.015]
            )
          )
        : []),
    ];
  if (shape.cormorant)
    return [
      soft([
        [-0.1, 1.05],
        [0.18, 0.9],
        [0.2, 0.55],
        [0.02, 0.22],
        [-0.16, 0.16],
        [-0.26, 0.4],
        [-0.24, 0.78],
      ]),
      stroke(
        [
          [-0.16, 0.34],
          [-0.3, 0.05],
          [-0.4, -0.28],
        ],
        [0.2, 0.1]
      ),
      stroke(
        [
          [0.02, 0.92],
          [0.2, 1.2],
          [0.1, 1.42],
          [0.2, 1.56],
        ],
        [0.24, 0.11],
        14
      ),
      scallop(0.24, 1.56, 0.11, 0.08, 3, 0.02),
      stroke(
        [
          [0.3, 1.57],
          [0.44, 1.56],
          [0.5, 1.51],
        ],
        [0.06, 0.02]
      ),
      // Hung out to dry.
      ...[-1, 1].map(side =>
        soft([
          [side * 0.08, 0.96],
          [side * 0.5, 1.2],
          [side * 0.74, 1.12],
          [side * 0.86, 0.72],
          [side * 0.7, 0.78],
          [side * 0.62, 0.52],
          [side * 0.46, 0.66],
          [side * 0.32, 0.46],
          [side * 0.1, 0.62],
        ])
      ),
      stroke(
        [
          [-0.75, 0.1],
          [0, 0.15],
          [0.7, 0.08],
        ],
        [0.09, 0.06]
      ),
    ];
  if (shape.spoonbill)
    return [
      soft([
        [-0.7, 0.9],
        [-0.35, 1.12],
        [0.1, 1.1],
        [0.32, 0.92],
        [0.2, 0.74],
        [-0.15, 0.66],
        [-0.5, 0.74],
      ]),
      stroke(
        [
          [0.14, 0.94],
          [0.42, 1.18],
          [0.3, 1.46],
          [0.42, 1.62],
        ],
        [0.28, 0.12],
        14
      ),
      scallop(0.45, 1.64, 0.12, 0.1, 3, 0.02),
      stroke(
        [
          [0.5, 1.64],
          [0.72, 1.44],
          [0.9, 1.22],
        ],
        [0.09, 0.05]
      ),
      scallop(0.95, 1.16, 0.1, 0.09, 3, 0.03),
      ...[0, 1].map(i =>
        stroke(
          [
            [0.38, 1.68],
            [0.24, 1.72 - i * 0.06],
            [0.12, 1.62 - i * 0.08],
          ],
          [0.06, 0.012]
        )
      ),
      ...legs(
        [
          [
            [-0.12, 0.74],
            [-0.18, 0.36],
            [-0.1, 0.01],
          ],
          [
            [0.04, 0.74],
            [0.06, 0.38],
            [0.2, 0.01],
          ],
        ],
        [0.08, 0.045]
      ),
    ];
  if (shape.otter)
    return [
      soft([
        [-0.62, 0.3],
        [-0.3, 0.46],
        [0.15, 0.44],
        [0.5, 0.5],
        [0.66, 0.66],
        [0.84, 0.66],
        [1.0, 0.52],
        [0.96, 0.42],
        [0.8, 0.38],
        [0.6, 0.2],
        [0.2, 0.14],
        [-0.3, 0.12],
        [-0.6, 0.16],
      ]),
      stroke(
        [
          [-0.5, 0.26],
          [-0.95, 0.12],
          [-1.4, 0.1],
        ],
        [0.3, 0.03]
      ),
      disc(0.7, 0.67, 0.045, 10),
      ...[-0.5, -0.24, 0.34, 0.58].map((x, i) =>
        stroke(
          [
            [x, 0.24],
            [x + (i % 2 ? 0.05 : -0.04), 0.1],
            [x + (i % 2 ? 0.14 : 0.06), 0.02],
          ],
          [0.17, 0.08]
        )
      ),
    ];
  if (shape.shrew)
    return [
      soft([
        [-0.5, 0.06],
        [-0.55, 0.26],
        [-0.3, 0.44],
        [0.05, 0.44],
        [0.34, 0.32],
        [0.66, 0.15],
        [0.84, 0.1],
        [0.62, 0.06],
        [0.2, 0.03],
      ]),
      scallop(0.24, 0.4, 0.07, 0.08, 3, 0.02),
      stroke(
        [
          [-0.48, 0.14],
          [-0.85, 0.08],
          [-1.2, 0.2],
        ],
        [0.08, 0.02]
      ),
      ...[-0.34, 0.26].map(x =>
        stroke(
          [
            [x, 0.1],
            [x + 0.03, 0],
            [x + 0.14, -0.04],
          ],
          [0.1, 0.03]
        )
      ),
    ];
  if (shape.souslik)
    return [
      soft([
        [-0.3, 0.06],
        [-0.34, 0.4],
        [-0.2, 0.8],
        [-0.1, 1.05],
        [0.1, 1.06],
        [0.2, 0.84],
        [0.26, 0.5],
        [0.24, 0.12],
        [0.1, 0],
        [-0.2, 0],
      ]),
      soft([
        [-0.14, 1.02],
        [-0.16, 1.24],
        [0.02, 1.38],
        [0.2, 1.34],
        [0.36, 1.18],
        [0.3, 1.1],
        [0.12, 1.02],
      ]),
      disc(-0.08, 1.33, 0.055, 10),
      stroke(
        [
          [0.12, 0.84],
          [0.3, 0.74],
          [0.32, 0.64],
        ],
        [0.12, 0.05]
      ),
      stroke(
        [
          [0, 0.04],
          [0.2, 0.01],
          [0.4, 0.02],
        ],
        [0.12, 0.06]
      ),
      stroke(
        [
          [-0.2, 0.08],
          [-0.5, 0.04],
          [-0.78, 0.18],
        ],
        [0.16, 0.05]
      ),
      // It stands up to see who is coming.
      ...[-0.5, -0.36, 0.5, 0.62].map((x, i) =>
        stroke(
          [
            [x, -0.02],
            [x + 0.02, 0.1],
            [x + 0.08 * (hash(i) - 0.4), 0.24],
          ],
          [0.04, 0.01]
        )
      ),
    ];
  return [star(0, 0, 1, 4, 0.34)];
}
