/**
 * A body with bones in it. Its pieces are given where they are when it stands still; it
 * is then posed by saying where its feet are, and the legs find out how to bend.
 */

import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { coatMaterial, strandsOver, type Glow, type Wear } from './coat';
import { withEars, type Ear } from './ears';
import { step } from './ink';
import { finished, sculpting, type Clay, type P3, type Paint, type Piece } from './sculpt';

export interface Joint {
  name: string;
  parent: number;
  at: P3;
}
/** A bead stuck on it: an eye, a nose. */
export interface Bead {
  bone: number;
  at: P3;
  r: number;
  colour: string;
  /** 0 a mirror, 1 chalk. */
  rough?: number;
  squash?: P3;
  /** An eye looks this way: there the pupil is. */
  looks?: P3;
  slit?: boolean;
}
/** Something hard and thin that grows out of it: a bill, a leg, a claw. */
export interface Horn {
  bone: number;
  /** Along its middle, with its thickness there. */
  along: Array<[...P3, number]>;
  colour: string;
  /** Colour of its end. */
  end?: string;
  /** Broader or narrower across than it is high. */
  wide?: number;
  rough?: number;
}
export interface Plan {
  joints: Joint[];
  pieces: Piece[];
  beads: Bead[];
  horns?: Horn[];
  ears?: Ear[];
  leaves?: Leafage[];
  /** Where its feet stand at rest: left before right, fore before hind. */
  soles?: P3[];
  cell: number;
  soft: number;
  wear: Wear;
  paint: Paint;
}
export interface Finish {
  shells: number;
  /** Hairs drawn one by one. */
  strands: number;
  /** How much coarser than drawn it may be. */
  coarse: number;
}

export interface Rig {
  group: Group;
  bones: Bone[];
  joints: Joint[];
  soles: P3[];
  /** How far it goes at rest, tail to nose and up. */
  reach: { back: number; front: number; top: number };
  vertices: number;
  dispose(): void;
}

/** An eye with a pupil in it, round or upright. */
function eyeball(colour: string, looks: P3, slit = false): BufferGeometry {
  const g = new SphereGeometry(1, 28, 22);
  const at = g.getAttribute('position');
  const way = new Vector3(...looks).normalize();
  const up = new Vector3(0, 1, 0).addScaledVector(way, -way.y).normalize();
  const side = new Vector3().crossVectors(way, up);
  const [iris, dark, c, p] = [new Color(colour), new Color('#050302'), new Color(), new Vector3()];
  const paint = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 1) {
    p.fromBufferAttribute(at, i);
    const [a, b] = [p.dot(side), p.dot(up)];
    const pupil = Math.hypot(a * (slit ? 3.2 : 1), b * (slit ? 1 : 1)) / (slit ? 0.62 : 0.52);
    const rim = Math.hypot(a, b);
    c.copy(iris).multiplyScalar(0.75 + 0.5 * step(0.4, 0.8, rim));
    c.lerp(dark, 1 - step(0.85, 1.12, pupil));
    c.lerp(dark, step(0.86, 0.97, rim));
    if (p.dot(way) < 0) c.copy(dark);
    c.toArray(paint, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(paint, 3));
  return g;
}

/** A thin thing swept along its middle, in the coordinates of its bone. */
function grown(h: Horn, from: P3): BufferGeometry {
  const SIDES = 9;
  const at: number[] = [];
  const paint: number[] = [];
  const index: number[] = [];
  const [base, tip, c] = [new Color(h.colour), new Color(h.end ?? h.colour), new Color()];
  const points = h.along.map(([x, y, z]) => new Vector3(x - from[0], y - from[1], z - from[2]));
  const last = points.length - 1;
  const [way, u, v] = [new Vector3(), new Vector3(), new Vector3()];
  points.forEach((p, i) => {
    way
      .copy(points[Math.min(last, i + 1)])
      .sub(points[Math.max(0, i - 1)])
      .normalize();
    u.set(0, 0, 1).addScaledVector(way, -way.z);
    if (u.lengthSq() < 0.01) u.set(1, 0, 0).addScaledVector(way, -way.x);
    u.normalize();
    v.crossVectors(way, u);
    c.lerpColors(base, tip, i / last);
    for (let k = 0; k < SIDES; k += 1) {
      const a = (k / SIDES) * Math.PI * 2;
      const r = h.along[i][3];
      const q = p
        .clone()
        .addScaledVector(u, Math.cos(a) * r * (h.wide ?? 1))
        .addScaledVector(v, Math.sin(a) * r);
      at.push(q.x, q.y, q.z);
      paint.push(c.r, c.g, c.b);
      if (i < last) {
        const [n, m] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
        index.push(n, m, n + SIDES, m, m + SIDES, n + SIDES);
      }
    }
  });
  // Closed at its end.
  const p = points[last];
  at.push(p.x, p.y, p.z);
  paint.push(tip.r, tip.g, tip.b);
  for (let k = 0; k < SIDES; k += 1)
    index.push(last * SIDES + k, last * SIDES + ((k + 1) % SIDES), at.length / 3 - 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Thin coloured blades that go with a bone, made where the body stands at rest. */
export interface Leafage {
  bone: number;
  make(): BufferGeometry;
}

/** What the parts of a body are made of, where it is lit by other means than lamps. */
export interface Dress {
  skin(wear: Wear, shells: number): Material;
  bead(b: Bead): Material;
  horn(h: Horn): Material;
}
const under = (glow: Glow): Dress => ({
  skin: (wear, shells) => coatMaterial(wear, glow, shells),
  bead: b =>
    new MeshStandardMaterial({
      color: b.looks ? '#ffffff' : b.colour,
      roughness: b.rough ?? 0.08,
      vertexColors: Boolean(b.looks),
    }),
  horn: h => new MeshStandardMaterial({ vertexColors: true, roughness: h.rough ?? 0.45 }),
});

const kept = new Map<string, Clay>();

/** Makes the skin of a body ready a little at a time; it is then kept for `buildRig`. */
export function* clayFor(key: string, plan: Plan, coarse: number): Generator<void, Clay> {
  const id = `${key}/${coarse}`;
  const bare = kept.get(id);
  if (bare) return bare;
  const body = yield* sculpting(plan.pieces, plan.cell * coarse, plan.soft, plan.paint);
  const clay = withEars(body, plan.ears ?? [], plan.paint);
  kept.set(id, clay);
  return clay;
}

export function buildRig(
  key: string,
  plan: Plan,
  glow: Glow,
  finish: Finish,
  dress: Dress = under(glow)
): Rig {
  const clay = finished(clayFor(key, plan, finish.coarse));
  clay.geometry.computeBoundingBox();
  const { min, max } = clay.geometry.boundingBox!;
  const group = new Group();
  const bones = plan.joints.map(j => {
    const b = new Bone();
    b.name = j.name;
    return b;
  });
  const made: Array<{ dispose(): void }> = [];
  plan.joints.forEach((j, i) => {
    const up = j.parent < 0 ? ([0, 0, 0] as P3) : plan.joints[j.parent].at;
    bones[i].position.set(j.at[0] - up[0], j.at[1] - up[1], j.at[2] - up[2]);
    if (j.parent >= 0) bones[j.parent].add(bones[i]);
  });
  const skeleton = new Skeleton(
    bones,
    plan.joints.map(j => new Matrix4().makeTranslation(-j.at[0], -j.at[1], -j.at[2]))
  );
  const roots = bones.filter((_, i) => plan.joints[i].parent < 0);
  const wear = (geometry: BufferGeometry, shells: number, strands = false) => {
    const material = strands
      ? coatMaterial(plan.wear, glow, shells, strands)
      : dress.skin(plan.wear, shells);
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new Matrix4());
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    made.push(material);
    group.add(mesh);
    return mesh;
  };
  group.add(...roots);
  wear(clay.geometry, 0).castShadow = true;
  if (finish.shells > 0) {
    const layered = new InstancedBufferGeometry();
    layered.index = clay.geometry.index;
    Object.assign(layered.attributes, clay.geometry.attributes);
    layered.instanceCount = finish.shells;
    wear(layered, finish.shells);
    made.push(layered);
  }
  if (finish.strands > 0 && !plan.wear.feathers) {
    const hairs = strandsOver(clay.geometry, finish.strands);
    wear(hairs, 0, true).material.side = DoubleSide;
    made.push(hairs);
  }
  const ball = new SphereGeometry(1, 20, 14);
  made.push(ball, skeleton);
  for (const b of plan.beads) {
    const material = dress.bead(b);
    const shape = b.looks ? eyeball(b.colour, b.looks, b.slit) : ball;
    if (shape !== ball) made.push(shape);
    const mesh = new Mesh(shape, material);
    const [x, y, z] = plan.joints[b.bone].at;
    mesh.position.set(b.at[0] - x, b.at[1] - y, b.at[2] - z);
    mesh.scale.set(...(b.squash ?? [1, 1, 1])).multiplyScalar(b.r);
    bones[b.bone].add(mesh);
    made.push(material);
  }
  for (const leaf of plan.leaves ?? []) {
    const shape = leaf.make();
    const [x, y, z] = plan.joints[leaf.bone].at;
    shape.translate(-x, -y, -z);
    const material = new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.72,
    });
    const mesh = new Mesh(shape, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bones[leaf.bone].add(mesh);
    made.push(shape, material);
  }
  for (const h of plan.horns ?? []) {
    const shape = grown(h, plan.joints[h.bone].at);
    const material = dress.horn(h);
    const mesh = new Mesh(shape, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bones[h.bone].add(mesh);
    made.push(shape, material);
  }
  return {
    group,
    bones,
    joints: plan.joints,
    soles: plan.soles ?? [],
    reach: { back: min.x, front: max.x, top: max.y },
    vertices: clay.count,
    dispose: () => made.forEach(m => m.dispose()),
  };
}
