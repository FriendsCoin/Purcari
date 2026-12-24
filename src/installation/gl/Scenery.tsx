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
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type PerspectiveCamera,
} from 'three';
import type { ActKey } from '../acts';
import type { Archive } from '../data';
import { INK } from '../theme';
import type { Stage, World } from '../world';
import type { FieldControls } from './ParticleField';
import { buildDial } from './dial';
import { buildGlasses } from './glass';
import { buildSpiral } from './spiral';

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
  fine,
}: {
  archive: Archive;
  world: World;
  act: ActKey;
  controls: React.MutableRefObject<FieldControls>;
  /** Enough GPU for the longer ray walks through the glass. */
  fine: boolean;
}) {
  const set = useMemo(() => {
    const dial = buildDial(archive);
    const spiral = buildSpiral(archive);
    const glasses = buildGlasses(archive, world, fine);
    const piece = (group: Group, stage: Stage, ...acts: ActKey[]): Piece => ({
      group,
      stage,
      acts,
      level: 0,
    });
    const marks = piece(stationMarks(archive), 'valley', 'land', 'stations');
    const round = piece(dial.group, 'model', 'dial');
    const thread = piece(spiral.group, 'lake', 'season');
    const cups = piece(glasses.group, 'lake', 'index');
    return { pieces: [marks, round, thread, cups], round, thread, cups, dial, spiral, glasses };
  }, [archive, world, fine]);

  useEffect(
    () => () => {
      set.pieces.forEach(({ group }) =>
        group.traverse(o => {
          const m = o as Mesh;
          m.geometry?.dispose();
          (m.material as MeshBasicMaterial | undefined)?.dispose?.();
        })
      );
      set.spiral.dispose();
      set.glasses.dispose();
    },
    [set]
  );

  const first = useRef(true);
  useFrame(({ camera, size }, delta) => {
    for (const p of set.pieces) {
      // Nothing appears until its own ground is underfoot.
      const goal = world.stage === p.stage && p.acts.includes(act) ? 1 : 0;
      p.level += (goal - p.level) * (first.current ? 1 : 1 - Math.exp(-delta * (goal ? 1.3 : 3.2)));
      p.group.visible = p.level > 0.004 && world.stage === p.stage;
      if (!p.group.visible) continue;
      p.group.traverse(o => {
        const m = (o as Mesh).material;
        if (m instanceof MeshBasicMaterial || m instanceof LineBasicMaterial)
          m.opacity = p.level * (o.userData.level ?? 1);
      });
    }
    first.current = false;

    const c = controls.current;
    set.dial.set(c.sweep, set.round.level, world.time);

    const thread = set.spiral.uniforms;
    thread.uLevel.value = set.thread.level;
    thread.uTime.value = world.time;
    thread.uHead.value = c.dayCursor < 0 ? 1e3 : c.dayCursor;

    const cups = set.glasses.uniforms;
    cups.uAmount.value = set.cups.level;
    cups.uTime.value = world.time;
    const lens = (camera as PerspectiveCamera).projectionMatrix.elements[5];
    cups.uPixel.value = 2 / (lens * size.height);
  });

  return (
    <>
      {set.pieces.map(p => (
        <primitive key={p.acts.join()} object={p.group} />
      ))}
    </>
  );
}
