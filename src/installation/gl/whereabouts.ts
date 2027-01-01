/** Where a record is at this moment, wherever it has flown, turned or drifted to. */

import type { Vector3 } from 'three';
import type { Archive } from '../data';
import { petalAt, petalLean, turnAbout, type Layout } from '../layouts';
import { snoise } from '../noise';
import type { FieldControls } from './ParticleField';

export function whereabouts(
  i: number,
  archive: Archive,
  layout: Layout,
  c: FieldControls,
  /** How far this scene turns photographs into animals. */
  creature: number,
  time: number,
  v: Vector3
): Vector3 {
  if (layout.aloft) {
    const [ax, ay, az] = layout.aloft(i, time);
    return v.set(ax, ay, az);
  }
  const x = layout.position[i * 3];
  const y = layout.position[i * 3 + 1];
  const z = layout.position[i * 3 + 2];
  const flies = c.live !== null && archive.src[i] === 0;
  const k = flies ? 0 : c.drift * (1 - archive.src[i] * creature);
  if (flies && c.live) v.fromArray(c.live, i * 3);
  else v.set(x, y, z);
  const rate = layout.axis?.[i * 3 + 2] ?? 0;
  if (layout.axis && rate !== 0) {
    const spot = [x, y, z];
    turnAbout(spot, 0, layout.axis[i * 3], layout.axis[i * 3 + 1], c.spin * rate);
    v.fromArray(spot);
  }
  if (layout.axis && rate === 0 && layout.axis[i * 3] < 0) {
    // Where its petal has taken it.
    const hour = -layout.axis[i * 3] - 1;
    const [r, up] = petalAt(
      layout.axis[i * 3 + 1] * c.petalScale[hour],
      petalLean(hour, c.sweep, c.pose)
    );
    const from = Math.hypot(x, z);
    v.set((x / from) * r, up, (z / from) * r);
  }
  if (k > 0.3) {
    const a = x * 0.034 + time * 0.05;
    const b = y * 0.034 + time * 0.02;
    const d = z * 0.034 - time * 0.035;
    v.x += snoise(a, b, d) * k;
    v.y += 0.55 * snoise(a + 31.4, b + 31.4, d + 31.4) * k;
    v.z += snoise(a + 67.1, b + 67.1, d + 67.1) * k;
  }
  return v;
}
