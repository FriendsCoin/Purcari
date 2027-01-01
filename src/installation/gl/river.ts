/**
 * The Dniester, drawn from the few dozen points the map keeps of it. Joined up they are a
 * broken line; water turns in curves, and no two of its banks are as far apart.
 */

import type { Landscape } from '../data';
import type { Projection } from '../projection';

/** Width of the Dniester here, metres. */
const WIDTH = 88;
/** How finely its line is drawn again, metres. */
const STEP = 30;

export interface Reach {
  x: number;
  z: number;
  /** From the middle to either bank. */
  half: number;
  /** Across the stream, to its left. */
  nx: number;
  nz: number;
}

type P2 = [number, number];

/** A curve through all of its points that never loops between them (centripetal Catmull–Rom). */
export function bend(points: P2[], step: number): P2[] {
  const line = points.filter(
    ([x, z], i) => !i || Math.hypot(x - points[i - 1][0], z - points[i - 1][1]) > 1e-6
  );
  if (line.length < 3) return line;
  const at = (i: number): P2 => {
    if (i >= 0 && i < line.length) return line[i];
    const [a, b] = i < 0 ? [line[0], line[1]] : [line[line.length - 1], line[line.length - 2]];
    return [2 * a[0] - b[0], 2 * a[1] - b[1]];
  };
  const out: P2[] = [line[0]];
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const gap = (p: P2, q: P2) => Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1e-6;
    const t1 = gap(a, b);
    const t2 = t1 + gap(b, c);
    const t3 = t2 + gap(c, d);
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 1; k <= n; k += 1) {
      const t = t1 + ((t2 - t1) * k) / n;
      const mix = (p: P2, q: P2, from: number, to: number): P2 => {
        const s = (t - from) / (to - from);
        return [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
      };
      const [u, v, w] = [mix(a, b, 0, t1), mix(b, c, t1, t2), mix(c, d, t2, t3)];
      out.push(mix(mix(u, v, 0, t2), mix(v, w, t1, t3), t1, t2));
    }
  }
  return out;
}

/** The river from end to end, in scene units. */
export function riverOf(p: Projection, land: Landscape): Reach[][] {
  const runs: P2[][] = [];
  for (const r of land.rivers) {
    if (r.kind !== 'river') continue;
    const line = r.pts.map(([lat, lng]): P2 => p.project(lat, lng));
    // The map cuts it where a border does. The water does not stop there.
    const before = runs.find(run => {
      const [x, z] = run[run.length - 1];
      return Math.hypot(x - line[0][0], z - line[0][1]) < 1e-3;
    });
    if (before) before.push(...line.slice(1));
    else runs.push(line);
  }
  return runs.map(run => {
    const line = bend(run, p.metresToUnits(STEP));
    return line.map(([x, z], i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // Wider by the shoals, narrower where it has cut itself a channel.
      const wide = 1 + 0.13 * Math.sin(i * 0.37) + 0.09 * Math.sin(i * 0.83 + 2);
      return {
        x,
        z,
        half: (p.metresToUnits(WIDTH) / 2) * wide,
        nx: -(b[1] - a[1]) / long,
        nz: (b[0] - a[0]) / long,
      };
    });
  });
}

/** Whether something planted at a place would stand in the river. */
export function inRiver(runs: Reach[][]) {
  const all = runs.flatMap(run => run.slice(1).map((to, i) => [run[i], to] as const));
  return (x: number, z: number) =>
    all.some(([a, b]) => {
      const reach = Math.max(a.half, b.half) * 1.08;
      if (x < Math.min(a.x, b.x) - reach || x > Math.max(a.x, b.x) + reach) return false;
      if (z < Math.min(a.z, b.z) - reach || z > Math.max(a.z, b.z) + reach) return false;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.min(
        1,
        Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))
      );
      return (
        Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < (a.half + (b.half - a.half) * t) * 1.08
      );
    });
}
