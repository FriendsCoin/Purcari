/**
 * The record of the summer as a thing: a plate of cast glass as wide as a house, with a
 * groove for every day, a lip cut into ninety-six flats, a quarter of an hour each, and an
 * eye through the middle. The colours of the days lie deep in it, so that what was recorded,
 * raised on its face, bends them as a lens does. It stands there clear before the summer is
 * poured into it, and the glass runs hot where the day is being poured.
 *
 * Everything is built lying down, round its own axis, and tipped up as a whole.
 */

import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Archive } from '../data';
import { SEASON, hourAngle, seasonDish } from '../layouts';
import { reliefOf } from '../relief';
import { LAKE_MOON } from '../world';

/** How far the colours lie under the face, and how thick the glass is at its lip. */
export const PLATE = { deep: 1.7, thick: 3.6, lip: 2.7, eye: 1.7, flats: 96 };

const SPAN = SEASON.outer - SEASON.inner;

/** Runs a grid of heights through a small blur, out from the middle and round the clock. */
function soften(grid: Float32Array, around: number, rings: number, times: number) {
  const next = new Float32Array(grid.length);
  for (let t = 0; t < times; t += 1) {
    for (let j = 0; j < rings; j += 1) {
      const [a, b] = [Math.max(0, j - 1) * around, Math.min(rings - 1, j + 1) * around];
      for (let i = 0; i < around; i += 1) {
        const k = j * around + i;
        const side = grid[j * around + ((i + 1) % around)] + grid[j * around + ((i || around) - 1)];
        next[k] = grid[k] * 0.36 + (grid[a + i] + grid[b + i]) * 0.22 + side * 0.1;
      }
    }
    grid.set(next);
  }
}

/**
 * The face: rings about the axis, raised where something was recorded. `aAt` is the hour
 * (0–1), the days gone by since the first midnight, and how high the glass is raised there.
 */
export function faceOf(archive: Archive, fine: boolean) {
  const { days } = archive.meta;
  const AROUND = fine ? 288 : 192;
  const PER_DAY = 2;
  const relief = reliefOf(archive);
  // A little past the first day and the last, under the eye's lip and the outer one.
  const [from, to] = [-1, days + 1];
  const rings = (to - from) * PER_DAY + 1;
  const high = new Float32Array(rings * AROUND);
  for (let j = 0; j < rings; j += 1) {
    const day = from + j / PER_DAY;
    // Towards both lips the glass lies flat.
    const inside = Math.min(1, Math.max(0, day + 0.5), Math.max(0, days + 0.5 - day));
    for (let i = 0; i < AROUND; i += 1)
      high[j * AROUND + i] = relief.at((i / AROUND) * 1440, day) * inside;
  }
  // Glass has no corners in it: the light sees the hills smoother than they are.
  const smooth = high.slice();
  soften(smooth, AROUND, rings, 3);

  const row = AROUND + 1;
  const pos = new Float32Array(rings * row * 3);
  const nor = new Float32Array(rings * row * 3);
  const at = new Float32Array(rings * row * 3);
  const index: number[] = [];
  const n = new Vector3();
  const radius = (j: number) => SEASON.inner + ((from + j / PER_DAY) / days) * SPAN;
  for (let j = 0; j < rings; j += 1) {
    const r = radius(j);
    const [j0, j1] = [Math.max(0, j - 1), Math.min(rings - 1, j + 1)];
    for (let i = 0; i <= AROUND; i += 1) {
      const [k, w] = [j * row + i, i % AROUND];
      const a = hourAngle((i / AROUND) * 1440);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const raised = high[j * AROUND + w];
      pos.set([cos * r, seasonDish(r) + raised * SEASON.swell, sin * r], k * 3);
      const outward =
        (seasonDish(radius(j1)) - seasonDish(radius(j0))) / (radius(j1) - radius(j0)) +
        ((smooth[j1 * AROUND + w] - smooth[j0 * AROUND + w]) * SEASON.swell) /
          (radius(j1) - radius(j0));
      const onward =
        ((smooth[j * AROUND + ((w + 1) % AROUND)] - smooth[j * AROUND + ((w || AROUND) - 1)]) *
          SEASON.swell) /
        ((4 * Math.PI * r) / AROUND);
      n.set(-outward * cos + onward * sin, 1, -outward * sin - onward * cos).normalize();
      n.toArray(nor, k * 3);
      at.set([i / AROUND, from + j / PER_DAY, smooth[j * AROUND + w]], k * 3);
      if (i < AROUND && j < rings - 1) index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('aAt', new BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

/**
 * The two lips: rings with a rounded section, the outer one cut into flats. `aLip` is the
 * hour (0–1), the way round the section (0 at the face, 1 at the back) and 1 for the outer.
 */
export function lipsOf(fine: boolean) {
  const pos: number[] = [];
  const nor: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const AROUND = PLATE.flats * (fine ? 4 : 2);
  const STEPS = fine ? 14 : 8;
  for (const outer of [true, false]) {
    const base = pos.length / 3;
    const [r0, wide] = outer ? [SEASON.outer, PLATE.lip] : [SEASON.inner, -PLATE.eye];
    const [top, half] = [seasonDish(r0) + 0.22, PLATE.thick / 2];
    for (let i = 0; i <= AROUND; i += 1) {
      const a = hourAngle((i / AROUND) * 1440);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      for (let j = 0; j <= STEPS; j += 1) {
        // From the face over the edge to the back: a rounded, slightly squared section.
        const t = (j / STEPS) * Math.PI;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const [x, y] = [Math.sign(s) * Math.abs(s) ** 0.8, Math.sign(c) * Math.abs(c) ** 0.8];
        const r = r0 + x * wide;
        pos.push(cos * r, top - half + y * half, sin * r);
        const [nx, ny] = [s * Math.sign(wide), (c * Math.abs(wide)) / half];
        const l = Math.hypot(nx, ny);
        nor.push((cos * nx) / l, ny / l, (sin * nx) / l);
        at.push(i / AROUND, j / STEPS, outer ? 1 : 0);
        if (i < AROUND && j < STEPS) {
          const k = base + i * (STEPS + 1) + j;
          const up = k + STEPS + 1;
          if (outer) index.push(k, up, k + 1, k + 1, up, up + 1);
          else index.push(k, k + 1, up, k + 1, up + 1, up);
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aLip', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

/**
 * What the glass has round it: the lake below, the mist along its far side, the night, the
 * moon where it hangs, and before it, out of the picture, two tall lights to see it by.
 */
export const ROOM = /* glsl */ `
  float pane(vec3 d, vec3 to, vec3 up, vec2 half_, float soft){
    vec3 side = normalize(cross(up, to)), top = cross(to, side);
    float z = dot(d, to);
    vec2 p = abs(vec2(dot(d, side), dot(d, top)) / max(z, 1e-3)) - half_;
    return step(0.0, z) * smoothstep(soft, -soft, p.x) * smoothstep(soft, -soft, p.y);
  }
  vec3 room(vec3 d){
    vec3 c = mix(vec3(0.04, 0.055, 0.12), vec3(0.008, 0.012, 0.034), smoothstep(0.0, 0.6, d.y));
    c = mix(vec3(0.004, 0.006, 0.016), c, smoothstep(-0.2, 0.02, d.y));
    float m = max(dot(d, vec3(${LAKE_MOON.toArray()
      .map(x => x.toFixed(4))
      .join(', ')})), 0.0);
    c += vec3(0.78, 0.86, 1.0) * (pow(m, 700.0) * 22.0 + pow(m, 30.0) * 0.7);
    c += vec3(0.62, 0.76, 1.0) * 2.0 * pane(d, normalize(vec3(-0.62, 0.62, 0.72)), vec3(0.2, 1.0, 0.0), vec2(0.1, 0.46), 0.12);
    c += vec3(1.0, 0.7, 0.42) * 1.5 * pane(d, normalize(vec3(0.85, 0.2, 0.6)), vec3(-0.1, 1.0, 0.0), vec2(0.07, 0.4), 0.1);
    return c;
  }
`;
