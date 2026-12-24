/**
 * The archive itself: one sprite per record, never more and never fewer.
 *
 * Up close a voice is a bird and a photograph is a pair of eyes; far away both
 * are light. Act changes redirect the same grains, picking up from wherever an
 * interrupted flight had got to.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Archive } from '../data';
import type { Layout } from '../layouts';
import type { World } from '../world';
import { sizeToTarget } from './foliage';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './particleShader';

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
  /** Recently sung records: (index, world time). */
  sung: Vector2[];
  /** Species singing as one: (id, world time). */
  chant: Vector2;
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
  /** How high grains arc in flight; crossings between stages go through the sky. */
  arc: number;
  /** Written with morph progress, 0–1. */
  progress: React.MutableRefObject<number>;
}

export function ParticleField({ archive, layout, controls, world, seconds, arc, progress }: Props) {
  const n = archive.count;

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
      from: Float32Array.from(layout.position), to: Float32Array.from(layout.position),
      colorFrom: Float32Array.from(layout.color), colorTo: Float32Array.from(layout.color),
      sizeFrom: Float32Array.from(layout.size), sizeTo: Float32Array.from(layout.size),
      seed, scatter,
    };
    add('position', buffers.from, 3);
    add('aTo', buffers.to, 3);
    add('aColorFrom', buffers.colorFrom, 3);
    add('aColorTo', buffers.colorTo, 3);
    add('aSizeFrom', buffers.sizeFrom, 1);
    add('aSizeTo', buffers.sizeTo, 1);
    add('aScatter', scatter, 3);
    // Packed: WebGL guarantees only sixteen attributes.
    const when = new Float32Array(n * 2);
    const who = new Float32Array(n * 4);
    const tag = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      when.set([archive.minute[i], archive.day[i]], i * 2);
      who.set([archive.sp[i], archive.st[i], archive.kind[i], archive.src[i]], i * 4);
      tag.set([seed[i], i], i * 2);
    }
    add('aWhen', when, 2);
    add('aWho', who, 4);
    add('aTag', tag, 2);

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
        uMorph: { value: 1 }, uArc: { value: 3 }, uTime: { value: 0 }, uScale: { value: 500 },
        uDrift: { value: 0 }, uCreature: { value: 0 }, uDay: { value: 0 },
        uPointer: { value: new Vector3(0, -999, 0) }, uPush: { value: 0 },
        uWindow: { value: [0, 1440] }, uDayCursor: { value: -1 }, uSpecies: { value: -1 },
        uStation: { value: -1 }, uKind: { value: -1 }, uPicked: { value: -1 }, uSweep: { value: -1 },
        uSung: { value: controls.current.sung }, uChant: { value: controls.current.chant },
      },
    });
    const points = new Points(g, material);
    points.frustumCulled = false;
    points.renderOrder = 10;
    sizeToTarget(points, material.uniforms.uScale);
    return { points, material, geometry: g, buffers };
    // The field outlives every act; layouts are written into it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archive]);

  useEffect(
    () => () => {
      field.geometry.dispose();
      field.material.dispose();
    },
    [field]
  );

  const flight = useRef({ t: 1, arc: 3 });

  useLayoutEffect(() => {
    const b = field.buffers;
    const { t, arc: bow } = flight.current;
    for (let i = 0; i < n; i += 1) {
      const e = eased(t, b.seed[i]);
      const lift = Math.sin(e * Math.PI) * bow;
      for (let k = i * 3; k < i * 3 + 3; k += 1) {
        b.from[k] += (b.to[k] - b.from[k]) * e + b.scatter[k] * lift;
        b.colorFrom[k] += (b.colorTo[k] - b.colorFrom[k]) * e;
      }
      b.sizeFrom[i] += (b.sizeTo[i] - b.sizeFrom[i]) * e;
    }
    b.to.set(layout.position);
    b.colorTo.set(layout.color);
    b.sizeTo.set(layout.size);
    for (const name of ['position', 'aTo', 'aColorFrom', 'aColorTo', 'aSizeFrom', 'aSizeTo']) {
      field.geometry.getAttribute(name).needsUpdate = true;
    }
    flight.current = { t: 0, arc };
    progress.current = 0;
  }, [layout, field, n, arc, progress]);

  useFrame((_, delta) => {
    const u = field.material.uniforms;
    const c = controls.current;
    const f = flight.current;
    if (f.t < 1) {
      // `progress` may be pushed to 1 from outside to land everything at once.
      f.t = Math.min(1, Math.max(progress.current, f.t + delta / seconds));
      progress.current = f.t;
    }
    const ease = (rate: number) => 1 - Math.exp(-delta * rate);
    u.uMorph.value = f.t;
    u.uArc.value = f.arc;
    u.uTime.value = world.time;
    u.uDay.value = 1 - world.night;
    u.uPointer.value.copy(c.pointer);
    u.uPush.value += (c.pointerStrength - u.uPush.value) * ease(4);
    u.uDrift.value += (c.drift - u.uDrift.value) * ease(1.4);
    u.uCreature.value += (c.creature - u.uCreature.value) * ease(1.6);
    u.uWindow.value = c.window;
    u.uDayCursor.value = c.dayCursor;
    u.uSpecies.value = c.species;
    u.uStation.value = c.station;
    u.uKind.value = c.kind;
    u.uPicked.value = c.picked;
    u.uSweep.value = c.sweep;
  });

  return <primitive object={field.points} />;
}
