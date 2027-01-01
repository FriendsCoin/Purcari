import { Color, Group, MathUtils, Matrix4, PerspectiveCamera, type Vector2, Vector3 } from 'three';
import { atlas, formatHour } from '../data/atlas';
import { beast } from '../data/bestiary';
import { SINGERS } from '../data/singers';
import type { Ambience } from '../engine/Ambience';
import { type Gaze, gazeFrom, turnTo } from '../engine/gaze';
import { motion, screenAngle } from '../engine/motion';
import { BIRD_LEGEND, guildColor, guildCss, PALETTE } from '../engine/palette';
import type { TouchPoint } from '../engine/Pointer';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import {
  CALLED,
  createFlocks,
  createFlockUniforms,
  type Flocks,
  type Home,
  STAGE,
  stationOf,
} from './callFlocks';
import { Day, hash } from './callSky';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, gild, lend, setHour, summer } from './chorusLand';
import { Creature } from './creature';
import { createNaiUniforms, Nai } from './nai';
import { type Breath, NaiSound } from './naiSound';

/** How far the mouths of the canes are under the middle of the bird, in its radii. */
const RIM = 0.85;

/** Angles from the sight, in radians, at which a flock answers and lets go. */
const CATCH = 0.17;
const LOSE = 0.25;
/** The same where the whole sky is turned past, and only the hour counts. */
const PASSING = 0.1;
/** The sight has to rest, not sweep: radians per second. */
const STEADY = 1.5;

/** Seconds for a flock to become a bird, and to fly home again. */
const GATHER = 1.7;
const SCATTER = 1.5;

/** Seconds of quiet between two phrases. */
const PAUSE = 4.2;
/** Seconds the bird waits, after the last note of a hand, before it answers. */
const MANNERS = 1.0;

/** Seconds an unattended bird is kept before the day moves on. */
const STAY = 12;

/** The first bird a visitor meets: gold, in a risen sun, with a song to remember. */
const OPENING = 'Oriolus oriolus';

/** They hoot with the head down, and an owl with its face to the sky is a post. */
const OWLS = /^(Strix|Otus|Athene|Bubo|Tyto) /;

const POLE = new Vector3(0.1, 0.62, -0.78).normalize();
const DAYLIGHT = new Vector3(-0.5, 0.62, 0.6);
const LANTERN = new Vector3(0.82, 0.12, 0.56);
const LAMPLIGHT = new Color(1.12, 0.74, 0.42);

interface Bird extends Home {
  species: number;
  name: string;
  scientific: string;
  song: Song;
  peak: number;
}

/** A bird out of its flock, and gone when it has dissolved. */
interface Performer {
  bird: number;
  creature: Creature;
  group: Group;
}

/** A finger on the canes. */
interface Hand {
  cane: number;
  slot: number;
  breath: Breath;
}

/**
 * Chapter X — L'appel.
 *
 * A nai, the pan flute of Moldova, hangs in the trellis in front of the house.
 * Over the vines goes the whole record as a day: a flock to a species, a bird in
 * it to every time it was heard, rising in the east at its own hour and setting
 * in the west. Call one and it comes down, and out of it comes the bird itself,
 * sculpted and in its colours, and perches on the nai and sings; and every note
 * leaves as light through the cane of its pitch. The canes can be played by
 * hand, too, and the bird answers.
 *
 * **The songs are played, not played back.** The survey kept detections and no
 * audio, so each phrase is written out from the way that species sings and
 * performed on a synthesiser, and the chapter says so under every bird.
 *
 * A finger takes hold of the sky and turns the day. A phone, where it has a
 * sense of direction and the visitor lends it, is a window instead: the day is
 * then all the way round, and the visitor turns. And on a wall with nobody at
 * it, the chapter walks through the day by itself.
 */
export class CallScene extends ChapterBase {
  readonly id = 'call' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.46,
    grain: 0.02,
    aberration: 0.5,
    vignette: 0.8,
    trail: 0.12,
  };

  private readonly birds: Bird[] = [];
  private readonly day: Day;
  private readonly land = createLandUniforms();
  private readonly air = new Color(1, 1, 1);
  private readonly coat = new Color(1, 1, 1);
  private readonly mist = new Color();
  private readonly lit = { value: 1 };
  private readonly flockUniforms: ReturnType<typeof createFlockUniforms>;
  private readonly naiUniforms: ReturnType<typeof createNaiUniforms>;
  private readonly flocks: Flocks;
  private readonly nai: Nai;
  private readonly sound = new NaiSound(() => this.ambience);
  /** Which way the land is looked at. The scene's own camera never moves. */
  private readonly eye = new PerspectiveCamera();
  private readonly turned = new Matrix4();

  private ambience: Ambience | null = null;

  // -- the sight -------------------------------------------------------------
  /** How far the day has gone round, and how far the visitor has turned in it. */
  private turn = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private roll = 0;
  private speed = 0;
  /** Where the visitor looks when it is left to the piece. */
  private level = 0.2;
  /** Smoothed speed of the sight across the sky. */
  private sweep = 0;
  /** The bird the sight has been sent to. */
  private bound: number | null = null;
  private hour = 7;
  private shownHour = -1;

  private sensor = false;
  /** The visitor put the phone's own aim away. Otherwise, a phone that aims, aims. */
  private byHand = false;
  /** The visitor pressed the chip and the first reading has not come yet. */
  private wanted = false;
  private reading: Gaze | null = null;
  private zeroYaw = 0;
  private zeroPitch = 0;
  private readonly stopReading: () => void;

  // -- the bird ----------------------------------------------------------------
  private held: number | null = null;
  private performer: Performer | null = null;
  private readonly leaving: Performer[] = [];
  private readonly met = new Set<number>();

  /** Wall-clock start of the phrase, so that picture and sound share one clock. */
  private sungAt: number | null = null;
  private heldFor = 0;
  private phrases = 0;
  private voice = 0;
  private hush: (() => void) | null = null;

  // -- the hands -----------------------------------------------------------------
  private readonly hands = new Map<TouchPoint, Hand>();
  private readonly known = new WeakSet<TouchPoint>();
  /** Whether the last finger to come down took hold of the sky. */
  private steering = true;
  private playedAt: number | null = null;
  private hasPlayed = false;

  // -- framing -----------------------------------------------------------------
  private narrow = false;
  private radius = 2;
  private readonly centre = { x: 0.5, y: 0.5 };
  private readonly probe = new Vector3();

  private readonly born = performance.now();
  private started = false;
  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(62);
    this.yields = false;
    this.camera.position.set(0, 0, 0);

    const singers = SINGERS.flatMap(([name, scientific]) => {
      const species = atlas.species.findIndex(s => s.name === name);
      return species < 0 ? [] : [{ species, name, scientific }];
    });
    const peaks = singers.map(({ species }) => {
      const { hourly } = atlas.species[species];
      return hourly.indexOf(Math.max(...hourly));
    });
    // Many share an hour; each is let in at its own moment of it.
    const hours = peaks.map((peak, i) => peak + 0.12 + 0.76 * hash(i * 3.3 + 1));
    this.day = new Day(hours);
    const places = singers.map((s, i) => ({
      hour: hours[i],
      night: atlas.species[s.species].nocturnality,
    }));
    const low = this.day.settle(places, 0.2, [0.14, 0.56]);
    const tall = this.day.settle(places);
    singers.forEach((s, i) => {
      this.birds.push({
        ...s,
        yaw: low[i].yaw,
        low: low[i].pitch,
        tallYaw: tall[i].yaw,
        tall: tall[i].pitch,
        song: SONGS[s.scientific],
        peak: peaks[i],
      });
    });

    const time = this.land.uTime;
    const { uReveal, uNarrow, uNight, uSunLight } = this.land;
    this.flockUniforms = createFlockUniforms({
      uTime: time,
      uReveal,
      uNarrow,
      uNight,
      uHalfHeight: this.touch.uHalfHeight,
    });
    this.naiUniforms = createNaiUniforms({
      uReveal,
      uNarrow,
      uNight,
      uSunLight,
      uAir: { value: this.air },
      uMist: { value: this.mist },
      uTime: time,
      uAccent: { value: new Color() },
      uSides: this.flockUniforms.uSides,
    });
    this.flocks = createFlocks(
      this.birds.map(b => b.species),
      this.birds,
      hour => this.day.yawOf(hour),
      this.flockUniforms
    );
    this.nai = new Nai(this.naiUniforms);
    this.scene.add(
      createLand(this.land, 0.8, this.lit, undefined, undefined, undefined, true),
      this.flocks.birds,
      this.flocks.rings,
      this.nai.object
    );

    this.stopReading = motion.read(event => {
      this.reading = gazeFrom(event.alpha ?? 0, event.beta ?? 0, event.gamma ?? 0, screenAngle());
    });
    this.cachedReadout = this.overviewReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  // ------------------------------------------------------------------ framing --

  resize(width: number, height: number): void {
    const aspect = width / height;
    this.narrow = aspect < 0.9;
    /** A phone on its side: the words have the whole left half of it. */
    const lying = aspect > 1 && height <= 480;
    // The bird stands where the picture is free: above the type on a phone, and
    // between the type and the chapter list on a wall. `reach` is its radius as
    // a share of the height, `long` the longest cane in those radii, and
    // `horizon` how far down the frame the hills are.
    let reach = this.narrow ? aspect * 0.345 : lying ? 0.245 : 0.232;
    let long = this.narrow ? 0.74 : lying ? 0.9 : 1.02;
    let horizon = this.narrow ? 0.475 : 0.62;
    this.centre.x = this.narrow ? 0.5 : lying ? 0.685 : 0.565;
    this.centre.y = this.narrow ? 0.375 : lying ? 0.4 : 0.405;
    super.resize(width, height);
    if (this.standing) {
      // On a tall panel the type is all there, so the two of them share what is
      // left between the hint and the name of the bird.
      const squat = clamp((aspect - 0.5625) / 0.1875, 0, 1);
      const top = MathUtils.lerp(0.157, 0.196, squat);
      const foot = MathUtils.lerp(0.553, 0.46, squat);
      long = 0.86;
      reach = Math.min(reach, (foot - top) / (1 + RIM + long + 0.06));
      this.centre.y = top + reach;
      horizon = this.centre.y + reach * 0.5;
    }
    this.camera.setViewOffset(
      width,
      height,
      (0.5 - this.centre.x) * width,
      (0.5 - this.centre.y) * height,
      width,
      height
    );

    const half = Math.tan((this.camera.fov / 360) * Math.PI);
    this.radius = 2 * STAGE * half * reach;
    this.level = Math.atan((horizon - this.centre.y) * 2 * half);
    const wide = half * aspect;
    const nai = this.naiUniforms;
    nai.uLong.value = long;
    nai.uPosts.value = this.narrow ? [this.standing ? 1.5 : 1.3, -long - 0.62] : [1.34, -9];
    this.nai.object.position.set(0, -RIM * this.radius, -STAGE);
    this.nai.object.scale.setScalar(this.radius);
    const f = this.flockUniforms;
    f.uRadius.value = this.radius;
    f.uWheel.value = this.narrow ? 1.12 : 1.62;
    f.uArc.value = this.narrow
      ? [Math.atan(wide) * 0.5, Math.atan(wide) * 1.5]
      : [Math.atan(wide) * 0.5, Math.atan(wide) * 1.12];
    f.uSides.value = lying ? [-0.06, 1.2] : [-0.34, 0.72];

    this.land.uNarrow.value = this.narrow ? 1 : 0;
    // The house stands beside the nai, never behind it.
    this.land.uHouse.value = this.narrow ? Math.atan(wide * 0.66) : lying ? 0.4 : 0.235;
    this.land.uBig.value = this.narrow ? 0.9 : 1.1;

    // A bird is built to its size, so one built for the old frame starts over.
    this.letGo();
    while (this.leaving.length) this.dismiss(this.leaving.pop()!);
  }

  // ------------------------------------------------------------------- update --

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.readoutKey = '';
    this.wanted = false;
    this.sensor = false;
    this.bound = null;
    this.speed = 0;
    this.lookYaw = 0;
    this.lookPitch = this.level;
    if (this.started) return;
    this.started = true;
    // A little before the first bird rather than on it: the first thing to
    // happen shows what the sky does.
    const first = Math.max(
      0,
      this.birds.findIndex(b => b.scientific === OPENING)
    );
    this.turn = this.birds[first].yaw - 0.42;
    this.hour = this.day.hourAt(this.turn);
    this.bound = first;
  }

  exit(): void {
    super.exit();
    for (const hand of this.hands.values()) hand.breath.stop();
    this.hands.clear();
    this.playedAt = null;
    this.letGo();
    while (this.leaving.length) this.dismiss(this.leaving.pop()!);
    this.flockUniforms.uCalled.value.fill(-1);
    this.flockUniforms.uGather.value.fill(0);
  }

  /** The chips: a finger, or the phone's own sense of where it is pointed. */
  setMode(id: string): void {
    if (id === 'finger') {
      // The day keeps the hour it was seen at, and comes round to the front.
      if (this.sensor) this.turn -= this.lookYaw;
      this.lookYaw = 0;
      this.speed = 0;
      this.sensor = false;
      this.wanted = false;
      this.byHand = true;
    } else if (id === 'sensor' && !this.sensor) {
      this.wanted = true;
      this.byHand = false;
      motion.wake();
    }
    this.readoutKey = '';
  }

  /** Takes the way the phone is held right now as looking where the sight is. */
  private useSensor(): void {
    if (!this.reading) return;
    this.sensor = true;
    this.wanted = false;
    this.bound = null;
    this.zeroYaw = this.lookYaw - this.reading.yaw;
    this.zeroPitch = clamp(this.lookPitch - this.reading.pitch, -0.25, 0.7);
    this.readoutKey = '';
  }

  /** Seconds on the clock the songs and the canes keep between them. */
  private get now(): number {
    return (performance.now() - this.born) / 1000;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.land.uTime.value = ctx.time;
    this.land.uReveal.value = damp(this.land.uReveal.value, 1, 1.1, ctx.delta);

    if (!this.sensor && !this.byHand && motion.state === 'live') this.useSensor();
    if (this.wanted && (motion.state === 'refused' || motion.state === 'absent')) {
      this.wanted = false;
      this.readoutKey = '';
    }

    this.play(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.steer(ctx);
    this.choose(ctx);
    this.paint(ctx);
    this.perform(ctx);
    this.refreshReadout();
  }

  // -------------------------------------------------------------- the canes --

  /** Which cane is under a place on the glass. */
  private caneUnder(ndc: Vector2, anywhere = false): number | null {
    this.probe.set(ndc.x, ndc.y, 0.5).unproject(this.camera);
    this.probe.multiplyScalar(-STAGE / this.probe.z);
    const { position } = this.nai.object;
    const x = (this.probe.x - position.x) / this.radius;
    const y = (this.probe.y - position.y) / this.radius;
    // A finger already playing may slip off below or above and play on.
    return this.nai.caneAt(x, anywhere ? Math.min(-0.1, Math.max(-0.2, y)) : y);
  }

  /** Every finger that came down on the canes blows the one it is on. */
  private play(ctx: FrameContext): void {
    for (const touch of ctx.pointer.touches.values()) {
      let hand = this.hands.get(touch);
      if (!this.known.has(touch)) {
        this.known.add(touch);
        const cane = this.caneUnder(touch.startNdc);
        this.steering = cane === null;
        if (cane === null) continue;
        hand = this.pick(touch, cane);
      }
      if (!hand) continue;
      const cane = this.caneUnder(touch.ndc, true);
      if (touch.down && cane !== null && cane !== hand.cane) {
        hand.breath.stop();
        hand = this.pick(touch, cane);
      }
      if (touch.down) {
        this.nai.hold(hand.slot, this.now);
        this.playedAt = this.now;
      } else {
        this.nai.hold(hand.slot, Math.max(this.now, this.playedAt ?? 0));
        hand.breath.stop();
        this.hands.delete(touch);
      }
    }
    for (const [touch, hand] of this.hands)
      if (ctx.pointer.touches.get(touch.id) !== touch) {
        hand.breath.stop();
        this.hands.delete(touch);
      }

    // It was being played to. It waits for the end, and then it answers.
    if (this.playedAt === null || this.hands.size > 0 || this.now - this.playedAt < MANNERS) return;
    if (this.performer) {
      if (this.performer.creature.formed < 0.95) return;
      this.startSong();
    }
    this.playedAt = null;
  }

  private pick(touch: TouchPoint, cane: number): Hand {
    if (this.sungAt !== null) this.stopSong();
    this.ambience?.duck(1.6, 0.3);
    const hand = { cane, slot: this.nai.blow(cane, this.now), breath: this.sound.blow(cane) };
    this.hands.set(touch, hand);
    this.playedAt = this.now;
    if (!this.hasPlayed) {
      this.hasPlayed = true;
      this.readoutKey = '';
    }
    return hand;
  }

  // -------------------------------------------------------------- the sight --

  /** A tap calls a flock, or asks the bird that came to sing again. */
  private tap(ndc: Vector2): void {
    if (this.caneUnder(ndc) !== null) return;
    if (this.performer && this.performer.creature.hit(ndc.x, ndc.y, this.camera) < 1) {
      if (this.performer.creature.formed > 0.9) this.startSong();
      return;
    }
    const way = new Vector3(ndc.x, ndc.y, 0.5).unproject(this.camera).normalize();
    let near: number | null = null;
    let least = this.sensor ? 0.24 : 0.16;
    this.birds.forEach((bird, i) => {
      if (i === this.held) return;
      const angle = stationOf(bird, this.flockUniforms, this.probe).angleTo(way);
      if (angle >= least) return;
      least = angle;
      near = i;
    });
    if (near === null) return;
    this.bound = near;
    // Through a phone it is the visitor who turns. Here it comes at once.
    if (!this.sensor) this.take(near);
  }

  /** How far the day has to go round to bring a bird before the visitor. */
  private off(bird: number): number {
    return turnTo(this.turn - this.lookYaw, this.birds[bird].yaw);
  }

  /** How far a bird is from the sight: in the sky, or only in the day. */
  private away(bird: number): number {
    if (!this.sensor) return Math.abs(this.off(bird));
    stationOf(this.birds[bird], this.flockUniforms, this.probe);
    return Math.acos(clamp(-this.probe.z, -1, 1));
  }

  private nearest(): { bird: number; angle: number } {
    let bird = 0;
    let angle = Infinity;
    this.birds.forEach((_, i) => {
      const away = this.away(i);
      if (away >= angle) return;
      angle = away;
      bird = i;
    });
    return { bird, angle };
  }

  /** Where the sight is pointed: the phone, the finger, or the day going by. */
  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    const was = this.turn - this.lookYaw;
    const wasPitch = this.lookPitch;
    const drag = this.sensor ? pointer.drag : pointer.dragWithInertia;
    const free = this.steering && this.hands.size === 0;
    // The sky is taken hold of: it goes where the finger goes, a little faster.
    const half = Math.tan((this.camera.fov / 360) * Math.PI) * 1.3;
    const dx = free ? drag.x * half * this.camera.aspect : 0;
    const dy = free ? -drag.y * half : 0;

    if (this.sensor && this.reading) {
      this.turn += dx;
      this.zeroPitch = clamp(this.zeroPitch + dy, -1.2, 1.2);
      const follow = 1 - Math.exp(-14 * delta);
      this.lookYaw += turnTo(this.lookYaw, this.reading.yaw + this.zeroYaw) * follow;
      const pitch = clamp(this.reading.pitch + this.zeroPitch, -1.2, 1.4);
      this.lookPitch += (pitch - this.lookPitch) * follow;
      this.roll += turnTo(this.roll, this.reading.roll) * follow;
    } else {
      this.lookYaw = 0.012 * Math.sin(ctx.time * 0.13);
      this.lookPitch = damp(this.lookPitch, this.level, 3, delta);
      this.roll = damp(this.roll, 0, 4, delta);
      this.turn += dx;
      if (Math.abs(dx) > 0.0015) {
        this.bound = null;
        this.speed = 0;
      } else if (pointer.activeCount === 0 || this.hands.size > 0) {
        if (this.bound === null) this.bound = this.nearest().bird;
        // Nobody there: stay for a phrase or two, then on to the next hour.
        if (pointer.idleTime > STAY && this.heldFor > STAY && this.phrases > 0) {
          this.bound = this.following(this.held);
          this.heldFor = 0;
        }
        this.glide(this.bound, delta);
      }
    }

    const now = this.turn - this.lookYaw;
    const rate = Math.hypot(turnTo(was, now), this.lookPitch - wasPitch) / delta;
    this.sweep = damp(this.sweep, rate, 8, delta);
  }

  /** A critically damped pull: it sets off gently and arrives without a bounce. */
  private glide(bird: number, delta: number): void {
    const steps = Math.ceil(delta / 0.02);
    const dt = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      this.speed += (this.off(bird) * 7.3 - this.speed * 5.4) * dt;
      this.turn += this.speed * dt;
    }
  }

  /** The next bird round: later in the day. */
  private following(from: number | null): number {
    const here = from === null ? this.turn - this.lookYaw : this.birds[from].yaw;
    let next = 0;
    let least = Infinity;
    this.birds.forEach((bird, i) => {
      const on = (((bird.yaw - here) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (i !== from && on > 1e-4 && on < least) {
        least = on;
        next = i;
      }
    });
    return next;
  }

  private choose(ctx: FrameContext): void {
    const near = this.nearest();
    if (this.held !== null) {
      const angle = this.away(this.held);
      const coming = this.bound === this.held;
      const passed = near.bird !== this.held && near.angle < angle * 0.55;
      const gone = this.sensor ? angle > LOSE || passed : angle > PASSING && passed;
      const sent = this.bound !== null && !coming;
      if ((gone && !coming) || sent) this.letGo();
      else this.heldFor += ctx.delta;
    }
    if (this.held === null) {
      const within = near.angle < (this.sensor ? CATCH : PASSING);
      const rests = this.sweep < (ctx.pointer.activeCount > 0 && !this.sensor ? 0.12 : STEADY);
      if (within && rests && (this.bound === null || this.bound === near.bird))
        this.take(near.bird);
    }

    const { uCalled, uGather, uHush } = this.flockUniforms;
    uGather.value.forEach((gather, i) => {
      const here = uCalled.value[i] === this.held;
      const to = clamp(gather + (here ? ctx.delta / GATHER : -ctx.delta / SCATTER), 0, 1);
      uGather.value[i] = to;
      if (!here && to === 0) uCalled.value[i] = -1;
    });
    uHush.value = damp(uHush.value, this.held === null ? 0 : 1, 2.4, ctx.delta);

    // The held bird travels to the other chapters like any other selection.
    const name =
      this.performer && this.performer.creature.formed > 0.5 ? this.birds[this.held!].name : null;
    if (speciesSelection.name !== name) speciesSelection.set(name);
  }

  // --------------------------------------------------------------- the bird --

  private take(bird: number): void {
    if (this.held === bird) return;
    this.letGo();
    this.held = bird;
    this.heldFor = 0;
    this.phrases = 0;
    this.readoutKey = '';
    // The flock that has been home longest gives up its place to this one.
    const { uCalled, uGather } = this.flockUniforms;
    let slot = uCalled.value.indexOf(bird);
    if (slot < 0) {
      slot = uGather.value.indexOf(Math.min(...uGather.value.slice(0, CALLED)));
      uCalled.value[slot] = bird;
      uGather.value[slot] = 0;
    }
    this.summon(bird);
  }

  private summon(index: number): void {
    const bird = this.birds[index];
    const { lo, hi, yaw, perch } = beast(bird.scientific)!;
    const long = hi[0] - lo[0];
    const tall = hi[1] - lo[1];
    // As large as there is room for, whether it is all height or all length.
    const fit = Math.min(1.78 / long, 1.6 / tall) * this.radius;
    const creature = new Creature(bird.scientific, {
      size: fit * Math.max(tall, long * 0.78),
      touch: this.touch,
      tint: guildCss(atlas.species[bird.species].guild),
      shadow: false,
      lift: OWLS.test(bird.scientific) ? -0.35 : 1,
    });
    creature.cut(0, 0);
    creature.form = 1;
    creature.formSeconds = GATHER;
    creature.wakeSeconds = 1.5;
    creature.turn = yaw;

    const group = new Group();
    group.add(creature.object);
    // One that was modelled on its branch has that laid on the mouths of the canes,
    // and whatever hangs lower than the branch hangs before them.
    const under = perch === undefined ? 0 : (perch - Math.max(0, lo[1])) * fit;
    group.position.set(0, (0.02 - RIM) * this.radius - under, -STAGE);
    group.updateMatrixWorld();
    // It is made of its flock: the marks come in from where that was.
    const from = stationOf(bird, this.flockUniforms, new Vector3()).multiplyScalar(STAGE * 1.3);
    creature.setSources(
      Array.from({ length: 5 }, (_, i) => {
        const t = 0.25 + 0.75 * hash(index * 3.1 + i);
        const out = this.radius * 1.3;
        return new Vector3(
          from.x * t + (hash(i + index) - 0.5) * out,
          from.y * t + (hash(i * 2.3 + index) - 0.5) * out,
          MathUtils.lerp(-STAGE, from.z, t)
        );
      })
    );
    this.scene.add(group);
    this.performer = { bird: index, creature, group };
    this.naiUniforms.uAccent.value.copy(guildColor(atlas.species[bird.species].guild));
  }

  private letGo(): void {
    this.stopSong();
    this.held = null;
    this.readoutKey = '';
    if (!this.performer) return;
    this.performer.creature.form = 0;
    this.performer.creature.formSeconds = SCATTER * 0.6;
    this.performer.creature.voice = 0;
    this.leaving.push(this.performer);
    this.performer = null;
  }

  private dismiss(performer: Performer): void {
    performer.creature.dispose();
    performer.group.removeFromParent();
  }

  private startSong(): void {
    if (!this.performer) return;
    this.stopSong();
    this.sungAt = this.now;
    this.phrases += 1;
    const { song } = this.birds[this.performer.bird];
    // The sound is put forty milliseconds ahead; the picture waits for it.
    this.nai.write(song, this.sungAt + 0.04);
    const bus = this.ambience?.bus;
    if (!bus) return;
    this.hush = sing(bus.context, bus.destination, song);
    this.ambience?.duck(song.length + 0.6, 0.25);
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.sungAt = null;
    this.nai.hush(this.now);
  }

  /** The bird itself: closing up, waking, and singing its phrase. */
  private perform(ctx: FrameContext): void {
    const reveal = this.land.uReveal.value;
    for (let i = this.leaving.length - 1; i >= 0; i -= 1) {
      const gone = this.leaving[i];
      gone.creature.update(ctx.time, ctx.delta, reveal);
      if (gone.creature.formed > 0.002) continue;
      this.dismiss(gone);
      this.leaving.splice(i, 1);
    }

    let loud = 0;
    if (this.performer) {
      const { creature, bird } = this.performer;
      const { song } = this.birds[bird];
      if (creature.formed > 0.5) creature.wake = 1;
      if (creature.formed > 0.97 && !this.met.has(bird)) this.meet(bird);

      if (this.sungAt === null) {
        if (creature.formed > 0.97 && this.playedAt === null) this.startSong();
      } else {
        const clock = this.now - this.sungAt - 0.04;
        if (clock > song.length + PAUSE) this.startSong();
        loud = loudness(song, clock);
      }

      const night = this.land.uNight.value;
      creature.air = this.coat.copy(this.air).lerp(LAMPLIGHT, night * 0.72);
      creature.lamp = this.probe.copy(DAYLIGHT).lerp(LANTERN, night);
      creature.face(this.camera, ctx.time, ctx.delta, 0.3);
      creature.voice = this.voice;
      creature.update(ctx.time, ctx.delta, reveal);
    }
    this.voice = damp(this.voice, loud, loud > this.voice ? 26 : 11, ctx.delta);
    this.nai.update(this.now, ctx.delta);
  }

  private meet(bird: number): void {
    this.met.add(bird);
    this.flocks.meet(bird);
    this.readoutKey = '';
  }

  // --------------------------------------------------------------- the land --

  /** The hour on the horizon; or the held bird's own, which it brings with it. */
  private paint(ctx: FrameContext): void {
    const wanted =
      this.held === null
        ? this.day.hourAt(this.turn - this.lookYaw)
        : this.birds[this.held].peak + 0.5;
    const off = ((((wanted - this.hour + 12) % 24) + 24) % 24) - 12;
    this.hour = (this.hour + off * (1 - Math.exp(-2.2 * ctx.delta)) + 24) % 24;
    const { land, hour } = this;
    setHour(land, hour);
    summer(land, hour, 0.06);
    gild(land, hour);
    this.ambience?.follow(hour);
    lend(land, this.air, this.mist);
    this.setMoon(hour);

    this.eye.rotation.order = 'YXZ';
    this.eye.rotation.set(this.lookPitch, -this.lookYaw, -this.roll);
    this.eye.projectionMatrix.copy(this.camera.projectionMatrix);
    aim(land, this.eye);
    land.uFacing.value = this.lookYaw;

    const f = this.flockUniforms;
    f.uTurn.value = this.turn;
    f.uTall.value = damp(f.uTall.value, this.sensor ? 1 : 0, 2.2, ctx.delta);
    f.uLook.value.setFromMatrix4(this.turned.copy(this.eye.matrixWorld).invert());
    f.uSky.value.set(this.air.r, this.air.g, this.air.b);
    this.naiUniforms.uHung.value = damp(
      this.naiUniforms.uHung.value,
      this.sensor ? 0 : 1,
      3,
      ctx.delta
    );
    // One voice at a time: the day lowers its light a little for it.
    this.lit.value = damp(this.lit.value, this.held === null ? 0.9 : 0.72, 2.4, ctx.delta);

    // Fingers land where the bird is.
    this.interactionPlane.normal.set(0, 0, 1);
    this.interactionPlane.constant = STAGE;
  }

  /** The moon crosses while the sun is away. Both go before whoever turns. */
  private setMoon(hour: number): void {
    const night = clamp(((((hour - 20) % 24) + 24) % 24) / 9.3, 0, 1);
    const up = -0.08 + (this.narrow ? 0.36 : 0.44) * Math.sin(night * Math.PI);
    const across = MathUtils.lerp(-0.42, 0.5, night) * (this.narrow ? 0.42 : 1);
    this.land.uMoon.value
      .set(Math.sin(across) * Math.cos(up), Math.sin(up), -Math.cos(across) * Math.cos(up))
      .normalize();
    const { uSun, uMoon, uWheel } = this.land;
    for (const light of [uSun.value, uMoon.value]) {
      this.probe.copy(light);
      const c = Math.cos(this.lookYaw);
      const s = Math.sin(this.lookYaw);
      light.set(
        this.probe.x * c - this.probe.z * s,
        this.probe.y,
        this.probe.x * s + this.probe.z * c
      );
    }
    this.turned.makeRotationAxis(POLE, (hour / 24) * Math.PI * 2);
    uWheel.value.setFromMatrix4(this.turned);
  }

  // ----------------------------------------------------------------- readout --

  /** Offered only where turning the thing in your hands could mean something. */
  private modes(): Readout['modes'] {
    const handheld = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (motion.state === 'absent' || (motion.state !== 'live' && !handheld)) return undefined;
    return [
      { id: 'finger', label: 'Doigt', active: !this.sensor },
      {
        id: 'sensor',
        label: motion.state === 'refused' ? 'Capteur refusé' : 'Capteur',
        active: this.sensor || this.wanted,
      },
    ];
  }

  private refreshReadout(): void {
    const key = [
      this.held ?? Math.floor(this.hour) - 100,
      this.met.size,
      this.sensor,
      this.wanted,
      this.hasPlayed,
      motion.state,
    ].join();
    if (key !== this.readoutKey) {
      this.readoutKey = key;
      this.shownHour = Math.floor(this.hour);
      this.cachedReadout =
        this.held === null ? this.overviewReadout() : this.birdReadout(this.birds[this.held]);
    }
    // Through a phone there is a sight, which is the overlay's own ring.
    this.cachedReadout.marker = this.held === null && this.sensor ? this.centre : undefined;
  }

  private count(): { label: string; value: string } {
    return { label: 'Oiseaux appelés', value: `${this.met.size} / ${this.birds.length}` };
  }

  /** What to try next. Each goes once it has been done. */
  private hint(): Readout['hint'] {
    if (this.met.size > 0 && this.held !== null)
      return this.hasPlayed ? null : { gesture: 'drag', text: 'Glissez sur les tuyaux du nai' };
    // A turning body never touches the glass, so the first bird puts it away.
    if (this.met.size > 0) return null;
    return this.sensor ? { gesture: 'turn', text: 'Tournez sur vous-même' } : undefined;
  }

  private overviewReadout(): Readout {
    const how = this.sensor
      ? 'Tournez sur vous-même : le téléphone vise.'
      : motion.state === 'refused'
        ? 'Le capteur est refusé : touchez une nuée, ou glissez le ciel.'
        : 'Touchez une nuée, ou glissez le ciel.';
    return {
      eyebrow: 'Chapitre X',
      title: 'L’appel',
      body: `Une nuée par espèce, à son heure. Appelez-la : l’oiseau se pose sur le nai, la flûte de Pan moldave, et chante. ${how}`,
      modes: this.modes(),
      hint: this.hint(),
      stats: [{ label: 'Heure', value: formatHour(Math.max(0, this.shownHour)) }, this.count()],
      legend: BIRD_LEGEND,
      accent: PALETTE.gold,
    };
  }

  private birdReadout(bird: Bird): Readout {
    const species = atlas.species[bird.species];
    return {
      eyebrow: bird.scientific,
      title: species.name,
      slim: true,
      // The one thing this chapter must never leave unsaid.
      body: this.standing
        ? 'Chant imité au synthétiseur. Un oiseau dans la nuée par voix relevée.'
        : 'Chant imité au synthétiseur, note à note : le relevé n’a pas gardé de son. Autant d’oiseaux dans la nuée que de voix relevées.',
      modes: this.modes(),
      hint: this.hint(),
      stats: [
        { label: 'Voix', value: String(species.heard) },
        { label: 'Heure de pointe', value: formatHour(bird.peak) },
        this.count(),
      ],
      legend: BIRD_LEGEND,
      accent: guildCss(species.guild),
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.stopReading();
    this.letGo();
    while (this.leaving.length) this.dismiss(this.leaving.pop()!);
    super.dispose();
  }
}
