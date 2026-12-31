/**
 * The animals that have come out of the dark (`herd.ts` says who): on the near bank with the
 * château behind them, and among the reeds with the lit glass behind them. They are the
 * same bodies as on the pages of the species, made a little at a time while the scene is
 * already on, and they mind the lantern in the visitor's hand and whoever is singing.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Group,
  HalfFloatType,
  MathUtils,
  Mesh,
  SphereGeometry,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type ShaderMaterial,
} from 'three';
import { ACTS, shotOf, upright, type Act } from '../acts';
import type { Archive } from '../data';
import {
  bankAt,
  bearing,
  herdOf,
  lowered,
  roams,
  seated,
  type Low,
  type Place,
  type Sitter,
} from '../herd';
import { ESTATE_SCALE } from '../estateModel';
import { choirSeats, singerHeight } from '../layouts';
import { beast } from '../study/beasts';
import { makeGlow } from '../study/coat';
import { ease, poseBeast, stand, type BeastPose } from '../study/poses';
import { buildRig, clayFor, type Rig } from '../study/rig';
import { spareOf } from '../study/sculpt';
import { LAKE_MOON, moonlight, type World } from '../world';
import { buildBank, soil, type Sight } from './bank';
import { built } from './built';
import type { Flight } from './Director';
import type { FieldControls } from './ParticleField';
import { makeNight, nightDress, type Night } from './pelt';

/** How finely they are made. */
export interface Herding {
  /** Skins of hair on the near ones, and on the far ones. */
  near: number;
  far: number;
  coarse: number;
  blades: number;
}

interface Member {
  s: Sitter;
  rig: Rig;
  root: Group;
  rest: BeastPose;
  low: Low;
  show: { value: number };
  heed: { look: number; nod: number; weight: number };
  ready: boolean;
}
interface Troop {
  night: Night;
  root: Group;
  members: Member[];
}

/** How closely the bank keeps to the eye: along, up, and turning with it. */
const KEEPS = { go: 0.955, up: 0.93, turn: 0.94 };
/** Seconds the scene has to itself before they are begun. */
const FIRST = 0.75;
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** How far to either side the bank is seen on such a page, and a little over. */
function sightOf(width: number, height: number): Sight {
  const { fov } = shotOf(ACTS[0], width, height);
  // Upright, the subject is in the middle of the page.
  const shift = upright(width, height) ? [0] : ACTS[0].shift;
  const all = (2 * Math.tan(MathUtils.degToRad(fov) / 2) * width) / height;
  return [(0.5 + shift[0]) * all + 0.14, (0.5 - shift[0]) * all + 0.14];
}

/** A low bed of mud under those who sit among the reeds. */
function mud(night: Night, members: Sitter[]): Group {
  const beds = new Group();
  const g = new SphereGeometry(1, 48, 24);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.12 * Math.sin(x * 4 + z * 3) + 0.05 * Math.sin(x * 9 - z * 7 + 1);
    p.setXYZ(i, x * k, y * (1 + 0.12 * Math.sin(x * 6 + z * 4)), z * k);
  }
  g.computeVertexNormals();
  const material = soil(night);
  for (const { at, size } of members) {
    const bed = new Mesh(g, material);
    bed.position.set(at.x, -0.04, at.z);
    bed.scale.set(0.7 * size, 0.13, 0.42 * size);
    bed.rotation.y = -at.turn;
    beds.add(bed);
  }
  return beds;
}

export function Beasts({
  archive,
  act,
  world,
  finish,
  cover,
  controls,
  pointer,
  flight,
  calm,
}: {
  archive: Archive;
  act: Act;
  world: World;
  finish: Herding;
  /** Several samples to a pixel. */
  cover: boolean;
  controls: React.MutableRefObject<FieldControls>;
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  flight: React.MutableRefObject<Flight>;
  calm: boolean;
}) {
  const { gl, scene, camera, size } = useThree();
  const seats = useMemo(() => choirSeats(archive).seats, [archive]);

  /** The page as it was opened: the grass is sown as wide as that. */
  const frame = useRef<[number, number]>([size.width, size.height]);

  const set = useMemo(() => {
    const root = new Group();
    const glow = makeGlow(cover);
    const made: Array<{ dispose(): void }> = [];
    const troop = (fall: number): Troop => {
      const t = { night: makeNight(fall), root: new Group(), members: [] };
      t.root.visible = false;
      root.add(t.root);
      return t;
    };
    const bank = troop(1.5);
    const isles = troop(0.05);
    const near = herdOf(archive, 'estate');
    const far = herdOf(archive, 'choir');
    const floor = buildBank(
      bank.night,
      finish.blades,
      near.flatMap(s => (s.tall ? [s.at, s.tall] : [s.at])),
      sightOf(...frame.current)
    );
    // The water below is not there to mirror the ground one stands on.
    const apart = (o: Group['children'][number]) => o.layers.set(1);
    floor.root.traverse(apart);
    bank.root.add(floor.root);
    isles.root.add(mud(isles.night, far));

    /** Its shaders are built aside, as those of the scene are, and it is shown after that. */
    const target = new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples: cover ? 4 : 0 });
    made.push(target);
    const prepare = (o: Group) => {
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      const waiting = built(gl, gl.compile(o, camera, scene));
      gl.setRenderTarget(before);
      return waiting;
    };
    /** A step of the work, or nothing left to do. */
    function* making(): Generator<void, void> {
      for (const [t, herd] of [
        [bank, near],
        [isles, far],
      ] as const) {
        // Those that will be seen on this page come first.
        const upon = upright(...frame.current);
        const last = (s: Sitter) => Number(upon && s.tall === null);
        for (const s of [...herd].sort((a, b) => last(a) - last(b))) {
          yield* clayFor(s.beast, beast(s.beast), finish.coarse);
          const show = { value: 0 };
          const rig = buildRig(
            s.beast,
            beast(s.beast),
            glow,
            { shells: t === bank ? finish.near : finish.far, strands: 0, coarse: finish.coarse },
            nightDress({ ...t.night, uShow: show }, cover)
          );
          const own = new Group();
          own.add(rig.group);
          own.visible = false;
          own.scale.setScalar(s.size * (t === bank ? ESTATE_SCALE : 1));
          if (t === bank) own.traverse(apart);
          t.root.add(own);
          made.push(rig);
          const rest = s.way === 'sit' ? seated(rig) : stand();
          poseBeast(rig, rest);
          const m: Member = {
            s,
            rig,
            root: own,
            rest,
            low: lowered(rig),
            show,
            heed: { look: 0, nod: 0, weight: 0 },
            ready: false,
          };
          t.members.push(m);
          void prepare(own).then(() => {
            m.ready = true;
          });
          yield;
        }
      }
    }
    const all = {
      root,
      bank,
      isles,
      floor,
      made,
      work: making(),
      frames: 0,
      age: 0,
      solid: false,
      up: 0,
    };
    void prepare(bank.root).then(() => {
      all.solid = true;
    });
    return all;
  }, [archive, finish, cover, gl, camera, scene]);

  useEffect(
    () => () => {
      set.made.forEach(m => m.dispose());
      set.root.traverse(o => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as ShaderMaterial | undefined)?.dispose?.();
      });
    },
    [set]
  );

  const now = useMemo(
    () => ({
      home: new Vector3(),
      at: new Vector3(),
      lamp: new Vector3(0, -99, 0),
      goal: new Vector3(),
      dir: new Vector3(),
      v: new Vector3(),
      moved: -99,
      x: 0,
      y: 0,
    }),
    []
  );

  useFrame((_, delta) => {
    const on = world.stage === 'estate' ? set.bank : act.key === 'choir' ? set.isles : null;
    const lake = world.stage === 'lake';
    set.bank.root.visible = world.stage === 'estate' && set.solid;
    // The bank comes up with the picture behind it, never ahead of it.
    if (set.solid && world.house.seen > 0)
      set.up = Math.min(1, set.up + Math.min(delta, 0.1) / 2.6);
    set.isles.root.visible = lake && act.key === 'choir';
    const c = controls.current;
    c.herd.length = 0;

    // Made while nobody waits for anything: after the first picture, never in a flight.
    set.frames += 1;
    set.age += delta;
    if (set.frames > 5 && set.age > FIRST && flight.current.t >= 1) {
      const until = performance.now() + spareOf(delta);
      while (performance.now() < until) if (set.work.next().done) break;
    }
    if (!on || !on.root.visible) return;

    const cam = camera as PerspectiveCamera;
    const tall = upright(size.width, size.height);
    const { night } = on;
    const estate = on === set.bank;
    night.uTime.value = world.time;

    // ---------------------------------------------------------------- the ground
    if (estate) {
      const shot = shotOf(ACTS[0], size.width, size.height);
      const portrait = MathUtils.clamp(1.25 - size.width / size.height, 0, 0.8);
      now.at.fromArray(shot.at);
      now.home
        .fromArray(shot.eye)
        .sub(now.at)
        .multiplyScalar(1 + portrait * 0.55)
        .add(now.at);
      const [was, is] = [now.home, cam.position].map(p =>
        Math.atan2(p.x - now.at.x, p.z - now.at.z)
      );
      on.root.position.set(
        MathUtils.lerp(now.home.x, cam.position.x, KEEPS.go),
        MathUtils.lerp(now.home.y, cam.position.y, KEEPS.up) +
          (tall ? 0.03 : -0.07) -
          0.9 * (1 - ease(set.up)),
        MathUtils.lerp(now.home.z, cam.position.z, KEEPS.go)
      );
      on.root.rotation.y = wrap(is - was) * KEEPS.turn;
      on.root.updateMatrixWorld();
      set.floor.grass.material.uniforms.uTall.value = size.height * gl.getPixelRatio();
    }

    // ---------------------------------------------------------------- the light
    const { x, y } = pointer.current;
    if (Math.abs(x - now.x) + Math.abs(y - now.y) > 0.004) now.moved = world.time;
    now.x = x;
    now.y = y;
    const led = now.moved > 0 && world.time - now.moved < 6;
    if (led) now.dir.set(x, y, 0.5);
    else {
      // Somebody walks by with it.
      const s = world.time * 0.21;
      const low = (estate ? (tall ? -0.12 : -0.74) : -0.3) + 0.07 * Math.sin(s * 1.7);
      now.dir.set(tall ? 0.62 * Math.sin(s) : 0.42 + 0.52 * Math.sin(s), low, 0.5);
    }
    now.dir.unproject(cam).sub(cam.position).normalize();
    // As far as where they sit.
    const deep = (5.4 - cam.position.z) / Math.min(now.dir.z, -0.05);
    // On a phone they are seen against the water: the lantern goes on this side of them.
    const reach = estate ? (tall ? 3.3 : 3.75) : MathUtils.clamp(deep, 4, 60);
    now.goal.copy(cam.position).addScaledVector(now.dir, reach);
    now.lamp.lerp(now.goal, now.lamp.y < -50 ? 1 : 1 - Math.exp(-delta * (led ? 7 : 1.2)));
    night.uLamp.value.copy(now.lamp);
    if (estate) {
      // What lights them is the house and the lantern, so they wait for its lamps.
      const dark = world.night * world.house.lamps;
      night.uBehind.value.set(-0.02, 0.12, -1).normalize();
      night.uAbove.value.copy(world.sky.mid).multiplyScalar(world.sky.ambient * (tall ? 8 : 3.8));
      night.uBelow.value
        .copy(world.sky.horizon)
        .multiplyScalar(world.sky.ambient * (tall ? 1.5 : 0.12));
      night.uFire.value.setRGB(1, 0.56, 0.24).multiplyScalar(0.12 + 2.45 * dark);
      night.uFlame.value.setRGB(1, 0.62, 0.3).multiplyScalar((tall ? 5.2 : led ? 2.6 : 1.6) * dark);
    } else {
      // Behind them is all the glass, and it is warm; the moon only looks on from above.
      night.uBehind.value.copy(LAKE_MOON).setY(0).normalize();
      night.uBehind.value.set(night.uBehind.value.x * 0.4, 0.3, -1).normalize();
      night.uAbove.value
        .setRGB(0.2, 0.28, 0.5)
        .multiplyScalar((tall ? 1.7 : 1) * (0.45 + 0.6 * moonlight(world)));
      night.uBelow.value.setRGB(0.05, 0.04, 0.05);
      night.uFire.value.setRGB(1, 0.62, 0.32).multiplyScalar(2.6);
      night.uFlame.value.setRGB(1, 0.62, 0.3).multiplyScalar(led ? 2.4 : 1.2);
    }
    night.uShow.value = estate ? world.house.seen : 1;

    // ---------------------------------------------------------------- the bodies
    /** Whoever sang last, for as long as anybody would still look that way. */
    let song: Vector3 | null = null;
    if (!estate) {
      let last = 3.2;
      for (const { x: who, y: when } of c.chant) {
        const seat = who >= 0 && seats.get(who);
        const ago = world.time - when;
        if (!seat || ago < 0 || ago > last) continue;
        last = ago;
        song = now.goal.set(seat.x, singerHeight(seat.species) * 0.7, seat.z);
      }
    }
    for (const m of on.members) {
      const { s, rig, root: own } = m;
      const place: Place | null = tall && s.tall !== undefined ? s.tall : s.at;
      const i = s.record;
      const out =
        (c.kind >= 0 && archive.kind[i] !== c.kind) ||
        (c.species >= 0 && archive.sp[i] !== c.species) ||
        archive.minute[i] < c.window[0] ||
        archive.minute[i] > c.window[1];
      own.visible = place !== null && m.ready;
      if (!place || !m.ready) continue;
      const goal = (out ? 0.14 : 1) * night.uShow.value;
      m.show.value += (goal - m.show.value) * (1 - Math.exp(-delta * 1.1));
      const clock = calm ? world.time * 0.6 : world.time;
      const walk = roams(place, clock, s.seed);
      const foot = estate ? bankAt(walk.x, walk.z) + 0.004 : 0.05;
      own.position.set(walk.x, foot, walk.z);
      own.rotation.y = -walk.turn;
      own.updateMatrixWorld();
      // Those past the edge of the page are not drawn, here or in the water.
      const { back, front, top } = rig.reach;
      const big = own.scale.x;
      const lens = cam.projectionMatrix.elements[5] * size.height * 0.5;
      const from = cam.position.distanceTo(own.getWorldPosition(now.v));
      const r = ((Math.max(top, (front - back) * 0.62) * 0.5 * big) / from) * lens;
      own.localToWorld(now.v.set((back * 0.5 + front) / 2, top * 0.55, 0)).project(cam);
      const px = (now.v.x * 0.5 + 0.5) * size.width;
      const py = (0.5 - now.v.y * 0.5) * size.height;
      own.visible = now.v.z < 1 && px > -2.5 * r && px < size.width + 2.5 * r;
      if (!own.visible) continue;
      // Where a hand finds it.
      if (!out) c.herd.push({ record: i, x: px, y: py, r });

      // What it minds: a voice first, and then the lantern, if that is anywhere near.
      const head = rig.bones[3].getWorldPosition(now.v);
      const to = song ?? now.lamp;
      const [dx, dy, dz] = [to.x - head.x, to.y - head.y, to.z - head.z];
      const facing = own.rotation.y + (estate ? on.root.rotation.y : 0);
      const wide = estate ? 1.15 : 5;
      const mind = song ? 0.95 : led ? Math.exp(-((Math.hypot(dx, dy, dz) / wide) ** 2) * 0.7) : 0;
      const look = MathUtils.clamp(wrap(Math.atan2(-dz, dx) - facing), -1.3, 1.3);
      const nod = MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.45, 0.5);
      const k = 1 - Math.exp(-delta * (3.2 + s.seed * 0.7));
      m.heed.look += (look - m.heed.look) * k;
      m.heed.nod += (nod - m.heed.nod) * k;
      m.heed.weight += (mind - m.heed.weight) * k;
      poseBeast(
        rig,
        bearing(s, m.rest, m.low, clock, m.heed, {
          gone: walk.gone / own.scale.x,
          share: walk.share,
          sniff: walk.sniff,
        })
      );
    }
  });

  return <primitive object={set.root} />;
}
