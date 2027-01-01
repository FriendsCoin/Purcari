/**
 * Everything a visitor does to the canvas: drag to swing the camera, rest on a
 * grain to hear its name, click to read its record, brush the pond, turn the day
 * by its ring, touch a berry, strum the harp, run a finger over the summer, light
 * a lantern, call the day to a petal, put up a flock.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type PerspectiveCamera, type Vector4 } from 'three';
import type { Act } from '../acts';
import { animalUnder } from '../rareModel';
import type { Archive } from '../data';
import {
  harvest,
  choirSeats,
  flocks,
  singerHeight,
  stringHeight,
  tailAt,
  type Layout,
  type Berry,
} from '../layouts';
import { redOf } from '../red';
import { flick, tick } from '../ui/gesture';
import { LAKE_MOON, type World } from '../world';
import type { Handle } from './Director';
import type { FieldControls } from './ParticleField';
import { pinAt, type Pins } from './pins';
import { drop } from './ripples';
import {
  dayAt,
  momentAt,
  needleAt,
  dialAt,
  flockAt,
  berryAt,
  groundUnder,
  onRing,
  petalOn,
  singerAt,
  stringAt,
  type Ray,
  type Stand,
  type Picked,
} from './touch';
import { whereabouts } from './whereabouts';
import { EARSHOT, planOf, zoneAt } from '../zones';

/** Where a touch belongs to the place and never to a grain that happens to be over it. */
const PLACED = new Set<string>(['map', 'red']);

export interface Hover {
  /** The record, or -1 for a berry. */
  index: number;
  x: number;
  y: number;
  berry?: Berry & { station: number };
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
  pins: React.MutableRefObject<Pins>;
  /** A point of the scene is to open, or whatever is open is to shut. */
  onOpen: (key: string | null) => void;
  onHover: (hover: Hover | null) => void;
  onTouch: () => void;
  /** The day is being turned to this minute, or null when the hand lets go. */
  onTurn: (minute: number | null) => void;
  onBerry: (picked: Picked) => void;
  /** A stroke up (1) or down (-1) the screen. */
  onFlick: (way: -1 | 1) => void;
  /** A page of the Red Book is to be turned: on (1) or back (-1). */
  onLeaf: (way: -1 | 1) => void;
  /** The needle is set down on the record at this moment of the summer, in days. */
  onNeedle: (at: number) => void;
  /** The needle is taken in the hand and carried there; null when it is let go. */
  onCarry: (at: number | null) => void;
  /** A touch on the needle itself: it stops, or goes on. */
  onPause: () => void;
  /** The record is playing: the needle is on its way round. */
  needleGoes: boolean;
  /** Whose voice the needle has just let out is written here, and goes with the needle. */
  tag: React.RefObject<HTMLElement | null>;
  /** The handle of the moon of «Лето»: it is kept on the moon in the sky. */
  moon: React.RefObject<HTMLElement | null>;
  onLamp: (record: number) => void;
  onPetal: (hour: number) => void;
  onFlock: (station: number) => void;
  /** The hand has come to a singer, this high up its column, 0–1. */
  onConduct: (species: number, high: number) => void;
}

export function Hands(props: Props) {
  const { archive, act, layout, world, controls, handle, pointer, progress, ripples, pins } = props;
  const { camera, gl, size } = useThree();
  const at = useRef<{ x: number; y: number; type: string } | null>(null);
  const last = useRef({ hover: -1, scan: 0, ripple: 0, rx: 0, rz: 0, pinned: false });
  const water = useRef(new Vector3()).current;
  const v = useRef(new Vector3()).current;
  const bunches = useMemo(() => harvest(archive), [archive]);
  const stands = useMemo(
    () =>
      [...choirSeats(archive).values()].map(
        ({ species, x, z }): Stand => ({ species: species.id, x, z, height: singerHeight(species) })
      ),
    [archive]
  );
  const strings = useMemo(
    () =>
      archive.species.map(s => {
        const [x, z, foot] = tailAt(archive, s.id);
        const height = stringHeight(s);
        // The leaf over a string that stands is a part of it.
        const leaf = foot > 0 ? 0.4 : 1.1 + height * 0.06;
        return { species: s.id, x, z, height, foot, leaf };
      }),
    [archive]
  );
  const over = useMemo(() => flocks(archive), [archive]);
  /** What of the map is under a point of the canvas: a station, or a zone of the ground. */
  const chart = useRef((px: number, py: number) => ({ px, py, station: -1, zone: -1 }));
  chart.current = (px, py) => {
    const p = archive.projection;
    const at = groundUnder(sight(px, py), p.groundAt, planOf(archive).half);
    if (!at) return { px, py, station: -1, zone: -1 };
    const ear = p.metresToUnits(EARSHOT);
    const station = archive.stations.findIndex(s => {
      const [x, z] = p.project(s.lat, s.lng);
      return Math.hypot(x - at[0], z - at[1]) < ear;
    });
    return { px, py, station, zone: zoneAt(archive, ...at) };
  };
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
    const where = (at: number) => project(...needleAt(archive, at));
    Object.assign((globalThis as { __piece?: object }).__piece ?? {}, { project, where });
  });
  const see = useRef(sight);
  see.current = sight;

  /** Nearest visible grain to a screen point, wherever it has flown or drifted to. */
  function nearest(px: number, py: number, radius: number): number {
    const c = controls.current;
    let best = -1;
    let bestD = radius * radius;
    // One that is seen whole is found by any part of it.
    for (const b of c.herd) {
      const off = Math.hypot(b.x - px, b.y - py) / (b.r + radius * 0.5);
      if (off < 1 && off * off * bestD < bestD) {
        bestD *= off * off;
        best = b.record;
      }
    }
    if (best >= 0) return best;
    for (let i = 0; i < archive.count; i += 1) {
      if (layout.size[i] === 0 && !layout.aloft) continue;
      if (c.kind >= 0 && archive.kind[i] !== c.kind) continue;
      if (c.species >= 0 && archive.sp[i] !== c.species) continue;
      if (archive.minute[i] < c.window[0] || archive.minute[i] > c.window[1]) continue;
      whereabouts(i, archive, layout, c, act.creature, world.time, v);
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
      /** A finger on the strings or among the singers: it plays. */
      plays: boolean;
      /** Took hold of the needle on the record of the summer. */
      needle: boolean;
      id: number;
      since: number;
    } | null = null;
    const minuteAt = (p: { x: number; y: number }) => dialAt(see.current(p.x, p.y));
    /** How far a point of the canvas is from the needle, in pixels. */
    const fromNeedle = (p: { x: number; y: number }) => {
      const at = controls.current.needle;
      if (at < 0 || latest.current.act.key !== 'season' || progress.current < 1) return Infinity;
      const q = new Vector3(...needleAt(archive, at)).project(camera);
      const r = el.getBoundingClientRect();
      return Math.hypot((q.x * 0.5 + 0.5) * r.width - p.x, (0.5 - q.y * 0.5) * r.height - p.y);
    };
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const press = (e: PointerEvent) => {
      // One hand at a time.
      if (down) return;
      const h = handle.current;
      const p = local(e);
      pins.current.hand = p;
      const { key } = latest.current.act;
      const finger = e.pointerType !== 'mouse' && progress.current >= 1;
      // Beside a point of the scene the needle is taken when it is the nearer of the two.
      const far = fromNeedle(p);
      const pin = pinAt(pins.current, p.x, p.y, Math.min(far, e.pointerType === 'mouse' ? 20 : 30));
      const plays =
        finger &&
        pin === null &&
        ((key === 'choir' && singerAt(see.current(p.x, p.y), stands, 4) !== null) ||
          (key === 'tail' && stringAt(see.current(p.x, p.y), strings, 2.4) !== null));
      const hit = latest.current.act.key === 'dial' && progress.current >= 1 ? minuteAt(p) : null;
      const ring = hit !== null && onRing(hit.radius);
      // Going round it is harder to catch, and is given more room.
      const needle =
        pin === null && far < (finger ? 38 : 24) * (latest.current.needleGoes ? 1.45 : 1);
      down = {
        ...p,
        yaw: h.yaw,
        pitch: h.pitch,
        moved: false,
        ring,
        plays,
        needle,
        id: e.pointerId,
        since: e.timeStamp,
      };
      el.setPointerCapture(e.pointerId);
      latest.current.onTouch();
    };
    /** The hand over the choir. A quick sweep still finds everyone it passed. */
    let singer = -1;
    const conduct = (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const { baton } = controls.current;
      const steps = Math.min(10, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 14)) || 1;
      let found = false;
      for (let k = 1; k <= steps; k += 1) {
        const x = from.x + ((to.x - from.x) * k) / steps;
        const y = from.y + ((to.y - from.y) * k) / steps;
        const hit = singerAt(see.current(x, y), stands);
        found = hit !== null;
        if (!hit) singer = -1;
        else {
          baton.set(hit.stand.x, hit.high * hit.stand.height, hit.stand.z, 1);
          if (hit.stand.species !== singer) {
            latest.current.onConduct(hit.stand.species, hit.high);
            if (down) tick(5);
          }
          singer = hit.stand.species;
        }
      }
      if (!found) baton.w = 0;
    };
    /** The hand across the harp: every string it crosses sounds, however fast it goes. */
    let plucked = -1;
    const strum = (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const steps = Math.min(24, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 5)) || 1;
      let sounded = 0;
      for (let k = 1; k <= steps; k += 1) {
        const x = from.x + ((to.x - from.x) * k) / steps;
        const y = from.y + ((to.y - from.y) * k) / steps;
        const hit = stringAt(see.current(x, y), strings);
        if (hit && hit.species !== plucked && sounded < 5) {
          latest.current.onConduct(hit.species, 0.35 + 0.65 * hit.high);
          sounded += 1;
          if (down) tick(5);
        }
        plucked = hit ? hit.species : -1;
      }
    };
    const move = (e: PointerEvent) => {
      if (down && e.pointerId !== down.id) return;
      const p = local(e);
      const before = at.current ?? p;
      const free = (!down || down.plays) && progress.current >= 1;
      if (latest.current.act.key === 'choir' && free) conduct(before, p);
      else controls.current.baton.w = 0;
      if (latest.current.act.key === 'tail' && free) strum(before, p);
      at.current = { ...p, type: e.pointerType };
      pins.current.hand = p;
      pointer.current.x = (p.x / el.clientWidth) * 2 - 1;
      pointer.current.y = 1 - (p.y / el.clientHeight) * 2;
      controls.current.gaze.set(pointer.current.x, pointer.current.y);
      // Round the tower the flock takes the hand for a falcon.
      controls.current.pointerStrength = latest.current.act.key === 'estate' ? 4.6 : 2.4;
      if (!down) return;
      const dx = p.x - down.x;
      const dy = p.y - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 6) return;
      down.moved = true;
      if (down.plays) return;
      el.style.cursor = 'grabbing';
      const h = handle.current;
      if (down.ring) {
        const hit = minuteAt(p);
        // Across the middle the angle means nothing.
        if (hit && hit.radius > 4) latest.current.onTurn(hit.minute);
        return;
      }
      if (down.needle) {
        const m = momentAt(see.current(p.x, p.y), archive);
        if (m) latest.current.onCarry(m.day + m.minute / 1440);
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
      if (down && e.pointerId !== down.id) return;
      const h = handle.current;
      h.held = false;
      h.touched = performance.now();
      el.style.cursor = '';
      const pressed = local(e);
      // A point can be pressed as soon as it is to be seen, the rest once all is in place.
      const early = down?.needle
        ? null
        : pinAt(pins.current, pressed.x, pressed.y, e.pointerType === 'mouse' ? 20 : 30);
      if (down && !down.moved && (progress.current >= 1 || early)) {
        const p = pressed;
        const now = latest.current;
        const mouse = e.pointerType === 'mouse';
        const pin = early;
        const { bloom } = pins.current;
        // A beam of the open flower is only asked what it is; the flower's heart shuts it.
        const off = bloom ? Math.hypot(p.x - bloom.x, p.y - bloom.y) : Infinity;
        if (pin || (bloom && off < bloom.reach * 1.1)) {
          if (pin) {
            tick(8);
            now.onOpen(pin);
          } else if (bloom && off < bloom.reach * 0.2) now.onOpen(null);
          down = null;
          now.onTouch();
          return;
        }
        /** What this touch opens, if anything. */
        let opens: string | null = null;
        const fine = 22;
        const petal =
          now.act.key === 'dial'
            ? petalOn(
                see.current(p.x, p.y),
                controls.current.petals,
                controls.current.sweep,
                controls.current.pose
              )
            : -1;
        // On the record of the summer a touch belongs to the needle, not to a grain: the
        // grooves lie closer together than a grain is wide. On the map it is the place's.
        const hit =
          petal >= 0 || now.act.key === 'season' || PLACED.has(now.act.key)
            ? -1
            : find.current(p.x, p.y, mouse ? fine : fine + 16);
        if (hit >= 0) opens = `record:${hit}`;
        if (now.act.key === 'estate') controls.current.clap = performance.now();
        if (now.act.key === 'land') {
          const flock = hit >= 0 ? archive.st[hit] : flockAt(see.current(p.x, p.y), over);
          if (flock >= 0) {
            now.onFlock(flock);
            opens ??= `station:${flock}`;
          }
        }
        if (now.act.key === 'map') {
          const { station, zone } = chart.current(p.x, p.y);
          if (station >= 0) opens = `station:${station}`;
          else if (zone >= 0) opens = `zone:${zone}`;
        }
        if (now.act.key === 'red') {
          const e = redOf(archive)[controls.current.page];
          if (e && animalUnder(see.current(p.x, p.y), e.sci)) opens = `species:${e.species.id}`;
        }
        if (now.act.key === 'index') {
          const picked = berryAt(see.current(p.x, p.y), bunches);
          if (picked) {
            now.onBerry(picked);
            tick(12);
            const { station, berries } = bunches[picked.bunch];
            const berry = berries[picked.berry];
            opens = berry ? `berry:${station}:${berry.species.id}` : `bunch:${station}`;
          }
        }
        if (now.act.key === 'choir') {
          const { baton } = controls.current;
          const who = singerAt(see.current(p.x, p.y), stands, 3);
          if (who) {
            baton.set(who.stand.x, who.high * who.stand.height, who.stand.z, 1);
            now.onConduct(who.stand.species, 1);
            opens = `species:${who.stand.species}`;
          }
          if (!mouse) globalThis.setTimeout(() => (baton.w = 0), 700);
        }
        if (now.act.key === 'tail') {
          const string = stringAt(see.current(p.x, p.y), strings, 1.4);
          if (string) {
            now.onConduct(string.species, 1);
            opens = `species:${string.species}`;
          }
        }
        if (now.act.key === 'season') {
          const m = momentAt(see.current(p.x, p.y), archive);
          if (down.needle) now.onPause();
          else if (m) now.onNeedle(m.day + m.minute / 1440);
          if (down.needle || m) tick(8);
        }
        if (hit >= 0 && now.act.key === 'stations') now.onLamp(hit);
        if (petal >= 0) now.onPetal(petal);
        else if (hit < 0 && down.ring) {
          // Long enough for the hand to get there, and then it is let go.
          now.onTurn(minuteAt(p)?.minute ?? null);
          globalThis.setTimeout(() => now.onTurn(null), 260);
        }
        now.onOpen(opens);
      }
      if (down?.ring && down.moved) latest.current.onTurn(null);
      if (down?.needle && down.moved) latest.current.onCarry(null);
      if (down?.moved && !down.ring && !down.plays && !down.needle && e.type === 'pointerup') {
        const p = local(e);
        const way = flick(p.x - down.x, p.y - down.y, e.timeStamp - down.since);
        if (way && e.pointerType !== 'mouse') latest.current.onFlick(way);
        else if (latest.current.act.key === 'red' && e.pointerType !== 'mouse') {
          // A quick stroke across sends for the next animal; a slow one walks round this one.
          const across = p.x - down.x;
          const quick = e.timeStamp - down.since < 420;
          if (quick && Math.abs(across) > 44 && Math.abs(across) > 1.5 * Math.abs(p.y - down.y)) {
            h.yaw = down.yaw;
            latest.current.onLeaf(across < 0 ? 1 : -1);
          }
        }
      }
      down = null;
      latest.current.onTouch();
    };
    const leave = (e: PointerEvent) => {
      at.current = null;
      // A finger that has touched a beam is gone, but the answer is still being read.
      if (e.pointerType === 'mouse') pins.current.hand = null;
      pins.current.over = null;
      controls.current.pointerStrength = 0;
      controls.current.baton.w = 0;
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
  }, [
    gl,
    camera,
    handle,
    pointer,
    controls,
    progress,
    archive,
    bunches,
    stands,
    strings,
    over,
    pins,
  ]);

  useFrame(() => {
    const now = performance.now();
    const l = last.current;
    const p = at.current;

    const tag = props.tag.current;
    if (tag) {
      const down = act.key === 'season' && controls.current.needle >= 0 && progress.current >= 1;
      if (down) {
        v.set(...needleAt(archive, controls.current.needle)).project(camera);
        const x = (v.x * 0.5 + 0.5) * size.width;
        // Where there is no room to the right of the needle, the name is written to its left.
        tag.classList.toggle('needle-tag--back', x > size.width - Math.min(260, size.width * 0.5));
        tag.style.transform = `translate3d(${x.toFixed(1)}px, ${((0.5 - v.y * 0.5) * size.height).toFixed(1)}px, 0)`;
      }
      tag.classList.toggle('is-down', down);
    }

    const sky = props.moon.current;
    if (sky) {
      let out = act.key === 'season' && progress.current >= 1;
      if (out) {
        v.copy(LAKE_MOON).multiplyScalar(600).add(camera.position).project(camera);
        const x = (v.x * 0.5 + 0.5) * size.width;
        const y = (0.5 - v.y * 0.5) * size.height;
        out = v.z < 1 && x > 16 && x < size.width - 16 && y > 30 && y < size.height - 30;
        if (out) {
          // As large as the sky draws it.
          const lens = (camera as PerspectiveCamera).projectionMatrix.elements[5];
          sky.style.setProperty('--r', `${(0.0131 * 1.8 * lens * size.height * 0.5).toFixed(1)}px`);
          sky.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          // Its name goes under it, and keeps to the page.
          const within = Math.min(Math.max(x, 84), size.width - 84);
          sky.style.setProperty('--aside', `${(within - x).toFixed(1)}px`);
        }
      }
      sky.classList.toggle('is-out', out);
    }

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
    const rests = p && p.type === 'mouse' && !handle.current.held;
    const able = rests && progress.current >= 1;
    const pin = rests ? pinAt(pins.current, p.x, p.y, 20) : null;
    // The keyboard may have it as well, while the mouse lies still.
    if (rests && (pin || l.pinned)) pins.current.over = pin;
    l.pinned = pin !== null;
    const { bloom } = pins.current;
    const inside = able && bloom && Math.hypot(p.x - bloom.x, p.y - bloom.y) < bloom.reach * 1.15;
    // Under a point or an open flower nothing else is asked.
    const free = able && !pin && !inside;
    // Here the turns themselves can be read, so a grain has to be meant.
    const petal =
      free && act.key === 'dial'
        ? petalOn(
            sight(p.x, p.y),
            controls.current.petals,
            controls.current.sweep,
            controls.current.pose
          )
        : -1;
    const hit = free && petal < 0 ? find.current(p.x, p.y, act.key === 'season' ? 7 : 16) : -1;
    // A lantern is one record, and its day is all that were let go with it.
    const lamp = act.key === 'stations' ? hit : -1;
    // Under the grains: a turn of the thread, a berry, the ring of the day.
    const flock =
      free && act.key === 'land'
        ? hit >= 0
          ? archive.st[hit]
          : flockAt(sight(p.x, p.y), over)
        : -1;
    let under = pin || petal >= 0 || flock >= 0 ? 'pointer' : '';
    let day = -1;
    const picked = free && act.key === 'index' ? berryAt(sight(p.x, p.y), bunches) : null;
    const berry = picked ? bunches[picked.bunch].berries[picked.berry] : undefined;
    if (picked) under = 'pointer';
    if (free && hit < 0 && petal < 0) {
      const line = sight(p.x, p.y);
      if (act.key === 'season') day = dayAt(line, archive);
      else if (act.key === 'dial') {
        const at2 = dialAt(line);
        if (at2 && onRing(at2.radius)) under = 'grab';
      }
      if (day >= 0) under = 'pointer';
    }
    if (free && act.key === 'season' && controls.current.needle >= 0) {
      // The needle can be taken and carried.
      v.set(...needleAt(archive, controls.current.needle)).project(camera);
      const off = Math.hypot(
        (v.x * 0.5 + 0.5) * size.width - p.x,
        (0.5 - v.y * 0.5) * size.height - p.y
      );
      if (off < 24) under = 'grab';
    }
    if (free && act.key === 'red') {
      const e = redOf(archive)[controls.current.page];
      if (e && animalUnder(sight(p.x, p.y), e.sci)) under = 'pointer';
    }
    const place = free && act.key === 'map' ? chart.current(p.x, p.y) : null;
    controls.current.zoneOver = place && place.station < 0 ? place.zone : -1;
    if (place && (place.station >= 0 || place.zone >= 0)) under = 'pointer';
    controls.current.dayPoint = day;
    controls.current.lamp = lamp;
    controls.current.petal = petal;
    controls.current.flock = flock;
    controls.current.bunch = picked?.bunch ?? -1;
    controls.current.berry = berry?.species.id ?? -1;
    if (!handle.current.held && gl.domElement.style.cursor !== 'grabbing')
      gl.domElement.style.cursor = hit < 0 || under === 'grab' ? under : 'pointer';
    // A berry speaks for itself, and for the sparks on it.
    const named = picked ? -2 - picked.bunch * 1000 - picked.berry : hit;
    if (named === l.hover) return;
    l.hover = named;
    const { x, y } = p ?? { x: 0, y: 0 };
    latest.current.onHover(
      berry && picked
        ? { index: -1, x, y, berry: { ...berry, station: bunches[picked.bunch].station } }
        : hit < 0 || !p || picked
          ? null
          : { index: hit, x, y }
    );
  });

  return null;
}
