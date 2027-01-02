/**
 * The valley as a surveyor draws it: lines of equal height, from the same measured heights
 * the scenes stand on, with the river, the vines and the château. A camera of the film has
 * its point on it.
 */

import type { Landscape } from '../data';
import type { Projection } from '../projection';
import { metresTo } from './places';

/** What of the valley is on it: every camera of the film, and the river to the east. */
const SHEET = { north: 46.5365, south: 46.4995, west: 29.853, east: 29.8895 };
/** Metres from one line to the next. */
const RISE = 15;
/** Cells across and down for which the heights are taken. */
const ACROSS = 46;

export interface Survey {
  /** Its size in its own units: a hundred across. */
  width: number;
  height: number;
  /** Lines of equal height, every fourth of them heavier. */
  lines: { d: string; heavy: boolean }[];
  river: string;
  vines: string;
  to: (lat: number, lng: number) => [x: number, y: number];
}

type Point = [number, number];

/** Lines at one height through a grid of heights, whole where they can be made whole. */
export function contour(at: (x: number, y: number) => number, w: number, h: number, level: number) {
  /** Ends of the pieces, by the edge of a cell on which they lie. */
  const ends = new Map<string, { p: Point; to: string[] }>();
  const edge = (x: number, y: number, down: boolean): string | null => {
    const a = at(x, y) - level;
    const b = (down ? at(x, y + 1) : at(x + 1, y)) - level;
    if (a >= 0 === b >= 0) return null;
    const key = `${x},${y},${down ? 1 : 0}`;
    if (!ends.has(key)) {
      const t = a / (a - b);
      ends.set(key, { p: down ? [x, y + t] : [x + t, y], to: [] });
    }
    return key;
  };
  const join = (a: string, b: string) => {
    ends.get(a)!.to.push(b);
    ends.get(b)!.to.push(a);
  };
  for (let y = 0; y < h - 1; y += 1)
    for (let x = 0; x < w - 1; x += 1) {
      const on = [
        edge(x, y, false),
        edge(x + 1, y, true),
        edge(x, y + 1, false),
        edge(x, y, true),
      ].filter((e): e is string => e !== null);
      if (on.length === 2) join(on[0], on[1]);
      else if (on.length === 4) {
        join(on[0], on[1]);
        join(on[2], on[3]);
      }
    }
  const lines: Point[][] = [];
  const gone = new Set<string>();
  const walk = (from: string) => {
    const line: Point[] = [];
    let next: string | undefined = from;
    while (next !== undefined && !gone.has(next)) {
      gone.add(next);
      const e: { p: Point; to: string[] } = ends.get(next)!;
      line.push(e.p);
      next = e.to.find(k => !gone.has(k));
      if (next === undefined && line.length > 2 && e.to.includes(from)) line.push(line[0]);
    }
    if (line.length > 2) lines.push(line);
  };
  // Those that come to the edge of the sheet first, then the rings that are left.
  for (const [k, e] of ends) if (e.to.length === 1 && !gone.has(k)) walk(k);
  for (const k of ends.keys()) if (!gone.has(k)) walk(k);
  return lines;
}

const draw = (points: Point[], shut = false) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') +
  (shut ? 'Z' : '');

const plans = new WeakMap<Projection, Survey>();

export function surveyOf(projection: Projection, landscape: Landscape | null): Survey {
  const known = plans.get(projection);
  if (known) return known;
  const corner = { lat: SHEET.north, lng: SHEET.west };
  const [wide, tall] = metresTo(corner, { lat: SHEET.south, lng: SHEET.east });
  const width = 100;
  const unit = width / wide;
  const height = -tall * unit;
  const to = (lat: number, lng: number): Point => {
    const [east, north] = metresTo(corner, { lat, lng });
    return [east * unit, -north * unit];
  };
  const cell = width / ACROSS;
  const rows = Math.ceil(height / cell) + 1;
  const heights: number[] = [];
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x <= ACROSS; x += 1)
      heights.push(
        projection.metres(
          SHEET.north - ((SHEET.north - SHEET.south) * y * cell) / height,
          SHEET.west + ((SHEET.east - SHEET.west) * x) / ACROSS
        )
      );
  const at = (x: number, y: number) => heights[y * (ACROSS + 1) + x];
  const lines: Survey['lines'] = [];
  const top = Math.max(...heights);
  for (let n = 1; n * RISE < top; n += 1)
    for (const line of contour(at, ACROSS + 1, rows, n * RISE))
      lines.push({
        d: draw(line.map(([x, y]): Point => [x * cell, y * cell])),
        heavy: n % 4 === 0,
      });
  const plan: Survey = {
    width,
    height,
    lines,
    river: (landscape?.rivers ?? [])
      .filter(r => r.kind === 'river')
      .map(r => draw(r.pts.map(([lat, lng]) => to(lat, lng))))
      .join(''),
    vines: (landscape?.vineyards ?? [])
      .map(v =>
        draw(
          v.pts.map(([lat, lng]) => to(lat, lng)),
          true
        )
      )
      .join(''),
    to,
  };
  plans.set(projection, plan);
  return plan;
}
