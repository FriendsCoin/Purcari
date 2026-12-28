/**
 * The measuring glass: one outline, turned on its axis. The shader that refracts
 * the dawn through it, the records inside it and the words beside it all read the
 * same curve.
 */

type P = [r: number, y: number];

/** Foot, stem and the outside of the bowl, from the table up. */
const OUTER: P[] = [
  [6.2, 0],
  [6.42, 0.12],
  [6.1, 0.26],
  [4, 0.52],
  [2, 0.92],
  [0.95, 1.6],
  [0.52, 2.9],
  [0.4, 4.6],
  [0.4, 6.6],
  [0.52, 8.1],
  [1.1, 9.1],
  [2.6, 9.9],
  [4.7, 11.2],
  [6.6, 13.5],
  [7.7, 16.4],
  [7.85, 19.4],
  [7.4, 22.6],
  [6.75, 25.4],
  [6.44, 26.7],
  [6.38, 26.82],
  [6.29, 26.87],
];
/** The inside, from the rim down. */
const INNER: P[] = [
  [6.29, 26.87],
  [6.2, 26.82],
  [6.15, 26.7],
  [6.48, 25.4],
  [7.12, 22.6],
  [7.57, 19.4],
  [7.42, 16.45],
  [6.3, 13.75],
  [4.45, 11.6],
  [2.4, 10.45],
  [0, 10],
];

export const GLASS = { height: 26.9, reach: 8.1, bottom: 10, perPoint: 4.2 };
/** Height of the wine for an index value: linear, from the bottom of the bowl. */
export const levelOf = (shannon: number) => GLASS.bottom + shannon * GLASS.perPoint;

function smoothed(points: P[], steps = 7): P[] {
  const out: P[] = [];
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      const f = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([Math.max(0, f(0)), f(1)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

const inner = smoothed(INNER);
const outer = smoothed(OUTER);

/** Inside radius of the bowl at a height. */
export function innerRadius(y: number): number {
  for (let i = 0; i + 1 < inner.length; i += 1) {
    const [r0, y0] = inner[i];
    const [r1, y1] = inner[i + 1];
    if (y <= y0 && y >= y1) return r0 + ((r1 - r0) * (y0 - y)) / (y0 - y1 || 1);
  }
  return 0;
}

export const FIELD = { w: 224, h: 736, r: 8.6, y0: -0.6, y1: 27.6 };

/**
 * Which way the outline faces at each of its points, leaning on both neighbours. The
 * outline is made of straight pieces, and light bent by those comes out in stripes.
 */
function facing(shape: P[]): P[] {
  return shape.map((_, i) => {
    const [ar, ay] = shape[Math.max(0, i - 1)];
    const [br, by] = shape[Math.min(shape.length - 1, i + 1)];
    const long = Math.hypot(br - ar, by - ay) || 1;
    return [(by - ay) / long, -(br - ar) / long];
  });
}

/**
 * Over the half-plane the outline is drawn in: signed distance to the glass, to the
 * hollow of the bowl, and (last two) which way the nearest wall of the glass faces.
 */
export function glassField(): Float32Array {
  const { w, h, r: R, y0, y1 } = FIELD;
  const solid: P[] = [[0, 0], ...outer, ...inner];
  const hollow: P[] = [...inner, [0, GLASS.height]];
  const out = new Float32Array(w * h * 4);
  const normal = facing(solid);
  /** Where the last measured point was nearest to. */
  let piece = 0;
  let share = 0;
  const measure = (shape: P[], r: number, y: number) => {
    let best = 1e9;
    let inside = false;
    for (let i = 0; i < shape.length; i += 1) {
      const [ar, ay] = shape[i];
      const [br, by] = shape[(i + 1) % shape.length];
      if (ay > y !== by > y && r < ((br - ar) * (y - ay)) / (by - ay) + ar) inside = !inside;
      // The axis closes the shape but is not a surface.
      if (ar < 1e-4 && br < 1e-4) continue;
      const dr = br - ar;
      const dy = by - ay;
      const t = Math.min(
        1,
        Math.max(0, ((r - ar) * dr + (y - ay) * dy) / (dr * dr + dy * dy || 1))
      );
      const er = r - ar - dr * t;
      const ey = y - ay - dy * t;
      const far = er * er + ey * ey;
      if (far < best) {
        best = far;
        piece = i;
        share = t;
      }
    }
    return Math.sqrt(best) * (inside ? -1 : 1);
  };
  // Exact near a surface; further out a coarse distance is as good a stride.
  const STEP = 8;
  const W = w / STEP + 1;
  const H = h / STEP + 1;
  const rough = new Float32Array(W * H * 2);
  const at = (i: number, j: number): P => [Math.max(1e-3, (i / w) * R), y0 + (j / h) * (y1 - y0)];
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      const [r, y] = at(i * STEP, j * STEP);
      rough[(j * W + i) * 2] = measure(solid, r, y);
      rough[(j * W + i) * 2 + 1] = measure(hollow, r, y);
    }
  }
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const [r, y] = at(i + 0.5, j + 0.5);
      const u = (i + 0.5) / STEP;
      const v = (j + 0.5) / STEP;
      const [i0, j0] = [Math.floor(u), Math.floor(v)];
      const [fu, fv] = [u - i0, v - j0];
      for (const [c, shape] of [solid, hollow].entries()) {
        const q = (di: number, dj: number) => rough[((j0 + dj) * W + i0 + di) * 2 + c];
        const near =
          (q(0, 0) * (1 - fu) + q(1, 0) * fu) * (1 - fv) + (q(0, 1) * (1 - fu) + q(1, 1) * fu) * fv;
        const k = (j * w + i) * 4;
        out[k + c] = Math.abs(near) < 0.55 ? measure(shape, r, y) : near;
        if (c === 0 && Math.abs(near) < 0.55) {
          const [a, b] = [normal[piece], normal[(piece + 1) % normal.length]];
          out[k + 2] = a[0] + (b[0] - a[0]) * share;
          out[k + 3] = a[1] + (b[1] - a[1]) * share;
        }
      }
    }
  }
  return out;
}
