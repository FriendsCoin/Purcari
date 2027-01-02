/**
 * The layer of film: a ribbon of a year from the camera traps, threaded through whatever
 * scene is on. It lies where it was laid while the scene stands, goes along with the camera
 * when that flies to another, and is wound over to that scene's cut on the way. A frame that
 * is entered is drawn here too, over everything.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Texture,
  Vector3,
  Vector4,
} from 'three';
import { framingOf, upright, type Act } from '../acts';
import type { Archive } from '../data';
import { CLIPS } from '../film/clips';
import { clipFile, printFile, sheetFiles } from '../film/files';
import { BEFORE, MANY, PICTURE, PITCH, RATIO, STEP, lay, layFilm, wayOf } from '../film/paths';
import { follow, keepsTo, makeShot, widen } from '../film/follow';
import { PRINTS, hasPrint, nextPrint } from '../film/prints';
import { LEADER, frameAt, nearestTurn, run, step, windOver } from '../film/reel';
import type { FilmState, Hit } from '../film/state';
import { roomOf, spread } from '../film/table';
import { standsIn } from '../film/stand';
import { ClipStore, PrintStore, load, makeSheet, roll, unload, type Player } from '../film/store';
import type { Show } from '../study/show';
import type { World } from '../world';
import type { Flight } from './Director';
import { buildCast } from './cast';
import { buildFigure } from './figure';
import { buildGate, portOf, seenOf } from './gate';
import { ACROSS, CUP, buildStrip } from './strip';
import { buildTable } from './spread';
import { buildTail } from './tail';

interface Props {
  archive: Archive;
  act: Act;
  world: World;
  flight: React.MutableRefObject<Flight>;
  film: React.MutableRefObject<FilmState>;
  show: React.MutableRefObject<Show>;
  /** Clips in the order this scene has them in; with a species in the hand, its own alone. */
  frames: number[];
  /** The clip it opens on. */
  start: number;
  /** Small pictures, and fewer steps to work them out. */
  small: boolean;
  calm: boolean;
  /** How the phone is tipped, -1…1. */
  tilt: { x: number; y: number };
  /** Where the hand is, −1…1 from the middle. */
  pointer: React.MutableRefObject<{ x: number; y: number }>;
}

/** Seconds a frame stays in the gate when nobody pulls the film. */
const STAYS = 6.5;
/** Seconds more for the one whose place has been asked for, the way there among them. */
const LINGERS = 12;
/** Frames on either side of the gate that can be reached by hand. */
const REACH = 9;
const HALF = (PICTURE * RATIO) / PITCH / 2;
/**
 * The film is the nearest thing in the scene, and the camera never stands quite still: hung
 * in one place for good it would drift out of the window. Most of the way it comes along.
 */
const ALONG = 0.86;
/** Frames there are of the ribbon before the gate, and after it. */
const REEL = [BEFORE * STEP, (MANY - 1 - BEFORE) * STEP];

/** Turned no way at all. */
const NONE = new Quaternion();

const smooth = (t: number) => MathUtils.smoothstep(t, 0, 1);

/** How far a clip has to have moved for its beginning to be a jump from its end. */
const JUMP = 0.05;
/** Seconds the lamp takes to come back after that. */
const BLINK = 0.1;
/** Seconds a photograph takes to come up over its frame. */
const COMES = 3.4;
/** Then the line between the two goes over it once, stands in the middle of the animal, and back. */
const PASSES = [0.5, 2.3];

export function Film({
  archive,
  act,
  world,
  flight,
  film,
  show,
  frames,
  start: opening,
  small,
  calm,
  tilt,
  pointer,
}: Props) {
  const { camera, gl, scene, size } = useThree();
  const tile = useMemo((): [number, number] => (small ? [160, 86] : [320, 172]), [small]);
  const strip = useMemo(() => buildStrip(tile, small ? 24 : 40), [tile, small]);
  const gate = useMemo(() => buildGate(!small, tile), [small, tile]);
  const figure = useMemo(() => buildFigure(), []);
  const cast = useMemo(() => buildCast(small ? 220 : 460), [small]);
  const table = useMemo(() => buildTable(strip.uniforms, small), [strip, small]);
  /** The end of it, at the side of the page while the rest is away. It has small pictures. */
  const scrap = useMemo(() => new Texture(), []);
  const tail = useMemo(() => buildTail(strip.uniforms, scrap), [strip, scrap]);
  useEffect(
    () => () => {
      tail.dispose();
      scrap.dispose();
    },
    [tail, scrap]
  );
  const store = useMemo(() => new ClipStore(clipFile, small ? 3 : 4), [small]);
  const prints = useMemo(() => new PrintStore(printFile), []);
  const sheet = useMemo(() => makeSheet(sheetFiles(small)), [small]);

  const s = useMemo(
    () => ({
      act: null as Act | null,
      /** The film as it lay in the scene before, and lies in this one; and as it is now. */
      was: lay(),
      next: lay(),
      now: lay(),
      shape: '',
      /** 0 the way it lay, 1 the way it lies. */
      laid: 1,
      /** How far it goes along with the camera rather than stays in the scene. */
      grip: 0,
      /** Where it stood before the camera as that took off. */
      pos: new Vector3(),
      turn: new Quaternion(),
      home: new Vector3(),
      homeTurn: new Quaternion(),
      at: new Vector3(),
      atTurn: new Quaternion(),
      matrix: new Matrix4(),
      look: new Vector3(),
      up: new Vector3(0, 1, 0),
      v: new Vector3(),
      w: new Vector3(),
      a: new Vector3(),
      b: new Vector3(),
      n: new Vector3(),
      /** Frames that are spliced on when it has been wound over. */
      coming: null as number[] | null,
      loaded: '',
      ticked: 0,
      told: -2,
      still: null as Texture | null,
      asked: false,
      /** What is on it has come, or never will. */
      ready: false,
      fade: [0, 0] as [number, number],
      live: [-9, -9] as [number, number],
      lift: 0,
      liftAt: 0,
      /** Where the frame that was entered is on the strip. */
      corners: new Float32Array(8),
      seen: new Vector4(),
      /** What was seen of the frame before. */
      past: new Vector4(0.5, 0.5, 0.5, 0.5),
      entered: -1,
      /** The lamp goes down while a clip is wound to the moment of its photograph. */
      lamp: 1,
      /** The windows that are kept on the animals: in the gate, under the hand, and entered. */
      eyes: [0, 1, 2].map(() => ({
        clip: -1,
        share: 0,
        lamp: 1,
        now: makeShot(),
        to: makeShot(),
      })),
      wide: makeShot(),
      /** How far whoever is in the gate has come out of it, and been thrown on to the land. */
      step: 0,
      thrown: 0,
      place: new Vector3(),
      placed: '',
      /** What lies on the table, and in a page of which shape. */
      spread: '',
      strips: null as FilmState['strips'] | null,
      /** The end at the side: whether its pictures are asked for, there, and it is to be drawn. */
      scrap: false,
      hung: false,
      tail: false,
      end: [] as number[],
      ended: null as number[] | null,
    }),
    []
  );

  useEffect(() => {
    scene.add(strip.mesh);
    return () => {
      scene.remove(strip.mesh);
      strip.dispose();
    };
  }, [scene, strip]);
  useEffect(() => {
    scene.add(figure.mesh);
    return () => {
      scene.remove(figure.mesh);
      figure.dispose();
    };
  }, [scene, figure]);
  useEffect(() => {
    scene.add(cast.group);
    return () => {
      scene.remove(cast.group);
      cast.dispose();
    };
  }, [scene, cast]);
  useEffect(() => {
    const f = film.current;
    f.table = table;
    return () => {
      f.table = null;
      table.dispose();
    };
  }, [film, table]);
  useEffect(() => () => gate.dispose(), [gate]);
  useEffect(() => () => store.dispose(), [store]);
  useEffect(() => () => prints.dispose(), [prints]);
  useEffect(
    () => () => {
      unload(sheet.video);
      sheet.moving.dispose();
      s.still?.dispose();
      s.still = null;
      // Another strip, when the picture is made lighter on the way, is to be dressed again.
      s.asked = false;
      s.ready = false;
      s.loaded = '';
    },
    [sheet, s]
  );

  /** A point of the film: so many frames from the gate, −½…½ across it. */
  function spot(along: number, across: number, out: Vector3): Vector3 {
    const p = strip.at.array as Float32Array;
    const i = MathUtils.clamp(along / STEP + BEFORE, 0, MANY - 1.001);
    const j = MathUtils.clamp((across + 0.5) * (ACROSS - 1), 0, ACROSS - 1.001);
    const [i0, j0] = [Math.floor(i), Math.floor(j)];
    const [u, v] = [i - i0, j - j0];
    const read = (k: number, n: number) => p[k * 3 + n];
    const k = i0 * ACROSS + j0;
    const of = (n: number) =>
      (read(k, n) * (1 - v) + read(k + 1, n) * v) * (1 - u) +
      (read(k + ACROSS, n) * (1 - v) + read(k + ACROSS + 1, n) * v) * u;
    return out.set(of(0), of(1), of(2));
  }
  /** And past its edges, as if it were wider than it is. */
  function beyond(along: number, across: number, out: Vector3): Vector3 {
    const on = MathUtils.clamp(across, -0.5, 0.5);
    spot(along, on, out);
    if (on === across) return out;
    spot(along, -on, s.v);
    return out.addScaledVector(s.v.subVectors(out, s.v), (across - on) / (2 * on));
  }
  /** Keeps a window on the animal of a clip as its time goes by. */
  function watch(eye: (typeof s.eyes)[number], p: Player | undefined, clip: number, delta: number) {
    const long = p?.ready ? p.video.duration : 0;
    const time = long > 0 ? p!.video.currentTime : 0;
    const share = long > 0 ? time / long : 0;
    follow(clip, share, eye.to);
    const fresh = eye.clip !== clip || share < eye.share - 0.4;
    const k = fresh || calm ? 1 : 1 - Math.exp(-delta * 9);
    eye.now.x += (eye.to.x - eye.now.x) * k;
    eye.now.y += (eye.to.y - eye.now.y) * k;
    eye.now.half += (eye.to.half - eye.now.half) * k;
    eye.now.foot += (eye.to.foot - eye.now.foot) * k;
    eye.now.any = eye.to.any;
    eye.now.ground = eye.to.ground;
    eye.clip = clip;
    eye.share = share;
    // Where the end and the beginning are far apart the lamp goes out between them.
    const [a, b] = [follow(clip, 0, s.wide), { x: 0, y: 0 }];
    [b.x, b.y] = [a.x, a.y];
    follow(clip, 1, s.wide);
    const jumps = Math.hypot(s.wide.x - b.x, s.wide.y - b.y) > JUMP;
    const near = Math.min(time, long - time);
    eye.lamp =
      jumps && long > 0 && !p!.video.paused ? 0.3 + 0.7 * MathUtils.smoothstep(near, 0, BLINK) : 1;
    return eye;
  }
  /** The same on the page, −1…1; false where it is behind the eye. */
  function onPage(along: number, across: number, out: Vector3): boolean {
    spot(along, across, out);
    s.w.copy(out).applyMatrix4(camera.matrixWorldInverse);
    const ahead = s.w.z < -0.3;
    out.project(camera);
    return ahead;
  }

  /** The frame under a point of the canvas: the nearest of those that are there. */
  function hit(px: number, py: number): Hit | null {
    const f = film.current;
    if (!strip.mesh.visible || f.let < 0.6) return null;
    const [x, y] = [(px / size.width) * 2 - 1, 1 - (py / size.height) * 2];
    const mid = Math.round(f.reel.at);
    let best: Hit | null = null;
    let least = Infinity;
    for (let k = -REACH; k <= REACH; k += 1) {
      const frame = mid + k;
      const along = frame - f.reel.at;
      if (along < strip.uniforms.uEnds.value.x + 0.8 || along > strip.uniforms.uEnds.value.y - 0.4)
        continue;
      const quad: Array<[number, number]> = [];
      let ahead = true;
      for (const [u, v] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]) {
        ahead = onPage(along + u, v, s.a) && ahead;
        quad.push([s.a.x, s.a.y]);
      }
      if (!ahead) continue;
      const turns = quad.map(([ax, ay], i) => {
        const [bx, by] = quad[(i + 1) % 4];
        return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
      });
      if (Math.abs(turns.reduce((a, b) => a + b, 0)) < 4) continue;
      const far = spot(along, 0, s.b).distanceTo(camera.position);
      if (far >= least) continue;
      least = far;
      const dx = ((quad[1][0] + quad[2][0] - quad[0][0] - quad[3][0]) / 4) * size.width;
      const dy = (-(quad[1][1] + quad[2][1] - quad[0][1] - quad[3][1]) / 4) * size.height;
      const pitch = Math.max(8, Math.hypot(dx, dy));
      best = {
        frame,
        clip: frameAt(frame, f.frames),
        pitch,
        along: [dx / pitch, dy / pitch],
      };
    }
    return best;
  }
  film.current.hit = hit;

  /** Where the film hangs when the camera stands where it was put. */
  function home(of: Act, pos: Vector3, turn: Quaternion) {
    const { at, away } = framingOf(of, size.width, size.height);
    s.look.set(at[0], at[1], at[2]);
    pos.set(at[0] + away[0], at[1] + away[1], at[2] + away[2]);
    s.matrix.lookAt(pos, s.look, s.up);
    turn.setFromRotationMatrix(s.matrix);
  }

  /**
   * The photograph over the frame it was made from. The clip stands at that very moment, the
   * photograph comes up, and there is a line between the two that can be drawn across.
   */
  function develop(delta: number, grown: number) {
    const inside = film.current.inside!;
    const u = gate.uniforms;
    const mine = PRINTS[inside.clip];
    const u2 = u.uDev.value;
    if (hasPrint(inside.was) && inside.devWas > 0)
      u.uPrintWas.value = prints.ask(inside.was).texture;
    u2.y = inside.pulled < 1 ? inside.devWas : 0;
    u.uLine.value.set(0, inside.lineWas);
    let lamp = 1;
    if (!mine) inside.dev = 0;
    else {
      // It is likely to be asked for, and then the one after it.
      const print = inside.print || inside.since > 0.7 ? prints.ask(inside.clip) : null;
      if (inside.print && inside.dev > 0.5)
        prints.ask(nextPrint(inside.clip, 1, film.current.frames));
      if (print) u.uPrint.value = print.texture;
      if (inside.print) {
        const p = store.of(inside.clip);
        const there = p?.ready ? Math.abs(p.video.currentTime - mine.at) < 0.012 : false;
        if (p?.ready && !there && !p.video.seeking) p.video.currentTime = mine.at;
        const ready = there && !p!.video.seeking && print!.ready && inside.pulled >= 1;
        // While the clip is wound to that moment the lamp is down.
        if (!there && inside.pulled >= 1 && inside.dev === 0) lamp = 0.35;
        if (ready && grown >= 1)
          inside.dev = Math.min(1, inside.dev + delta / (calm ? 0.3 : COMES));
        if (inside.dev >= 1 && inside.shown >= 0) {
          inside.shown += delta;
          const seen = u.uSeen.value;
          const half = (s.eyes[2].now.x - seen.x) / seen.z / 2 + 0.5;
          const [from, to] = PASSES;
          if (inside.shown > to) {
            inside.lineTo = 0;
            inside.shown = -1;
          } else if (inside.shown > from) inside.lineTo = MathUtils.clamp(half, 0.3, 0.7);
        }
      } else if (inside.dev > 0) {
        // The line takes it off again, and the clip goes on.
        inside.lineTo = 1;
        inside.shown = -1;
        if (inside.line > 0.995) [inside.dev, inside.line, inside.lineTo] = [0, 0, 0];
      }
    }
    const k = calm ? 1 : 1 - Math.exp(-delta * (inside.held ? 26 : inside.print ? 4.5 : 8));
    inside.line += (inside.lineTo - inside.line) * k;
    if (Math.abs(inside.lineTo - inside.line) < 0.002) inside.line = inside.lineTo;
    u2.x = inside.dev;
    u.uLine.value.x = inside.line;
    s.lamp += (lamp - s.lamp) * (1 - Math.exp(-delta * 16));
    return s.lamp;
  }

  function place(raw: number) {
    const delta = Math.min(raw, 0.1);
    const f = film.current;
    const { reel } = f;
    const u = strip.uniforms;
    hangTail(delta);
    // It is let in when there is something on it to see.
    const by = f.on ? (s.ready ? delta / (calm ? 0.3 : 1.7) : 1e-6) : -delta / 0.7;
    f.let = MathUtils.clamp(f.let + by, 0, 1);
    if (f.let <= 0) {
      strip.mesh.visible = false;
      figure.mesh.visible = false;
      cast.group.visible = false;
      s.step = 0;
      s.thrown = 0;
      s.act = null;
      s.coming = null;
      if (!sheet.video.paused) sheet.video.pause();
      store.only([]);
      table.on = false;
      return;
    }

    // What lights it from behind: the still sheet first, and the moving one when it is there.
    if (!s.asked) {
      s.asked = true;
      strip.dress();
      // Unpacked before it is wanted: done while a frame is drawn, it would hold that up.
      const picture = new Image();
      const still = new Texture(picture);
      picture.src = sheet.files.still;
      picture
        .decode()
        .catch(() => undefined)
        .then(() => {
          if (picture.width) still.needsUpdate = true;
          s.ready = true;
        });
      s.still = still;
      gl.compile(gate.scene, gate.camera);
      table.compile(gl, camera as PerspectiveCamera);
      s.still.minFilter = LinearMipmapLinearFilter;
      s.still.magFilter = LinearFilter;
      u.uSheet.value = s.still;
      gate.uniforms.uSheet.value = s.still;
      if (!calm) {
        sheet.moving.minFilter = LinearMipmapLinearFilter;
        sheet.moving.generateMipmaps = true;
        load(sheet.video, sheet.files.film);
      }
    }
    if (!calm && !document.hidden) {
      roll(sheet.video);
      // Not before there is a picture of it, or there would be nothing on the film at all.
      if (sheet.moving.version > 0 && u.uSheet.value !== sheet.moving) {
        u.uSheet.value = sheet.moving;
        gate.uniforms.uSheet.value = sheet.moving;
      }
    }

    // The way it lies, in this scene and in a window of this shape.
    const shape = `${act.key} ${size.width}x${size.height}`;
    const flying = flight.current.t < 1;
    if (s.act !== act || s.shape !== shape) {
      const fresh = s.act === null;
      const turnsPage = !fresh && s.act !== act;
      const keep = s.was;
      s.was = s.next;
      s.next = layFilm(
        wayOf(act.key, size.width, size.height),
        framingOf(act, size.width, size.height),
        size.width / size.height,
        keep
      );
      if (turnsPage) {
        // What is between the two lies is where it is now, or a quick hand would make it jump.
        s.was.width = s.now.width;
        s.was.spine.set(s.now.spine);
        s.was.across.set(s.now.across);
        s.was.before = s.now.before;
        s.was.after = s.now.after;
        s.laid = 0;
        // Where it stood in the scene that is being left, as the camera saw it last.
        s.pos
          .copy(s.at)
          .sub(camera.position)
          .applyQuaternion(s.turn.copy(camera.quaternion).invert());
        s.turn.multiply(s.atTurn);
      } else s.laid = 1;
      s.act = act;
      s.shape = shape;
    }

    // And what is on it. Over to another cut it is wound, and for the first time just put in.
    const order = frames.join();
    if (s.loaded !== order) {
      const first = s.loaded === '';
      s.loaded = order;
      // Whoever comes to the gate of this one is news, even if it is the same.
      s.told = -2;
      const on = [...frames, LEADER];
      const start = Math.max(0, frames.indexOf(f.want ?? opening));
      // Somebody has come to see this one.
      if (f.want !== null) f.touched = performance.now() + 1000 * LINGERS;
      f.want = null;
      if (first || f.let < 0.2) {
        f.frames = on;
        reel.at = calm ? start : start - 7;
        reel.goal = start;
        reel.speed = 0;
        reel.over = null;
        strip.load(on);
        s.coming = null;
      } else {
        s.coming = on;
        const seconds = flight.current.t < 1 ? Math.max(1.4, flight.current.seconds * 0.8) : 1.7;
        if (calm) {
          f.frames = on;
          reel.at = start;
          strip.load(on);
          s.coming = null;
        } else windOver(reel, start, seconds, 1);
      }
    }
    if (run(reel, delta) && s.coming) {
      f.frames = s.coming;
      s.coming = null;
      strip.load(f.frames);
    }

    // Left alone, one frame gives way to the next.
    const { inside } = f;
    const now = performance.now();
    const rest = reel.goal === null && !reel.over && Math.abs(reel.speed) < 0.05 && !reel.held;
    // Counted from when it came to rest, or on a long way it would be gone as soon as it is there.
    if (!rest || flying || inside) f.touched = Math.max(f.touched, now);
    else if (!calm && f.over === null && !table.on && now - f.touched > STAYS * 1000) {
      step(reel, 1);
      f.touched = now;
    }
    if (rest && !inside && frameAt(reel.at, f.frames) === LEADER) step(reel, 1);

    // Morph from one lie to the other along with the flight.
    if (s.laid < 1)
      s.laid = flying ? Math.min(1, smooth(flight.current.t)) : Math.min(1, s.laid + delta / 1.2);
    const { was, next, now: lies } = s;
    const t = s.laid;
    lies.width = MathUtils.lerp(was.width, next.width, t);
    lies.before = Math.min(REEL[0], MathUtils.lerp(was.before, next.before, t));
    lies.after = Math.min(REEL[1], MathUtils.lerp(was.after, next.after, t));
    for (let i = 0; i < MANY * 3; i += 1) {
      lies.spine[i] = was.spine[i] + (next.spine[i] - was.spine[i]) * t;
      lies.across[i] = was.across[i] + (next.across[i] - was.across[i]) * t;
    }

    // It hangs in the scene, and in flight in front of the camera.
    home(act, s.home, s.homeTurn);
    if (flying) {
      s.grip = 1;
      const loose = smooth(Math.min(1, flight.current.t / 0.25));
      s.at
        .copy(s.pos)
        .multiplyScalar(1 - loose)
        .applyQuaternion(camera.quaternion)
        .add(camera.position);
      s.atTurn.copy(s.turn).slerp(NONE, loose).premultiply(camera.quaternion);
    } else {
      s.grip = Math.max(0, s.grip - delta / 2.2);
      const g = MathUtils.lerp(ALONG, 1, smooth(s.grip));
      s.at.lerpVectors(s.home, camera.position, g);
      s.atTurn.copy(s.homeTurn).slerp(camera.quaternion, g);
    }

    // The one under the hand comes forward a little.
    const over = f.over === null || inside || table.on ? null : f.over - reel.at;
    if (over !== null)
      s.liftAt = s.lift < 0.02 ? over : s.liftAt + (over - s.liftAt) * (1 - Math.exp(-delta * 14));
    s.lift += ((over === null ? 0 : 1) - s.lift) * (1 - Math.exp(-delta * 9));

    const at = strip.at.array as Float32Array;
    const facing = strip.facing.array as Float32Array;
    const { width } = lies;
    const time = calm ? 0 : world.time;
    for (let i = 0; i < MANY; i += 1) {
      const along = (i - BEFORE) * STEP;
      const k = i * 3;
      const q = Math.min(MANY - 1, i + 1) * 3;
      const o = Math.max(0, i - 1) * 3;
      s.a.set(lies.across[k], lies.across[k + 1], lies.across[k + 2]).normalize();
      s.b
        .set(
          lies.spine[q] - lies.spine[o],
          lies.spine[q + 1] - lies.spine[o + 1],
          lies.spine[q + 2] - lies.spine[o + 2]
        )
        .normalize();
      s.n.crossVectors(s.b, s.a).normalize();
      // Hung in the open it is never quite still, except where it is held.
      const free = MathUtils.smoothstep(Math.abs(along), 0.6, 4);
      const wave =
        free *
        (0.16 * Math.sin(along * 1.1 - time * 0.9) + 0.07 * Math.sin(along * 2.3 + time * 1.3));
      const lift = s.lift * 0.16 * Math.exp(-((along - s.liftAt) ** 2) * 3.4);
      const sway = free * 0.05 * Math.sin(along * 0.8 + time * 0.6);
      for (let j = 0; j < ACROSS; j += 1) {
        const v = j / (ACROSS - 1) - 0.5;
        const out = wave + lift - CUP * (v * v * 4) * 0.5;
        const m = (i * ACROSS + j) * 3;
        s.v
          .set(lies.spine[k], lies.spine[k + 1], lies.spine[k + 2])
          .addScaledVector(s.a, (v + sway) * width)
          .addScaledVector(s.n, out * width)
          .applyQuaternion(s.atTurn)
          .add(s.at);
        at[m] = s.v.x;
        at[m + 1] = s.v.y;
        at[m + 2] = s.v.z;
        // Bent across, so the light slides over it.
        s.w
          .copy(s.n)
          .addScaledVector(s.a, CUP * 4 * v)
          .addScaledVector(s.b, -free * 0.18 * Math.cos(along * 1.1 - time * 0.9))
          .normalize()
          .applyQuaternion(s.atTurn);
        facing[m] = s.w.x;
        facing[m + 1] = s.w.y;
        facing[m + 2] = s.w.z;
      }
    }
    strip.at.needsUpdate = true;
    strip.facing.needsUpdate = true;
    strip.sort(camera.position.x, camera.position.y, camera.position.z);
    layTable(delta);

    // It is threaded from its far end, and let out past the eye.
    const head = MathUtils.lerp(-lies.before, lies.after, f.on ? smooth(f.let) : 1);
    const tail = f.on ? -lies.before : MathUtils.lerp(lies.after, -lies.before, smooth(f.let));
    u.uEnds.value.set(tail, head);
    u.uAt.value = reel.at;
    // A shutter open for half of a twenty-fourth of a second.
    u.uBlur.value = calm ? 0 : Math.min(1.6, Math.abs(reel.speed) / 48);
    u.uSky.value.copy(world.sky.mid).lerp(world.sky.horizon, 0.5);
    u.uFog.value.copy(world.fog);
    u.uKey.value.copy(world.key);
    u.uKeyLight.value.copy(world.sky.light).multiplyScalar(0.3 * world.sky.power);
    u.uGain.value = 1.5 / Math.max(0.2, world.exposure);
    u.uGateFar.value = wayOf(act.key, size.width, size.height).gate;
    u.uOver.value = s.lift > 0.02 ? s.liftAt : -99;
    u.uLit.value.set(1.02, 1.28, 0.34 * s.lift);

    // At full size there are two: the one in the gate, and the one under the hand.
    const calmly = Math.abs(reel.speed) < 2.2 && !reel.over && f.let > 0.8;
    const inGate = calmly && table.open < 0.05 ? frameAt(reel.at, f.frames) : LEADER;
    const inHand = table.on
      ? inside
        ? LEADER
        : table.clipOf(table.over)
      : calmly && f.over !== null && !inside
        ? frameAt(f.over, f.frames)
        : LEADER;
    const running: number[] = [];
    [inGate, inHand === inGate ? LEADER : inHand].forEach((clip, i) => {
      if (s.live[i] !== clip) {
        s.fade[i] = Math.max(0, s.fade[i] - delta * 8);
        if (s.fade[i] === 0) s.live[i] = clip;
      }
      const wanted = s.live[i];
      if (wanted < 0) return;
      const p = store.ask(wanted);
      running.push(wanted);
      if (p.ready && s.live[i] === clip) s.fade[i] = Math.min(1, s.fade[i] + delta * 4);
      (i === 0 ? u.uLiveA : u.uLiveB).value = p.texture;
      const { now: seen, lamp } = watch(s.eyes[i], p, wanted, delta);
      (i === 0 ? u.uSeenA : u.uSeenB).value.set(seen.x, 1 - seen.y, seen.half, seen.half);
      u.uAny.value.setComponent(i, seen.any ? 1 : 0);
      u.uGround.value.setComponent(i, seen.ground);
      u.uLamp.value.setComponent(i, lamp);
    });
    stepOut(delta, flying);
    u.uLive.value.set(
      s.live[0] < 0 ? -9 : s.live[0],
      smooth(s.fade[0]),
      s.live[1] < 0 ? -9 : s.live[1],
      smooth(s.fade[1])
    );

    if (inside) {
      running.length = 0;
      if (!inside.still) running.push(inside.clip);
      const p = store.ask(inside.clip);
      if (inside.pulled < 1) store.ask(inside.was);
      // The next one may be wanted any moment, and its neighbour the other way after that.
      else if (inside.since > 1.2) {
        const all = table.on ? f.strips.flatMap(one => one.clips) : f.frames;
        const here = all.indexOf(inside.clip);
        for (const by of small ? [1] : [-1, 1]) {
          const beside = frameAt(here + by, all);
          if (beside >= 0 && beside !== inside.was) store.ask(beside);
        }
        store.ask(inside.clip);
      }
      f.video = p.ready ? p.video : null;
    } else f.video = null;
    if (!document.hidden) store.only(calm ? [] : running);

    // Every frame that goes by is heard, and the page is told who has come to the gate.
    const passing = Math.round(reel.at);
    if (passing !== s.ticked) {
      s.ticked = passing;
      if (f.let > 0.3) f.tick(reel.speed);
    }
    const shown = Math.abs(reel.speed) < 4 && !reel.over ? frameAt(reel.at, f.frames) : s.told;
    if (shown !== s.told && shown >= 0) {
      s.told = shown;
      f.tell(shown);
    }
  }
  /** The end of the film at the side of the page, and the small pictures it has on it. */
  function hangTail(delta: number) {
    const { end } = film.current;
    if (end.on && !s.scrap) {
      s.scrap = true;
      const picture = new Image();
      picture.src = sheetFiles(true).still;
      picture
        .decode()
        .then(() => {
          scrap.image = picture;
          scrap.minFilter = LinearMipmapLinearFilter;
          scrap.magFilter = LinearFilter;
          scrap.needsUpdate = true;
          strip.dress();
          tail.compile(gl);
          s.hung = true;
        })
        .catch(() => undefined);
    }
    s.tail = s.hung && tail.run(delta, end, size, s.end, calm);
    if (end.on) {
      end.taken = false;
      // From the one the scene begins with, and the next ones after it.
      if (s.ended !== frames) {
        s.ended = frames;
        const from = Math.max(0, frames.indexOf(opening));
        s.end = frames.map((_, i) => frames[(from + i) % frames.length]).slice(0, 8);
      }
    }
  }
  /** The light table: what is to lie on it, and how far that has come. */
  function layTable(delta: number) {
    const f = film.current;
    const shape = `${size.width}x${size.height}`;
    if (table.on && (s.strips !== f.strips || s.spread !== shape)) {
      s.strips = f.strips;
      s.spread = shape;
      const room = roomOf(size.width, size.height);
      table.lay(f.strips, spread(f.strips, room.w, room.h, room.least), size);
    }
    const { reel } = f;
    // Not before there is a picture of it: till then it stays where it is.
    if (!s.ready && table.open <= 0) {
      strip.mesh.visible = true;
      return;
    }
    const shown = table.run(
      delta,
      camera as PerspectiveCamera,
      size,
      wayOf(act.key, size.width, size.height).gate,
      { x: pointer.current.x + tilt.x * 1.5, y: pointer.current.y + tilt.y * 1.5 },
      {
        spot,
        before: s.now.before,
        after: s.now.after,
        place: clip => {
          const i = f.frames.indexOf(clip);
          return i < 0 ? null : nearestTurn(reel.at, i, f.frames.length) - reel.at;
        },
      },
      calm
    );
    strip.mesh.visible = !shown;
    if (!shown) s.strips = null;
  }
  /** Whoever is in the gate comes out of it, and is thrown on to the place it was taken at. */
  function stepOut(delta: number, flying: boolean) {
    const f = film.current;
    const u = strip.uniforms;
    const [eye] = s.eyes;
    const off = Math.round(f.reel.at) - f.reel.at;
    const there =
      eye.now.any &&
      s.live[0] >= 0 &&
      s.fade[0] > 0.9 &&
      Math.abs(f.reel.speed) < 0.4 &&
      !f.reel.over;
    const steps = there && Math.abs(off) < 0.06 && !f.inside;
    s.step = calm
      ? Number(steps)
      : MathUtils.clamp(s.step + (steps ? delta / 1.1 : -delta / 0.28), 0, 1);
    const out = smooth(s.step);
    u.uStep.value = out;
    figure.mesh.visible = out > 0.001;
    const gain = u.uGain.value;
    if (figure.mesh.visible) {
      const { width } = s.now;
      figure.lay((x, y, to) => {
        const by = 1 + 0.045 * out;
        const along = off + x * by * HALF * 2;
        const across = y * by * PICTURE;
        beyond(along, across, to);
        // Towards the eye, off the face of the film.
        beyond(along + 0.05, across, s.a).sub(to);
        beyond(along, across + 0.05, s.b).sub(to);
        s.n.crossVectors(s.a, s.b).normalize();
        to.addScaledVector(s.n, width * (0.012 + 0.075 * out));
      });
      figure.uniforms.uFilm.value = u.uLiveA.value;
      figure.uniforms.uSeen.value.copy(u.uSeenA.value);
      figure.uniforms.uStep.value = out * u.uLamp.value.x;
      figure.uniforms.uGain.value = gain;
    }

    // The land is there only in some of the scenes.
    const clip = s.live[0];
    const c = cast.uniforms;
    const key = `${act.key} ${clip}`;
    let spotAt = clip >= 0 ? standsIn(archive, act.key, CLIPS[clip].camera) : null;
    if (spotAt) {
      // Not where it could not be seen: past the edge of the page, or under the words.
      const x = s.a.set(...spotAt.at).project(camera).x;
      if (x > 0.96 || x < (upright(size.width, size.height) ? -0.96 : -0.46)) spotAt = null;
    }
    const throws = there && !flying && spotAt !== null && f.let > 0.9 && !f.inside;
    if (key !== s.placed || !throws) s.thrown = Math.max(0, s.thrown - delta * 4);
    if (s.thrown === 0 && throws && spotAt) {
      s.placed = key;
      s.place.set(...spotAt.at);
      cast.lie(spotAt.at[0], spotAt.at[2], spotAt.pool, spotAt.height);
    }
    if (throws && key === s.placed) s.thrown = Math.min(1, s.thrown + delta / (calm ? 0.2 : 2.3));
    cast.group.visible = s.thrown > 0.002;
    if (!cast.group.visible) return;
    c.uFilm.value = u.uLiveA.value;
    c.uSeen.value.copy(u.uSeenA.value);
    c.uFoot.value = 1 - eye.now.foot;
    c.uOn.value = s.thrown;
    c.uSolid.value = spotAt?.solid ?? 0.8;
    c.uTime.value = calm ? 0 : world.time;
    c.uGain.value = gain * u.uLamp.value.x;
    [
      [-HALF, -PICTURE / 2],
      [HALF, -PICTURE / 2],
      [-HALF, PICTURE / 2],
      [HALF, PICTURE / 2],
    ].forEach(([along, across], i) => spot(off + along, across, c.uGate.value[i]));
    c.uPlace.value.copy(s.place);
    // As high on the page wherever it stands, and turned to whoever looks.
    const cam = camera as PerspectiveCamera;
    const far = cam.position.distanceTo(s.place);
    const tall = 2 * Math.tan((cam.fov * Math.PI) / 360) * far * (spotAt?.share ?? 0.18);
    const whole = tall / (2 * eye.now.half);
    s.a.set(cam.position.x - s.place.x, 0, cam.position.z - s.place.z).normalize();
    c.uRight.value.set(s.a.z, 0, -s.a.x).multiplyScalar(whole * RATIO);
    c.uUp.value.set(0, whole, 0);
  }
  useFrame((_, raw) => place(raw), -5);

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1);
    const f = film.current;
    const { inside } = f;
    show.current.cover = 0;
    if (s.tail) tail.draw(gl);
    // The table lies on the page, over all that is in the scene, and under a frame entered from it.
    if (table.open > 0 && !(inside && inside.grown >= 1)) {
      table.draw(gl, camera as PerspectiveCamera);
      // Once it is there nothing is to be seen past it.
      if (table.open >= 1) show.current.cover = 1;
    }
    if (!inside) {
      s.entered = -1;
      return;
    }
    const u = gate.uniforms;
    const quick = calm ? 8 : 1;
    inside.grown = MathUtils.clamp(
      inside.grown + (delta * quick * (inside.out ? -1 : 1)) / (inside.out ? 0.75 : 1.05),
      0,
      1
    );
    if (inside.out && inside.grown === 0) {
      f.inside = null;
      return;
    }
    inside.pulled = Math.min(1, inside.pulled + (delta * quick) / 0.72);
    if (!inside.still) inside.since += delta;

    // It grows out of its own place on the strip.
    const here = nearestTurn(f.reel.at, f.frames.indexOf(inside.clip), f.frames.length) - f.reel.at;
    const g = inside.grown;
    const grown = g < 0.5 ? 16 * g ** 5 : 1 - (-2 * g + 2) ** 5 / 2;
    const goals = [-1, -1, 1, -1, -1, 1, 1, 1];
    const places: Array<[number, number]> = [
      [-HALF, -PICTURE / 2],
      [HALF, -PICTURE / 2],
      [-HALF, PICTURE / 2],
      [HALF, PICTURE / 2],
    ];
    places.forEach(([along, across], i) => {
      if (table.open > 0.5) table.corner(inside.clip, along, across, s.a).project(camera);
      else if (grown >= 1 || !onPage(here + along, across, s.a)) s.a.set(0, 0, 0);
      const k = i * 2;
      s.corners[k] = MathUtils.lerp(s.a.x, goals[k], grown);
      s.corners[k + 1] = MathUtils.lerp(s.a.y, goals[k + 1], grown);
    });
    const c = s.corners;
    u.uLow.value.set(c[0], c[1], c[2], c[3]);
    u.uHigh.value.set(c[4], c[5], c[6], c[7]);

    const port = MathUtils.lerp(1, portOf(size.width, size.height), grown);
    const clip = CLIPS[inside.clip];
    const past = CLIPS[inside.was];
    // It opens as it was in the gate, shows what there is round the animal, and comes up to
    // it again, without letting it out of sight.
    const eye = s.eyes[2];
    const entering = eye.clip !== inside.clip;
    if (!entering) s.past.copy(u.uSeen.value);
    watch(eye, store.of(inside.clip), inside.clip, inside.still ? delta * 0.5 : delta);
    const close = calm ? 0 : 1 - Math.exp(-inside.since * 0.22);
    const by = MathUtils.lerp(1, MathUtils.lerp(2.1, 1.45, close), grown);
    const beside = portOf(size.width, size.height) < 1 ? 0 : grown * keepsTo(inside.clip);
    widen(eye.now, by, s.wide, 0.26 * beside, 0.18 * Math.abs(beside));
    const wide = size.width / (size.height * port) >= RATIO ? 1 : 1.25;
    const lamp = develop(delta, grown);
    // A photograph is looked at whole.
    const whole =
      smooth(MathUtils.clamp(inside.dev * 2, 0, 1)) * smooth(1 - (inside.print ? 0 : inside.line));
    seenOf(
      {
        // An upright page sees a narrow part of the picture, and that is kept on the animal.
        x: beside ? s.wide.x : MathUtils.lerp(s.wide.x, eye.now.x, grown),
        y: s.wide.y,
        half: MathUtils.lerp(s.wide.any ? Math.max(0.27, s.wide.half * wide) : 0.5, 0.5, whole),
      },
      size.width,
      size.height * port,
      inside.pan,
      s.seen
    );
    u.uSeen.value.set(eye.now.x, 1 - eye.now.y, eye.now.half, eye.now.half).lerp(s.seen, grown);
    u.uSeenWas.value.copy(s.past);
    follow(inside.was, 0, s.wide);
    u.uAny.value.set(eye.now.any ? 1 : 0, s.wide.any ? 1 : 0);
    u.uGround.value.set(eye.now.ground, s.wide.ground);
    u.uLamp.value = eye.lamp * lamp;
    const mine = store.of(inside.clip);
    const theirs = store.of(inside.was);
    if (mine) u.uNow.value = mine.texture;
    if (theirs) u.uWas.value = theirs.texture;
    u.uHave.value.set(mine?.ready ? 1 : 0, theirs?.ready ? 1 : 0);
    u.uClip.value.set(inside.clip, inside.was, 0, 0);
    u.uNight.value.set(clip.dark ? 1 : 0, past.dark ? 1 : 0);
    const k = 1 - Math.exp(-delta * 5);
    // With no hand on it the eye still wanders, or nobody would know there is depth.
    const idle = calm ? 0 : 1;
    const gx = inside.goal.x + tilt.x * 1.3 + idle * 0.34 * Math.sin(inside.since * 0.62);
    const gy = inside.goal.y + tilt.y * 0.8 + idle * 0.2 * Math.sin(inside.since * 0.43 + 1);
    inside.look.x += (gx - inside.look.x) * k;
    inside.look.y += (gy - inside.look.y) * k;
    // The nearer it is looked at, the less it takes.
    const lean = 0.35 + 1.3 * u.uSeen.value.z;
    u.uLook.value.set(inside.look.x * 0.022 * lean, inside.look.y * 0.018 * lean);
    // The light of the torch, in shares of the picture.
    const seen = u.uSeen.value;
    const { torch } = inside;
    const on = eye.now.any ? eye.now : { x: clip.eye[0], y: clip.eye[1] };
    const tx = (torch ? seen.x + torch.x * seen.z : on.x) * 2 - 1;
    const ty = (torch ? seen.y + torch.y * seen.w : 1 - on.y) * 2 - 1;
    // It swings there, as on an arm, and is there at once in a frame that has just been entered.
    const swing = s.entered < 0 ? 1 : 1 - Math.exp(-delta * 9);
    s.entered = inside.clip;
    const torchAt = u.uTorch.value;
    torchAt.set(torchAt.x + (tx - torchAt.x) * swing, torchAt.y + (ty - torchAt.y) * swing);
    u.uGrown.value = grown;
    u.uWay.value = inside.way;
    u.uPull.value = smooth(inside.pulled);
    u.uPort.value = port;
    u.uDolly.value = calm ? 0 : 0.1 * (1 - Math.exp(-inside.since * 0.5));
    u.uLight.value = world.time;
    const full = grown >= 1;
    show.current.cover = full ? 1 : 0;
    const clear = gl.autoClear;
    gl.autoClear = full;
    gl.setRenderTarget(null);
    gl.render(gate.scene, gate.camera);
    gl.autoClear = clear;
  }, 2);

  return null;
}
