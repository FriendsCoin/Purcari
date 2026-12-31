/**
 * «Красная книга»: one animal at a time, alive in the dark over the lake. It is lit by a
 * lantern the visitor carries and, from behind, by the moon. When another is asked for it
 * comes apart into sparks, and the next one gathers out of them. On the water round it
 * burns a light for every pair that is left.
 */

import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Vector4,
  type WebGLRenderer,
} from 'three';
import { cloudFiles } from '../cloudFiles';
import type { Archive } from '../data';
import { firesOf, lifeOf, nameOf } from '../rareModel';
import { redOf } from '../red';
import { LAKE_MOON, moonlight, type World } from '../world';
import { Cloud, readStrokes, unpack, type CloudLight, type Strokes } from './cloud';
import { buildFires } from './fires';
import { insist } from '../arrive';
import { drop } from './ripples';

/** Seconds it takes one to come apart, and one to gather. */
const PARTS = 1.5;
const GATHERS = 2.3;
/** How far the old one has to be gone before the new one begins. */
const MEET = 0.42;
/** Animals kept ready: the one that is there and its neighbours. */
const KEPT = 3;
/** Milliseconds of a frame that reading a cloud may take. */
const SPARE = { quiet: 3.5, wanted: 9 };

interface Frame {
  /** The one that is wanted. */
  page: number;
  /** How much of the scene is here. */
  level: number;
  /** The hand on the screen, −1…1. */
  gaze: Vector2;
  camera: PerspectiveCamera;
  ripples: Vector4[];
}

interface One {
  n: number;
  work: Generator<void, Strokes> | null;
  cloud: Cloud | null;
  /** How much wider its strokes are laid, if the finer ones are not there. */
  fat: number;
  /** 0 it is there, 1 there is nothing of it. */
  gone: number;
}

/** The lantern itself: a flame with the light round it. */
function lantern() {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const uniforms = {
    uTime: { value: 0 },
    uPower: { value: 0 },
    uView: { value: new Vector2(1600, 900) },
  };
  const flame = new Points(
    g,
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec2 uView;
        void main(){
          vec4 cam = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * cam;
          gl_PointSize = min(projectionMatrix[1][1] * uView.y * 0.5 / max(-cam.z, 0.5) * 5.0, 420.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uPower;
        void main(){
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          float r = dot(q, q);
          float beat = 0.9 + 0.07 * sin(uTime * 8.7) * sin(uTime * 3.3) + 0.03 * sin(uTime * 23.0);
          vec3 c = vec3(1.0, 0.9, 0.7) * exp(-r * 900.0) * 7.0
            + vec3(1.0, 0.62, 0.26) * exp(-r * 70.0) * 0.75
            + vec3(1.0, 0.42, 0.12) * exp(-r * 8.0) * 0.1;
          gl_FragColor = vec4(c * beat * uPower * smoothstep(1.0, 0.6, r), 1.0);
        }`,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
  );
  flame.frustumCulled = false;
  flame.renderOrder = 9;
  flame.onBeforeRender = (gl: WebGLRenderer) => {
    const target = gl.getRenderTarget();
    if (target) uniforms.uView.value.set(target.width, target.height);
    else gl.getDrawingBufferSize(uniforms.uView.value);
    flame.material.uniformsNeedUpdate = true;
  };
  return { flame, uniforms };
}

export function buildRare(archive: Archive, world: World, fine: boolean) {
  const entries = redOf(archive);
  const group = new Group();
  const eye: { camera: PerspectiveCamera | null } = { camera: null };
  const light: CloudLight = {
    uLamp: { value: new Vector3(-10, 14, 15) },
    uWarm: { value: new Color() },
    uMoon: { value: LAKE_MOON.clone().setY(0.42).normalize() },
    uCold: { value: new Color() },
    uSky: { value: new Color() },
    uDeep: { value: new Color() },
    uTime: { value: 0 },
  };
  const fires = buildFires();
  fires.points.renderOrder = 2;
  const lamp = lantern();
  group.add(fires.points, lamp.flame);

  const shelf = new Map<number, One>();
  const wrapped = (n: number) => (n + entries.length) % entries.length;
  const send = (n: number) => {
    const had = shelf.get(n);
    if (had) return had;
    const one: One = { n, work: null, cloud: null, fat: 1, gone: 1 };
    shelf.set(n, one);
    const { sci } = entries[n];
    const get = (url: string) =>
      insist(async () => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${r.status}`);
        return unpack(await r.arrayBuffer());
      });
    Promise.all(cloudFiles(nameOf(sci), fine).map(get)).then(
      raws => {
        if (shelf.get(n) !== one || !raws.length) return;
        one.fat = raws.length > 1 ? 1 : 1.18;
        one.work = readStrokes(raws, lifeOf(sci).tall);
      },
      () => shelf.delete(n)
    );
    return one;
  };
  const put = (one: One) => {
    one.cloud?.dispose();
    if (one.cloud) group.remove(one.cloud.mesh, one.cloud.mirror);
    shelf.delete(one.n);
  };
  const stand = (one: One, strokes: Strokes) => {
    const { sci } = entries[one.n];
    const life = lifeOf(sci);
    const cloud = new Cloud(strokes, light, life.tall, eye, one.fat);
    for (const m of [cloud.mesh, cloud.mirror]) {
      m.position.y = -life.sinks;
      m.renderOrder = 4;
    }
    const { at, to, soft, reach } = life.neck;
    cloud.own.uNeck.value.set(at[0] * life.wide, at[1] * life.tall, at[2] * life.tall);
    cloud.own.uFace.value.set(...to).normalize();
    cloud.own.uBends.value.set(soft * life.tall, reach * life.tall, (reach + 0.25) * life.tall, 0);
    one.cloud = cloud;
    group.add(cloud.mesh, cloud.mirror);
  };

  const now = {
    page: -1,
    way: 1 as 1 | -1,
    /** Where the hand was, and when it last moved. */
    gaze: new Vector2(),
    moved: -99,
    goal: new Vector3(),
    look: 0,
    turn: 0,
    ring: 0,
    v: new Vector3(),
  };

  return {
    group,
    /** Whether the one that is asked for stands there whole. */
    get there() {
      const one = shelf.get(now.page);
      return Boolean(one?.cloud && one.gone < 0.05);
    },
    step(delta: number, { page, level, gaze, camera, ripples }: Frame) {
      if (page < 0) return;
      eye.camera = camera;
      const { time } = world;
      const seconds = performance.now() / 1000;
      if (page !== now.page) {
        const n = entries.length;
        now.way = now.page < 0 || wrapped(page - now.page) <= n / 2 ? 1 : -1;
        now.page = page;
        fires.show(firesOf(entries[page]));
      }
      const want = send(page);
      // Its neighbours come once it is there itself.
      if (want.cloud && want.gone < 0.02) send(wrapped(page + now.way));
      if (shelf.size > KEPT) {
        const far = (o: One) => Math.min(wrapped(o.n - page), wrapped(page - o.n));
        const rest = [...shelf.values()].filter(o => o.gone >= 1 && o !== want);
        rest.sort((a, b) => far(b) - far(a));
        for (const o of rest.slice(0, shelf.size - KEPT)) put(o);
      }
      for (const one of [want, ...shelf.values()]) {
        if (!one.work) continue;
        const until = performance.now() + (one === want ? SPARE.wanted : SPARE.quiet);
        while (performance.now() < until) {
          const r = one.work.next();
          if (r.done) {
            stand(one, r.value);
            one.work = null;
            break;
          }
        }
        break;
      }

      // ------------------------------------------------------- coming and going
      const here = level > 0.3;
      let there = 1;
      for (const o of shelf.values()) if (o !== want) there = Math.min(there, o.gone);
      const hurry = there < 0.02 && want.gone < 1 ? 1.6 : 1;
      for (const o of shelf.values()) {
        const { cloud } = o;
        if (!cloud) continue;
        const stays = o === want && here && there >= MEET;
        if (stays) {
          if (o.gone >= 1) {
            cloud.own.uWind.value.set(now.way * 13, 1.5, 4);
            drop(ripples, 0, 0, time + GATHERS * 0.55, 1.2);
          }
          o.gone = Math.max(0, o.gone - (delta / GATHERS) * hurry);
        } else if (o.gone < 1) {
          if (o.gone <= 0) cloud.own.uWind.value.set(now.way * -13, 3, 2);
          o.gone = Math.min(1, o.gone + (delta / PARTS) * (o === want ? 1.8 : 1));
        }
        cloud.own.uGone.value = o.gone;
        const seen = o.gone < 1;
        cloud.mesh.visible = cloud.mirror.visible = seen;
      }

      // ------------------------------------------------------------ the lantern
      if (Math.abs(gaze.x - now.gaze.x) + Math.abs(gaze.y - now.gaze.y) > 0.004) {
        now.gaze.copy(gaze);
        now.moved = seconds;
      }
      const led = seconds - now.moved < 7;
      const life = lifeOf(entries[page].sci);
      if (led) {
        // Where the hand points, on a sheet of air before the animal.
        const v = now.v.set(gaze.x, gaze.y, 0.5).unproject(camera).sub(camera.position).normalize();
        const flat = Math.hypot(camera.position.x, camera.position.z);
        const [nx, nz] = [camera.position.x / flat, camera.position.z / flat];
        const near = 9.5;
        const t = (near - flat) / Math.min(v.x * nx + v.z * nz, -0.05);
        now.goal.copy(camera.position).addScaledVector(v, Math.min(t, 90));
        now.goal.y = Math.max(now.goal.y, 0.9);
      } else {
        const s = time * 0.3;
        now.goal.set(
          Math.sin(s) * life.wide * 0.95,
          life.tall * (0.72 + 0.26 * Math.sin(s * 1.37 + 1)),
          10.5 + 2.5 * Math.cos(s * 0.8)
        );
      }
      const at = light.uLamp.value;
      at.lerp(now.goal, 1 - Math.exp(-delta * (led ? 6.5 : 1.1)));
      lamp.flame.position.copy(at);
      const beat = 0.94 + 0.05 * Math.sin(time * 8.7) * Math.sin(time * 3.3);
      const power = MathUtils.smoothstep(level, 0.1, 0.9);
      lamp.uniforms.uPower.value = power;
      lamp.uniforms.uTime.value = time;
      light.uTime.value = time;
      light.uWarm.value.setRGB(4.8, 3.9, 2.95).multiplyScalar(beat * power);

      // ---------------------------------------------------------------- the night
      const moon = 0.35 + 0.65 * moonlight(world);
      light.uCold.value.setRGB(0.85, 1.08, 1.65).multiplyScalar(moon * power);
      light.uSky.value.copy(world.sky.mid).multiplyScalar(1.1).addScalar(0.05);
      // The more of them are left, the warmer it is over the water.
      const left = firesOf(entries[page])?.lit ?? 0;
      const warm = Math.min(1, left / 160) ** 0.6 * fires.uniforms.uTurn.value * power;
      const deep = light.uDeep.value;
      const ease = 1 - Math.exp(-delta * 1.5);
      deep.r += (0.012 + 0.17 * warm - deep.r) * ease;
      deep.g += (0.014 + 0.082 * warm - deep.g) * ease;
      deep.b += (0.024 + 0.022 * warm - deep.b) * ease;
      const f = fires.uniforms;
      f.uTime.value = time;
      // On a tall screen the words are under the picture, not beside it.
      fires.seenBy(camera);
      f.uWords.value = camera.aspect > 1 ? -0.38 : -9;
      f.uLevel.value = MathUtils.smoothstep(level, 0.05, 0.8);
      f.uTurn.value = Math.min(1, f.uTurn.value + delta / 3);

      // ------------------------------------------------------------ it is alive
      const { cloud } = want;
      if (cloud) {
        const head = life.head[0] * life.wide;
        const side = Math.atan2(at.x - head, Math.max(at.z, 4) + 6);
        const glance = 0.1 * Math.sin(time * 0.23 + 2) * Math.sin(time * 0.61);
        const wish = MathUtils.clamp(side * 0.42 + glance, -0.26, 0.26);
        now.look += (wish - now.look) * (1 - Math.exp(-delta * 2.2));
        now.turn = 0.12 * Math.sin(time * 0.19);
        for (const o of shelf.values()) {
          if (!o.cloud || o.gone >= 1) continue;
          o.cloud.own.uBends.value.w = now.look;
          o.cloud.own.uBreath.value = Math.sin(time * 1.9);
          o.cloud.mesh.rotation.y = o.cloud.mirror.rotation.y = now.turn;
          o.cloud.sort();
        }
      }
      if (here && want.gone < 0.1 && time > now.ring) {
        drop(ripples, (life.head[0] * life.wide) / 4, 0, time, 0.4);
        now.ring = time + 4 + 3 * Math.abs(Math.sin(time));
      }
    },
    dispose() {
      [...shelf.values()].forEach(put);
      fires.dispose();
      lamp.flame.geometry.dispose();
      lamp.flame.material.dispose();
    },
  };
}
