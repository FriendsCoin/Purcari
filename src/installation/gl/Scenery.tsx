/**
 * What the abstract acts stand on. Each piece fades with its act; nothing is
 * mounted or torn down mid-flight.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from 'three';
import type { ActKey } from '../acts';
import type { Archive } from '../data';
import {
  DIAL,
  SEASON,
  SECTIONS,
  SITE_X,
  TAIL,
  choirSeats,
  hourAngle,
  seasonY,
  siteRadius,
  tailZ,
} from '../layouts';
import { INK } from '../theme';
import { skyAt, type World } from '../world';
import type { FieldControls } from './ParticleField';

type Fading = LineBasicMaterial | MeshBasicMaterial;

/** Line soup with a colour per segment. */
class Lines {
  private p: number[] = [];
  private c: number[] = [];
  private k = new Color();

  add(a: [number, number, number], b: [number, number, number], hex: string, level = 1) {
    this.p.push(...a, ...b);
    this.k.set(hex).multiplyScalar(level);
    for (let i = 0; i < 2; i += 1) this.c.push(this.k.r, this.k.g, this.k.b);
  }

  path(at: (t: number) => [number, number, number], steps: number, hex: string, level = 1) {
    for (let i = 0; i < steps; i += 1) this.add(at(i / steps), at((i + 1) / steps), hex, level);
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    return new LineSegments(
      g,
      new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      })
    );
  }
}

const circle =
  (r: number, y = 0, cx = 0, cz = 0) =>
  (t: number): [number, number, number] => [
    cx + Math.cos(t * Math.PI * 2) * r,
    y,
    cz + Math.sin(t * Math.PI * 2) * r,
  ];

function stationMarks(archive: Archive) {
  const group = new Group();
  for (const s of archive.stations) {
    const [x, z] = archive.projection.project(s.lat, s.lng);
    const y = archive.projection.ground(s.lat, s.lng);
    const tone = s.status === 'active' ? INK.lime : s.status === 'moved' ? INK.amber : INK.doubt;
    const ring = new Mesh(
      new RingGeometry(1.42, 1.5, 72),
      new MeshBasicMaterial({
        color: tone,
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        depthTest: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.35, z);
    ring.renderOrder = 5;
    ring.userData.level = s.status === 'active' ? 0.75 : 0.9;
    group.add(ring);
  }
  return group;
}

const DEEP = new Color('#141a3c');

/** The sky of 4 August as a band: every ten minutes in the colour it had. */
function dialPlate(archive: Archive) {
  const group = new Group();
  const R0 = DIAL.inner + 3.4;
  const R1 = DIAL.outer - 3;
  const N = 288;
  const pos: number[] = [];
  const col: number[] = [];
  const at = (i: number, r: number): [number, number, number] => {
    const a = hourAngle((i / N) * 1440);
    return [Math.cos(a) * r, 0, Math.sin(a) * r];
  };
  for (let i = 0; i < N; i += 1) {
    const sky = skyAt(((i + 0.5) / N) * 24);
    const inner = sky.mid.clone().lerp(sky.zenith, 0.35).multiplyScalar(0.36).add(DEEP);
    const outer = sky.glow.clone().lerp(sky.horizon, 0.45).multiplyScalar(0.32).add(DEEP);
    const quad: Array<[[number, number, number], Color]> = [
      [at(i, R0), inner],
      [at(i, R1), outer],
      [at(i + 1, R1), outer],
      [at(i, R0), inner],
      [at(i + 1, R1), outer],
      [at(i + 1, R0), inner],
    ];
    for (const [p, c] of quad) {
      pos.push(...p);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  const plate = new Mesh(
    g,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
    })
  );
  group.add(plate);

  const lines = new Lines();
  for (let h = 0; h < 24; h += 1) {
    const a = hourAngle(h * 60);
    const long = h % 3 === 0;
    lines.add(
      [Math.cos(a) * 14.2, 0, Math.sin(a) * 14.2],
      [Math.cos(a) * (long ? 15.6 : 14.8), 0, Math.sin(a) * (long ? 15.6 : 14.8)],
      INK.lime,
      long ? 0.8 : 0.35
    );
  }
  const [rise, set] = archive.sun[Math.min(67, archive.sun.length - 1)];
  for (const m of [rise, set]) {
    const a = hourAngle(m);
    lines.add(
      [Math.cos(a) * 14.2, 0.03, Math.sin(a) * 14.2],
      [Math.cos(a) * 29.4, 0.03, Math.sin(a) * 29.4],
      INK.amber,
      1
    );
  }
  lines.path(circle(DIAL.inner - 1.6), 160, INK.lime, 0.16);
  lines.path(circle(DIAL.outer + 0.9), 200, INK.lime, 0.16);
  group.add(lines.build());

  const hand = new Group();
  const needle = new Lines();
  needle.add([13, 0.1, 0], [30.5, 0.1, 0], INK.lime, 0.9);
  const sun = new Mesh(
    new CircleGeometry(0.75, 32),
    new MeshBasicMaterial({ color: '#fff3d8', transparent: true, side: DoubleSide })
  );
  sun.rotation.x = -Math.PI / 2;
  sun.position.set((R0 + R1) / 2, 0.12, 0);
  hand.add(needle.build(), sun);
  group.add(hand);
  return { group, hand };
}

function seasonCage(archive: Archive) {
  const group = new Group();
  const lines = new Lines();
  const { days } = archive.meta;
  const wall = SEASON.radius - 0.9;
  const at = (day: number, minute: number, r = wall): [number, number, number] => {
    const a = hourAngle(minute);
    return [Math.cos(a) * r, seasonY(archive, day), Math.sin(a) * r];
  };
  // Night, as a dark drape that widens as August comes.
  const pos: number[] = [];
  const SLICES = 26;
  for (let d = 0; d < days - 1; d += 1) {
    const [r0, s0] = archive.sun[d];
    const [r1, s1] = archive.sun[d + 1];
    for (let k = 0; k < SLICES; k += 1) {
      const m0 = (t: number) => s0 + (r0 + 1440 - s0) * t;
      const m1 = (t: number) => s1 + (r1 + 1440 - s1) * t;
      const a = at(d, m0(k / SLICES)),
        b = at(d, m0((k + 1) / SLICES));
      const c = at(d + 1, m1((k + 1) / SLICES)),
        e = at(d + 1, m1(k / SLICES));
      pos.push(...a, ...b, ...c, ...a, ...c, ...e);
    }
    lines.add(at(d, r0), at(d + 1, r1), INK.amber, 1);
    lines.add(at(d, s0), at(d + 1, s1), '#ff7d55', 0.9);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  const night = new Mesh(
    g,
    new MeshBasicMaterial({
      color: '#4c4aa8',
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    })
  );
  night.userData.level = 0.075;
  group.add(night);

  archive.daily.forEach((d, i) => {
    if (!d.date.endsWith('-01')) return;
    lines.path(circle(SEASON.radius + 2.6, seasonY(archive, i)), 120, INK.lime, 0.22);
  });
  for (const d of archive.meta.acousticSpan) {
    lines.path(circle(SEASON.radius + 2.6, seasonY(archive, d)), 120, INK.lime, 0.5);
  }
  group.add(lines.build());
  return group;
}

function choirStage(archive: Archive) {
  const lines = new Lines();
  const { seats, arcs } = choirSeats(archive);
  const rows = new Map<string, number[]>();
  for (const s of seats.values()) {
    const r = Math.hypot(s.x, s.z);
    const key = `${s.section}|${r.toFixed(1)}|${s.y}`;
    rows.set(key, [...(rows.get(key) ?? []), Math.atan2(-s.z, s.x)]);
  }
  for (const [key, angles] of rows) {
    const [, r, y] = key.split('|').map(Number);
    const a0 = Math.min(...angles) - 0.05;
    const a1 = Math.max(...angles) + 0.05;
    lines.path(
      t => {
        const a = a0 + (a1 - a0) * t;
        return [Math.cos(a) * r, y + 0.3, -Math.sin(a) * r];
      },
      56,
      INK.stone,
      0.26
    );
  }
  arcs.forEach(a =>
    lines.add(
      [Math.cos(a) * 9, 0, -Math.sin(a) * 9],
      [Math.cos(a) * 11.5, 0, -Math.sin(a) * 11.5],
      INK.stone,
      0.5
    )
  );
  const group = new Group();
  group.add(lines.build());
  return group;
}

function tailFloor(archive: Archive) {
  const lines = new Lines();
  const N = archive.species.length;
  lines.add([0, 0, TAIL.near + 2], [0, 0, TAIL.far - 4], INK.stone, 0.5);
  for (let i = 0; i < N; i += 10)
    lines.add([-1.6, 0, tailZ(archive, i)], [1.6, 0, tailZ(archive, i)], INK.stone, 0.4);
  const group = new Group();
  group.add(lines.build());
  return group;
}

function siteOutlines(archive: Archive) {
  const lines = new Lines();
  for (const s of archive.sites) {
    const cx = SITE_X[s.site] ?? 0;
    const r = siteRadius(s);
    const home = s.site === 'Purcari';
    lines.path(
      t => [cx + Math.cos(t * Math.PI * 2) * r, Math.sin(t * Math.PI * 2) * r, 0],
      160,
      INK.lime,
      home ? 0.55 : 0.4
    );
    if (home) continue;
    // One empty petal per species: a shape, with nothing recorded inside it.
    lines.path(
      t => {
        const a = t * Math.PI * 2;
        const q = r * (0.3 + 0.7 * Math.abs(Math.cos((a * s.richness) / 2)));
        return [cx + Math.cos(a) * q, Math.sin(a) * q, 0];
      },
      s.richness * 26,
      INK.dusk,
      0.5
    );
  }
  const group = new Group();
  group.add(lines.build());
  return group;
}

export function Scenery({
  archive,
  act,
  world,
  controls,
}: {
  archive: Archive;
  world: World;
  act: ActKey;
  controls: React.MutableRefObject<FieldControls>;
}) {
  const set = useMemo(() => {
    const dial = dialPlate(archive);
    const pieces: Array<{ group: Group; acts: ActKey[]; level: number }> = [
      { group: stationMarks(archive), acts: ['land', 'stations'], level: 0 },
      { group: dial.group, acts: ['dial'], level: 0 },
      { group: seasonCage(archive), acts: ['season'], level: 0 },
      { group: choirStage(archive), acts: ['choir'], level: 0 },
      { group: tailFloor(archive), acts: ['tail'], level: 0 },
      { group: siteOutlines(archive), acts: ['index'], level: 0 },
    ];
    return { pieces, hand: dial.hand };
  }, [archive]);

  useEffect(
    () => () =>
      set.pieces.forEach(({ group }) =>
        group.traverse(o => {
          const m = o as Mesh;
          m.geometry?.dispose();
          (m.material as Fading | undefined)?.dispose?.();
        })
      ),
    [set]
  );

  const first = useRef(true);
  useFrame((_, delta) => {
    for (const p of set.pieces) {
      // Nothing appears until its own ground is underfoot.
      const here = (world.stage === 'valley') === (p === set.pieces[0]) && world.stage !== 'estate';
      const goal = here && p.acts.includes(act) ? 1 : 0;
      p.level += (goal - p.level) * (first.current ? 1 : 1 - Math.exp(-delta * (goal ? 1.3 : 3.2)));
      p.group.visible = p.level > 0.004;
      if (!p.group.visible) continue;
      p.group.traverse(o => {
        const m = (o as Mesh).material as Fading | undefined;
        if (m) m.opacity = p.level * (o.userData.level ?? 1);
      });
    }
    first.current = false;
    const m = controls.current.sweep;
    set.hand.visible = m >= 0;
    if (m >= 0) set.hand.rotation.y = -hourAngle(m);
  });

  return (
    <>
      {set.pieces.map(p => (
        <primitive key={p.acts.join()} object={p.group} />
      ))}
    </>
  );
}

export { SECTIONS };
