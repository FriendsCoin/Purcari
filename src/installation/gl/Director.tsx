/**
 * Camera and clock.
 *
 * Within a stage the camera travels while the day turns around it. Between stages
 * it takes one of the passages in routes.ts. There is no cut and nothing fades to
 * black.
 *
 * Visitors can take hold of the camera and swing it round the subject. It drifts
 * home after a few seconds, so an unattended wall always recovers its framing.
 */

import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { shotOf, type Act } from '../acts';
import { MODEL } from '../layouts';
import { DRY, daystop, hoursUntil, updateWorld, type World } from '../world';
import {
  fly,
  groundOf,
  hoursAt,
  pose,
  readGround,
  stageFor,
  toModel,
  toValley,
  ALL,
  type Ground,
  type Pose,
  type Route,
} from './routes';

export interface Handle {
  /** Visitor's offset, radians. */
  yaw: number;
  pitch: number;
  held: boolean;
  /** performance.now() of the last touch. */
  touched: number;
}

export interface Flight {
  /** 0–1 across a move, 1 at rest. */
  t: number;
  seconds: number;
  route: Route;
  /** The move asked for. It begins with the new act, never a frame ahead of it. */
  next: { route: Route; seconds: number };
  /** Set to skip easing on the next frame. */
  snap?: boolean;
}

interface Props {
  act: Act;
  world: World;
  handle: React.MutableRefObject<Handle>;
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  pointerWorld: Vector3;
  /** Which way the phone is tipped, −1…1. */
  tilt: { x: number; y: number };
  flight: React.MutableRefObject<Flight>;
  gain: React.MutableRefObject<number>;
  /** Written with the patch of sky the flock crosses between stages. */
  via: Vector3;
  /** Middle of the berry that the way out of «Мера» goes through. */
  bowl: Vector3;
  /** What the camera leans in to. */
  focus: React.MutableRefObject<Focus>;
  /** Where the species in hand stands in this scene: the camera turns to have it in view. */
  toward: React.MutableRefObject<Focus>;
  /** How much nearer the camera stands to the summer's record while it is being poured, 0–1. */
  nearer: React.MutableRefObject<number>;
  /** Hour to light the world by while an act plays through the day, or null. */
  hourOverride: React.MutableRefObject<number | null>;
  calm: boolean;
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const SWAY_RATE = 0.075;

/** An open point of the scene, and how far the camera has gone over to it, 0–1. */
export interface Focus {
  at: Vector3;
  weight: number;
}

export function Director({
  act,
  world,
  handle,
  pointer,
  pointerWorld,
  tilt,
  flight,
  gain,
  via,
  bowl,
  focus,
  toward,
  nearer,
  hourOverride,
  calm,
}: Props) {
  const { camera, size } = useThree();
  const from = useRef(act);
  /** The ground underfoot when the move began, whichever act that was. */
  const left = useRef<Ground>(groundOf(act.stage));
  const startHour = useRef(act.hour);
  const startUp = useRef(1);
  const startPose = useRef<Pose | null>(null);
  const live = useRef(pose());
  const settle = useRef(rest);
  settle.current = rest;
  const s = useRef({
    a: pose(),
    b: pose(),
    dir: new Vector3(),
    n: new Vector3(),
    v: new Vector3(),
  }).current;

  // In the same commit as the new act: a frame drawn in between would already show
  // the stage this flight has yet to reach.
  useLayoutEffect(() => {
    if (from.current === act) return;
    // Someone quicker than the first frame: nothing has been drawn to leave from, and
    // a flight that starts from nowhere never finds its bearings again.
    if (!startPose.current) settle.current(from.current, live.current);
    // Leave from what is actually on screen, even mid-flight.
    startPose.current = {
      eye: live.current.eye.clone(),
      look: live.current.look.clone(),
      fov: live.current.fov,
      shift: live.current.shift.clone(),
    };
    startHour.current = world.hour;
    startUp.current = world.up;
    left.current = readGround(world);
    Object.assign(flight.current, flight.current.next);
    if (flight.current.route === 'shrink') {
      // Same picture, other stage: from here on the valley is the model.
      toModel(startPose.current);
      left.current = { ...groundOf('valley'), disc: ALL, air: 1 / MODEL.scale };
    }
    handle.current.yaw = 0;
    handle.current.pitch = 0;
    flight.current.t = 0;
  }, [act, world, flight, handle]);

  /** An act's resting pose with sway, visitor offset and parallax applied. */
  function rest(target: Act, out: Pose): Pose {
    const shot = shotOf(target, size.width, size.height);
    const { eye, at, fov } = shot;
    const portrait = MathUtils.clamp(1.25 - size.width / size.height, 0, 0.8);
    out.look.set(at[0], at[1], at[2]);
    s.v.set(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
    // It backs away a little as the record fills.
    const by = calm || target.key !== 'season' ? 0 : nearer.current;
    const r = s.v.length() * (1 + portrait * 0.55) * (1 - by);
    const h = handle.current;
    const sway = calm ? 0 : Math.sin(world.time * SWAY_RATE) * (shot.sway ?? target.sway);
    const yaw =
      Math.atan2(s.v.x, s.v.z) + sway + h.yaw + pointer.current.x * 0.025 + tilt.x * 0.085;
    const base = Math.asin(s.v.y / s.v.length());
    // On the pond the camera must never dip under water.
    const pitch = MathUtils.clamp(
      base + h.pitch - pointer.current.y * 0.014 - tilt.y * 0.04,
      target.stage === 'estate' ? base - 0.03 : 0.02,
      1.45
    );
    out.eye.set(
      at[0] + Math.sin(yaw) * Math.cos(pitch) * r,
      at[1] + Math.sin(pitch) * r,
      at[2] + Math.cos(yaw) * Math.cos(pitch) * r
    );
    out.fov = fov + portrait * 12;
    // Beside the caption on a wide screen, above it on a tall one.
    const wide = MathUtils.clamp((size.width / size.height - 1) / 0.5, 0, 1);
    out.shift.set(target.shift[0] * wide, MathUtils.lerp(0.17, target.shift[1], wide));
    if (target.low) {
      const lying = wide * MathUtils.clamp((520 - size.height) / 100, 0, 1);
      out.shift.x += target.low[0] * lying;
      out.shift.y += target.low[1] * lying;
    }
    const { at: spot, weight } = focus.current;
    if (weight > 0.001) {
      // Upright the words are underneath, so it has to come up to the middle.
      out.look.lerp(spot, weight * MathUtils.lerp(0.7, 0.5, wide));
      out.eye.lerp(spot, weight * (calm ? 0 : 0.15));
    }
    // Far enough round for it to stand clear of the words.
    if (toward.current.weight > 0.001) {
      const by = toward.current.weight;
      out.look.lerp(toward.current.at, by * MathUtils.lerp(0.95, 0.85, wide));
      // And nearer, until it stands a third of the page high: among a hundred others a small
      // figure is lost from where the scene is seen, and a tall one needs no help.
      // The place given is the middle of it, so it is twice as high as that.
      const far = Math.max(1, out.eye.distanceTo(toward.current.at));
      const near = MathUtils.clamp(1 - (toward.current.at.y * 8) / far, 0, 0.36);
      out.eye.lerp(toward.current.at, by * (calm ? 0 : near));
    }
    return out;
  }

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1);
    world.time += calm ? delta * 0.25 : delta;

    const f = flight.current;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + delta / f.seconds);
      if (f.t >= 1) from.current = act;
    }
    const t = ease(f.t);

    const h = handle.current;
    if (!h.held && performance.now() - h.touched > 5000) {
      const home = Math.exp(-delta * 0.8);
      h.yaw *= home;
      h.pitch *= home;
    }

    rest(act, s.b);
    const now = live.current;
    const a = startPose.current;
    const flying = f.t < 1 && a !== null;

    if (flying) {
      if (f.route === 'unfurl') toModel(s.b);
      fly(now, f.route, t, a, s.b, bowl, world);
      stageFor(world, f.route, t, left.current, act.stage);
    } else {
      // The model has filled the frame: it is the valley again.
      if (world.stage === 'model' && act.stage === 'valley') toValley(now);
      world.stage = act.stage;
      Object.assign(world, groundOf(act.stage));
      world.wine.line = DRY;
      world.wine.full = 0;
      from.current = act;
      const k = f.snap || !a ? 1 : 1 - Math.exp(-delta * 5);
      f.snap = false;
      now.eye.lerp(s.b.eye, k);
      now.look.lerp(s.b.look, k);
      now.fov += (s.b.fov - now.fov) * k;
      now.shift.lerp(s.b.shift, k);
      startPose.current ??= pose();
    }

    // The clock only runs forward: dusk to sunrise goes by way of the night.
    const goal = hourOverride.current ?? act.hour;
    if (f.t < 1)
      world.hour =
        (startHour.current + hoursUntil(startHour.current, act.hour) * hoursAt(f.route, t)) % 24;
    else {
      let gap = hoursUntil(world.hour, goal);
      // A visitor turning the day may turn it back.
      if (hourOverride.current !== null && gap > 12) gap -= 24;
      else if (gap > 23.5) gap = 0;
      world.hour = (world.hour + gap * (1 - Math.exp(-delta * 3)) + 24) % 24;
    }
    // The moon goes down, or comes up, in the middle of a move.
    const up = act.moonless ? 0 : 1;
    world.up =
      f.t < 1 ? MathUtils.lerp(startUp.current, up, MathUtils.smoothstep(t, 0.08, 0.85)) : up;
    gain.current = f.t < 1 ? MathUtils.lerp(from.current.skyGain, act.skyGain, t) : act.skyGain;
    const stop = (of: Act) =>
      (of.exposure ?? 1) * (shotOf(of, size.width, size.height).exposure ?? 1);
    world.exposure = f.t < 1 ? MathUtils.lerp(stop(from.current), stop(act), t) : stop(act);
    const thin = (of: Act) => shotOf(of, size.width, size.height).air ?? 1;
    world.clear = f.t < 1 ? MathUtils.lerp(thin(from.current), thin(act), t) : thin(act);
    updateWorld(world);
    world.exposure *= daystop(world);

    const cam = camera as PerspectiveCamera;
    cam.position.copy(now.eye);
    cam.lookAt(now.look);
    cam.fov = now.fov;
    cam.near = 0.3;
    cam.far = 1000;
    cam.setViewOffset(
      size.width,
      size.height,
      -now.shift.x * size.width,
      now.shift.y * size.height,
      size.width,
      size.height
    );
    cam.updateMatrixWorld();
    // Where the flock crosses: in the sky ahead, or, when the lake comes up, over the lake.
    if (f.route === 'flood' || f.route === 'drain') via.set(3, 13.5, 2);
    else via.subVectors(now.look, now.eye).normalize().multiplyScalar(64).add(now.eye);

    // Where the hand is in the scene: on the water at the château, otherwise on
    // the plane through the subject.
    s.dir
      .set(pointer.current.x, pointer.current.y, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize();
    if (world.stage === 'estate' && s.dir.y < -0.01) {
      pointerWorld.copy(cam.position).addScaledVector(s.dir, -cam.position.y / s.dir.y);
    } else {
      s.n.subVectors(cam.position, now.look).normalize();
      const denom = s.dir.dot(s.n);
      const dist =
        s.v.subVectors(now.look, cam.position).dot(s.n) / (Math.abs(denom) > 1e-4 ? denom : -1);
      if (dist > 0) pointerWorld.copy(cam.position).addScaledVector(s.dir, dist);
    }
  }, -10);

  return null;
}
