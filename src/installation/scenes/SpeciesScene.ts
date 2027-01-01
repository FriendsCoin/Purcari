import { Color, MathUtils, Vector3, type Vector2 } from 'three';
import type { Ambience } from '../engine/Ambience';
import { motion } from '../engine/motion';
import { guildLabel, PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { atlas, formatDay, formatHour, PICTURES, tally, VOICES } from '../data/atlas';
import { beastSize } from '../data/bestiary';
import { CAST } from '../data/cast';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { hash } from './callSky';
import { aim, createLand, createLandUniforms, lend, setHour, summer } from './chorusLand';
import { Creature } from './creature';
import {
  arrived,
  besideVine,
  createGrapes,
  createLeaves,
  createMounds,
  createShoots,
  createVineUniforms,
  lifted,
  type Mounds,
  VineState,
} from './speciesVine';
import { type Arrangement, arrangements, GROUND, SAMPLES, SHOOTS, turnTo } from './vineLayout';

/** Seconds the vine takes to come up, and to grow over into another shape. */
const GROWING = 3.6;
const REGROWING = 3.2;
/** Share of that the last shoot waits before it follows the first. */
const STRAGGLE = 0.42;

/** How many of the others come to sit with the bird that has been called. */
const COMPANY = 3;

/** Seconds with nobody there before the vine shows its other shapes itself. */
const ALONE = 14;
/** Seconds each is held. */
const HOLD = 12;
/** Seconds a bird that has been called is left on show with no hand near it. */
const FORGET = 24;
/** Seconds from one voice to the next, while the vine sings by itself. */
const TURN_OF = 5.2;

/** They hoot with the head down. */
const OWLS = /^(Strix|Otus|Athene|Bubo|Tyto|Asio|Aegolius|Glaucidium) /;

type Shape = Arrangement;

interface View {
  /** From the middle of the arrangement to the eye, and how far to the side. */
  far: number;
  x: number;
  /** The height looked at, and how far above it the eye is, by the distance. */
  y: number;
  over: number;
}

/** One shoot, with whoever sits on it. */
interface Shoot {
  creature: Creature | null;
  song: Song | null;
  /** Its animal's size, before anything makes it larger. */
  delay: number;
  /** How far over from the last arrangement into this one, 0..1. */
  moved: number;
  /** How far its tip is off its place, and how fast that is changing. */
  push: Vector3;
  speed: Vector3;
  /** 0..1: called to the bird on show, or the bird on show itself. */
  called: number;
  lit: number;
  loud: number;
  /** 0..1: gone back into the ground, out of the way of the one on show. */
  folded: number;
  /** From its feet to the top of it, as large as it is just now. */
  high: number;
  /** Where its tip and its animal are this frame. */
  tip: Vector3;
  seat: Vector3;
}

/**
 * Chapter III — Espèces.
 *
 * One old vine with a shoot for every species the recorders heard. The trunk is
 * nothing but the 119 shoots laid together; on the end of each sits its animal,
 * and under the animal hangs a bunch with exactly as many grapes as it was heard
 * times, or pictured: 2,649 voices and 16 pictures. They are half turned, as they are in August: the dark
 * ones were sung before sunrise or after sunset, the gold ones by daylight.
 *
 * Touch an animal and the vine turns to bring it round, the sky goes to the hour
 * it sings at, and the three species that keep the same hours are carried to it
 * on their own shoots, across the crown, with the sap alight in them.
 *
 * The vine as it stands is the whole; it also comes apart. Parted by group, by
 * recorder or by day and night it regrows into as many vines, side by side in
 * one picture, so that what has gone where is seen at a glance.
 */
export class SpeciesScene extends ChapterBase {
  readonly id = 'species' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.5,
    grain: 0.018,
    aberration: 0.7,
    vignette: 0.85,
    trail: 0,
  };

  private readonly shapes: Shape[] = arrangements();
  /** Where each of them is seen from, for this frame. */
  private readonly views = new Map<string, View>();
  private readonly land = createLandUniforms();
  /** How bright the land behind is let be: the vine is the picture. */
  private readonly lit = { value: 0.84 };
  private readonly state = new VineState();
  private readonly uniforms = createVineUniforms(this.land, this.shapes, this.state);
  private readonly mounds: Mounds;
  private readonly shoots: Shoot[];
  private readonly company = keepingCompany();

  private ambience: Ambience | null = null;

  /** The arrangement being left and the one being joined. */
  private from = 0;
  private to = 0;
  /** Seconds since the change began. */
  private changing = Infinity;
  /** Seconds since the last change, or since the chapter opened. */
  private held = 0;
  /** Seconds the chapter has been open. */
  private open = 0;

  /** Which way the vines are turned, each on its own foot. */
  private turn = 0;
  private turning = 0;

  private chosen: number | null = null;
  /** Something to pick up from another chapter, once the vine has grown. */
  private wanted: string | null = null;

  /** The bird that is singing, chosen or not; and its clock. */
  private singer: number | null = null;
  private sungAt: number | null = null;
  private rested = 0;
  private lastSingers: number[] = [];
  private hush: (() => void) | null = null;

  private hour = 5;
  private skying = 0;
  private narrow = 0;
  private distance = 11;
  private readonly eye = new Vector3(0, 4, 11);
  private readonly gaze = new Vector3(0, 4, 0);
  /** A phone in the hand: which way is down, as a push on every shoot. */
  private readonly tilt = new Vector3();
  private readonly tilted = new Vector3();
  private readonly stopReading: () => void;

  private readonly lamp = new Color();
  private readonly probe = new Vector3();
  private readonly spare = new Vector3();
  private readonly labels: NonNullable<Readout['labels']> = [];
  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(46);
    this.yields = false;
    this.aside = 0.11;

    this.mounds = createMounds(this.uniforms);
    this.scene.add(
      createLand(this.land, 0.6, this.lit),
      this.mounds.object,
      createShoots(this.uniforms),
      createLeaves(this.uniforms),
      createGrapes(this.uniforms)
    );
    this.shoots = CAST.map(({ scientific }, species) => {
      const creature = scientific ? this.sit(scientific, species) : null;
      return {
        creature,
        song: scientific ? (SONGS[scientific] ?? null) : null,
        delay: hash(species * 2.17) * STRAGGLE,
        moved: 1,
        push: new Vector3(),
        speed: new Vector3(),
        called: 0,
        lit: 0,
        loud: 0,
        folded: 0,
        high: creature?.height ?? 0,
        tip: new Vector3(),
        seat: new Vector3(),
      };
    });
    this.stopReading = motion.read(this.onOrientation);
    this.cachedReadout = this.wholeReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  private sit(scientific: string, species: number): Creature {
    const { height, length } = beastSize(scientific);
    // Neither to scale nor all alike: a heron is large here and a wren is not lost.
    const large = clamp((Math.max(height, length) - 0.12) / 0.8, 0, 1);
    const often = atlas.species[species].count / atlas.species[0].count;
    const creature = new Creature(scientific, {
      size: 0.6 + 0.34 * Math.sqrt(large) + 0.1 * Math.sqrt(often),
      touch: this.touch,
      tint: PALETTE.gold,
      shadow: false,
      density: CROWD,
      lift: OWLS.test(scientific) ? -0.35 : 1,
    });
    creature.cut(0, 1);
    creature.formSeconds = 1.6;
    creature.wakeSeconds = 1.2;
    this.scene.add(creature.object);
    return creature;
  }

  enter(): void {
    super.enter();
    this.open = 0;
    this.held = 0;
    this.changing = Infinity;
    this.from = 0;
    this.to = 0;
    this.turn = OPENING_TURN;
    this.turning = 0;
    this.chosen = null;
    this.wanted = speciesSelection.name;
    this.rested = 0;
    this.hour = DAWN;
    this.skying = 0;
    this.land.uReveal.value = 0;
    this.uniforms.uHeld.value = 0;
    for (const shoot of this.shoots) {
      shoot.moved = 1;
      shoot.push.set(0, 0, 0);
      shoot.speed.set(0, 0, 0);
      shoot.called = 0;
      shoot.lit = 0;
      shoot.loud = 0;
      shoot.folded = 0;
      shoot.creature?.cut(0, 1);
    }
    this.compose(1);
    this.readoutKey = '';
  }

  exit(): void {
    super.exit();
    this.stopSong();
    this.ambience?.follow(null);
  }

  resize(width: number, height: number): void {
    this.narrow = clamp((1.25 - width / Math.max(1, height)) / 0.5, 0, 1);
    this.camera.fov = MathUtils.lerp(46, 58, this.narrow);
    super.resize(width, height);
    this.views.clear();
    this.uniforms.uFoot.value = this.standing ? -0.02 : -0.2;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.open += ctx.delta;
    this.held += ctx.delta;
    this.changing += ctx.delta;

    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.keepGoing(ctx);
    this.steer(ctx);
    this.compose(1 - Math.exp(-2.3 * ctx.delta));
    this.paintSky(ctx);

    const u = this.uniforms;
    u.uTime.value = ctx.time;
    u.uHalfHeight.value = ctx.pixelHeight * 0.5;
    u.uFrom.value = this.from;
    u.uTo.value = this.to;
    u.uTurn.value = this.turn;
    u.uHeld.value = damp(u.uHeld.value, this.chosen === null ? 0 : 1, 2.6, ctx.delta);

    this.stir(ctx);
    this.perform(ctx);
    this.write();
    this.refreshReadout();
  }

  // --------------------------------------------------------------- the shape --

  private get shape(): Shape {
    return this.shapes[this.to];
  }

  setMode(id: string): void {
    const next = this.shapes.findIndex(shape => shape.id === id);
    if (next < 0) return;
    this.regrow(next);
  }

  private regrow(next: number): void {
    if (next === this.to) return;
    this.release();
    this.from = this.to;
    this.to = next;
    this.changing = 0;
    this.held = 0;
    this.rested = 0;
    for (const shoot of this.shoots) shoot.moved = 0;
    this.readoutKey = '';
  }

  /** What the vine does when nobody is doing anything to it. */
  private keepGoing(ctx: FrameContext): void {
    const { idleTime } = ctx.pointer;
    if (this.wanted && this.open > GROWING + 0.8) {
      const found = CAST.findIndex(({ name, scientific }) => name === this.wanted && scientific);
      if (found >= 0 && idleTime < FORGET) this.choose(found);
      this.wanted = null;
    }
    if (this.chosen !== null && idleTime > FORGET) this.release();
    if (this.chosen !== null || idleTime < ALONE) return;
    if (this.held > HOLD) this.regrow((this.to + 1) % this.shapes.length);
  }

  // ------------------------------------------------------------- the visitor --

  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    const drag = pointer.dragWithInertia.x;
    if (Math.abs(drag) > 0.0015) {
      if (this.chosen !== null && pointer.activeCount > 0) this.release();
      // The near side of the crown goes where the finger goes.
      const half = Math.tan((this.camera.fov * Math.PI) / 360) * ctx.aspect;
      const reach = Math.max(...this.shape.stocks.map(stock => stock.reach));
      const by = (drag * half * (this.distance - reach)) / reach;
      this.turn += by;
      this.turning = clamp(by / delta, -3, 3);
      return;
    }
    if (pointer.activeCount > 0) return;

    if (this.chosen === null) {
      this.turning = damp(this.turning, DRIFT, 1.4, delta);
      this.turn += this.turning * delta;
      return;
    }
    const was = this.turning;
    const tip = this.tipIn(this.to, this.chosen, this.probe);
    const wanted = this.turn + turnTo(this.turn, -Math.atan2(tip.x, tip.z));
    [this.turn, this.turning] = pull(this.turn, this.turning, wanted, 7, delta, 5);
    // Whatever hangs from the crown is left behind when it starts to turn.
    const jolt = clamp(was - this.turning, -0.5, 0.5) * 0.12;
    for (const { speed, seat } of this.shoots) {
      speed.x += seat.z * jolt;
      speed.z -= seat.x * jolt;
    }
  }

  private tap(ndc: Vector2): void {
    if (this.open < GROWING * 0.8) return;
    let nearest = -1;
    let best = Infinity;
    this.shoots.forEach((shoot, i) => {
      if (!this.offers(i)) return;
      const { creature } = shoot;
      const body = creature?.object.visible ? creature.hit(ndc.x, ndc.y, this.camera) : Infinity;
      // The grapes are the bird's own, and as good a handle where no other bird is.
      const deep = 0.12 + 0.075 * Math.cbrt(atlas.species[i].count);
      this.probe.copy(shoot.tip).setY(shoot.tip.y - deep);
      const unit =
        1 /
        (Math.tan((this.camera.fov * Math.PI) / 360) * this.probe.distanceTo(this.camera.position));
      this.probe.project(this.camera);
      const bunch = Math.hypot(
        ((this.probe.x - ndc.x) * this.camera.aspect) / (unit * Math.max(0.15, deep * 0.6)),
        (this.probe.y - ndc.y) / (unit * Math.max(0.15, deep))
      );
      const reach = Math.min(body, bunch + 0.45);
      if (reach > (body < bunch ? 1.15 : 1.5)) return;
      // Of several in one line, the one in front.
      const score = reach + (this.camera.position.z - shoot.seat.z - this.distance) * 0.3;
      if (score >= best) return;
      best = score;
      nearest = i;
    });
    this.shake(ndc, nearest < 0 ? 1 : 0.35);
    if (nearest >= 0) this.choose(nearest);
    else if (this.chosen !== null) this.release();
  }

  /** Whether a shoot can be picked at all: it has to be in front of the leaves. */
  private offers(i: number): boolean {
    if (this.shoots[i].called > 0.5) return true;
    if (this.shoots[i].folded > 0.3) return false;
    const stock = this.shape.stocks[this.shape.stockOf[i]];
    return this.shoots[i].seat.z > stock.z - 0.35 * stock.reach - 0.2;
  }

  private choose(i: number): void {
    this.chosen = i;
    this.held = 0;
    if (CAST[i].scientific) speciesSelection.set(CAST[i].name);
    this.startSong(i);
    this.readoutKey = '';
  }

  private release(): void {
    if (this.chosen === null) return;
    this.chosen = null;
    this.held = 0;
    this.rested = 0;
    this.stopSong();
    speciesSelection.clear();
    this.readoutKey = '';
  }

  /** A tap goes through the leaves like a hand. */
  private shake(ndc: Vector2, how: number): void {
    for (const { tip, speed } of this.shoots) {
      this.probe.copy(tip).project(this.camera);
      const dx = (this.probe.x - ndc.x) * this.camera.aspect;
      const dy = this.probe.y - ndc.y;
      const near = Math.exp(-(dx * dx + dy * dy) * 9) * how;
      const off = Math.hypot(dx, dy) + 0.05;
      speed.x += (dx / off) * near * 1.9;
      speed.y += (dy / off) * near * 1.1;
      speed.z -= near * 1.2;
    }
  }

  // --------------------------------------------------------------- the frame --

  /**
   * The nearest place that has the whole arrangement in the free part of the
   * frame, clear of the text and the chapter list. Found by trying: the lens is
   * shifted and the frame is cropped, and it is all in the camera already.
   */
  private frameFor(shape: Shape): View {
    const kept = this.views.get(shape.id);
    if (kept) return kept;
    const { over } = shape;
    const { narrow } = this;
    const across = narrow > 0.5 ? [-1.06, 1.06] : [-0.3, 0.53];
    const upright = narrow > 0.5 ? (this.standing ? [-0.02, 0.92] : [-0.16, 0.8]) : [-0.76, 0.9];
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const view: View = { far: 6, x: 0, y: 3, over };
    const at = this.probe;
    for (; view.far < 30; view.far += 0.2) {
      let wide = 0;
      let tall = 0;
      // Centred by moving it over by as much as it is off, a few times.
      for (let i = 0; i < 4; i += 1) {
        this.standAt(view.x, view.y + over * view.far, view.far, view.y, 0);
        const x = [Infinity, -Infinity];
        const y = [Infinity, -Infinity];
        shape.stocks.forEach((stock, k) => {
          const foot = this.stand(shape, k, FOOT_A);
          const side = Math.max(stock.reach + 0.3, stock.mound * 0.55);
          for (const way of [-1, 1]) {
            at.set(foot.x + way * side, (GROUND + stock.top) / 2, foot.z).project(this.camera);
            x[0] = Math.min(x[0], at.x);
            x[1] = Math.max(x[1], at.x);
            at.set(foot.x, way > 0 ? stock.top + 0.85 : GROUND - 0.1, foot.z).project(this.camera);
            y[0] = Math.min(y[0], at.y);
            y[1] = Math.max(y[1], at.y);
          }
        });
        wide = x[1] - x[0];
        tall = y[1] - y[0];
        view.x +=
          (x[0] + x[1] - across[0] - across[1]) * 0.5 * half * this.camera.aspect * view.far;
        view.y += (y[0] + y[1] - upright[0] - upright[1]) * 0.5 * half * view.far;
      }
      if (wide <= across[1] - across[0] && tall <= upright[1] - upright[0]) break;
    }
    this.views.set(shape.id, view);
    return view;
  }

  /** Stands the camera at (x, y, z), looking at a height over a depth. */
  private standAt(x: number, y: number, z: number, at: number, depth: number): void {
    const { camera } = this;
    camera.position.set(x, y, z);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const stands = MathUtils.lerp(0, this.standing ? 0.36 : 0.27, this.narrow);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(Math.atan2(at - y, z - depth) - Math.atan(stands * half), 0, 0);
    camera.updateMatrixWorld();
  }

  /** Moves the eye toward where this moment is best seen from. */
  private compose(share: number): void {
    const view = this.frameFor(this.shape);
    const { far, over } = view;
    let { x } = view;
    let at = view.y;
    let z = 0;
    let away = far;
    let up = over * far;
    if (this.chosen !== null) {
      const { seat, tip } = this.shoots[this.chosen];
      away = MathUtils.lerp(4.1, 4.6, this.narrow);
      x = seat.x;
      z = seat.z;
      at = CAST[this.chosen].grounded ? (seat.y + tip.y) / 2 + 0.25 : seat.y + 0.3;
      up = 0.2;
    }
    this.distance = MathUtils.lerp(this.distance, away, share);
    this.gaze.lerp(this.probe.set(x, at, z), share);
    this.eye.lerp(this.probe.set(x, at + up, z + away), share);
    this.standAt(this.eye.x, this.eye.y, this.eye.z, this.gaze.y, this.gaze.z);
    aim(this.land, this.camera);
    this.land.uEye.value = this.eye.y;
    // Fingers land on the near side of the crown.
    const { reach, z: stands } = this.shape.stocks[0];
    this.interactionPlane.normal.set(0, 0, 1);
    this.interactionPlane.constant = -(this.chosen === null ? stands + reach : this.gaze.z);
  }

  /** Between night and day; and for an animal, at the hour it is heard most. */
  private paintSky(ctx: FrameContext): void {
    const wanted = this.chosen === null ? DAWN : skyFor(this.chosen);
    const off = ((((wanted - this.hour + 12) % 24) + 24) % 24) - 12;
    [this.hour, this.skying] = pull(this.hour, this.skying, this.hour + off, 3.4, ctx.delta, 7);
    const hour = ((this.hour % 24) + 24) % 24;
    setHour(this.land, hour);
    summer(this.land, hour);
    lend(this.land, this.uniforms.uAir.value, this.uniforms.uMist.value);
    this.lit.value = MathUtils.lerp(0.84, 1.2, this.land.uSummer.value);
    this.ambience?.follow(hour);
    this.land.uTime.value = ctx.time + this.hour * 9;
    this.land.uReveal.value = damp(this.land.uReveal.value, 1, 1.5, ctx.delta);
    this.land.uNarrow.value = this.narrow;
    this.land.uHouse.value = MathUtils.lerp(0.4, 0.17, this.narrow);
    // The moon keeps clear of the crown, and is up only while there is a night.
    const across = MathUtils.lerp(0.27, 0.13, this.narrow);
    const up = MathUtils.lerp(0.29, 0.26, this.narrow) - 0.6 * (1 - this.land.uNight.value);
    this.land.uMoon.value.set(
      Math.sin(across) * Math.cos(up),
      Math.sin(up),
      -Math.cos(across) * Math.cos(up)
    );
  }

  // --------------------------------------------------------------- the vine --

  /** Where a vine of an arrangement has its foot. */
  private stand(shape: Shape, stock: number, out: Vector3): Vector3 {
    const { x, z } = shape.stocks[stock];
    // A phone has less room to the sides, and more of it up and down.
    return out.set(x * MathUtils.lerp(1, 0.66, this.narrow), 0, z);
  }

  /** The end of a shoot in an arrangement, about its own vine's foot. */
  private tipIn(shape: number, shoot: number, out: Vector3): Vector3 {
    return out.fromArray(this.shapes[shape].paths, ((shoot + 1) * SAMPLES - 1) * 4);
  }

  /** A place about a vine's foot, as the scene has it. */
  private place(at: Vector3, foot: Vector3): Vector3 {
    const c = Math.cos(this.turn);
    const n = Math.sin(this.turn);
    return at.set(at.x * c + at.z * n + foot.x, at.y, at.z * c - at.x * n + foot.z);
  }

  /** Moves every shoot, and tells the shaders. */
  private stir(ctx: FrameContext): void {
    const { delta, time } = ctx;
    const before = this.shapes[this.from];
    const after = this.shape;
    const company = this.chosen === null ? [] : this.company[this.chosen];
    this.tilted.lerp(this.tilt, 1 - Math.exp(-3 * delta));

    // The one on show first: the others are carried to where it has got to.
    const order = this.chosen === null ? EVERY : [this.chosen, ...EVERY];
    const stage = this.spare;
    order.forEach((i, turnOf) => {
      if (turnOf > 0 && i === this.chosen) return;
      const shoot = this.shoots[i];
      const share = clamp(this.changing / REGROWING, 0, 1);
      shoot.moved = clamp((share - shoot.delay) / (1 - STRAGGLE), 0, 1);

      const a = this.stand(before, before.stockOf[i], FOOT_A);
      const b = this.stand(after, after.stockOf[i], FOOT_B);
      this.state.feet(i, a.x, a.z, b.x, b.z);

      const e = arrived(shoot.moved, 1);
      const raw = this.place(this.tipIn(this.to, i, shoot.tip), b);
      if (e < 0.999) {
        raw.lerp(this.place(this.tipIn(this.from, i, this.probe), a), 1 - e);
        raw.y += lifted(e);
      }

      // Called, it comes across; let go, it goes home.
      const seatIn = company.indexOf(i);
      const called = i === this.chosen || seatIn >= 0;
      shoot.called = damp(shoot.called, called ? 1 : 0, called ? 2.2 : 3.4, delta);
      const c = shoot.called * shoot.called * (3 - 2 * shoot.called);

      const breeze = 0.03 + 0.02 * Math.sin(time * 0.23);
      const wantX = Math.sin(time * 0.9 + i * 1.7) * breeze + this.tilted.x;
      const wantY = Math.sin(time * 1.3 + i * 2.9) * breeze * 0.6 + this.tilted.y;
      const wantZ = Math.cos(time * 0.8 + i * 2.3) * breeze;
      this.touchAt(shoot);
      for (let step = 0; step < 2; step += 1) {
        const dt = delta / 2;
        shoot.speed.x += ((wantX - shoot.push.x) * 46 - shoot.speed.x * 5) * dt;
        shoot.speed.y += ((wantY - shoot.push.y) * 46 - shoot.speed.y * 5) * dt;
        shoot.speed.z += ((wantZ - shoot.push.z) * 46 - shoot.speed.z * 5) * dt;
        shoot.push.addScaledVector(shoot.speed, dt);
      }
      shoot.push.clampLength(0, 0.7);

      this.probe.copy(shoot.push);
      if (i === this.chosen) {
        this.probe.z += c * 0.42;
        stage.copy(raw).add(this.probe);
        // Down on the ground it is company down there that it needs.
        if (CAST[i].grounded) stage.copy(shoot.seat).setY(shoot.seat.y + 0.2);
      } else if (c > 0.001 && this.chosen !== null && seatIn >= 0) {
        const [dx, dy, dz] = (this.narrow > 0.5 ? BESIDE_PHONE : BESIDE)[seatIn];
        this.probe.x += (stage.x + dx - raw.x) * c;
        this.probe.y += (stage.y + dy - raw.y) * c;
        this.probe.z += (stage.z + dz - raw.z) * c;
      }
      if (this.chosen !== null && i !== this.chosen) {
        // The rest draw back and leave it the stage.
        const back = this.uniforms.uHeld.value * (1 - c);
        this.probe.x -= (raw.x - b.x) * 0.1 * back;
        this.probe.z -= Math.max(0, raw.z - b.z) * 0.3 * back;
      }
      shoot.lit = damp(shoot.lit, called ? 1 : 0, 3, delta);
      shoot.folded = damp(shoot.folded, !called && this.inTheWay(i) ? 1 : 0, 2.6, delta);
      raw.add(this.probe);
      this.state.push(i, this.probe.x, this.probe.y, this.probe.z, shoot.lit);
      this.state.growth(i, shoot.moved, this.grownAt(i), shoot.loud);
    });
    this.state.commit();

    for (let i = 0; i < 12; i += 1) {
      const shape = i < 6 ? before : after;
      const stock = shape.stocks[i % 6];
      const e = clamp(this.changing / (REGROWING * 0.55), 0, 1);
      const size = i < 6 ? 1 - e : e;
      const up = clamp(this.open / 1.2, 0, 1);
      if (!stock || (i < 6 && e >= 1)) this.mounds.place(i, 0, 0, 0);
      else {
        const at = this.stand(shape, i % 6, this.probe);
        this.mounds.place(i, at.x, at.z, stock.mound * Math.max(0, size) * up);
      }
    }
    this.mounds.commit();
  }

  /** How much of a shoot there is: past 1, its leaves and grapes come on. */
  private grownAt(i: number): number {
    const { delay, folded } = this.shoots[i];
    const t = clamp((this.open - delay * 0.6 * GROWING) / (GROWING * 0.8), 0, 1);
    return 1.32 * (1 - (1 - t) ** 1.7) * (1 - folded);
  }

  /** Whether a vine stands between the visitor and the bird on show. */
  private inTheWay(i: number): boolean {
    if (this.chosen === null) return false;
    const { stocks, stockOf } = this.shape;
    if (stockOf[i] === stockOf[this.chosen]) return false;
    const its = this.stand(this.shape, stockOf[i], FOOT_A).z + stocks[stockOf[i]].reach;
    return its > this.shoots[this.chosen].seat.z - 0.4;
  }

  /** A finger in the leaves pushes them out of its way. */
  private touchAt(shoot: Shoot): void {
    const count = this.touch.uTouchCount.value;
    for (let t = 0; t < count; t += 1) {
      const finger = this.touch.uTouchPos.value[t];
      const strength = this.touch.uTouchStrength.value[t];
      const dx = shoot.tip.x - finger.x;
      const dy = shoot.tip.y - finger.y;
      const far = dx * dx + dy * dy;
      const near = Math.exp(-far * 1.6) * strength * (shoot.tip.z > finger.z - 2.6 ? 1 : 0.2);
      const off = Math.sqrt(far) + 0.08;
      shoot.speed.x += (dx / off) * near * 0.55;
      shoot.speed.y += (dy / off) * near * 0.35;
      shoot.speed.z -= near * 0.3;
    }
  }

  private readonly onOrientation = (event: DeviceOrientationEvent): void => {
    if (event.gamma === null || event.beta === null) return;
    this.tilt.set(
      clamp(event.gamma / 45, -1, 1) * 0.34,
      clamp((event.beta - 45) / 60, -1, 1) * -0.12,
      0
    );
  };

  // ------------------------------------------------------------ the animals --

  private perform(ctx: FrameContext): void {
    const { delta, time } = ctx;
    const reveal = this.land.uReveal.value;
    const company = this.chosen === null ? [] : this.company[this.chosen];
    const held = this.uniforms.uHeld.value;

    this.shoots.forEach((shoot, i) => {
      const { creature } = shoot;
      const grounded = CAST[i].grounded;
      if (grounded) this.standUnder(i, shoot.seat);
      else shoot.seat.copy(shoot.tip);
      shoot.loud = damp(shoot.loud, this.loudOf(i), 16, delta);
      if (!creature) return;

      const singled = i === this.chosen || i === this.singer;
      const near = i === this.chosen ? 1 : company.includes(i) ? 0.55 : 0;
      creature.wake = 1;
      creature.voice = shoot.loud;
      const flying = shoot.moved > 0.08 && shoot.moved < 0.86;
      creature.form = this.grownAt(i) < 1.04 ? 0 : flying ? 0.72 : 1;
      if (creature.formed < 1 || flying) {
        const { x, y, z } = shoot.seat;
        creature.setSources(SCATTER.map(([a, b, c]) => new Vector3(x + a, y + b, z + c)));
      }
      creature.update(time, delta, reveal);
      creature.object.position.copy(shoot.seat);

      this.probe.copy(shoot.seat).setY(shoot.seat.y + 0.3);
      const deep = this.probe.distanceTo(this.camera.position);
      this.probe.project(this.camera);
      const shows =
        this.probe.z > 1 || deep < 1.2
          ? 0
          : besideVine(this.probe.x, this.probe.y, this.narrow, this.uniforms.uFoot.value);
      creature.object.visible = shows > 0.03 && creature.formed > 0.001;
      if (!creature.object.visible) return;
      // On show, a wren is given as much room as a swan.
      const { height, reach } = creature;
      const shown = Math.min(1.04 / height, 0.76 / reach) * (i === this.chosen ? 1 : 0.8);
      const large =
        1 +
        (shown - 1) * shoot.called * Math.sign(near) +
        (singled && this.chosen === null ? 0.12 : 0);
      shoot.high = height * large;
      creature.grown = large * Math.max(0.03, Math.sqrt(shows));
      creature.light = (0.35 + 0.65 * shows) * (1 - 0.62 * held * (1 - shoot.called));
      creature.detail =
        i === this.chosen ? 1 : shoot.called > 0.3 ? 0.62 : deep < this.distance ? CROWD : 0.13;
      creature.face(this.camera, time, delta, 0.3);
      // After dark, whoever is on show stands in lamplight.
      creature.air = this.lamp
        .copy(this.uniforms.uAir.value)
        .multiplyScalar(1 - 0.2 * this.land.uSummer.value)
        .lerp(LAMPLIGHT, shoot.called * near * this.land.uNight.value);
    });
    this.singOn(ctx);
  }

  /** On the ground under its own shoot, on the side its grapes hang. */
  private standUnder(i: number, out: Vector3): void {
    const shoot = this.shoots[i];
    const before = this.shapes[this.from];
    const e = arrived(shoot.moved, 1);
    this.place(
      out.copy(this.shape.seats[i]),
      this.stand(this.shape, this.shape.stockOf[i], FOOT_B)
    );
    if (e < 0.999) {
      this.place(this.probe.copy(before.seats[i]), this.stand(before, before.stockOf[i], FOOT_A));
      out.lerp(this.probe, 1 - e);
      out.y += lifted(e) * 0.6;
    }
    // Called with the others, it comes too, and stands lower than they do.
    if (shoot.called > 0.001 && i !== this.chosen && this.chosen !== null) {
      const c = shoot.called * shoot.called * (3 - 2 * shoot.called);
      out.lerp(this.probe.copy(shoot.tip), c);
    }
  }

  // --------------------------------------------------------------- the voice --

  private loudOf(i: number): number {
    if (this.singer !== i || this.sungAt === null) return 0;
    const { song } = this.shoots[i];
    // The sound was put forty milliseconds ahead; the picture waits for it.
    return song ? loudness(song, (performance.now() - this.sungAt) / 1000 - 0.04) : 0;
  }

  /** Lets a phrase finish, and while nobody has called one, finds the next voice. */
  private singOn(ctx: FrameContext): void {
    if (!this.entered) return;
    if (this.singer !== null && this.sungAt !== null) {
      const { song } = this.shoots[this.singer];
      const clock = (performance.now() - this.sungAt) / 1000;
      const done = clock > (song?.length ?? 1) + 1.2;
      if (this.chosen === null && done) this.stopSong();
      else if (this.chosen !== null && clock > (song?.length ?? 1) + 5.5)
        this.startSong(this.chosen);
    }
    if (this.chosen !== null || this.singer !== null) return;
    if (this.open < GROWING + 0.6 || this.changing < REGROWING + 0.3) return;
    if (ctx.pointer.activeCount > 0) return;
    this.rested += ctx.delta;
    if (this.rested < TURN_OF - 2.6) return;
    const next = this.whoNext(ctx.time);
    if (next !== null) this.startSong(next);
  }

  /** Someone at the front, in the open, who has not just been heard. */
  private whoNext(time: number): number | null {
    let best: number | null = null;
    let most = 0;
    this.shoots.forEach(({ creature, song, seat }, i) => {
      if (!creature?.object.visible || !song || this.lastSingers.includes(i)) return;
      this.probe.copy(seat).project(this.camera);
      const open = besideVine(this.probe.x, this.probe.y, this.narrow, this.uniforms.uFoot.value);
      const { z, reach } = this.shape.stocks[this.shape.stockOf[i]];
      const front = (seat.z - z) / (reach + 0.3);
      if (open < 0.9 || front < 0.45 || Math.abs(this.probe.x) > 0.8) return;
      const score = front + hash(i * 3.3 + Math.floor(time)) * 0.8;
      if (score > most) {
        most = score;
        best = i;
      }
    });
    return best;
  }

  private startSong(i: number): void {
    this.stopSong();
    this.singer = i;
    this.sungAt = performance.now();
    this.rested = 0;
    this.lastSingers = [...this.lastSingers, i].slice(-14);
    const { song } = this.shoots[i];
    const bus = this.ambience?.bus;
    if (!bus || !song) return;
    // Called, it sings out; among the others, under its breath.
    const called = this.chosen === i;
    const gain = bus.context.createGain();
    gain.gain.value = called ? 0.9 : 0.34;
    gain.connect(bus.destination);
    this.hush = sing(bus.context, gain, song);
    if (called) this.ambience?.duck(song.length + 0.6, 0.3);
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.sungAt = null;
    this.singer = null;
  }

  // ----------------------------------------------------------------- readout --

  /** Names: at every vine once there are several, and over whoever is being heard. */
  private write(): void {
    this.labels.length = 0;
    const put = (text: string, at: Vector3, strong: boolean): void => {
      this.probe.copy(at).project(this.camera);
      if (this.probe.z > 1) return;
      const { x, y } = this.probe;
      if (besideVine(x, y, this.narrow, this.uniforms.uFoot.value) < 0.75) return;
      // The top of a frame that stands on end is the title's, and the languages'.
      const top = this.standing ? 0.74 : MathUtils.lerp(0.9, 0.81, this.narrow);
      if (Math.abs(x) > 0.94 || y < -0.9 || y > top) return;
      this.labels.push({ text, x: (x + 1) / 2, y: (1 - y) / 2, strong });
    };
    if (this.chosen !== null) {
      this.company[this.chosen].forEach(i => {
        const { called, high, seat } = this.shoots[i];
        if (called > 0.86)
          put(CAST[i].name, this.spare.copy(seat).setY(seat.y + high + 0.1), false);
      });
      return;
    }
    if (this.shape.stocks.length > 1 && this.changing > REGROWING * 0.7)
      this.shape.stocks.forEach((stock, i) => {
        const at = this.stand(this.shape, i, this.spare);
        // Over the ones at the back, and at the foot of those in front of them.
        if (at.z < 0) at.y = stock.top + 1.05;
        else at.set(at.x, 0.8 * GROUND, at.z + 0.72 * stock.mound);
        put(`${stock.label} · ${stock.members.length}`, at, true);
      });
    if (this.singer !== null && this.shoots[this.singer].creature) {
      const { high, seat } = this.shoots[this.singer];
      put(CAST[this.singer].name, this.spare.copy(seat).setY(seat.y + high + 0.12), true);
    }
  }

  private refreshReadout(): void {
    const key = `${this.to}-${this.chosen}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout =
      this.chosen !== null
        ? this.speciesReadout(this.chosen)
        : this.to === 0
          ? this.wholeReadout()
          : this.partReadout();
  }

  private modes(): NonNullable<Readout['modes']> {
    return this.shapes.map(({ id, label }, i) => ({ id, label, active: i === this.to }));
  }

  private wholeReadout(): Readout {
    return {
      eyebrow: 'Chapitre III',
      title: 'Espèces',
      body: 'Un seul pied de vigne, un sarment par espèce. Chaque grain est une voix ou une photo.',
      stats: [
        { label: 'Espèces', value: String(atlas.species.length) },
        { label: 'Voix', value: VOICES },
        { label: 'Photos', value: PICTURES },
      ],
      legend: GRAPES,
      source: SOURCE,
      labels: this.labels,
      modes: this.modes(),
    };
  }

  private partReadout(): Readout {
    const { shape } = this;
    const several = atlas.species.filter(s => s.stations.length > 1).length;
    return {
      eyebrow: 'Chapitre III',
      title: shape.label,
      body: PARTED[shape.id],
      stats:
        shape.id === 'stations'
          ? [
              { label: 'Stations', value: String(shape.stocks.length) },
              { label: 'Entendues à plusieurs', value: String(several) },
            ]
          : shape.id === 'guilds'
            ? [
                { label: 'Groupes', value: String(shape.stocks.length) },
                { label: 'Espèces', value: String(atlas.species.length) },
              ]
            : shape.stocks.map(({ label, members }) => ({ label, value: String(members.length) })),
      legend: GRAPES,
      source: SOURCE,
      labels: this.labels,
      modes: this.modes(),
    };
  }

  private speciesReadout(i: number): Readout {
    const { name, scientific } = CAST[i];
    const { heard, guild, stations, hourly, firstDay } = atlas.species[i];
    const count = tally(atlas.species[i]);
    const peak = hourly.indexOf(Math.max(...hourly));
    const friends = this.company[i].map(k => CAST[k].name);
    const body =
      count === 1
        ? `Entendu une seule fois, le ${formatDay(atlas.days[firstDay].date)} à ${formatHour(peak)}.`
        : scientific
          ? `Aux mêmes heures : ${friends.join(', ')}.`
          : 'Deux photos où personne n’a reconnu l’animal.';
    return {
      eyebrow: guildLabel(guild),
      title: name,
      body,
      stats: [
        { label: heard ? 'Voix' : 'Photos', value: String(count) },
        { label: 'Stations', value: `${stations.length} / ${atlas.stations.length}` },
        { label: 'Heure de pointe', value: formatHour(peak) },
      ],
      legend: GRAPES,
      source: SOURCE,
      labels: this.labels,
      modes: this.modes(),
      hint: null,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.stopSong();
    this.stopReading();
    for (const { creature } of this.shoots) creature?.dispose();
    super.dispose();
  }
}

const EVERY = Array.from({ length: SHOOTS }, (_, i) => i);
const FOOT_A = new Vector3();
const FOOT_B = new Vector3();

/** Share of its marks an animal is drawn with in the crowd of the crown. */
const CROWD = 0.3;

/** The vine is met with the edge of its night toward the visitor. */
const OPENING_TURN = -0.6;
/** Radians a second it turns by itself. */
const DRIFT = 0.07;

const LAMPLIGHT = new Color().setRGB(1.0, 0.94, 0.86);

/** Where the ones that are called come to sit, about the one that is on show. */
const BESIDE = [
  [-1.24, 0.42, 0.1],
  [1.02, 0.55, 0.05],
  [-0.1, 1.12, -0.25],
] as const;
const BESIDE_PHONE = [
  [-0.7, 0.8, -0.1],
  [0.72, 0.88, -0.1],
  [0.86, -0.42, 0.05],
] as const;

/** Where round its seat the marks of an animal come in from. */
const SCATTER = [
  [-0.9, 0.4, 0],
  [0.8, 0.7, -0.4],
  [0.2, 1.1, -0.6],
  [-0.4, 0.8, 0.3],
  [0.6, 0.1, 0.4],
] as const;

const GRAPES = [
  { label: 'Chanté de jour', color: '#d9b23f' },
  { label: 'Chanté dans le noir', color: '#7a5fc0' },
];

const SOURCE = 'Every1Counts & BirdNET · chants imités au synthétiseur';

/** Ten minutes after sunrise: the vine's own hour, with its night just over. */
const DAWN = 5.98;

const PARTED: Record<string, string> = {
  guilds: 'La même vigne, un pied par groupe.',
  stations: 'Un pied par poste : chaque espèce pousse là où on l’a le plus relevée.',
  daynight: 'Un pied pour les espèces du jour, un pied pour celles de la nuit.',
};

function skyFor(species: number): number {
  const { hourly } = atlas.species[species];
  return hourly.indexOf(Math.max(...hourly)) + 0.5;
}

/** One step of a critically damped pull, no faster than `most`. */
function pull(
  at: number,
  speed: number,
  to: number,
  stiff: number,
  delta: number,
  most: number
): [number, number] {
  const steps = Math.max(1, Math.ceil(delta / 0.02));
  const dt = delta / steps;
  for (let i = 0; i < steps; i += 1) {
    speed += ((to - at) * stiff - speed * 2 * Math.sqrt(stiff)) * dt;
    speed = clamp(speed, -most, most);
    at += speed * dt;
  }
  return [at, speed];
}

/**
 * For each species, the ones that keep its hours: the likeness of two days, hour
 * by hour, each hour blurred a little into the next. Only animals heard often
 * enough to have hours of their own are anybody's company.
 */
function keepingCompany(): number[][] {
  const days = atlas.species.map(({ hourly }) => {
    const soft = hourly.map((n, h) => n + 0.5 * (hourly[(h + 1) % 24] + hourly[(h + 23) % 24]));
    const size = Math.hypot(...soft);
    return soft.map(v => v / size);
  });
  return days.map((day, i) =>
    days
      .map((other, k) => ({ k, alike: other.reduce((sum, v, h) => sum + v * day[h], 0) }))
      .filter(
        ({ k }) =>
          k !== i &&
          atlas.species[k].count >= 5 &&
          CAST[k].scientific !== null &&
          CAST[k].scientific !== CAST[i].scientific
      )
      .sort((a, b) => b.alike - a.alike)
      .slice(0, COMPANY)
      .map(({ k }) => k)
  );
}
