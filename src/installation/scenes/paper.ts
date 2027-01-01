import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { hash } from './callSky';

/**
 * Scissors and card: what the pop-ups of Chapter VIII are cut out of.
 *
 * Every piece is an outline, filled flat and given the thickness of a sheet of
 * card, so that it has an edge for the lamp to catch. Pieces glued on one another
 * are a board; a board stands on a hinge across the page and folds down on it.
 */
export type Point = [x: number, y: number];

/** What a piece is painted as. The shader has a brush for each. */
export enum Paint {
  Wash = 0,
  Wood = 1,
  Leaf = 2,
  /** Lit from behind once it is dark. */
  Window = 3,
  Water = 4,
  Stone = 5,
}

/** Thickness of a sheet, and how far one that is glued on another stands off it. */
const SHEET = 0.03;
/** How wide the light lies along a cut. */
const EDGE = 0.02;
/** Everything goes a little way into the page, which is not flat at the fold. */
export const ROOT = -0.16;

/** The colour where the piece touches the ground, and at its top. */
type Tones = string | [low: string, high: string];

interface Board {
  /** Where on the page its hinge is. */
  z: number;
  /** 0 for the first to stand up, 1 for the last. */
  lag?: number;
  /** How far it slides from side to side by itself, and up and down. */
  slide?: number;
  bob?: number;
}

export class Cutter {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tone: number[] = [];
  private readonly hinge: number[] = [];
  private readonly index: number[] = [];
  private board: Required<Board> = { z: 0, lag: 0, slide: 0, bob: 0 };
  private layer = 0;

  /** Starts a board. What is cut next is glued on it, each piece over the last. */
  on(board: Board): this {
    this.board = { lag: 0, slide: 0, bob: 0, ...board };
    this.layer = 0;
    return this;
  }

  /** `same` keeps the piece in the layer of the one before it. */
  cut(outline: Point[], tones: Tones, paint = Paint.Wash, same = false): this {
    if (!same) this.layer += 1;
    const [low, high] = (typeof tones === 'string' ? [tones, tones] : tones).map(
      tone => new Color(tone)
    );
    const line = outline.map(([x, y]) => new Vector2(x, y));
    if (ShapeUtils.area(line) < 0) line.reverse();
    const ys = line.map(p => p.y);
    const foot = Math.max(0, Math.min(...ys));
    const tall = Math.max(1e-3, Math.max(...ys) - foot);
    const z = this.layer * SHEET * 0.85;
    const mixed = new Color();
    const put = (p: Vector2, depth: number, nx: number, ny: number, nz: number): number => {
      this.position.push(p.x, p.y, depth);
      this.normal.push(nx, ny, nz);
      mixed.copy(low).lerp(high, Math.max(0, (p.y - foot) / tall));
      // The cut edge is the card itself, whatever its face was painted.
      this.tone.push(mixed.r, mixed.g, mixed.b, nz > 0.5 ? paint : -1);
      this.hinge.push(this.board.z, this.board.lag, this.board.slide, this.board.bob);
      return this.position.length / 3 - 1;
    };

    const face = line.map(p => put(p, z, 0, 0, 1));
    for (const [a, b, c] of ShapeUtils.triangulateShape(line, []))
      this.index.push(face[a], face[b], face[c]);
    this.bevel(line, z, put);
    for (let i = 0; i < line.length; i += 1) {
      const a = line[i];
      const b = line[(i + 1) % line.length];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      // Nobody sees the underside of a board.
      if (length < 1e-4 || (a.y < ROOT + 0.01 && b.y < ROOT + 0.01)) continue;
      const nx = (b.y - a.y) / length;
      const ny = (a.x - b.x) / length;
      const [p, q] = [put(a, z, nx, ny, 0), put(b, z, nx, ny, 0)];
      const [r, s] = [put(a, z - SHEET, nx, ny, 0), put(b, z - SHEET, nx, ny, 0)];
      this.index.push(p, r, q, q, r, s);
    }
    return this;
  }

  /**
   * The edge the scissors leave: a strip along the outline that faces a little
   * outward, so that the lamp finds it on one side and misses it on the other.
   */
  private bevel(
    line: Vector2[],
    z: number,
    put: (p: Vector2, depth: number, nx: number, ny: number, nz: number) => number
  ): void {
    const count = line.length;
    const out = line.map((_, i) => {
      const before = line[(i + count - 1) % count];
      const after = line[(i + 1) % count];
      const way = new Vector2(after.y - before.y, before.x - after.x);
      return way.lengthSq() < 1e-10 ? way.set(0, 1) : way.normalize();
    });
    const strip = line.map((p, i) => [
      put(p, z + 0.003, out[i].x * 0.8, out[i].y * 0.8, 0.6),
      put(
        p.clone().addScaledVector(out[i], -EDGE),
        z + 0.003,
        out[i].x * 0.1,
        out[i].y * 0.1,
        0.995
      ),
    ]);
    for (let i = 0; i < count; i += 1) {
      const [a, b] = strip[i];
      const [c, d] = strip[(i + 1) % count];
      this.index.push(a, c, b, b, c, d);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    const floats = (list: number[], size: number): BufferAttribute =>
      new BufferAttribute(new Float32Array(list), size);
    geometry.setAttribute('position', floats(this.position, 3));
    geometry.setAttribute('normal', floats(this.normal, 3));
    geometry.setAttribute('aTone', floats(this.tone, 4));
    geometry.setAttribute('aHinge', floats(this.hinge, 4));
    geometry.setIndex(this.index);
    return geometry;
  }
}

// ------------------------------------------------------------- the outlines --

const TAU = Math.PI * 2;

/** A round thing with a scalloped edge: a crown of leaves, a cloud, a flower. */
export function scallop(
  x: number,
  y: number,
  rx: number,
  ry: number,
  lobes: number,
  deep = 0.16,
  seed = 1
): Point[] {
  const steps = lobes * 7;
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * TAU;
    const lobe = Math.abs(Math.sin((a * lobes) / 2));
    const own = 0.86 + 0.28 * hash(Math.floor((i / steps) * lobes) * 3.7 + seed);
    const r = 1 - deep + deep * lobe ** 0.7 * own * 1.5;
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  });
}

export function disc(x: number, y: number, r: number, steps = 28): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * TAU;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

export function star(x: number, y: number, r: number, points = 5, inner = 0.42): Point[] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const far = i % 2 ? r * inner : r;
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  });
}

/** The moon, `full` 0..1 of it. */
export function moon(x: number, y: number, r: number, full: number): Point[] {
  if (full > 0.97) return disc(x, y, r);
  const outer: Point[] = [];
  const inner: Point[] = [];
  for (let i = 0; i <= 18; i += 1) {
    const a = Math.PI / 2 - (i / 18) * Math.PI;
    outer.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    inner.unshift([x + Math.cos(a) * r * (1 - full * 2), y + Math.sin(a) * r]);
  }
  return [...outer, ...inner.slice(1, -1)];
}

/** Ground from `from` to `to`, as high as `height` says. */
export function ridge(
  from: number,
  to: number,
  height: (x: number) => number,
  steps = 34
): Point[] {
  const line: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = from + ((to - from) * i) / steps;
    line.push([x, height(x)]);
  }
  return [[from, ROOT], ...line, [to, ROOT]];
}

/** A crest of scallops, as a stage carpenter makes the sea. */
export function crests(from: number, to: number, y: number, tall: number, each: number): Point[] {
  const count = Math.round((to - from) / each);
  return ridge(
    from,
    to,
    x => {
      const t = ((x - from) / (to - from)) * count;
      return y + tall * (1 - Math.abs(Math.sin(t * Math.PI)) ** 0.75);
    },
    count * 8
  );
}

/** A tapering stroke along a bent line: a trunk, a bough, a stalk, a blade. */
export function stroke(line: Point[], thick: [number, number], steps = 9): Point[] {
  const along = (t: number): Point => {
    const at = t * (line.length - 1);
    const i = Math.min(line.length - 2, Math.floor(at));
    const u = at - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      k => line[Math.max(0, Math.min(line.length - 1, i + k))]
    );
    // Catmull-Rom, which goes through the points it is given.
    return [0, 1].map(
      k =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * u +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)
    ) as Point;
  };
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const [x, y] = along(t);
    const [x0, y0] = along(Math.max(0, t - 0.02));
    const [x1, y1] = along(Math.min(1, t + 0.02));
    const length = Math.hypot(x1 - x0, y1 - y0) || 1;
    const half = (thick[0] + (thick[1] - thick[0]) * t) / 2;
    const [nx, ny] = [(-(y1 - y0) / length) * half, ((x1 - x0) / length) * half];
    left.push([x + nx, y + ny]);
    right.unshift([x - nx, y - ny]);
  }
  return [...left, ...right];
}

/** A strip of blades, no two alike. */
export function blades(from: number, to: number, tall: number, seed = 1, wide = 0.085): Point[] {
  const count = Math.max(2, Math.round((to - from) / wide));
  const line: Point[] = [[from, ROOT]];
  for (let i = 0; i < count; i += 1) {
    const x = from + ((to - from) * i) / count;
    const s = hash(i * 2.31 + seed * 7.7);
    const edge = Math.min(1, Math.min(i + 1, count - i) / 4);
    const lean = (hash(i * 5.17 + seed) - 0.5) * wide * 2.4;
    const top = tall * (0.45 + 0.6 * s) * (0.45 + 0.55 * edge);
    line.push(
      [x, tall * 0.1],
      [x + wide * 0.32 + lean * 0.4, top * 0.62],
      [x + wide * 0.5 + lean, top]
    );
    line.push([x + wide * 0.66 + lean * 0.45, top * 0.58]);
  }
  line.push([to, tall * 0.1], [to, ROOT]);
  return line;
}

/** A fir, in tiers. */
export function fir(x: number, tall: number, wide: number, tiers = 5): Point[] {
  const right: Point[] = [];
  const foot = tall * 0.12;
  for (let i = 0; i < tiers; i += 1) {
    const t = i / tiers;
    const y = tall - (tall - foot) * ((i + 1) / tiers) ** 0.95;
    const half = (wide / 2) * (0.24 + 0.76 * ((i + 1) / tiers));
    right.push([half * 0.94, y + tall * 0.018], [half, y]);
    right.push([half * 0.62, y + tall * 0.028]);
    if (i < tiers - 1) right.push([(wide / 2) * (0.12 + 0.42 * t), y + tall * 0.03]);
  }
  const mirrored = right.map(([a, b]): Point => [x - a, b]).reverse();
  return [[x, tall], ...right.map(([a, b]): Point => [x + a, b]), ...mirrored];
}

/** Broken stone: a ridge that changes its mind. */
export function crag(
  from: number,
  to: number,
  height: (t: number) => number,
  seed: number,
  steps = 11
): Point[] {
  const line: Point[] = [[from, ROOT]];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const nudge = i === 0 || i === steps ? 0 : (hash(i * 4.1 + seed) - 0.5) / steps;
    const x = from + (to - from) * (t + nudge * 0.8);
    const y = Math.max(0, height(t) * (0.86 + 0.28 * hash(i * 2.7 + seed * 3.1)));
    line.push([x, y]);
    // A ledge now and then.
    if (hash(i * 6.3 + seed) > 0.5 && i < steps) line.push([x + ((to - from) / steps) * 0.42, y]);
  }
  line.push([to, ROOT]);
  return line;
}

/** A leaf lying along a bearing, `a` in radians. */
export function leaf(x: number, y: number, a: number, long: number, wide: number): Point[] {
  const out: Point[] = [];
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const put = (u: number, v: number): void => {
    out.push([x + u * c - v * s, y + u * s + v * c]);
  };
  for (let i = 0; i <= 7; i += 1) put((i / 7) * long, Math.sin((i / 7) * Math.PI) ** 0.8 * wide);
  for (let i = 6; i > 0; i -= 1) put((i / 7) * long, -(Math.sin((i / 7) * Math.PI) ** 0.8) * wide);
  return out;
}

export function box(x0: number, y0: number, x1: number, y1: number): Point[] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

/** The same outline, elsewhere, larger, or turned over. */
export function moved(line: Point[], x: number, y: number, size = 1, flip = false): Point[] {
  return line.map(([a, b]) => [x + a * size * (flip ? -1 : 1), y + b * size]);
}
