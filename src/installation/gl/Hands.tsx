/**
 * Everything a visitor does to the canvas: drag to swing the camera, rest on a
 * grain to hear its name, click to read its record, brush the pond.
 */

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Vector4 } from 'three';
import type { Act } from '../acts';
import type { Archive } from '../data';
import type { Layout } from '../layouts';
import { snoise } from '../noise';
import type { World } from '../world';
import type { Handle } from './Director';
import type { FieldControls } from './ParticleField';
import { drop } from './ripples';

export interface Hover {
  index: number;
  x: number;
  y: number;
}

interface Props {
  archive: Archive;
  act: Act;
  layout: Layout;
  world: World;
  controls: React.MutableRefObject<FieldControls>;
  handle: React.MutableRefObject<Handle>;
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  progress: React.MutableRefObject<number>;
  ripples: React.MutableRefObject<Vector4[]>;
  onPick: (index: number | null) => void;
  onHover: (hover: Hover | null) => void;
  onTouch: () => void;
}

export function Hands(props: Props) {
  const { archive, act, layout, world, controls, handle, pointer, progress, ripples } = props;
  const { camera, gl, size } = useThree();
  const at = useRef<{ x: number; y: number; type: string } | null>(null);
  const last = useRef({ hover: -1, scan: 0, ripple: 0, rx: 0, rz: 0 });
  const water = useRef(new Vector3()).current;
  const v = useRef(new Vector3()).current;
  const latest = useRef(props);
  latest.current = props;

  /** Nearest visible grain to a screen point, following the flock's real drift. */
  function nearest(px: number, py: number, radius: number): number {
    const c = controls.current;
    const drift = c.drift;
    const t = world.time;
    let best = -1;
    let bestD = radius * radius;
    for (let i = 0; i < archive.count; i += 1) {
      if (c.kind >= 0 && archive.kind[i] !== c.kind) continue;
      if (c.species >= 0 && archive.sp[i] !== c.species) continue;
      if (archive.minute[i] < c.window[0] || archive.minute[i] > c.window[1]) continue;
      const x = layout.position[i * 3];
      // A species that lives in the mirror is found where the mirror shows it.
      const flip = c.ghosts && archive.species[archive.sp[i]].doubtful ? -1 : 1;
      const y = layout.position[i * 3 + 1] * flip;
      const z = layout.position[i * 3 + 2];
      const k = drift * (1 - archive.src[i] * act.creature);
      v.set(x, y, z);
      if (k > 0.3) {
        const a = x * 0.034 + t * 0.05,
          b = y * 0.034 + t * 0.02,
          d = z * 0.034 - t * 0.035;
        v.x += snoise(a, b, d) * k;
        v.y += 0.55 * snoise(a + 31.4, b + 31.4, d + 31.4) * k;
        v.z += snoise(a + 67.1, b + 67.1, d + 67.1) * k;
      }
      v.project(camera);
      if (v.z > 1) continue;
      const dx = (v.x * 0.5 + 0.5) * size.width - px;
      const dy = (0.5 - v.y * 0.5) * size.height - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }
  const find = useRef(nearest);
  find.current = nearest;

  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const press = (e: PointerEvent) => {
      const h = handle.current;
      down = { ...local(e), yaw: h.yaw, pitch: h.pitch, moved: false };
      el.setPointerCapture(e.pointerId);
      latest.current.onTouch();
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      at.current = { ...p, type: e.pointerType };
      pointer.current.x = (p.x / el.clientWidth) * 2 - 1;
      pointer.current.y = 1 - (p.y / el.clientHeight) * 2;
      controls.current.pointerStrength = 2.4;
      if (!down) return;
      const dx = p.x - down.x;
      const dy = p.y - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 6) return;
      down.moved = true;
      el.style.cursor = 'grabbing';
      const [yaw, pitch] = latest.current.act.reach;
      const h = handle.current;
      h.held = true;
      h.yaw = Math.max(-yaw, Math.min(yaw, down.yaw - dx * 0.0042));
      h.pitch = Math.max(-pitch, Math.min(pitch, down.pitch + dy * 0.003));
    };
    const release = (e: PointerEvent) => {
      const h = handle.current;
      h.held = false;
      h.touched = performance.now();
      el.style.cursor = '';
      if (down && !down.moved && progress.current >= 1) {
        const p = local(e);
        const hit = find.current(p.x, p.y, e.pointerType === 'mouse' ? 22 : 38);
        latest.current.onPick(hit < 0 ? null : hit);
      }
      down = null;
      latest.current.onTouch();
    };
    const leave = () => {
      at.current = null;
      controls.current.pointerStrength = 0;
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl, handle, pointer, controls, progress]);

  useFrame(() => {
    const now = performance.now();
    const l = last.current;
    const p = at.current;

    const wet = world.stage === 'estate' || world.stage === 'lake';
    if (p && wet && now - l.ripple > 130) {
      // Where the hand meets the water, whatever the act is about.
      v.set(pointer.current.x, pointer.current.y, 0.5).unproject(camera).sub(camera.position);
      const far = -camera.position.y / v.y;
      water.copy(camera.position).addScaledVector(v, far);
      const moved = Math.hypot(water.x - l.rx, water.z - l.rz);
      const pond = world.stage === 'lake' || (water.z > 28 && water.z < 72);
      if (far > 0 && moved > 0.8 && pond && camera.position.distanceTo(water) < 150) {
        drop(ripples.current, water.x, water.z, world.time, Math.min(1, moved / 3));
        l.ripple = now;
        l.rx = water.x;
        l.rz = water.z;
      }
    }

    if (now - l.scan < 90) return;
    l.scan = now;
    const free = p && p.type === 'mouse' && !handle.current.held && progress.current >= 1;
    const hit = free ? find.current(p.x, p.y, 16) : -1;
    if (hit === l.hover) return;
    l.hover = hit;
    if (!handle.current.held) gl.domElement.style.cursor = hit < 0 ? '' : 'pointer';
    latest.current.onHover(hit < 0 || !p ? null : { index: hit, x: p.x, y: p.y });
  });

  return null;
}
