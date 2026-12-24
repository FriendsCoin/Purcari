/**
 * Everything a visitor does to the canvas: drag to swing the camera, rest on a
 * grain to hear its name, click to read its record, brush the pond, turn the day
 * by its ring, knock on a glass, run a finger down the summer.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type Vector4 } from 'three';
import type { Act } from '../acts';
import type { Archive } from '../data';
import { SITE_X, type Layout } from '../layouts';
import { snoise } from '../noise';
import type { World } from '../world';
import type { Handle } from './Director';
import type { FieldControls } from './ParticleField';
import { drop } from './ripples';
import { dayAt, dialAt, glassAt, onRing, type Ray } from './touch';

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
  /** The day is being turned to this minute, or null when the hand lets go. */
  onTurn: (minute: number | null) => void;
  onKnock: (glass: number) => void;
  onDay: (day: number) => void;
}

export function Hands(props: Props) {
  const { archive, act, layout, world, controls, handle, pointer, progress, ripples } = props;
  const { camera, gl, size } = useThree();
  const at = useRef<{ x: number; y: number; type: string } | null>(null);
  const last = useRef({ hover: -1, scan: 0, ripple: 0, rx: 0, rz: 0 });
  const water = useRef(new Vector3()).current;
  const v = useRef(new Vector3()).current;
  const places = useMemo(() => archive.sites.map(s => SITE_X[s.site] ?? 0), [archive]);
  const ray = useRef<Ray>({ from: new Vector3(), along: new Vector3() }).current;
  const latest = useRef(props);
  latest.current = props;

  /** The line of sight through a point of the canvas. */
  function sight(px: number, py: number): Ray {
    ray.from.copy(camera.position);
    ray.along
      .set((px / size.width) * 2 - 1, 1 - (py / size.height) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    return ray;
  }
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // Where a point of the scene is on the page, for tests with a real pointer.
    const project = (x: number, y: number, z: number) => {
      const r = gl.domElement.getBoundingClientRect();
      const q = new Vector3(x, y, z).project(camera);
      return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - q.y * 0.5) * r.height };
    };
    Object.assign((globalThis as { __piece?: object }).__piece ?? {}, { project });
  });
  const see = useRef(sight);
  see.current = sight;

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
    let down: {
      x: number;
      y: number;
      yaw: number;
      pitch: number;
      moved: boolean;
      /** Took hold of the ring rather than of the camera. */
      ring: boolean;
    } | null = null;
    const minuteAt = (p: { x: number; y: number }) => dialAt(see.current(p.x, p.y));
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const press = (e: PointerEvent) => {
      const h = handle.current;
      const p = local(e);
      const hit = latest.current.act.key === 'dial' && progress.current >= 1 ? minuteAt(p) : null;
      const ring = hit !== null && onRing(hit.radius);
      down = { ...p, yaw: h.yaw, pitch: h.pitch, moved: false, ring };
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
      const h = handle.current;
      if (down.ring) {
        const hit = minuteAt(p);
        // Across the middle the angle means nothing.
        if (hit && hit.radius > 4) latest.current.onTurn(hit.minute);
        return;
      }
      const [yaw, pitch] = latest.current.act.reach;
      h.held = true;
      const was = h.yaw;
      h.yaw = Math.max(-yaw, Math.min(yaw, down.yaw - dx * 0.0042));
      h.pitch = Math.max(-pitch, Math.min(pitch, down.pitch + dy * 0.003));
      controls.current.swing += (h.yaw - was) * 1.6;
    };
    const release = (e: PointerEvent) => {
      const h = handle.current;
      h.held = false;
      h.touched = performance.now();
      el.style.cursor = '';
      if (down && !down.moved && progress.current >= 1) {
        const p = local(e);
        const now = latest.current;
        const fine = now.act.key === 'season' ? 10 : 22;
        const hit = find.current(p.x, p.y, e.pointerType === 'mouse' ? fine : fine + 16);
        now.onPick(hit < 0 ? null : hit);
        if (now.act.key === 'index') {
          const glass = glassAt(see.current(p.x, p.y), places);
          if (glass >= 0) now.onKnock(glass);
        }
        if (hit < 0 && now.act.key === 'season') {
          const day = dayAt(see.current(p.x, p.y), archive.meta.days);
          if (day >= 0) now.onDay(day);
        }
        if (hit < 0 && down.ring) now.onTurn(minuteAt(p)?.minute ?? null);
      }
      if (down?.ring) latest.current.onTurn(null);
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
  }, [gl, handle, pointer, controls, progress, archive, places]);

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
    // On the tower the thread itself can be read, so a grain has to be meant.
    const hit = free ? find.current(p.x, p.y, act.key === 'season' ? 7 : 16) : -1;
    // Under the grains: a turn of the thread, a glass, the ring of the day.
    let under = '';
    let day = -1;
    if (free && hit < 0) {
      const line = sight(p.x, p.y);
      if (act.key === 'season') day = dayAt(line, archive.meta.days);
      else if (act.key === 'index' && glassAt(line, places) >= 0) under = 'pointer';
      else if (act.key === 'dial') {
        const at2 = dialAt(line);
        if (at2 && onRing(at2.radius)) under = 'grab';
      }
      if (day >= 0) under = 'pointer';
    }
    controls.current.dayPoint = day;
    if (!handle.current.held && gl.domElement.style.cursor !== 'grabbing')
      gl.domElement.style.cursor = hit < 0 ? under : 'pointer';
    if (hit === l.hover) return;
    l.hover = hit;
    latest.current.onHover(hit < 0 || !p ? null : { index: hit, x: p.x, y: p.y });
  });

  return null;
}
