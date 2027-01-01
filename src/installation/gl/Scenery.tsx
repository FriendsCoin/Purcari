/**
 * What each chart stands on or in. Every piece fades with its act; nothing is
 * mounted or torn down mid-flight.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  DoubleSide,
  Group,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type PerspectiveCamera,
  type Vector4,
} from 'three';
import type { ActKey } from '../acts';
import { lanternsOf } from '../aloft';
import type { Archive } from '../data';
import { MODEL } from '../layouts';
import { SAME, litOf } from '../moon';
import { INK } from '../theme';
import type { Stage, World } from '../world';
import type { FieldControls } from './ParticleField';
import type { Flight } from './Director';
import { buildDial } from './dial';
import { buildGrapes } from './grapes';
import { drop } from './ripples';
import { STANDS } from './routes';
import { buildEyes } from './eyes';
import { buildHarp } from './harp';
import { callUniforms, lightPools } from './calls';
import { buildLanterns } from './lanterns';
import { buildRare } from './rare';
import { buildSingers } from './singers';
import { swellTexture } from '../voices';
import { buildSpiral } from './spiral';
import { Choice } from './choice';
import { traceOf } from '../held';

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
        // Flat, so there is no back to draw before the front, nor a shader to look up twice.
        forceSinglePass: true,
        depthWrite: false,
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

interface Piece {
  group: Group;
  stage: Stage;
  acts: ActKey[];
  level: number;
}

export function Scenery({
  archive,
  act,
  world,
  controls,
  flight,
  ripples,
  fine,
}: {
  archive: Archive;
  world: World;
  act: ActKey;
  controls: React.MutableRefObject<FieldControls>;
  flight: React.MutableRefObject<Flight>;
  ripples: React.MutableRefObject<Vector4[]>;
  /** Enough GPU for rounder glass and fruit. */
  fine: boolean;
}) {
  const set = useMemo(() => {
    const dial = buildDial(archive);
    const spiral = buildSpiral(archive, fine);
    const harp = buildHarp(archive, world, controls.current.chant, swellTexture(archive), fine);
    const grapes = buildGrapes(archive, world, fine);
    const singers = buildSingers(
      archive,
      world,
      controls.current.chant,
      swellTexture(archive),
      fine
    );
    const piece = (group: Group, stage: Stage, ...acts: ActKey[]): Piece => {
      group.userData.lit = stage !== 'lake';
      return { group, stage, acts, level: 0 };
    };
    const marks = piece(stationMarks(archive), 'valley', 'land', 'stations');
    const strung = buildLanterns(archive, world, fine);
    lightPools(archive);
    const lamps = piece(strung.group, 'valley', 'stations');
    const round = piece(dial.group, 'model', 'dial');
    const thread = piece(spiral.group, 'lake', 'season');
    const eyes = buildEyes(archive);
    const shoreline = new Group();
    shoreline.add(eyes.points);
    const watch = piece(shoreline, 'lake', 'season');
    const row = piece(harp.group, 'lake', 'tail');
    const vine = piece(grapes.group, 'lake', 'index');
    const choir = piece(singers.group, 'lake', 'choir');
    const rare = buildRare(archive, world, fine);
    const animals = piece(rare.group, 'lake', 'red');
    // One species in hand is the same choice for everything that stands in the scenes.
    const only = new Choice();
    for (const u of [strung.uniforms, spiral.uniforms, grapes.uniforms]) u.uOnly.value = only;
    return {
      only,
      /** The species whose days, hours and layers these pieces are marked with. */
      marked: { species: -1, flower: -1 },
      pieces: [marks, lamps, round, thread, watch, choir, row, animals, vine],
      eyes,
      watch,
      choir,
      singers,
      strung,
      lamps,
      row,
      harp,
      rare,
      animals,
      marks,
      round,
      thread,
      vine,
      dial,
      spiral,
      grapes,
    };
  }, [archive, world, fine, controls]);

  useEffect(
    () => () => {
      set.pieces.forEach(({ group }) =>
        group.traverse(o => {
          const m = o as Mesh;
          m.geometry?.dispose();
          (m.material as MeshBasicMaterial | undefined)?.dispose?.();
        })
      );
      set.strung.dispose();
      set.dial.corolla.dispose();
      set.spiral.dispose();
      set.grapes.dispose();
      set.singers.dispose();
      set.rare.dispose();
    },
    [set]
  );

  const first = useRef(true);
  useFrame(({ camera, gl, size }, delta) => {
    for (const p of set.pieces) {
      // Nothing appears until its own ground is underfoot, and cut to size.
      const ready = p !== set.round || (world.disc < 37 && world.flood < 0.4);
      const { route, t } = flight.current;
      // The camera is on its way into a berry, or the lake is coming up to the ring.
      const wanted =
        (p === set.vine && route === 'wine') || (p === set.round && route === 'flood' && t < 0.4);
      // Nobody lights a lantern by day.
      const dusk = p !== set.lamps || world.sky.elevation < 0.5;
      const goal =
        world.stage === p.stage && (wanted || (p.acts.includes(act) && ready && dusk)) ? 1 : 0;
      if (p === set.vine && route === 'pour' && t < 1 && goal) p.level = 1;
      // A vine takes its time to grow.
      const comes = p === set.row ? 0.8 : 1.3;
      // Lanterns go out one by one, while the birds that were under them take off.
      const goes = p === set.lamps ? 0.9 : 3.2;
      p.level +=
        (goal - p.level) * (first.current ? 1 : 1 - Math.exp(-delta * (goal ? comes : goes)));
      // Marks on the valley go with it while it shrinks to the model.
      const placed = p === set.marks || p === set.lamps;
      const lent = placed && world.stage === 'model';
      if (placed) {
        p.group.scale.setScalar(lent ? MODEL.scale : 1);
        p.group.position.set(0, 0, 0);
        if (lent) p.group.position.copy(STANDS);
      }
      p.group.visible = p.level > 0.004 && (lent || world.stage === p.stage);
      if (!p.group.visible) continue;
      p.group.traverse(o => {
        const m = (o as Mesh).material;
        if (m instanceof MeshBasicMaterial || m instanceof LineBasicMaterial)
          m.opacity = p.level * (o.userData.level ?? 1);
      });
    }
    first.current = false;

    const c = controls.current;
    const { x: mine } = set.only.follow(c.species, delta);
    if (mine >= 0 && mine !== set.marked.species) {
      set.marked.species = mine;
      const trace = traceOf(archive, mine);
      set.spiral.only(trace.grid);
    }
    // The flower folds straight from one species to the next, without opening between.
    if (c.species !== set.marked.flower) {
      set.marked.flower = c.species;
      const day = c.species >= 0 ? traceOf(archive, c.species) : null;
      set.dial.corolla.only(day?.sung ?? null, day?.shots);
    }
    set.dial.corolla.tick(delta);
    set.dial.corolla.uniforms.uPose.value.set(c.pose.shut, c.pose.open);
    set.dial.corolla.scale(c.petalScale);
    set.dial.corolla.voices(c.petals);
    set.dial.set(c.sweep, set.round.level, world.time, c.petal, delta);
    // The rising lake floats the ring off its place.
    set.dial.group.position.y = MathUtils.smoothstep(world.flood, 0.4, 1) * 1.15;

    const strung = set.strung.uniforms;
    strung.uLevel.value = set.lamps.level;
    strung.uTime.value = world.time;
    strung.uWet.value = world.stage === 'valley' ? 1 : 0;
    strung.uStation.value.follow(c.station, delta);
    strung.uDay.value.follow(c.lamp >= 0 ? lanternsOf(archive).release[c.lamp] : -1, delta);
    strung.uKind.value.follow(c.kind, delta);
    [strung.uWindow.value[0], strung.uWindow.value[1]] = c.window;
    const lit = set.lamps.group.visible ? set.lamps.level : 0;
    // By day a ring has the sun to compete with.
    const day = world.stage === 'valley' && act === 'land' ? set.marks.level * 1.7 : 0;
    callUniforms.uCalled.value = Math.max(lit, day);
    callUniforms.uPooled.value = lit / Math.max(lit, day, 1e-3);
    callUniforms.uCallTime.value = world.time;
    if (set.lamps.group.visible) set.strung.glow(c.sung, world.time, c.lamp);

    const thread = set.spiral.uniforms;
    thread.uLevel.value = set.thread.level;
    thread.uTime.value = world.time;
    // Left half wound, it goes as it is.
    if (c.dayCursor >= 0) thread.uHead.value = c.dayCursor;
    else if (act === 'season') thread.uHead.value = 1e3;
    set.spiral.needle(act === 'season' ? c.needle : -1, delta);
    set.spiral.voice(world.time - c.onset.x, c.onset.y > 0.5);

    const harp = set.harp.uniforms;
    harp.uLevel.value = Math.min(1, set.row.level * 1.06);
    harp.uTime.value = world.time;
    harp.uOnly.value.follow(c.species, delta);

    if (set.animals.group.visible)
      set.rare.step(delta, {
        page: c.page,
        level: set.animals.level,
        gaze: c.gaze,
        camera: camera as PerspectiveCamera,
        ripples: ripples.current,
      });

    const choir = set.singers.uniforms;
    choir.uLevel.value = set.choir.level;
    choir.uTime.value = world.time;
    choir.uOnly.value.follow(c.species, delta);
    choir.uBaton.value.lerp(c.baton, 1 - Math.exp(-delta * 5));
    set.singers.lit();

    const fruit = set.grapes.uniforms;
    fruit.uAmount.value = set.vine.level;
    fruit.uTime.value = world.time;
    if (set.vine.group.visible) {
      const { row: bunches, lean } = set.grapes;
      if (c.knock >= 0) set.grapes.knock(c.knock, c.gaze.x * 0.12);
      set.grapes.step(delta, c.swing, (x, z) => drop(ripples.current, x, z, world.time, 0.5));
      bunches.forEach((m, i) => c.hang[m.station].copy(lean[i]));
      c.ripe = set.vine.level;
      const over = fruit.uOver.value;
      // The last one touched goes out before the next one lights up.
      if (c.berry >= 0 && (over.z < 0.05 || (over.x === c.bunch && over.y === c.berry)))
        over.set(c.bunch, c.berry, over.z);
      const on = c.berry >= 0 && over.x === c.bunch && over.y === c.berry ? 1 : 0;
      over.z += (on - over.z) * (1 - Math.exp(-delta * 12));
      const [last] = [...c.chant].sort((a, b) => b.y - a.y);
      fruit.uVoice.value.copy(last);
    } else c.ripe = 0;
    c.knock = -1;
    c.swing = 0;
    thread.uPoint.value.follow(c.dayPoint, delta);
    thread.uMoon.value.x = c.moon.x;
    thread.uMoon.value.y = c.moon.y;
    const eyes = set.eyes.uniforms;
    eyes.uMoon.value.set(c.moon.x, c.moon.y, SAME, litOf(c.moon.x));
    eyes.uLevel.value = set.watch.level;
    eyes.uTime.value = world.time;
    eyes.uDense.value = gl.getPixelRatio();
    const lens = (camera as PerspectiveCamera).projectionMatrix.elements[5];
    harp.uPixel.value = 2 / (lens * size.height);
    eyes.uPixel.value = harp.uPixel.value;
  });

  return (
    <>
      {set.pieces.map(p => (
        <primitive key={p.group.uuid} object={p.group} />
      ))}
    </>
  );
}
