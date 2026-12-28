/**
 * How bodies move. A pose says where the trunk is and where the feet are; the legs find
 * their own way between the two, so a foot that stands on the ground stays there.
 */

import { Matrix4, Vector3, type Bone } from 'three';
import { FOWL, type Fowl, type Wing } from './fowl';
import type { Rig } from './rig';
import type { P3 } from './sculpt';

type P2 = [number, number];
const turned = ([x, y]: P2, a: number): P2 => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
const plus = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]];
const minus = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const flat = (p: P3): P2 => [p[0], p[1]];
const bearing = (v: P2) => Math.atan2(v[1], v[0]);

/** Turns of the two upper parts of a leg that bring its end to `to`, bent the way it bends at rest. */
function bend(a: P2, to: P2, rest: [P2, P2, P2]): [number, number] {
  const [u, l] = [minus(rest[1], rest[0]), minus(rest[2], rest[1])];
  const [m, n] = [Math.hypot(...u), Math.hypot(...l)];
  const way = minus(to, a);
  const far = Math.min(
    (m + n) * 0.9995,
    Math.max(Math.abs(m - n) * 1.02 + 1e-5, Math.hypot(...way))
  );
  const side = u[0] * l[1] - u[1] * l[0] > 0 ? -1 : 1;
  const open = Math.acos(Math.min(1, Math.max(-1, (m * m + far * far - n * n) / (2 * m * far))));
  const first = bearing(way) + side * open;
  const knee = plus(a, [Math.cos(first) * m, Math.sin(first) * m]);
  const end = plus(a, [Math.cos(bearing(way)) * far, Math.sin(bearing(way)) * far]);
  return [first - bearing(u), bearing(minus(end, knee)) - bearing(l)];
}

// ------------------------------------------------------------------ on four legs
export interface Paw {
  /** Forward of where it stands at rest, up, and how far its last part is turned back. */
  x: number;
  y: number;
  roll: number;
}
export interface BeastPose {
  lift: number;
  surge: number;
  /** Nose up. */
  pitch: number;
  arch: number;
  neck: number;
  head: number;
  /** Turn of the head towards the reader. */
  look: number;
  tilt: number;
  ears: number;
  tail: number;
  curl: number;
  wag: number;
  paws: [Paw, Paw, Paw, Paw];
}
export const stand = (): BeastPose => ({
  lift: 0,
  surge: 0,
  pitch: 0,
  arch: 0,
  neck: 0,
  head: 0,
  look: 0,
  tilt: 0,
  ears: 0,
  tail: 0,
  curl: 0,
  wag: 0,
  paws: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, roll: 0 })) as BeastPose['paws'],
});

export function poseBeast(rig: Rig, p: BeastPose) {
  const { bones, joints, soles } = rig;
  const rest = (i: number) => flat(joints[i].at);
  const hips = plus(rest(0), [p.surge, p.lift]);
  bones[0].position.set(hips[0], hips[1], 0);
  bones[0].rotation.set(0, 0, p.pitch);
  bones[1].rotation.set(0, 0, p.arch);
  bones[2].rotation.set(0, p.look * 0.45, p.neck, 'YZX');
  bones[3].rotation.set(p.tilt, p.look * 0.55, p.head, 'YZX');
  bones[4].rotation.set(0, p.ears * 0.6, p.ears * 0.5);
  bones[5].rotation.set(0, -p.ears * 0.6, p.ears * 0.5);
  [6, 7, 8].forEach((b, i) =>
    bones[b].rotation.set(0, p.wag * (0.5 + 0.4 * i), p.tail * (i ? 0.25 : 1) + p.curl * i, 'YZX')
  );
  const spine = p.pitch + p.arch;
  const chest = plus(hips, turned(minus(rest(1), rest(0)), p.pitch));
  p.paws.forEach((paw, i) => {
    const [first, from, up, turn] =
      i < 2 ? [9 + i * 3, chest, 1, spine] : [15 + (i - 2) * 3, hips, 0, p.pitch];
    const a = plus(from, turned(minus(rest(first), rest(up)), turn));
    const sole = flat(soles[i]);
    const last = minus(sole, rest(first + 2));
    const to = minus(plus(sole, [paw.x, paw.y]), turned(last, paw.roll));
    const [thigh, shin] = bend(a, to, [rest(first), rest(first + 1), rest(first + 2)]);
    bones[first].rotation.z = thigh - turn;
    bones[first + 1].rotation.z = shin - thigh;
    bones[first + 2].rotation.z = paw.roll - shin;
  });
}

export type Gait = 'walk' | 'trot' | 'bound';
/** Moment of each foot in the step, share of the step it stands: FL, FR, HL, HR. */
const GAITS: Record<Gait, { at: [number, number, number, number]; stands: number }> = {
  walk: { at: [0.25, 0.75, 0, 0.5], stands: 0.64 },
  trot: { at: [0.5, 0, 0, 0.5], stands: 0.5 },
  bound: { at: [0, 0.08, 0.52, 0.55], stands: 0.34 },
};
const frac = (x: number) => x - Math.floor(x);
export const ease = (t: number) => t * t * (3 - 2 * t);
/** How far a body goes in one whole step. */
export const pace = (gait: Gait, stride: number) => stride / GAITS[gait].stands;

/** Puts the feet where they are at `phase` of a gait; `share` 0 leaves them standing. */
export function step(
  p: BeastPose,
  gait: Gait,
  phase: number,
  stride: number,
  high: number,
  share = 1
) {
  const g = GAITS[gait];
  p.paws.forEach((paw, i) => {
    const t = frac(phase + g.at[i]);
    if (t < g.stands) {
      const s = t / g.stands;
      paw.x += share * stride * (0.5 - s);
      paw.roll += share * -0.45 * Math.max(0, s - 0.72) * 3.5 * (i < 2 ? 0.7 : 1);
      return;
    }
    const s = (t - g.stands) / (1 - g.stands);
    paw.x += share * stride * (ease(s) - 0.5);
    paw.y += share * high * Math.sin(Math.PI * s);
    paw.roll +=
      share *
      (-1 * Math.sin(Math.PI * Math.min(1, s * 1.15 + 0.1)) + 0.25 * Math.max(0, s - 0.75) * 4);
  });
  const beat = Math.sin(phase * Math.PI * 4);
  p.lift += share * high * (gait === 'walk' ? 0.08 : 0.2) * beat;
  if (gait === 'bound') {
    p.pitch += share * 0.16 * Math.sin((phase + 0.1) * Math.PI * 2);
    p.arch += share * 0.22 * Math.sin((phase + 0.42) * Math.PI * 2);
    p.lift += share * high * 0.6 * (0.5 + 0.5 * Math.sin((phase - 0.15) * Math.PI * 2));
  } else {
    p.arch += share * 0.02 * beat;
    p.neck += share * 0.035 * Math.sin(phase * Math.PI * 4 + 0.6);
  }
}

// ------------------------------------------------------------------ on two
export interface BirdPose {
  /** Body tipped forward, 0 as it perches. */
  bow: number;
  lift: number;
  surge: number;
  neck: number;
  head: number;
  look: number;
  tilt: number;
  jaw: number;
  tail: number;
  /** Folded wings held off the body. */
  wings: number;
  feet: [P2, P2];
}
export const perch = (): BirdPose => ({
  bow: 0,
  lift: 0,
  surge: 0,
  neck: 0,
  head: 0,
  look: 0,
  tilt: 0,
  jaw: 0,
  tail: 0,
  wings: 0,
  feet: [
    [0, 0],
    [0, 0],
  ],
});

/** Body, then hips, for a bird bowed so far: it turns about its hips. */
function trunk(rig: Rig, p: BirdPose) {
  const at = (i: number) => flat(rig.joints[i].at);
  const hip = at(FOWL.thighL);
  const body = plus(plus(hip, turned(minus(at(0), hip), -p.bow)), [p.surge, p.lift]);
  return { body, hip: plus(hip, [p.surge, p.lift]), at };
}

export function poseBird(rig: Rig, p: BirdPose) {
  const { bones } = rig;
  const { body, hip, at } = trunk(rig, p);
  bones[FOWL.body].position.set(body[0], body[1], 0);
  bones[FOWL.body].rotation.set(0, 0, -p.bow);
  bones[FOWL.neck].rotation.set(0, p.look * 0.4, -p.neck, 'YZX');
  bones[FOWL.head].rotation.set(p.tilt, p.look * 0.6, -p.head, 'YZX');
  bones[FOWL.jaw].rotation.set(0, 0, -p.jaw);
  bones[FOWL.tail].rotation.set(0, 0, p.tail);
  bones[FOWL.wingL].rotation.set(-p.wings * 0.6, p.wings * 0.5, 0);
  bones[FOWL.wingR].rotation.set(p.wings * 0.6, -p.wings * 0.5, 0);
  [FOWL.thighL, FOWL.thighR].forEach((b, i) => {
    const sole = flat(rig.soles[i]);
    const [thigh, shin] = bend(hip, plus(sole, p.feet[i]), [at(b), at(b + 1), sole]);
    bones[b].rotation.z = thigh + p.bow;
    bones[b + 1].rotation.z = shin - thigh;
  });
}

/** Where the end of the bill is in such a pose, in the bird's own plane. */
export function billAt(rig: Rig, f: Fowl, p: BirdPose): P2 {
  const { body, at } = trunk(rig, p);
  const neck = plus(body, turned(minus(at(FOWL.neck), at(0)), -p.bow));
  const a = -p.bow - p.neck;
  const head = plus(neck, turned(minus(at(FOWL.head), at(FOWL.neck)), a));
  return plus(head, turned(minus(flat(f.bill), at(FOWL.head)), a - p.head));
}
/** How far it has to bow, 0 to 1 of its limit, for the bill to come down to `y`. */
export function bowTo(rig: Rig, f: Fowl, y: number, shape: (k: number) => BirdPose): number {
  let [lo, hi] = [0, 1];
  if (billAt(rig, f, shape(1))[1] > y) return 1;
  for (let i = 0; i < 16; i += 1) {
    const k = (lo + hi) / 2;
    if (billAt(rig, f, shape(k))[1] > y) lo = k;
    else hi = k;
  }
  return hi;
}

// ------------------------------------------------------------------ on the wing
/** A beat of the wings: `beat` its phase, `spread` 0 shut to 1 open, `high` how deep. */
export function flap(wings: [Wing, Wing], beat: number, high: number, spread = 1, up = 0.12) {
  const down = Math.sin(beat);
  const lag = Math.sin(beat - 0.9);
  wings.forEach((w, i) => {
    const s = i ? 1 : -1;
    w.arm.rotation.set(
      s * (up + high * down),
      s * (0.9 * (1 - spread) + 0.12 * high * Math.cos(beat)),
      0,
      'YXZ'
    );
    w.hand.rotation.set(
      s * (-0.1 + high * 0.55 * lag),
      s * (1.5 * (1 - spread) + 0.25 * high * Math.max(0, down) * 0.6),
      0,
      'YXZ'
    );
  });
}

const [X, Y, Z, M] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
/** Turns something that looks along +x to fly along `way`, leaning into the turn. */
export function head(o: Bone | { quaternion: Bone['quaternion'] }, way: Vector3, bank: number) {
  X.copy(way).normalize();
  Z.crossVectors(X, Y.set(0, 1, 0));
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
  Z.normalize();
  Y.crossVectors(Z, X).applyAxisAngle(X, bank);
  Z.crossVectors(X, Y);
  o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
