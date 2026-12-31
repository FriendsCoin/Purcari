/**
 * What stands on the map: the vines in their rows, the crowns of the woods, the thorn on
 * the slopes and the gardens of the village. Every one is a ball, and a ball is one point:
 * the shader makes it round.
 */

import { BufferAttribute, BufferGeometry } from 'three';
import type { Archive } from '../data';
import { mulberry32 } from '../layouts';
import { planOf, zoneIndex, type Parcel, type ZoneKey } from '../zones';
import { WIDE, alongOf, raisedAt } from './slab';

type P2 = [number, number];

export const KIND = { vine: 0, crown: 1, thorn: 2 } as const;

interface Sowing {
  kind: number;
  /** From row to row and from ball to ball in it, scene units. */
  row: number;
  step: number;
  /** The smallest ball and the largest. */
  size: P2;
  /** How far it may stand from its place, as a share of the step. */
  loose: number;
}

const SOWN: Partial<Record<ZoneKey, Sowing>> = {
  vines: { kind: KIND.vine, row: 0.4, step: 0.235, size: [0.118, 0.15], loose: 0.12 },
  wood: { kind: KIND.crown, row: 0.4, step: 0.46, size: [0.2, 0.46], loose: 0.55 },
  steppe: { kind: KIND.thorn, row: 0.55, step: 0.6, size: [0.09, 0.24], loose: 0.9 },
  homes: { kind: KIND.thorn, row: 0.46, step: 0.5, size: [0.1, 0.3], loose: 0.9 },
};

/** Stretches of a line across an outline that lie inside it, holes and all. */
function crossings(rings: P2[][], v: number): number[] {
  const at: number[] = [];
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const [au, av] = r[j];
      const [bu, bv] = r[i];
      if (av > v !== bv > v) at.push(au + ((bu - au) * (v - av)) / (bv - av));
    }
  return at.sort((a, b) => a - b);
}

/** Calls `put` for every place of a parcel, row by row. */
export function sow(
  { rings }: Parcel,
  [ux, uz]: P2,
  { row, step, loose }: Pick<Sowing, 'row' | 'step' | 'loose'>,
  rnd: () => number,
  put: (x: number, z: number) => void
) {
  const turned = rings.map(r => r.map(([x, z]): P2 => [x * ux + z * uz, -x * uz + z * ux]));
  const vs = turned[0].map(q => q[1]);
  const [low, high] = [Math.min(...vs), Math.max(...vs)];
  for (let k = Math.ceil(low / row - 0.5); (k + 0.5) * row < high; k += 1) {
    const v = (k + 0.5) * row;
    const ends = crossings(turned, v);
    for (let e = 0; e + 1 < ends.length; e += 2) {
      const [from, to] = [ends[e] + step * 0.45, ends[e + 1] - step * 0.45];
      const n = Math.floor((to - from) / step);
      if (to < from) continue;
      for (let i = 0; i <= n; i += 1) {
        const u = from + (n ? ((to - from) * i) / n : (to - from) / 2);
        const [du, dv] = [(rnd() - 0.5) * loose * step, (rnd() - 0.5) * loose * row];
        put((u + du) * ux - (v + dv) * uz, (u + du) * uz + (v + dv) * ux);
      }
    }
  }
}

/** Everything that stands on the map; on a small screen, sparser and a little larger. */
export function* sowBeads(archive: Archive, fine: boolean): Generator<BufferGeometry | null, void> {
  const { groundAt } = archive.projection;
  const { parcels } = planOf(archive);
  const rnd = mulberry32(1163);
  const sparse = fine ? 1 : 1.3;
  const at: number[] = [];
  const spot: number[] = [];
  const bead: number[] = [];
  for (let i = 0; i < parcels.length; i += 1) {
    const parcel = parcels[i];
    const [key, own] =
      (Object.entries(SOWN) as Array<[ZoneKey, Sowing]>).find(
        ([k]) => zoneIndex(k) === parcel.zone
      ) ?? [];
    if (!key || !own || parcel.kind !== 'ground') continue;
    const seed = (i * 0.6180339887) % 1;
    const { size, kind } = own;
    const grid = { row: own.row * sparse, step: own.step * sparse, loose: own.loose };
    sow(parcel, kind === KIND.vine ? alongOf(parcel) : [0.94, 0.342], grid, rnd, (x, z) => {
      const big = rnd();
      const r = (size[0] + (size[1] - size[0]) * big * big) * (fine ? 1 : 1.16);
      at.push(x, groundAt(x, z) + raisedAt(parcel.zone), z);
      spot.push(parcel.x, parcel.z, seed, parcel.zone + (parcel.area > WIDE ? 0.5 : 0));
      bead.push(r, kind, rnd());
    });
    yield null;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aSpot', new BufferAttribute(new Float32Array(spot), 4));
  g.setAttribute('aBead', new BufferAttribute(new Float32Array(bead), 3));
  yield g;
}
