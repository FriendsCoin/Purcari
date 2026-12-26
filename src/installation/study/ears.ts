/**
 * Ears are too thin for the clay of the body: at its grain their edges come out torn.
 * Each is a leaf of its own instead, rolled into a trumpet at the root and open towards
 * the end, painted by the same hand and wearing the same hair as the rest of the skin.
 */

import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { step } from './ink';
import type { Clay, P3, Paint, Place } from './sculpt';

export interface Ear {
  bone: number;
  /** What it sits on, which the root of it goes along with. */
  head: number;
  part: number;
  from: P3;
  tip: P3;
  /** Which way it is open. */
  face: P3;
  /** Half its breadth. */
  wide: number;
  /** 0 comes to a point, 1 is round. */
  round: number;
  hair: number;
}

const [ACROSS, ALONG] = [16, 14];

/** The same skin with the ears on it. */
export function withEars(clay: Clay, ears: Ear[], paint: Paint): Clay {
  if (!ears.length) return clay;
  const at: number[] = [];
  const out: number[] = [];
  const tint: number[] = [];
  const coat: number[] = [];
  const bone: number[] = [];
  const share: number[] = [];
  const index: number[] = [];
  const [a, f, s] = [new Vector3(), new Vector3(), new Vector3()];
  const [p, du, dv, n, hair] = [0, 1, 2, 3, 4].map(() => new Vector3());
  const ink = { r: 1, g: 1, b: 1, hair: 0 };

  for (const e of ears) {
    a.set(e.tip[0] - e.from[0], e.tip[1] - e.from[1], e.tip[2] - e.from[2]);
    const tall = a.length();
    a.divideScalar(tall);
    f.set(...e.face)
      .addScaledVector(a, -f.dot(a))
      .normalize();
    s.crossVectors(a, f);
    /** Where it goes through, `u` across from −1 to 1 and `v` up it. */
    const leaf = (u: number, v: number, to: Vector3) => {
      const w =
        e.wide * Math.max(0, 1 - v ** (2 + 3 * e.round)) ** 0.62 * (0.7 + 0.3 * step(0, 0.35, v));
      const roll = 1.85 - 1.1 * step(0, 0.8, v);
      const r = roll > Math.PI / 2 ? w : w / Math.sin(roll);
      return to
        .set(...e.from)
        .addScaledVector(a, tall * v)
        .addScaledVector(s, r * Math.sin(u * roll))
        .addScaledVector(f, r * (0.5 + 0.5 * Math.cos(roll) - Math.cos(u * roll)));
    };
    const place: Place = {
      x: 0,
      y: 0,
      z: 0,
      nx: 0,
      ny: 0,
      nz: 0,
      part: e.part,
      along: 0,
      of: new Float32Array(16),
    };
    place.of[e.part] = 1;
    // Its back, then its inside.
    for (const side of [-1, 1]) {
      const first = clay.count + at.length / 3;
      for (let j = 0; j <= ALONG; j += 1)
        for (let i = 0; i <= ACROSS; i += 1) {
          const u = (i / ACROSS) * 2 - 1;
          const v = 1 - (1 - j / ALONG) ** 1.4;
          // A little short of the ends, where a leaf has no breadth to measure.
          const [cu, cv] = [Math.max(-0.96, Math.min(0.96, u)), Math.max(0.03, Math.min(0.96, v))];
          leaf(cu + 0.02, cv, du).sub(leaf(cu - 0.02, cv, p));
          leaf(cu, cv + 0.02, dv).sub(leaf(cu, cv - 0.02, p));
          n.crossVectors(du, dv).normalize().multiplyScalar(side);
          const thick = e.wide * 0.05 * (1 - u * u) * (1 - v);
          leaf(u, v, p).addScaledVector(n, thick);
          at.push(p.x, p.y, p.z);
          out.push(n.x, n.y, n.z);
          Object.assign(place, { x: p.x, y: p.y, z: p.z, along: v });
          Object.assign(place, { nx: f.x * side, ny: f.y * side, nz: f.z * side });
          ink.hair = e.hair;
          paint(place, ink);
          // It is dark down in the trumpet.
          const deep = side > 0 ? (0.3 + 0.7 * step(0, 0.75, v)) * (0.62 + 0.38 * u * u) : 1;
          tint.push(ink.r * deep, ink.g * deep, ink.b * deep);
          const inner = side > 0 ? 0.35 + 1.1 * step(0.45, 0.9, Math.abs(u)) : 1;
          hair
            .copy(a)
            .addScaledVector(s, side > 0 ? -0.6 * u : 0)
            .addScaledVector(n, -hair.dot(n))
            .normalize();
          coat.push(hair.x, hair.y, hair.z, ink.hair * inner * (0.55 + 0.45 * step(1, 0.8, v)));
          bone.push(e.bone, e.head, 0, 0);
          const held = 0.6 * step(0.28, 0, v);
          share.push(1 - held, held, 0, 0);
          if (i < ACROSS && j < ALONG) {
            const k = first + j * (ACROSS + 1) + i;
            const quad = [k, k + 1, k + ACROSS + 1, k + 1, k + ACROSS + 2, k + ACROSS + 1];
            // Seen from outside its corners go the other way about than from within.
            index.push(...(side > 0 ? quad : quad.reverse()));
          }
        }
    }
  }

  const g = new BufferGeometry();
  const join = (name: string, more: number[], size: number) => {
    const old = clay.geometry.getAttribute(name).array as Float32Array;
    const all = new (old.constructor as Float32ArrayConstructor)(old.length + more.length);
    all.set(old);
    all.set(more, old.length);
    g.setAttribute(name, new BufferAttribute(all, size));
  };
  join('position', at, 3);
  join('normal', out, 3);
  join('aTint', tint, 3);
  join('aCoat', coat, 4);
  join('skinIndex', bone, 4);
  join('skinWeight', share, 4);
  g.setIndex([...(clay.geometry.index!.array as unknown as number[]), ...index]);
  clay.geometry.dispose();
  return { geometry: g, count: clay.count + at.length / 3 };
}
