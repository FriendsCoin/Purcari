/**
 * The archive itself: one sprite per record, never more and never fewer.
 *
 * Up close a voice is a bird and a photograph is a pair of eyes; far away both
 * are light. Act changes redirect the same grains, picking up from wherever an
 * interrupted flight had got to.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  MathUtils,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { MODEL, turnAbout, type Layout } from '../layouts';
import type { World } from '../world';
import { sizeToTarget } from './points';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './particleShader';
import { STANDS, type Route } from './routes';

export interface FieldControls {
  pointer: Vector3;
  pointerStrength: number;
  /** Visible slice of the day, minutes. */
  window: [number, number];
  /** Season playback head in days, or -1. */
  dayCursor: number;
  species: number;
  station: number;
  /** 0 birds, 1 wild mammals, or -1 for everything. */
  kind: number;
  picked: number;
  /** Minute the dial's hand is on, or -1. */
  sweep: number;
  creature: number;
  drift: number;
  /** Leaves the doubtful species only in the mirror. */
  ghosts: boolean;
  /** Recently sung records: (index, world time). */
  sung: Vector2[];
  /** Species singing as one, the latest few: (id, world time). */
  chant: Vector2[];
  /** The hand among the singers: where, and whether it is there. */
  baton: Vector4;
  /** The pointer on the screen, −1…1. */
  gaze: Vector2;
  /** Seconds the columns of this act have been turning. */
  spin: number;
  /** Slope of the wine in Purcari's glass, and where that glass is: x, bottom, level, shown. */
  tilt: Vector2;
  bowl: Vector4;
  /** Glass just knocked on, or -1, and how hard the camera was just swung. */
  knock: number;
  swing: number;
  /** Day of the summer a visitor is pointing at, or -1. */
  dayPoint: number;
  /** Lantern over the stations a visitor is pointing at, or -1. */
  lamp: number;
  /** Hour of the petal a visitor is pointing at, or -1. */
  petal: number;
}

const SPREAD = 0.55;
const eased = (morph: number, seed: number) => {
  const t = Math.min(1, Math.max(0, morph * (1 + SPREAD) - seed * SPREAD));
  return t * t * (3 - 2 * t);
};

interface Props {
  archive: Archive;
  layout: Layout;
  controls: React.MutableRefObject<FieldControls>;
  world: World;
  seconds: number;
  /** How high grains arc in flight. */
  arc: number;
  /** By the `sky` the flock goes with the camera, past `via`. */
  route: Route;
  via: Vector3;
  /** Written with morph progress, 0–1. */
  progress: React.MutableRefObject<number>;
  /** A visitor asked for less movement. */
  calm: boolean;
}

/** Share of the journey spent overhead. Mirrors `aloft()` in the shader. */
const aloft = (e: number) =>
  MathUtils.smoothstep(e, 0, 0.36) * (1 - MathUtils.smoothstep(e, 0.64, 1));
const SKY_SPREAD = [30, 9, 24];

/** Moves a layout made for the valley onto the model, where the model stands in for it. */
function shrink(position: Float32Array, size: Float32Array) {
  const off = STANDS.toArray();
  for (let k = 0; k < position.length; k += 1) position[k] = position[k] * MODEL.scale + off[k % 3];
  for (let i = 0; i < size.length; i += 1) size[i] *= MODEL.scale;
}

export function ParticleField({
  archive,
  layout,
  controls,
  world,
  seconds,
  arc,
  route,
  via,
  progress,
  calm,
}: Props) {
  const n = archive.count;
  const camera = useThree(s => s.camera);
  const size = useThree(s => s.size);

  const field = useMemo(() => {
    const seed = new Float32Array(n);
    const scatter = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      seed[i] = s - Math.floor(s);
      scatter[i * 3] = Math.cos(i * 2.279) * (0.3 + seed[i]);
      scatter[i * 3 + 1] = 0.7 + seed[i] * 0.6;
      scatter[i * 3 + 2] = Math.sin(i * 1.985) * (0.3 + seed[i]);
    }
    const g = new BufferGeometry();
    const add = (name: string, data: Float32Array, size: number) =>
      g.setAttribute(name, new BufferAttribute(data, size));
    const buffers = {
      from: Float32Array.from(layout.position),
      to: Float32Array.from(layout.position),
      colorFrom: Float32Array.from(layout.color),
      colorTo: Float32Array.from(layout.color),
      sizeFrom: Float32Array.from(layout.size),
      sizeTo: Float32Array.from(layout.size),
      axis: new Float32Array(n * 3),
      seed,
      scatter,
    };
    add('position', buffers.from, 3);
    add('aTo', buffers.to, 3);
    add('aColorFrom', buffers.colorFrom, 3);
    add('aColorTo', buffers.colorTo, 3);
    add('aSizeFrom', buffers.sizeFrom, 1);
    add('aSizeTo', buffers.sizeTo, 1);
    add('aScatter', scatter, 3);
    add('aAxis', buffers.axis, 3);
    // Packed: WebGL guarantees only sixteen attributes.
    const when = new Float32Array(n * 2);
    const who = new Float32Array(n * 4);
    const tag = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      when.set([archive.minute[i], archive.day[i]], i * 2);
      who.set([archive.sp[i], archive.st[i], archive.kind[i], archive.src[i]], i * 4);
      tag.set([seed[i], i, archive.species[archive.sp[i]].doubtful ? 1 : 0], i * 3);
    }
    add('aWhen', when, 2);
    add('aWho', who, 4);
    add('aTag', tag, 3);

    const material = new ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        uMorph: { value: 1 },
        uVia: { value: via },
        uCross: { value: 0 },
        uArc: { value: 3 },
        uTime: { value: 0 },
        uScale: { value: 500 },
        uDrift: { value: 0 },
        uCreature: { value: 0 },
        uDay: { value: 0 },
        uPointer: { value: new Vector3(0, -999, 0) },
        uPush: { value: 0 },
        uWindow: { value: [0, 1440] },
        uDayCursor: { value: -1 },
        uSpecies: { value: -1 },
        uStation: { value: -1 },
        uKind: { value: -1 },
        uPicked: { value: -1 },
        uSweep: { value: -1 },
        uGhosts: { value: 0 },
        uMirror: { value: 0 },
        uSung: { value: controls.current.sung },
        uChant: { value: controls.current.chant },
        uTilt: { value: controls.current.tilt },
        uBowl: { value: controls.current.bowl },
        uDayPoint: { value: -1 },
        uSpin: { value: 0 },
        uWhirl: { value: 0 },
        uAspect: { value: 1.6 },
        uBaton: { value: new Vector4() },
        uGaze: { value: new Vector3() },
      },
    });
    const points = new Points(g, material);
    points.frustumCulled = false;
    points.renderOrder = 10;
    sizeToTarget(points, material.uniforms.uScale);
    const fit = points.onBeforeRender;
    points.onBeforeRender = (...call) => {
      // Water draws the scene through a camera of its own.
      material.uniforms.uMirror.value = call[2] === camera ? 0 : 1;
      fit.apply(points, call);
    };
    return { points, material, geometry: g, buffers };
    // The field outlives every act; layouts are written into it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archive, camera]);

  useEffect(
    () => () => {
      field.geometry.dispose();
      field.material.dispose();
    },
    [field]
  );

  const flight = useRef({ t: 1, m: 1, arc: 3, crossing: false, hold: 0, loan: false });

  useLayoutEffect(() => {
    const b = field.buffers;
    // They leave from where their column has turned to.
    for (let i = 0; i < n; i += 1) {
      const rate = b.axis[i * 3 + 2];
      if (rate !== 0)
        turnAbout(b.to, i, b.axis[i * 3], b.axis[i * 3 + 1], controls.current.spin * rate);
    }
    controls.current.spin = 0;
    field.material.uniforms.uWhirl.value = 0;
    if (layout.axis) b.axis.set(layout.axis);
    else b.axis.fill(0);
    const { m: t, arc: bow, crossing: high } = flight.current;
    const sky = via.toArray();
    for (let i = 0; i < n; i += 1) {
      const e = eased(t, b.seed[i]);
      const lift = Math.sin(e * Math.PI) * bow;
      const over = high ? aloft(e) : 0;
      for (let c = 0; c < 3; c += 1) {
        const k = i * 3 + c;
        b.from[k] += (b.to[k] - b.from[k]) * e + b.scatter[k] * lift;
        b.from[k] += (sky[c] + b.scatter[k] * SKY_SPREAD[c] - b.from[k]) * over;
        b.colorFrom[k] += (b.colorTo[k] - b.colorFrom[k]) * e;
      }
      b.sizeFrom[i] += (b.sizeTo[i] - b.sizeFrom[i]) * e;
    }
    b.to.set(layout.position);
    b.colorTo.set(layout.color);
    b.sizeTo.set(layout.size);
    if (route === 'shrink') shrink(b.from, b.sizeFrom);
    if (route === 'unfurl') shrink(b.to, b.sizeTo);
    for (const name of [
      'position',
      'aTo',
      'aColorFrom',
      'aColorTo',
      'aSizeFrom',
      'aSizeTo',
      'aAxis',
    ]) {
      field.geometry.getAttribute(name).needsUpdate = true;
    }
    flight.current = {
      t: 0,
      m: 0,
      arc,
      crossing: route === 'sky',
      // Nothing leaves the glass until the camera is down among the grains.
      hold: route === 'wine' ? 0.42 : 0,
      loan: route === 'unfurl',
    };
    progress.current = 0;
    // The route belongs to the move that brought this layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, field, n, arc, via, progress]);

  useFrame((_, delta) => {
    const u = field.material.uniforms;
    const c = controls.current;
    const f = flight.current;
    if (f.t < 1) {
      // `progress` may be pushed to 1 from outside to land everything at once.
      f.t = Math.min(1, Math.max(progress.current, f.t + Math.min(delta, 0.1) / seconds));
      progress.current = f.t;
    }
    if (f.loan) {
      if (world.stage === 'valley') {
        // The valley is itself again, and so are the places in it.
        const b = field.buffers;
        b.to.set(layout.position);
        b.sizeTo.set(layout.size);
        for (const name of ['aTo', 'aSizeTo']) field.geometry.getAttribute(name).needsUpdate = true;
        f.t = 1;
        f.loan = false;
        progress.current = 1;
      } else {
        // Until then the words, which are the valley's, stay away.
        f.t = Math.min(f.t, 0.9999);
        progress.current = Math.min(f.t, 0.6);
      }
    }
    f.m = f.hold ? Math.max(0, (f.t - f.hold) / (1 - f.hold)) : f.t;
    const ease = (rate: number) => 1 - Math.exp(-delta * rate);
    u.uMorph.value = f.m;
    u.uArc.value = f.arc;
    u.uCross.value = f.crossing ? 1 : 0;
    u.uTime.value = world.time;
    u.uDay.value = 1 - world.night;
    u.uPointer.value.copy(c.pointer);
    u.uPush.value += (c.pointerStrength - u.uPush.value) * ease(4);
    u.uDrift.value += (c.drift - u.uDrift.value) * ease(1.4);
    u.uCreature.value += (c.creature - u.uCreature.value) * ease(1.6);
    u.uWindow.value = c.window;
    u.uDayCursor.value = c.dayCursor;
    u.uDayPoint.value = c.dayPoint;
    u.uSpecies.value = c.species;
    u.uStation.value = c.station;
    u.uKind.value = c.kind;
    u.uPicked.value = c.picked;
    u.uSweep.value = c.sweep;
    const still = calm ? 0.25 : 1;
    u.uWhirl.value += ((f.t >= 1 ? 1 : 0) - u.uWhirl.value) * ease(1.2);
    c.spin += Math.min(delta, 0.1) * u.uWhirl.value * still;
    u.uSpin.value = c.spin;
    const hand = u.uBaton.value as Vector4;
    // It appears where it is, and only then follows.
    const follow = hand.w < 0.05 ? 1 : ease(9);
    hand.x += (c.baton.x - hand.x) * follow;
    hand.y += (c.baton.y - hand.y) * follow;
    hand.z += (c.baton.z - hand.z) * follow;
    hand.w += (c.baton.w - hand.w) * ease(c.baton.w > hand.w ? 5 : 1.4);
    const gaze = u.uGaze.value as Vector3;
    const here = c.pointerStrength > 0 ? 1 : 0;
    const turn = gaze.z < 0.05 ? 1 : ease(4.5);
    gaze.x += (c.gaze.x - gaze.x) * turn;
    gaze.y += (c.gaze.y - gaze.y) * turn;
    gaze.z += (here - gaze.z) * ease(2.2);
    u.uAspect.value = size.width / size.height;
    // They sink once the row has settled, so a visitor sees them go.
    const gone = c.ghosts && f.t >= 1 ? 1 : 0;
    u.uGhosts.value += (gone - u.uGhosts.value) * ease(gone ? 0.9 : 4);
  });

  return <primitive object={field.points} />;
}
