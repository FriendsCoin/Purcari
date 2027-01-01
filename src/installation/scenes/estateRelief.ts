import {
  chart,
  Ground,
  type GroundKind,
  type Corner,
  HOUSE,
  PLOTS,
  PONDS,
  RIVER,
  SHEET,
  WAYS,
} from '../data/estate';
import { elevationAtLonLat } from '../data/terrain';
import { clamp } from './ChapterBase';

/**
 * The shape of the land and what lies on it, worked out once, on the spot.
 *
 * Everything in the painting of the estate stands on this: the ground is a sheet
 * laid over `relief`, and the painter and the planter both ask `Tract` what is
 * growing at a place and which way its rows run.
 */

/** The land as far as it is modelled, in scene units. It rolls out of sight before the edge. */
export const LAND = { west: -150, east: 150, far: -150, near: 100 } as const;

const STEP = 1;
const COLS = (LAND.east - LAND.west) / STEP + 1;
const ROWS = (LAND.near - LAND.far) / STEP + 1;

/**
 * Three times as steep as it is. From the ponds to the plateau the ground climbs
 * a hundred and thirty metres in three kilometres, which is a hill to anybody
 * who walks it and nothing at all to somebody looking down from the air.
 */
const STEEP = 3 / 30;

/**
 * And the far end of it is tipped up toward the visitor, the way the painters of
 * mountain panoramas have always done it: seen truly, the plateau would be a
 * line, and two of the eight cameras stand on it. Past the last of them the land
 * bows and is gone, and that is the horizon.
 */
const TIPPED = { from: 30, to: -53, by: 12 };
const BROW = -74;

const heights = build();

function build(): Float32Array {
  const raw = new Float32Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r += 1) {
    const lat =
      SHEET.north + (chart.py(LAND.far + r * STEP) / SHEET.height) * (SHEET.south - SHEET.north);
    for (let c = 0; c < COLS; c += 1) {
      const lon =
        SHEET.west + (chart.px(LAND.west + c * STEP) / SHEET.width) * (SHEET.east - SHEET.west);
      raw[r * COLS + c] = elevationAtLonLat(lon, lat);
    }
  }
  // The survey is a sample every seventy metres, in whole metres. Left alone it
  // is a ground of facets.
  smooth(raw, 3);
  smooth(raw, 2);
  for (let r = 0; r < ROWS; r += 1) {
    const z = LAND.far + r * STEP;
    const up = TIPPED.by * (clamp(TIPPED.from - z, 0, 200) / (TIPPED.from - TIPPED.to)) ** 2;
    const over = Math.max(0, BROW - z);
    for (let c = 0; c < COLS; c += 1)
      raw[r * COLS + c] = raw[r * COLS + c] * STEEP + up - over * over * 0.045;
  }
  // The house was given a level place to stand, as houses on hills are.
  const hx = chart.x(HOUSE.at[0]) + 1.2;
  const hz = chart.z(HOUSE.at[1]) + 1;
  const level =
    raw[Math.round((hz - LAND.far) / STEP) * COLS + Math.round((hx - LAND.west) / STEP)];
  for (let r = 0; r < ROWS; r += 1)
    for (let c = 0; c < COLS; c += 1) {
      const away = Math.hypot((LAND.west + c * STEP - hx) * 0.8, LAND.far + r * STEP - hz);
      const t = clamp((13 - away) / 6, 0, 1);
      raw[r * COLS + c] += (level - raw[r * COLS + c]) * t * t * (3 - 2 * t);
    }
  return raw;
}

function smooth(field: Float32Array, reach: number): void {
  const line = new Float32Array(Math.max(COLS, ROWS));
  const pass = (length: number, at: (i: number) => number): void => {
    for (let i = 0; i < length; i += 1) line[i] = field[at(i)];
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      let weight = 0;
      for (let k = -reach; k <= reach; k += 1) {
        const w = reach + 1 - Math.abs(k);
        sum += line[clamp(i + k, 0, length - 1)] * w;
        weight += w;
      }
      field[at(i)] = sum / weight;
    }
  };
  for (let r = 0; r < ROWS; r += 1) pass(COLS, i => r * COLS + i);
  for (let c = 0; c < COLS; c += 1) pass(ROWS, i => i * COLS + c);
}

/** Height of the ground at a place, in scene units. */
export function relief(x: number, z: number): number {
  const u = clamp((x - LAND.west) / STEP, 0, COLS - 1.001);
  const v = clamp((z - LAND.far) / STEP, 0, ROWS - 1.001);
  const c = Math.floor(u);
  const r = Math.floor(v);
  const at = r * COLS + c;
  const top = heights[at] + (heights[at + 1] - heights[at]) * (u - c);
  const low = heights[at + COLS] + (heights[at + COLS + 1] - heights[at + COLS]) * (u - c);
  return top + (low - top) * (v - r);
}

/** The heights as they are, for whoever wants them as a picture. */
export const reliefGrid = { cols: COLS, rows: ROWS, heights };

// ---------------------------------------------------------------- the tract --

/** A cell of the tract: five metres of ground. */
const CELL = 3;
const WIDE = SHEET.width / CELL;
const DEEP = SHEET.height / CELL;

/**
 * What is where, as a picture: in red the kind of ground, in green the way its
 * rows run, in blue a number that is the same all over one plot. Row 0 is north.
 */
export class Tract {
  readonly width = WIDE;
  readonly height = DEEP;
  readonly data = new Uint8Array(WIDE * DEEP * 4);

  constructor() {
    PLOTS.forEach((plot, i) => this.fill(plot.corners, plot.kind, plot.along, (i * 97 + 41) % 251));
    // Willows and poplars down both banks.
    this.stroke(RIVER.line, RIVER.width + 190, Ground.Belt);
    for (const plot of PLOTS)
      if (plot.kind === Ground.Sand && plot.corners[0][0] < 3290 && plot.corners[0][0] > 2990)
        this.fill(plot.corners, plot.kind, plot.along, 90);
    for (const way of WAYS) if (!way.hedge) this.stroke(way.line, way.width, Ground.Road);
    this.stroke(RIVER.line, RIVER.width, Ground.Water);
    for (const pond of PONDS) this.fill(pond, Ground.Water, 0, 0);
  }

  /** What there is at a pixel of the picture. */
  kindAt(px: number, py: number): GroundKind {
    const x = clamp(Math.floor(px / CELL), 0, WIDE - 1);
    const y = clamp(Math.floor(py / CELL), 0, DEEP - 1);
    return this.data[(y * WIDE + x) * 4] as GroundKind;
  }

  private put(x: number, y: number, kind: number, along: number, tone: number): void {
    if (x < 0 || y < 0 || x >= WIDE || y >= DEEP) return;
    const at = (y * WIDE + x) * 4;
    this.data[at] = kind;
    this.data[at + 1] = along;
    this.data[at + 2] = tone;
    this.data[at + 3] = 255;
  }

  private fill(corners: Corner[], kind: number, along: number, tone: number): void {
    const turn = halfTurn(along);
    const ys = corners.map(c => c[1] / CELL);
    const last = Math.min(DEEP - 1, Math.ceil(Math.max(...ys)));
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= last; y += 1) {
      const cuts = crossings(corners, (y + 0.5) * CELL).map(x => x / CELL);
      for (let i = 0; i + 1 < cuts.length; i += 2)
        for (let x = Math.ceil(cuts[i] - 0.5); x <= cuts[i + 1] - 0.5; x += 1)
          this.put(x, y, kind, turn, tone);
    }
  }

  private stroke(line: Corner[], width: number, kind: number): void {
    const half = width / CELL / 2;
    const disc = (px: number, py: number, along: number): void => {
      const turn = halfTurn(along);
      const cx = px / CELL;
      const cy = py / CELL;
      const reach = Math.max(0.72, half);
      for (let y = Math.floor(cy - reach); y <= cy + reach; y += 1)
        for (let x = Math.floor(cx - reach); x <= cx + reach; x += 1)
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= reach * reach)
            this.put(x, y, kind, turn, 128);
    };
    if (half < 4) {
      walk(line, CELL * 0.5, (px, py, dx, dy) => disc(px, py, Math.atan2(dy, dx)));
      return;
    }
    // A river is a board from one bend to the next, and a round of itself at each.
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      const along = Math.atan2(by - ay, bx - ax);
      const ox = (-Math.sin(along) * width) / 2;
      const oy = (Math.cos(along) * width) / 2;
      disc(ax, ay, along);
      const board: Corner[] = [
        [ax + ox, ay + oy],
        [bx + ox, by + oy],
        [bx - ox, by - oy],
        [ax - ox, ay - oy],
      ];
      this.fill(board, kind, along, 128);
      disc(bx, by, along);
    }
  }
}

/** Which way something runs, in a byte. There and back are the same way. */
function halfTurn(along: number): number {
  return Math.round((((along % Math.PI) + Math.PI) % Math.PI) * (255 / Math.PI));
}

/** Where a line of latitude goes in and out of a plot, from left to right. */
function crossings(corners: Corner[], y: number): number[] {
  const cuts: number[] = [];
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    if (ay <= y === by <= y) return;
    cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  });
  return cuts.sort((a, b) => a - b);
}

/** Steps along a line, `every` pixels, with the way it is going. */
export function walk(
  line: Corner[],
  every: number,
  visit: (px: number, py: number, dx: number, dy: number, gone: number) => void
): void {
  let left = 0;
  let gone = 0;
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [ax, ay] = line[i];
    const dx = line[i + 1][0] - ax;
    const dy = line[i + 1][1] - ay;
    const length = Math.hypot(dx, dy);
    for (let at = left; at < length; at += every)
      visit(ax + (dx / length) * at, ay + (dy / length) * at, dx / length, dy / length, gone + at);
    left = (((left - length) % every) + every) % every;
    gone += length;
  }
}

/**
 * The rows of a plot, `apart` pixels from one another: each as the stretches of
 * it that lie inside, in a frame that runs along them.
 */
export function rows(
  corners: Corner[],
  along: number,
  apart: number,
  visit: (from: Corner, to: Corner, row: number) => void
): void {
  const c = Math.cos(along);
  const s = Math.sin(along);
  const turned = corners.map(([x, y]) => [x * c + y * s, y * c - x * s] as Corner);
  const vs = turned.map(p => p[1]);
  const back = (u: number, v: number): Corner => [u * c - v * s, u * s + v * c];
  const last = Math.floor(Math.max(...vs) / apart);
  for (let row = Math.ceil(Math.min(...vs) / apart); row <= last; row += 1) {
    const v = row * apart + 0.01;
    const cuts = crossings(turned, v);
    for (let i = 0; i + 1 < cuts.length; i += 2) visit(back(cuts[i], v), back(cuts[i + 1], v), row);
  }
}
