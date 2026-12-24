/**
 * Camera and clock.
 *
 * Within a stage the camera travels while the day turns around it. Between stages
 * it looks up until there is nothing in frame but sky, the set changes below, and
 * it comes back down somewhere else. There is no cut and nothing fades to black.
 *
 * Visitors can take hold of the camera and swing it round the subject. It drifts
 * home after a few seconds, so an unattended wall always recovers its framing.
 */

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three';
import type { Act } from '../acts';
import { hoursUntil, updateWorld, type World } from '../world';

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
  /** Set to skip easing on the next frame. */
  snap?: boolean;
}

interface Props {
  act: Act;
  world: World;
  handle: React.MutableRefObject<Handle>;
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  pointerWorld: Vector3;
  flight: React.MutableRefObject<Flight>;
  gain: React.MutableRefObject<number>;
  /** Written with the patch of sky the flock crosses between stages. */
  via: Vector3;
  /** Hour to light the world by while an act plays through the day, or null. */
  hourOverride: React.MutableRefObject<number | null>;
  calm: boolean;
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const SWAY_RATE = 0.075;

interface Pose {
  eye: Vector3;
  look: Vector3;
  fov: number;
  /** Where the subject sits off centre, as a share of the frame. */
  shift: Vector2;
}

/** Heading, elevation and distance of a pose's line of sight. */
function aim(p: Pose, v: Vector3): [number, number, number] {
  v.subVectors(p.look, p.eye);
  const far = v.length();
  return [Math.atan2(v.x, v.z), Math.asin(v.y / far), far];
}

const pose = (): Pose => ({
  eye: new Vector3(),
  look: new Vector3(),
  fov: 40,
  shift: new Vector2(),
});

export function Director({
  act,
  world,
  handle,
  pointer,
  pointerWorld,
  flight,
  gain,
  via,
  hourOverride,
  calm,
}: Props) {
  const { camera, size } = useThree();
  const from = useRef(act);
  /** The ground underfoot when the move began, whichever act that was. */
  const left = useRef(act.stage);
  const startHour = useRef(act.hour);
  const startPose = useRef<Pose | null>(null);
  const live = useRef(pose());
  const s = useRef({
    a: pose(),
    b: pose(),
    dir: new Vector3(),
    n: new Vector3(),
    v: new Vector3(),
  }).current;

  useEffect(() => {
    if (from.current === act) return;
    // Leave from what is actually on screen, even mid-flight.
    startPose.current = {
      eye: live.current.eye.clone(),
      look: live.current.look.clone(),
      fov: live.current.fov,
      shift: live.current.shift.clone(),
    };
    startHour.current = world.hour;
    left.current = world.stage;
    handle.current.yaw = 0;
    handle.current.pitch = 0;
    flight.current.t = 0;
  }, [act, world, flight, handle]);

  /** An act's resting pose with sway, visitor offset and parallax applied. */
  function rest(target: Act, out: Pose): Pose {
    const upright = size.width < size.height * 0.85;
    const { eye, at, fov } = (upright && target.tall) || target.shot;
    const portrait = MathUtils.clamp(1.25 - size.width / size.height, 0, 0.8);
    out.look.set(at[0], at[1], at[2]);
    s.v.set(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
    const r = s.v.length() * (1 + portrait * 0.55);
    const h = handle.current;
    const sway = calm ? 0 : Math.sin(world.time * SWAY_RATE) * target.sway;
    const yaw = Math.atan2(s.v.x, s.v.z) + sway + h.yaw + pointer.current.x * 0.025;
    const base = Math.asin(s.v.y / s.v.length());
    // On the pond the camera must never dip under water.
    const pitch = MathUtils.clamp(
      base + h.pitch - pointer.current.y * 0.014,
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
    const crossing = left.current !== act.stage;
    const a = startPose.current;

    if (f.t < 1 && a) {
      if (crossing) {
        // Look up until only sky is left, glide to the new ground, look down again.
        const up = MathUtils.smootherstep(t, 0, 0.4) * (1 - MathUtils.smootherstep(t, 0.6, 1));
        const glide = MathUtils.smootherstep(t, 0.36, 0.64);
        const [yawA, pitchA, farA] = aim(a, s.v);
        const [yawB, pitchB, farB] = aim(s.b, s.v);
        const turn = MathUtils.euclideanModulo(yawB - yawA + Math.PI, Math.PI * 2) - Math.PI;
        const yaw = yawA + turn * glide;
        const pitch = MathUtils.lerp(t < 0.5 ? pitchA : pitchB, 1.42, up);
        const far = MathUtils.lerp(farA, farB, t);
        now.eye.lerpVectors(a.eye, s.b.eye, glide);
        now.eye.y += up * 8;
        now.look.set(
          now.eye.x + Math.sin(yaw) * Math.cos(pitch) * far,
          now.eye.y + Math.sin(pitch) * far,
          now.eye.z + Math.cos(yaw) * Math.cos(pitch) * far
        );
        now.fov = MathUtils.lerp(a.fov, s.b.fov, t) + up * 10;
        now.shift.lerpVectors(a.shift, s.b.shift, t);
        if (t >= 0.5) world.stage = act.stage;
      } else {
        now.eye.lerpVectors(a.eye, s.b.eye, t);
        const span = a.eye.distanceTo(s.b.eye);
        now.eye.y += Math.sin(Math.PI * t) * span * 0.12;
        // Swing around the subject instead of cutting through it.
        s.v.set(now.eye.x, 0, now.eye.z);
        const near = s.v.length();
        const want = MathUtils.lerp(
          Math.hypot(a.eye.x, a.eye.z),
          Math.hypot(s.b.eye.x, s.b.eye.z),
          t
        );
        if (near > 1 && near < want) {
          now.eye.x *= 1 + (want / near - 1) * 0.8;
          now.eye.z *= 1 + (want / near - 1) * 0.8;
        }
        now.look.lerpVectors(a.look, s.b.look, t);
        now.fov = MathUtils.lerp(a.fov, s.b.fov, t);
        now.shift.lerpVectors(a.shift, s.b.shift, t);
      }
    } else {
      world.stage = act.stage;
      from.current = act;
      const k = f.snap ? 1 : 1 - Math.exp(-delta * 5);
      f.snap = false;
      now.eye.lerp(s.b.eye, startPose.current ? k : 1);
      now.look.lerp(s.b.look, startPose.current ? k : 1);
      now.fov += (s.b.fov - now.fov) * (startPose.current ? k : 1);
      now.shift.lerp(s.b.shift, startPose.current ? k : 1);
      startPose.current ??= {
        eye: now.eye.clone(),
        look: now.look.clone(),
        fov: now.fov,
        shift: now.shift.clone(),
      };
    }

    // The clock only runs forward: dusk to sunrise goes by way of the night.
    const goal = hourOverride.current ?? act.hour;
    if (f.t < 1)
      world.hour = (startHour.current + hoursUntil(startHour.current, act.hour) * t) % 24;
    else {
      const gap = hoursUntil(world.hour, goal);
      world.hour = (world.hour + (gap > 23.5 ? 0 : gap) * (1 - Math.exp(-delta * 3))) % 24;
    }
    const aloft = act.stage === 'model' ? 1 : 0;
    const wasAloft = left.current === 'model' ? 1 : 0;
    world.aloft =
      f.t < 1 ? MathUtils.lerp(wasAloft, aloft, MathUtils.smoothstep(t, 0.3, 0.7)) : aloft;
    gain.current = f.t < 1 ? MathUtils.lerp(from.current.skyGain, act.skyGain, t) : act.skyGain;
    updateWorld(world);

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
    via.subVectors(now.look, now.eye).normalize().multiplyScalar(64).add(now.eye);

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
