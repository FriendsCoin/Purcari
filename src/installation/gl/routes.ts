/**
 * How the piece gets from one stage to the next. Neighbouring acts each have a
 * passage of their own, and every one of them is a single unbroken shot:
 *
 * - `round`: between the two views of the valley the camera walks round it, turning
 *   the way the sun goes, while the sun goes.
 * - `shrink`: the valley is the model. At the scale the model is shown the two
 *   make the same picture, so the stage changes on the first frame, unseen, and
 *   the camera simply backs away until the edge of the world comes into view.
 * - `inlay`: the living valley draws in toward the château, and where it has been the
 *   scale model is left lying.
 * - `flood`: a lake rises round the model and the model goes down into it.
 * - `wine`: the camera goes into the biggest berry of the nearest bunch, where the wine
 *   is, and comes up in the pond.
 * - `sky`: any other jump. It looks up until only sky is left and the flock with
 *   it, and comes down somewhere else.
 *
 * `unfurl`, `outlay`, `drain` and `pour` are the same ones run backwards.
 */

import { MathUtils, Vector2, Vector3 } from 'three';
import type { Act } from '../acts';
import { MODEL } from '../layouts';
import { DRY, type Stage, type World } from '../world';

export type Route =
  | 'orbit'
  | 'round'
  | 'sky'
  | 'shrink'
  | 'unfurl'
  | 'inlay'
  | 'outlay'
  | 'flood'
  | 'drain'
  | 'wine'
  | 'pour';

export const SECONDS: Record<Route, number> = {
  orbit: 4.6,
  round: 8,
  sky: 6.8,
  shrink: 7.4,
  unfurl: 7.4,
  inlay: 7.6,
  outlay: 7.6,
  flood: 7.8,
  drain: 7.8,
  wine: 7.6,
  pour: 7.6,
};

/** `from` is the act being left, or null if it had not been reached yet. */
export function routeOf(stage: Stage, from: Act | null, to: Act): Route {
  if (stage === to.stage) return stage === 'valley' ? 'round' : 'orbit';
  if (stage === 'valley' && to.stage === 'model') return 'shrink';
  if (stage === 'model' && to.stage === 'valley') return 'unfurl';
  if (stage === 'valley' && to.stage === 'chart') return 'inlay';
  if (stage === 'chart' && to.stage === 'valley') return 'outlay';
  if (stage === 'model' && to.stage === 'lake') return 'flood';
  if (stage === 'lake' && to.stage === 'model') return 'drain';
  if (from?.key === 'index' && to.key === 'estate') return 'wine';
  if (from?.key === 'estate' && to.key === 'index') return 'pour';
  return 'sky';
}

/** Radius that takes in the whole valley, corners and all. */
export const ALL = 150;
/** Deep enough for the highest hill to be gone. */
const DEEP = 6;

/** What the model and the lake around it are doing. */
export interface Ground {
  aloft: number;
  disc: number;
  flood: number;
  sunk: number;
  chart: number;
  air: number;
}
const K = MODEL.scale;
const BARE: Ground = { aloft: 0, disc: MODEL.radius, flood: 0, sunk: 0, chart: 0, air: 1 };
const VALLEY: Ground = { ...BARE, disc: ALL, air: 1 / K };
const STAND: Ground = { ...BARE, aloft: 1 };
const LAKE: Ground = { ...BARE, flood: 1, sunk: DEEP };
const DESK: Ground = { ...BARE, aloft: 1, chart: 1 };

export const groundOf = (stage: Stage): Ground =>
  stage === 'model' ? STAND : stage === 'chart' ? DESK : BARE;
/** How far round the château the living valley still reaches while the map takes its place. */
export const valleyLeft = (w: World) => ALL * (1 - w.chart);
export const readGround = (w: World): Ground => ({
  aloft: w.aloft,
  disc: w.disc,
  flood: w.flood,
  sunk: w.sunk,
  chart: w.chart,
  air: w.air,
});

const { lerp, smoothstep, smootherstep } = MathUtils;

/** Sets the world for a moment of a passage; `was` is the ground it started from. */
export function stageFor(w: World, route: Route, t: number, was: Ground, to: Stage): void {
  const mix = (a: Ground, b: Ground, at: Ground) => {
    w.aloft = lerp(a.aloft, b.aloft, at.aloft);
    w.disc = lerp(a.disc, b.disc, at.disc);
    w.flood = lerp(a.flood, b.flood, at.flood);
    w.sunk = lerp(a.sunk, b.sunk, at.sunk);
    w.chart = lerp(a.chart, b.chart, at.chart);
    // Sizes shrink by ratio, not by difference.
    w.air = Math.exp(lerp(Math.log(a.air), Math.log(b.air), at.air));
  };
  const all = (v: number): Ground => ({ aloft: v, disc: v, flood: v, sunk: v, chart: v, air: v });
  if (route === 'inlay' || route === 'outlay') {
    // The valley is there for as long as any of it is, whichever way this goes.
    const over = route === 'inlay' ? t >= 1 : t <= 0;
    w.stage = over ? 'chart' : 'valley';
    const [far, near] = route === 'inlay' ? [0.02, 0.86] : [0.12, 0.98];
    mix(was, groundOf(to), {
      ...all(t),
      aloft: route === 'inlay' ? smoothstep(t, 0.18, 0.82) : smoothstep(t, 0.2, 0.84),
      chart: smootherstep(t, far, near),
    });
    return;
  }
  if (route === 'shrink') {
    w.stage = 'model';
    mix(was, STAND, {
      aloft: smoothstep(t, 0.44, 0.9),
      disc: smootherstep(t, 0.08, 0.66),
      flood: 1,
      sunk: 1,
      chart: 1,
      air: smoothstep(t, 0, 0.7),
    });
  } else if (route === 'unfurl') {
    w.stage = t < 1 ? 'model' : to;
    mix(was, VALLEY, {
      aloft: smoothstep(t, 0.1, 0.56),
      disc: smootherstep(t, 0.34, 0.92),
      flood: smoothstep(t, 0, 0.3),
      sunk: smoothstep(t, 0, 0.3),
      chart: 1,
      air: smoothstep(t, 0.3, 1),
    });
  } else if (route === 'flood' && t < 0.5) {
    w.stage = 'model';
    mix(was, LAKE, {
      aloft: smoothstep(t, 0.1, 0.5),
      // Nothing to do, unless the valley was still being cut to size.
      disc: smootherstep(t, 0, 0.36),
      flood: smoothstep(t, 0.01, 0.26),
      sunk: smootherstep(t, 0.14, 0.5),
      chart: 1,
      air: smoothstep(t, 0, 0.36),
    });
  } else if (route === 'drain' && t >= 0.5) {
    w.stage = 'model';
    mix(LAKE, STAND, {
      aloft: smoothstep(t, 0.5, 0.9),
      disc: 1,
      flood: smoothstep(t, 0.74, 0.99),
      sunk: smootherstep(t, 0.5, 0.9),
      chart: 1,
      air: 1,
    });
  } else {
    if (t >= 0.5) w.stage = to;
    if (route === 'orbit' || route === 'round') mix(was, groundOf(to), all(t));
    else if (route === 'sky') {
      const next = groundOf(to);
      const set = t < 0.5 ? was : next;
      mix(set, set, all(0));
      w.aloft = lerp(was.aloft, next.aloft, smoothstep(t, 0.3, 0.7));
    } else mix(BARE, BARE, all(0));
  }
}

export interface Pose {
  eye: Vector3;
  look: Vector3;
  fov: number;
  /** Where the subject sits off centre, as a share of the frame. */
  shift: Vector2;
}

export const pose = (): Pose => ({
  eye: new Vector3(),
  look: new Vector3(),
  fov: 40,
  shift: new Vector2(),
});

/** Offset of the model from the valley it is made of, scene units. */
export const STANDS = new Vector3(-MODEL.x, -MODEL.level, -MODEL.z).multiplyScalar(K);
/** The same view of the valley, taken of the model. */
export function toModel(p: Pose): Pose {
  p.eye.multiplyScalar(K).add(STANDS);
  p.look.multiplyScalar(K).add(STANDS);
  return p;
}
/** And back. */
export function toValley(p: Pose): Pose {
  p.eye.sub(STANDS).divideScalar(K);
  p.look.sub(STANDS).divideScalar(K);
  return p;
}

/** Heading, elevation and distance of a pose's line of sight. */
function aim(p: Pose, v: Vector3): [number, number, number] {
  v.subVectors(p.look, p.eye);
  const far = v.length();
  return [Math.atan2(v.x, v.z), Math.asin(v.y / far), far];
}

function facing(out: Pose, yaw: number, pitch: number, far: number) {
  out.look.set(
    out.eye.x + Math.sin(yaw) * Math.cos(pitch) * far,
    out.eye.y + Math.sin(pitch) * far,
    out.eye.z + Math.cos(yaw) * Math.cos(pitch) * far
  );
}

const v = new Vector3();
const c1 = new Vector3();
const c2 = new Vector3();
const end = new Vector3();

function bezier(out: Vector3, a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number) {
  const s = 1 - t;
  out
    .copy(a)
    .multiplyScalar(s * s * s)
    .addScaledVector(b, 3 * s * s * t)
    .addScaledVector(c, 3 * s * t * t)
    .addScaledVector(d, t * t * t);
}

/** Between two views on one stage: round the subject, never through it. */
function orbit(out: Pose, a: Pose, b: Pose, t: number) {
  out.eye.lerpVectors(a.eye, b.eye, t);
  out.eye.y += Math.sin(Math.PI * t) * a.eye.distanceTo(b.eye) * 0.12;
  const near = Math.hypot(out.eye.x, out.eye.z);
  const want = lerp(Math.hypot(a.eye.x, a.eye.z), Math.hypot(b.eye.x, b.eye.z), t);
  if (near > 1 && near < want) {
    out.eye.x *= 1 + (want / near - 1) * 0.8;
    out.eye.z *= 1 + (want / near - 1) * 0.8;
  }
  out.look.lerpVectors(a.look, b.look, t);
  out.fov = lerp(a.fov, b.fov, t);
}

/**
 * Round the subject at arm's length, whichever side of it the next view is from. East by
 * south to west is the way the sun goes, and `ahead` is how far round it may be followed.
 */
function round(out: Pose, a: Pose, b: Pose, t: number, arc: number, ahead: number) {
  v.subVectors(a.eye, a.look);
  const [r0, h0, w0] = [Math.hypot(v.x, v.z), v.y, Math.atan2(v.z, v.x)];
  v.subVectors(b.eye, b.look);
  const [r1, h1, w1] = [Math.hypot(v.x, v.z), v.y, Math.atan2(v.z, v.x)];
  const back = Math.PI * 2 - ahead;
  const turn = MathUtils.euclideanModulo(w1 - w0 + back, Math.PI * 2) - back;
  const w = w0 + turn * t;
  // Sizes go by ratio: a view from twice as far is as long a way again.
  const r = r0 * (r1 / r0) ** t;
  out.look.lerpVectors(a.look, b.look, t);
  out.eye.set(
    out.look.x + Math.cos(w) * r,
    out.look.y + lerp(h0, h1, t) + Math.sin(Math.PI * t) * Math.abs(turn) * r * arc,
    out.look.z + Math.sin(w) * r
  );
  out.fov = lerp(a.fov, b.fov, t);
}

/** Up into the sky, across, and down again. */
function overhead(out: Pose, a: Pose, b: Pose, t: number) {
  const up = smootherstep(t, 0, 0.4) * (1 - smootherstep(t, 0.6, 1));
  const glide = smootherstep(t, 0.36, 0.64);
  const [yawA, pitchA, farA] = aim(a, v);
  const [yawB, pitchB, farB] = aim(b, v);
  const turn = MathUtils.euclideanModulo(yawB - yawA + Math.PI, Math.PI * 2) - Math.PI;
  out.eye.lerpVectors(a.eye, b.eye, glide);
  out.eye.y += up * 8;
  facing(out, yawA + turn * glide, lerp(t < 0.5 ? pitchA : pitchB, 1.42, up), lerp(farA, farB, t));
  out.fov = lerp(a.fov, b.fov, t) + up * 10;
}

/** A berry the camera can go into is at least this big round. */
export const BERRY = 2;
/** From the shore across the water and straight into the berry. `x` runs 0–1. */
function dive(out: Pose, a: Pose, berry: Vector3, x: number) {
  // It comes at it a little from above, in the line it was first seen in.
  v.subVectors(a.eye, berry).setY(0).normalize();
  c1.set(lerp(a.eye.x, berry.x, 0.5), berry.y + 3, lerp(a.eye.z, berry.z, 0.45));
  c2.copy(berry).addScaledVector(v, 13);
  c2.y += 4;
  end.copy(berry);
  bezier(out.eye, a.eye, c1, c2, end, x);
  const sight = v.clone();
  out.look.copy(berry).lerp(a.look, 1 - smoothstep(x, 0.02, 0.6));
  // Once in, it looks on through it at the dawn behind.
  v.copy(berry).addScaledVector(sight, -9);
  v.y -= 0.6;
  out.look.lerp(v, smoothstep(x, 0.5, 0.94));
  out.fov = lerp(a.fov, 58, smoothstep(x, 0.35, 0.95));
}

/** Out of the pond, up to where one would stand. `x` runs 0–1. */
function surface(out: Pose, b: Pose, x: number) {
  const up = smootherstep(x, 0.04, 1);
  out.eye.copy(b.eye);
  out.eye.y = lerp(0.35, b.eye.y, up);
  out.eye.z = b.eye.z - (1 - up) * 9;
  out.look.copy(b.look);
  out.look.y = lerp(b.look.y * 0.45, b.look.y, up);
  out.fov = lerp(52, b.fov, up);
}

/**
 * A body going into a liquid: fast through the air, slow through the skin of it. Without
 * this the juice would cross the whole frame between one picture and the next.
 */
export function plunge(x: number): number {
  const [at, y, m0, m1, m2] = [0.62, 0.936, 1.1, 0.34, 0.12];
  const [t, a, b, p, q, w] =
    x < at ? [x / at, 0, y, m0, m1, at] : [(x - at) / (1 - at), y, 1, m1, m2, 1 - at];
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s + w * t * (1 - t) * (p * (1 - t) - q * t);
}

/** Height of the juice in the frame and how much it hides, for an eye this deep in the berry. */
function under(w: World, deep: number) {
  w.wine.line = lerp(DRY, 1.25, smoothstep(deep, -1.3, 0.9));
  w.wine.full = smoothstep(deep, 0.1, BERRY * 0.9);
}

/**
 * The view at `t` of a passage. Poses on the valley's stage are expected in the
 * valley's units; those of `shrink` and `unfurl` come out in the model's.
 */
export function fly(
  out: Pose,
  route: Route,
  t: number,
  a: Pose,
  b: Pose,
  /** Middle of the berry it goes into. */
  bowl: Vector3,
  w: World
): void {
  w.wine.line = DRY;
  w.wine.full = 0;
  out.shift.lerpVectors(a.shift, b.shift, t);
  if (route === 'sky') overhead(out, a, b, t);
  else if (route === 'wine' || route === 'pour') {
    const x = route === 'wine' ? t * 2 : 2 - t * 2;
    const [shore, pond] = route === 'wine' ? [a, b] : [b, a];
    if (x <= 1) {
      const deep = plunge(x);
      dive(out, shore, bowl, deep);
      under(w, BERRY - out.eye.distanceTo(bowl));
      out.shift.copy(shore.shift).multiplyScalar(1 - smoothstep(deep, 0.2, 0.8));
    } else {
      surface(out, pond, x - 1);
      w.wine.line = lerp(1.25, DRY, smoothstep(x, 1.16, 1.5));
      w.wine.full = 1 - smoothstep(x, 1.02, 1.26);
      out.shift.copy(pond.shift).multiplyScalar(smoothstep(x, 1.2, 1.9));
    }
  } else if (route === 'round') round(out, a, b, t, 0.04, Math.PI * 1.5);
  else if (route === 'inlay' || route === 'outlay') round(out, a, b, t, 0.02, Math.PI * 1.25);
  else if (route === 'shrink' || route === 'unfurl') round(out, a, b, t, 0.01, Math.PI);
  else orbit(out, a, b, t);
}

/** How far the clock has run at `t`. Hours that would only flicker pass unseen. */
export const hoursAt = (route: Route, t: number) => {
  // The eye is all the way under only for a moment on the vine's side of the cut.
  if (route === 'wine') return smoothstep(t, 0.495, 0.535);
  return route === 'pour' ? smoothstep(t, 0.465, 0.505) : t;
};

/**
 * How much of the sky is over the map. Its table stands in a dark room, so there is none
 * when the lens is down on it; but a flight to or from it goes by the sky, and for as long
 * as the lens is up there the sky has to be there too. `ahead` is how far up it looks:
 * the height of its direction, from -1 to 1.
 */
export function skyOver(chart: number, ahead: number): number {
  return chart < 1 ? 1 : MathUtils.smoothstep(ahead, -0.3, 0);
}
