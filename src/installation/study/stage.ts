/**
 * The stage a species is shown on. It is made in steps, a step a frame, while the scene
 * it opens from goes dark; then it runs by itself: its light is that of the hour the
 * species was recorded most, its camera goes from one shot to the next.
 */

import {
  Color,
  DirectionalLight,
  HemisphereLight,
  type InstancedMesh,
  PerspectiveCamera,
  type Points,
  Scene,
  type ShaderMaterial,
  Vector3,
} from 'three';
import type { Species } from '../data';
import { skyAt, solarAt } from '../world';
import { Cast, type Motes, type Shot } from './cast';
import { makeGlow, type Glow } from './coat';
import { scenarioOf, type Play } from './plays';
import { PLOT, alive, backdrop, makePlot, shed, type Living } from './plot';
import { toldOf } from './roles';

/** Who it is, what it does, what helps it. */
export const FRAMES = ['who', 'act', 'help'] as const;
export type Frame = 0 | 1 | 2;

export interface Craft {
  shells: number;
  /** Hairs drawn one by one. */
  strands: number;
  coarse: number;
  shadows: number;
  /** Several samples to a pixel. */
  cover: boolean;
  /** Share of the grass and leaves. */
  sparse: number;
}

const near = (from: number, to: number, dt: number, quick: number) =>
  from + (to - from) * (1 - Math.exp(-dt * quick));

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(27, 1.6, 0.02, 80);
  readonly live: Living = alive();
  readonly glow: Glow;
  play!: Play;
  cast!: Cast;
  frame: Frame = 0;
  /** Seconds into the action; it waits at its end. */
  t = 0;
  /** Turned by hand. */
  readonly spin = { x: 0, y: 0 };
  exposure = 1;
  private clock = 0;
  private readonly key = new DirectionalLight();
  private readonly fill = new DirectionalLight();
  private readonly shot: Shot = { at: [0, 0.3, 0], wide: 3, turn: 0.2, rise: 0.1 };
  private fresh = true;
  private readonly room = { left: 0, bottom: 0 };
  private dust!: Motes;
  private readonly target = new Vector3();
  private night = 0;

  private constructor(
    readonly species: Species,
    cover: boolean
  ) {
    this.glow = makeGlow(cover);
  }

  static *make(species: Species, hour: number, craft: Craft): Generator<void, Stage> {
    const s = new Stage(species, craft.cover);
    const { scene, glow, live, key, fill } = s;
    const sky = skyAt(hour);
    const { elevation } = solarAt(hour);
    s.night = Math.min(1, Math.max(0, (-1 - elevation) / 6));
    const low = Math.min(1, Math.max(0, 1 - Math.max(0, elevation) / 38));
    // The sun stands behind the piece and to one side: it comes through leaves and fur.
    const height = 0.95 - 0.45 * low * (1 - s.night) - 0.12 * s.night;
    glow.from.value.set(-0.72, height, -0.62).normalize();
    glow.tone.value.copy(sky.light).multiplyScalar(s.night > 0.5 ? 1.05 : 1.15);
    live.leaf.value = 1 - 0.62 * s.night;
    key.color.copy(sky.light).lerp(new Color('#ffcf94'), 0.4 * (1 - s.night));
    key.intensity = s.night > 0.5 ? 3.6 : 4.2;
    fill.color.set(s.night > 0.5 ? '#7f9bd8' : '#ffe9cf').lerp(sky.light, 0.25);
    fill.intensity = s.night > 0.5 ? 1.7 : 1.7;
    if (craft.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(craft.shadows, craft.shadows);
      key.shadow.bias = -0.0004;
      key.shadow.radius = 3;
    }
    const air = new HemisphereLight(
      new Color().copy(sky.mid).lerp(new Color('#ffffff'), 0.15),
      new Color('#3a2c1c'),
      s.night > 0.5 ? 2.6 : 1.8
    );
    // The scene's typings are another copy of the same.
    const put = scene as unknown as { add(...all: unknown[]): void };
    put.add(key, key.target, fill, fill.target, air);
    scene.add(backdrop(sky, live, glow, s.night));
    s.exposure = s.night > 0.5 ? 1.6 : 1.08;
    yield;
    const told = toldOf(species);
    const scenario = scenarioOf(species, told.role);
    const plan = { ...scenario.plan, sparse: scenario.plan.sparse * craft.sparse };
    const plot = yield* makePlot(plan, live, glow, sky);
    scene.add(plot.group);
    yield;
    s.cast = new Cast(
      scene,
      plot,
      plan,
      live,
      glow,
      { shells: craft.shells, strands: craft.cover ? craft.strands : 0, coarse: craft.coarse },
      told.aid
    );
    s.play = yield* scenario.play(s.cast);
    s.dust = s.cast.motes(90, 0.006, '#ffe6bd');
    yield;
    return s;
  }

  /** Shows one of its three frames, the action from its beginning. */
  show(frame: Frame) {
    if (frame === 1) this.t = 0.001;
    this.frame = frame;
  }
  /** Which of the three lines is being played. */
  get line(): 0 | 1 | 2 {
    const [, b, c] = this.play.beats;
    return this.t >= c ? 2 : this.t >= b ? 1 : 0;
  }
  get over() {
    return this.t >= this.play.length;
  }
  /** How much of the action has gone by. */
  get share() {
    return this.frame === 1 ? this.t / this.play.length : 0;
  }

  /** Stands still for its picture: one of the frames at its best moment. */
  pose(frame: Frame, width: number, height: number) {
    this.frame = frame;
    this.t = frame === 1 ? (this.play.still ?? this.play.beats[1] + 1.8) : 0;
    this.cast.show.value = frame === 2 ? 1 : 0;
    this.fresh = true;
    this.step(0, true, width, height, { left: 0, bottom: 0 });
  }
  /** After its pictures, as if nobody had seen it yet. */
  begin() {
    this.t = 0;
    this.frame = 0;
    this.cast.show.value = 0;
    this.fresh = true;
  }

  step(
    dt: number,
    calm: boolean,
    width: number,
    height: number,
    room: { left: number; bottom: number }
  ) {
    const { play, live, cast, camera, shot, clock } = this;
    this.clock += dt;
    live.time.value = clock;
    if (this.frame === 1) this.t = Math.min(play.length, this.t + dt);
    live.tread.value.forEach(v => v.setW(0));
    play.at(this.frame === 1 ? this.t : 0, clock, dt);
    const k = near(cast.show.value, this.frame === 2 ? 1 : 0, dt, this.frame === 2 ? 1.5 : 6);
    cast.show.value = k;
    if (this.frame === 2) {
      live.hurt.value *= 1 - k;
      live.thrive.value = Math.max(live.thrive.value, k);
    }

    // ---------------------------------------------------------- the camera
    const to = this.frame === 0 ? play.who : this.frame === 1 ? play.act(this.t) : play.help;
    const snap = this.fresh || calm;
    const k2 = snap ? 1 : 1 - Math.exp(-dt * 2.1);
    for (let i = 0; i < 3; i += 1) shot.at[i] += (to.at[i] - shot.at[i]) * k2;
    shot.wide *= (to.wide / shot.wide) ** k2;
    shot.turn += (to.turn - shot.turn) * k2;
    shot.rise += (to.rise - shot.rise) * k2;
    this.fresh = false;
    const aspect = width / height;
    // Words stand at the left on a wide page, and under the picture on a tall one.
    if (snap) Object.assign(this.room, room);
    this.room.left = near(this.room.left, room.left, dt, 4);
    this.room.bottom = near(this.room.bottom, room.bottom, dt, 4);
    const { left, bottom } = this.room;
    // On a tall page the picture runs to both edges, and a tail must not touch them.
    const [clearW, clearH] = [(1 - left) * (aspect < 0.8 ? 0.93 : 1), 1 - bottom];
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const far = Math.max(
      shot.wide / (2 * tan * aspect * clearW),
      (shot.wide * 0.6) / (2 * tan * clearH)
    );
    const drift = calm ? 0 : 0.035 * Math.sin(clock * 0.21);
    const turn = Math.max(-0.95, Math.min(0.95, shot.turn + this.spin.x + drift));
    const rise = Math.max(-0.02, Math.min(0.75, shot.rise + this.spin.y + drift * 0.3));
    const at = this.target.set(...shot.at);
    camera.position.set(
      at.x + Math.sin(turn) * Math.cos(rise) * far,
      at.y + Math.sin(rise) * far,
      at.z + Math.cos(turn) * Math.cos(rise) * far
    );
    camera.lookAt(at);
    camera.aspect = aspect;
    camera.near = Math.max(0.01, far * 0.05);
    camera.setViewOffset(width, height, (-left * width) / 2, (bottom * height) / 2, width, height);
    camera.updateProjectionMatrix();

    // ---------------------------------------------------------- light follows it
    const { key, fill, glow } = this;
    const half = Math.max(0.35, shot.wide * 0.85);
    key.target.position.copy(at);
    key.position.copy(at).addScaledVector(glow.from.value, 6);
    fill.target.position.copy(at);
    fill.position.set(
      at.x + Math.sin(turn + 0.55) * 4,
      at.y + 1.7,
      at.z + Math.cos(turn + 0.55) * 4
    );
    const c = key.shadow.camera;
    if (key.castShadow && Math.abs(c.right / half - 1) > 0.02) {
      [c.left, c.right, c.top, c.bottom, c.near, c.far] = [-half, half, half, -half, 0.5, 12];
      key.shadow.normalBias = half * 0.004;
      c.updateProjectionMatrix();
    }

    const { at: d, power } = this.dust;
    for (let i = 0; i < 90; i += 1) {
      const f = (n: number) => (i * n) % 1;
      d[i * 3] = (f(0.819) * 2 - 1) * PLOT.half + 0.1 * Math.sin(clock * 0.3 + i);
      d[i * 3 + 1] = 0.05 + ((f(0.671) * 2.1 + clock * 0.012 * (0.5 + f(0.71))) % 2.1);
      d[i * 3 + 2] = PLOT.back + f(0.55) * 1.7 + 0.1 * Math.cos(clock * 0.24 + i * 2);
      power[i] = (0.3 + 0.3 * Math.sin(clock * 0.8 + i * 5)) * (1 - 0.6 * this.night);
    }
    this.dust.update();
    this.scene.traverse(o => {
      const p = o as Points;
      if (p.isPoints) (p.material as ShaderMaterial).uniforms.uHigh.value = height;
    });
  }

  dispose(spare?: Set<unknown>) {
    this.cast?.tools.forEach(t => t.dispose());
    shed(this.scene, spare);
    this.scene.traverse((o: unknown) => {
      if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
    });
    this.key.dispose();
    this.fill.dispose();
    this.scene.clear();
  }
}
