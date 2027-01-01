import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  type Vector2,
  Vector3,
  MathUtils,
} from 'three';
import { atlas, formatHour, points } from '../data/atlas';
import { beast } from '../data/bestiary';
import { SINGERS } from '../data/singers';
import type { Ambience } from '../engine/Ambience';
import { ADDITIVE } from '../engine/blending';
import { type Gaze, gazeFrom, turnTo } from '../engine/gaze';
import { POINT_SIZE, TOUCH_UNIFORMS } from '../engine/glsl';
import { motion, screenAngle } from '../engine/motion';
import {
  color,
  guildColor,
  guildColorArray,
  guildCss,
  guildIndex,
  PALETTE,
} from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, pitchAt, sing, type Song, SONGS } from '../engine/songs';
import { type Bearing, createDome, Day, hash, toward, UNDER_TYPE } from './callSky';
import { ChapterBase, clamp, damp, type TouchUniforms } from './ChapterBase';
import { Creature } from './creature';

/** How far out the flocks hang, and how near a bird comes when it is called. */
const SHELL = 40;
const STAGE = 10;

/** Angles from the sight, in radians, at which a flock answers and lets go. */
const CATCH = 0.17;
const LOSE = 0.25;
/** The sight has to rest, not sweep: radians per second. */
const STEADY = 1.5;

/** Seconds for a flock to become a bird, and to scatter again. */
const GATHER = 1.5;
const SCATTER = 0.5;

/** Seconds of quiet between two phrases. */
const PAUSE = 4.2;

/** Seconds an unattended bird is kept before the sight moves on. */
const STAY = 12;

/** Motes that fill a flock out. The brighter sparks among them are the record. */
const MOTES = 64;

const WAVES = 6;

/** The first bird a visitor meets: gold, beside the risen sun, with a song to remember. */
const OPENING = 'Oriolus oriolus';

/** They hoot with the head down, and an owl with its face to the sky is a post. */
const OWLS = /^(Strix|Otus|Athene|Bubo|Tyto) /;

const LOWEST_GAZE = -0.16;
const HIGHEST_GAZE = 1.12;

interface Bird extends Bearing {
  species: number;
  name: string;
  scientific: string;
  direction: Vector3;
  song: Song;
  peak: number;
}

/** A bird out of its flock: on its own ground, and gone when it has dissolved. */
interface Performer {
  bird: number;
  creature: Creature;
  group: Group;
}

/**
 * Chapter X — L'appel.
 *
 * The whole record, hung round the visitor as a day. Turning is time: dawn is
 * one way, dusk another, midnight behind. Every singer of the estate waits at
 * its own hour as a flock of sparks; hold the sight on one and the flock closes
 * into the bird itself, sculpted and in its colours, and it sings. Its
 * detections settle round it as a dial, one dot each, at the hour it was heard.
 *
 * **The songs are played, not played back.** The survey kept detections and no
 * audio, so each phrase is written out from the way that species sings and
 * performed on a synthesiser, and the chapter says so under every bird. The
 * line of light below it is the same score, note for note.
 *
 * The sight is the phone, where it has a sense of direction and the visitor
 * lends it; a finger everywhere else; and on a wall with nobody at it, the
 * chapter walks through the day by itself.
 */
export class CallScene extends ChapterBase {
  readonly id = 'call' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.7,
    grain: 0.022,
    aberration: 0.8,
    vignette: 0.86,
    trail: 0.35,
  };

  private readonly birds: Bird[] = [];
  private readonly day: Day;
  /** The hours written along the horizon: as many as fit without touching. */
  private readonly hours: number[] = [0];
  private readonly uniforms: ReturnType<typeof createUniforms>;
  private readonly halos: BufferAttribute;
  private readonly nimbus: Mesh;
  private readonly score: Mesh<BufferGeometry, ShaderMaterial>;
  /** Carries the dial and the score, square on to the visitor. */
  private readonly stage = new Group();

  private ambience: Ambience | null = null;

  // -- the sight -------------------------------------------------------------
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private yawSpeed = 0;
  private pitchSpeed = 0;
  /** Smoothed speed of the sight across the sky. */
  private sweep = 0;
  private readonly forward = new Vector3(0, 0, -1);
  /** The bird the sight has been sent to. */
  private bound: number | null = null;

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
  /** The bird in the sight, and the one the uniforms are still showing. */
  private held: number | null = null;
  private shown: number | null = null;
  private gather = 0;
  private dial = 0;
  private performer: Performer | null = null;
  private readonly leaving: Performer[] = [];
  private readonly met = new Set<number>();

  /** Wall-clock start of the phrase, so that picture and sound share one clock. */
  private sungAt: number | null = null;
  private heldFor = 0;
  private phrases = 0;
  private voice = 0;
  private lastNote = -1;
  private hush: (() => void) | null = null;

  // -- framing -----------------------------------------------------------------
  private narrow = false;
  private radius = 2;
  private readonly centre = { x: 0.5, y: 0.5 };
  private readonly probe = new Vector3();
  private readonly labels: NonNullable<Readout['labels']> = [];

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
    const hours = singers.map(s => meanHour(atlas.species[s.species].hourly));
    this.day = new Day(hours);
    const spots = this.day.settle(
      singers.map((s, i) => ({
        hour: hours[i],
        night: atlas.species[s.species].nocturnality,
        // The first bird stands just over the hills, so the first picture has
        // an estate in it and not only sky.
        pin: s.scientific === OPENING ? 0.17 : undefined,
      }))
    );
    singers.forEach((s, i) => {
      const { hourly } = atlas.species[s.species];
      this.birds.push({
        ...s,
        ...spots[i],
        direction: toward(spots[i].yaw, spots[i].pitch),
        song: SONGS[s.scientific],
        peak: hourly.indexOf(Math.max(...hourly)),
      });
    });

    for (let hour = 1; hour < 24; hour += 1) {
      const yaw = this.day.yawOf(hour);
      const last = this.day.yawOf(this.hours[this.hours.length - 1]);
      if (yaw - last > 0.21 && Math.PI * 2 - yaw > 0.21) this.hours.push(hour);
    }

    this.uniforms = createUniforms(this.touch);
    this.scene.add(createDome(this.day, this.uniforms));

    const halos = this.buildHalos();
    this.halos = halos.geometry.getAttribute('aMet') as BufferAttribute;
    this.scene.add(halos, this.buildFlocks());

    this.nimbus = new Mesh(new PlaneGeometry(2, 2), this.glow(NIMBUS_VERTEX, NIMBUS_FRAGMENT));
    this.nimbus.position.z = -0.8;
    this.score = new Mesh(new BufferGeometry(), this.glow(SCORE_VERTEX, SCORE_FRAGMENT));
    this.score.material.depthTest = false;
    this.score.renderOrder = 5;
    for (const part of [this.nimbus, this.score]) part.frustumCulled = false;
    this.stage.add(this.nimbus, this.score);
    this.scene.add(this.stage);

    this.stopReading = motion.read(event => {
      this.reading = gazeFrom(event.alpha ?? 0, event.beta ?? 0, event.gamma ?? 0, screenAngle());
    });
    this.cachedReadout = this.overviewReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  // ------------------------------------------------------------------- build --

  private glow(vertexShader: string, fragmentShader: string): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    });
  }

  /** A breath of light where each bird waits, gold once it has been met. */
  private buildHalos(): Points {
    const geometry = new BufferGeometry();
    const place = new Float32Array(this.birds.length * 3);
    const who = new Float32Array(this.birds.length * 2);
    this.birds.forEach((bird, i) => {
      bird.direction.toArray(place, i * 3);
      who.set([i, guildIndex(atlas.species[bird.species].guild)], i * 2);
    });
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('aWho', new BufferAttribute(who, 2));
    geometry.setAttribute('aMet', new BufferAttribute(new Float32Array(this.birds.length), 1));
    const halos = new Points(geometry, this.glow(HALO_VERTEX, HALO_FRAGMENT));
    halos.frustumCulled = false;
    return halos;
  }

  /**
   * The flocks. Three kinds of spark: the detections of a bird that can be
   * called, which know their place on its dial; the motes that give its flock a
   * body; and every other detection of the survey, far off at its own hour.
   */
  private buildFlocks(): Points {
    const place: number[] = [];
    const orbit: number[] = [];
    const ring: number[] = [];
    const who: number[] = [];
    const birdOf = new Map(this.birds.map((bird, i) => [bird.species, i]));

    // How many detections share each half hour, for stacking them outward.
    const heights = this.birds.map(() => new Uint16Array(48));
    for (let i = 0; i < points.voices; i += 1) {
      const bird = birdOf.get(points.species[i]);
      if (bird !== undefined) heights[bird][Math.floor(points.minute[i] / 30)] += 1;
    }
    const step = heights.map(h => Math.min(0.05, 0.27 / Math.max(...h)));
    const filled = this.birds.map(() => new Uint16Array(48));

    const spread = (bird: number): number =>
      0.036 + Math.min(0.034, Math.log(atlas.species[this.birds[bird].species].count + 1) * 0.0068);

    const far = new Vector3();
    for (let i = 0; i < points.voices; i += 1) {
      const species = points.species[i];
      const guild = guildIndex(atlas.species[species].guild);
      const seed = hash(i * 1.37);
      const bird = birdOf.get(species);
      if (bird === undefined) {
        const yaw = this.day.yawOf(points.minute[i] / 60) + (hash(i * 2.3) - 0.5) * 0.1;
        toward(yaw, 0.04 + hash(i * 5.1) * 1.1, far).toArray(place, place.length);
        orbit.push(seed * 6.28, 0.004, seed, 0.2);
        ring.push(0, 0, 1, 0);
        who.push(-1, guild, 2);
        continue;
      }
      const slot = Math.floor(points.minute[i] / 30);
      this.birds[bird].direction.toArray(place, place.length);
      orbit.push(
        hash(i * 3.11) * 6.28,
        Math.sqrt(hash(i * 5.77)) * spread(bird),
        seed,
        (0.35 + hash(i * 9.1) * 0.5) * (bird % 2 ? 1 : -1)
      );
      // Midnight at the top, clockwise, as on every dial in the piece.
      ring.push(
        Math.PI / 2 - ((slot + 0.5) / 48) * Math.PI * 2,
        1.05 + filled[bird][slot] * step[bird],
        // A crowd shares its light out, or it is one white blot.
        Math.min(1, (38 / atlas.species[species].count) ** 0.6),
        step[bird]
      );
      filled[bird][slot] += 1;
      who.push(bird, guild, 1);
    }
    this.birds.forEach((bird, b) => {
      const guild = guildIndex(atlas.species[bird.species].guild);
      for (let k = 0; k < MOTES; k += 1) {
        const n = b * MOTES + k;
        bird.direction.toArray(place, place.length);
        orbit.push(
          hash(n * 2.71) * 6.28,
          Math.sqrt(hash(n * 4.33)) * spread(b) * 1.15,
          hash(n * 1.91),
          (0.3 + hash(n * 6.7) * 0.7) * (b % 2 ? 1 : -1)
        );
        ring.push(0, 0, 1, 0);
        who.push(b, guild, 0);
      }
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(place), 3));
    geometry.setAttribute('aOrbit', new BufferAttribute(Float32Array.from(orbit), 4));
    geometry.setAttribute('aRing', new BufferAttribute(Float32Array.from(ring), 4));
    geometry.setAttribute('aWho', new BufferAttribute(Float32Array.from(who), 3));
    const flocks = new Points(geometry, this.glow(FLOCK_VERTEX, FLOCK_FRAGMENT));
    flocks.frustumCulled = false;
    return flocks;
  }

  /** Writes a phrase out as ribbons: time runs right, pitch runs up. */
  private writeScore(song: Song): void {
    const all = song.notes.flatMap(note => note.hz);
    const low = Math.log2(Math.min(...all));
    const high = Math.log2(Math.max(...all));
    // A bird that holds one note draws one line, not a line blown up to fill.
    const span = Math.max(1.1, high - low);
    const middle = (low + high) / 2;
    const wide = 2.0;
    const tall = 0.4;

    const position: number[] = [];
    const across: number[] = [];
    const note: number[] = [];
    const index: number[] = [];
    const cuts = 14;
    for (const n of song.notes) {
      const at = (t: number): [number, number] => [
        ((n.at + t * n.for) / song.length - 0.5) * wide,
        ((Math.log2(pitchAt(n, t)) - middle) / span) * tall,
      ];
      const first = position.length / 3;
      const thick = 0.012 + 0.01 * n.level + 0.03 * n.air;
      for (let c = 0; c <= cuts; c += 1) {
        const t = c / cuts;
        const [x, y] = at(t);
        const [x0, y0] = at(Math.max(0, t - 0.04));
        const [x1, y1] = at(Math.min(1, t + 0.04));
        const long = Math.hypot(x1 - x0, y1 - y0) || 1;
        // A note opens and closes; a pen does too.
        const body = thick * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.06)));
        for (const side of [-1, 1]) {
          position.push(
            x - ((y1 - y0) / long) * body * side,
            y + ((x1 - x0) / long) * body * side,
            0
          );
          across.push(side);
          note.push(n.at + t * n.for, n.level, n.beat * n.for > 1.5 ? n.beat : 0, n.air);
        }
        if (c < cuts) {
          const a = first + c * 2;
          index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
    geometry.setAttribute('aSide', new BufferAttribute(Float32Array.from(across), 1));
    geometry.setAttribute('aNote', new BufferAttribute(Float32Array.from(note), 4));
    geometry.setIndex(index);
    this.score.geometry.dispose();
    this.score.geometry = geometry;
    // Pulses finer than the eye can part are drawn at the finest it can.
    this.uniforms.uFinest.value = 62 / song.length;
  }

  // ------------------------------------------------------------------ framing --

  resize(width: number, height: number): void {
    const aspect = width / height;
    this.narrow = aspect < 0.9;
    // The sight sits where the picture is free: above the type on a phone, and
    // between the type and the chapter list on a wall. `reach` is the radius of
    // the dial, as a share of the height; `under` is how many of them the score
    // hangs below its middle.
    let reach = this.narrow ? aspect * 0.375 : 0.255;
    let under = this.narrow ? 1.53 : 1.5;
    this.centre.x = this.narrow ? 0.5 : 0.52;
    this.centre.y = this.narrow ? 0.385 : 0.43;
    super.resize(width, height);
    if (this.standing) {
      // On a tall panel the type is all there, so the dial and the score share
      // what is left between the hint and the name of the bird.
      const squat = clamp((aspect - 0.5625) / 0.1875, 0, 1);
      const top = MathUtils.lerp(0.157, 0.196, squat);
      const foot = MathUtils.lerp(0.553, 0.46, squat);
      under = 1.45;
      reach = Math.min(reach, (foot - top) / (1 + under + 0.2));
      this.centre.y = top + reach;
    }
    this.camera.setViewOffset(
      width,
      height,
      (0.5 - this.centre.x) * width,
      (0.5 - this.centre.y) * height,
      width,
      height
    );

    const tall = 2 * STAGE * Math.tan((this.camera.fov / 360) * Math.PI);
    this.radius = tall * reach;
    this.stage.children.forEach(part => part.scale.setScalar(this.radius));
    this.nimbus.scale.setScalar(this.radius * 1.7);
    this.score.position.y = -this.radius * under;
    this.uniforms.uRadius.value = this.radius;
    this.uniforms.uNarrow.value = this.narrow ? 1 : 0;

    // A bird is built to its size, so one built for the old frame starts over.
    this.letGo();
    while (this.leaving.length) this.dismiss(this.leaving.pop()!);
  }

  // ------------------------------------------------------------------- update --

  enter(): void {
    super.enter();
    this.uniforms.uReveal.value = 0;
    this.readoutKey = '';
    this.wanted = false;
    this.sensor = false;
    this.bound = null;
    if (!this.started) {
      this.started = true;
      // Beside the first bird rather than on it, and drawn to it: the first
      // thing to happen shows what the sight does.
      const first = Math.max(
        0,
        this.birds.findIndex(b => b.scientific === OPENING)
      );
      this.yaw = this.birds[first].yaw - 0.34;
      this.pitch = this.birds[first].pitch + 0.05;
      this.bound = first;
    }
    this.yawSpeed = 0;
    this.pitchSpeed = 0;
    this.aim();
  }

  exit(): void {
    super.exit();
    this.letGo();
    while (this.leaving.length) this.dismiss(this.leaving.pop()!);
    this.shown = null;
    this.gather = 0;
    this.dial = 0;
  }

  /** The chips: a finger, or the phone's own sense of where it is pointed. */
  setMode(id: string): void {
    if (id === 'finger') {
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
    this.zeroYaw = this.yaw - this.reading.yaw;
    this.zeroPitch = clamp(this.pitch - this.reading.pitch, -0.25, 0.7);
    this.readoutKey = '';
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    const u = this.uniforms;
    u.uTime.value = ctx.time;
    u.uReveal.value = damp(u.uReveal.value, 1, 1.1, ctx.delta);

    if (!this.sensor && !this.byHand && motion.state === 'live') this.useSensor();
    if (this.wanted && (motion.state === 'refused' || motion.state === 'absent')) {
      this.wanted = false;
      this.readoutKey = '';
    }

    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.steer(ctx);
    this.choose(ctx);
    this.perform(ctx);
    this.place(ctx);
    this.refreshReadout();
  }

  /** A tap sends the sight to a flock, or asks the bird in it to sing again. */
  private tap(ndc: Vector2): void {
    const way = this.probe.set(ndc.x, ndc.y, 0.5).unproject(this.camera).normalize();
    if (this.held !== null && (this.sensor || this.birds[this.held].direction.dot(way) > 0.98)) {
      if (this.performer && this.performer.creature.formed > 0.9) this.startSong();
      return;
    }
    const near = this.nearest(way);
    if (near.angle < 0.24) {
      this.bound = near.bird;
      this.readoutKey = '';
    }
  }

  private nearest(way: Vector3): { bird: number; angle: number } {
    let bird = 0;
    let best = -2;
    this.birds.forEach((b, i) => {
      const dot = b.direction.dot(way);
      if (dot > best) {
        best = dot;
        bird = i;
      }
    });
    return { bird, angle: Math.acos(clamp(best, -1, 1)) };
  }

  /** Where the sight is pointed: the phone, the finger, or the day going by. */
  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    const wasYaw = this.yaw;
    const wasPitch = this.pitch;
    const drag = this.sensor ? pointer.drag : pointer.dragWithInertia;
    // The sky is taken hold of: it goes where the finger goes, a little faster.
    const half = Math.tan((this.camera.fov / 360) * Math.PI) * 1.3;
    const dx = -drag.x * half * this.camera.aspect;
    const dy = -drag.y * half;

    if (this.sensor && this.reading) {
      this.zeroYaw += dx;
      this.zeroPitch = clamp(this.zeroPitch + dy, -1.2, 1.2);
      const follow = 1 - Math.exp(-14 * delta);
      this.yaw += turnTo(this.yaw, this.reading.yaw + this.zeroYaw) * follow;
      this.pitch += (clamp(this.reading.pitch + this.zeroPitch, -1.2, 1.4) - this.pitch) * follow;
      this.roll += turnTo(this.roll, this.reading.roll) * follow;
    } else {
      const moved = Math.hypot(dx, dy);
      this.yaw += dx;
      this.pitch = clamp(this.pitch + dy, LOWEST_GAZE, HIGHEST_GAZE);
      this.roll = damp(this.roll, 0, 4, delta);
      if (moved > 0.002) {
        this.bound = null;
        this.yawSpeed = 0;
        this.pitchSpeed = 0;
      } else if (pointer.activeCount === 0) {
        if (this.bound === null) {
          const near = this.nearest(this.forward);
          if (near.angle < 0.26) this.bound = near.bird;
        }
        // Nobody there: stay for a phrase or two, then on to the next hour.
        if (pointer.idleTime > STAY && this.heldFor > STAY && this.phrases > 0) {
          this.bound = this.following(this.held);
          this.heldFor = 0;
        }
        const to = this.bound === null ? null : this.birds[this.bound];
        if (to) this.glide(to, delta);
        else this.yaw += delta * ctx.idle * 0.06;
      }
    }

    const speed =
      Math.hypot(turnTo(wasYaw, this.yaw) * Math.cos(this.pitch), this.pitch - wasPitch) / delta;
    this.sweep = damp(this.sweep, speed, 8, delta);
    this.aim();
  }

  /** A critically damped pull: it sets off gently and arrives without a bounce. */
  private glide(to: Bearing, delta: number): void {
    const steps = Math.ceil(delta / 0.02);
    const dt = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      this.yawSpeed += (turnTo(this.yaw, to.yaw) * 7.3 - this.yawSpeed * 5.4) * dt;
      this.pitchSpeed += ((to.pitch - this.pitch) * 7.3 - this.pitchSpeed * 5.4) * dt;
      this.yaw += this.yawSpeed * dt;
      this.pitch += this.pitchSpeed * dt;
    }
  }

  private aim(): void {
    toward(this.yaw, this.pitch, this.forward);
    this.camera.position.set(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.forward);
    this.camera.rotateZ(-this.roll);
    this.camera.updateMatrixWorld();
    this.uniforms.uForward.value.copy(this.forward);
    // Fingers land on the bird, whichever way it is.
    this.interactionPlane.normal.copy(this.forward).negate();
    this.interactionPlane.constant = STAGE;
  }

  /** The next bird clockwise: later in the day. */
  private following(from: number | null): number {
    const here = from === null ? this.yaw : this.birds[from].yaw;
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
    const near = this.nearest(this.forward);
    if (this.held !== null) {
      const angle = Math.acos(clamp(this.birds[this.held].direction.dot(this.forward), -1, 1));
      const passed = near.bird !== this.held && near.angle < angle * 0.55;
      if (angle > LOSE || passed) this.letGo();
      else this.heldFor += ctx.delta;
    }
    if (
      this.held === null &&
      near.angle < CATCH &&
      this.sweep < STEADY &&
      (this.bound === null || this.bound === near.bird)
    ) {
      this.held = near.bird;
      this.heldFor = 0;
      this.phrases = 0;
      this.readoutKey = '';
    }

    // The uniforms follow one flock at a time, so the last one finishes
    // scattering before the next one closes.
    if (this.held !== null && this.shown === this.held)
      this.gather = Math.min(1, this.gather + ctx.delta / GATHER);
    else {
      this.gather = Math.max(0, this.gather - ctx.delta / SCATTER);
      if (this.gather === 0) {
        this.shown = this.held;
        if (this.held !== null) this.summon(this.held);
      }
    }

    // The held bird travels to the other chapters like any other selection.
    const name = this.held !== null && this.gather > 0.5 ? this.birds[this.held].name : null;
    if (speciesSelection.name !== name) speciesSelection.set(name);
  }

  private summon(index: number): void {
    const bird = this.birds[index];
    const { lo, hi, yaw } = beast(bird.scientific)!;
    const long = hi[0] - lo[0];
    const tall = hi[1] - lo[1];
    // As large as the dial allows, whether it is all height or all length.
    const fit = Math.min(1.92 / long, 1.66 / tall) * this.radius;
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
    const perch = new Group();
    perch.position.y = -creature.centre(this.probe).y;
    perch.add(creature.object);
    group.add(perch);
    this.seat(group, bird.direction);
    group.updateMatrixWorld();
    // It is made of its flock: the marks come in from where the sparks were.
    creature.setSources(
      Array.from({ length: 5 }, (_, i) => {
        const turn = (i / 5) * Math.PI * 2 + index;
        const out = this.radius * (0.5 + 0.35 * hash(index * 3.1 + i));
        return group.localToWorld(
          new Vector3(Math.cos(turn) * out, Math.sin(turn) * out * 0.7, (hash(i + index) - 0.5) * 2)
        );
      })
    );
    this.scene.add(group);
    this.performer = { bird: index, creature, group };
    this.stage.position.copy(group.position);
    this.stage.quaternion.copy(group.quaternion);
    this.uniforms.uAccent.value.copy(guildColor(atlas.species[bird.species].guild));
    this.writeScore(bird.song);
  }

  /** Sets a group down at the stage's distance, square on to the visitor. */
  private seat(group: Group, way: Vector3): void {
    group.position.copy(way).multiplyScalar(STAGE);
    group.lookAt(0, 0, 0);
  }

  private letGo(): void {
    this.stopSong();
    this.held = null;
    this.readoutKey = '';
    if (!this.performer) return;
    this.performer.creature.form = 0;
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
    this.sungAt = performance.now();
    this.phrases += 1;
    this.lastNote = -1;
    const { song } = this.birds[this.performer.bird];
    const bus = this.ambience?.bus;
    if (!bus) return;
    this.hush = sing(bus.context, bus.destination, song);
    this.ambience?.duck(song.length + 0.6, 0.25);
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.sungAt = null;
  }

  /** The bird itself: closing up, waking, and singing its phrase. */
  private perform(ctx: FrameContext): void {
    for (let i = this.leaving.length - 1; i >= 0; i -= 1) {
      const gone = this.leaving[i];
      gone.creature.update(ctx.time, ctx.delta);
      if (gone.creature.formed > 0.002) continue;
      this.dismiss(gone);
      this.leaving.splice(i, 1);
    }

    const waves = this.uniforms.uWaves.value;
    for (let i = 0; i < WAVES; i += 1) waves[i] += ctx.delta;

    let loud = 0;
    let clock = -1;
    if (this.performer) {
      const { creature, bird, group } = this.performer;
      const { song, direction } = this.birds[bird];
      if (creature.formed > 0.5) creature.wake = 1;
      if (creature.formed > 0.97 && !this.met.has(bird)) this.meet(bird);

      if (this.sungAt === null) {
        if (creature.formed > 0.97) this.startSong();
      } else {
        // The sound was put forty milliseconds ahead; the picture waits for it.
        clock = (performance.now() - this.sungAt) / 1000 - 0.04;
        if (clock > song.length + PAUSE) this.startSong();
        loud = loudness(song, clock);
        this.strike(song, clock);
      }

      // The called bird leans into the sight, so a hand that is not quite
      // steady still has it in the middle.
      this.probe
        .copy(direction)
        .lerp(this.forward, 0.5 * this.gather)
        .normalize();
      this.probe.multiplyScalar(STAGE);
      group.position.lerp(this.probe, 1 - Math.exp(-6 * ctx.delta));
      group.lookAt(0, 0, 0);
      this.stage.position.copy(group.position);
      this.stage.quaternion.copy(group.quaternion);

      creature.face(this.camera, ctx.time, ctx.delta, 0.3);
      creature.voice = this.voice;
      creature.update(ctx.time, ctx.delta);
    }
    this.voice = damp(this.voice, loud, loud > this.voice ? 26 : 11, ctx.delta);

    const ready = this.performer !== null && this.gather > 0.7;
    this.dial = ready
      ? Math.min(1, this.dial + ctx.delta / 1.1)
      : Math.max(0, this.dial - ctx.delta / 0.35);
    this.uniforms.uNow.value = clock;
    this.uniforms.uVoice.value = this.voice;
  }

  /** Every note that starts sends a ring out, unless one has just gone. */
  private strike(song: Song, clock: number): void {
    const waves = this.uniforms.uWaves.value;
    while (this.lastNote + 1 < song.notes.length && song.notes[this.lastNote + 1].at <= clock) {
      this.lastNote += 1;
      if (Math.min(...waves) < 0.16) continue;
      waves[waves.indexOf(Math.max(...waves))] = 0;
    }
  }

  private meet(bird: number): void {
    this.met.add(bird);
    this.halos.setX(bird, 1);
    this.halos.needsUpdate = true;
    this.readoutKey = '';
  }

  private place(ctx: FrameContext): void {
    const u = this.uniforms;
    this.stage.updateMatrixWorld();
    u.uStage.value.copy(this.stage.matrixWorld);
    u.uHeld.value = this.shown ?? -1;
    u.uGather.value = this.gather;
    u.uDial.value = this.dial;
    u.uHush.value = damp(u.uHush.value, this.held === null ? 0 : 1, 2.4, ctx.delta);

    this.labels.length = 0;
    if (this.dial > 0.9) {
      for (const hour of [0, 12]) {
        const turn = Math.PI / 2 - (hour / 24) * Math.PI * 2;
        this.probe
          .set(Math.cos(turn), Math.sin(turn), 0)
          .multiplyScalar(this.radius * (hour === 12 ? 0.8 : 0.86))
          .applyMatrix4(this.stage.matrixWorld);
        this.label(`${hour} h`);
      }
    } else if (this.held === null) {
      // The horizon says what time it is over there.
      for (const hour of this.hours) {
        toward(this.day.yawOf(hour), 0.085, this.probe).multiplyScalar(STAGE);
        this.label(`${hour} h`);
      }
    }
  }

  /** Writes a word over the point in `probe`, if that is in the picture. */
  private label(text: string): void {
    if (this.probe.dot(this.forward) <= 0) return;
    const at = this.probe.project(this.camera);
    const x = (at.x + 1) / 2;
    const y = (1 - at.y) / 2;
    if (x < 0.02 || x > 0.98 || y < 0.08 || y > (this.narrow ? 0.66 : 0.9)) return;
    this.labels.push({ text, x, y, strong: false });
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
    const key = [this.held ?? 'sky', this.met.size, this.sensor, this.wanted, motion.state].join();
    if (key !== this.readoutKey) {
      this.readoutKey = key;
      this.cachedReadout =
        this.held === null ? this.overviewReadout() : this.birdReadout(this.birds[this.held]);
    }
    // The sight is the overlay's own ring; the bird, once it comes, is its own.
    this.cachedReadout.marker = this.held === null ? this.centre : undefined;
    this.cachedReadout.labels = this.labels;
  }

  private count(): { label: string; value: string } {
    return { label: 'Oiseaux appelés', value: `${this.met.size} / ${this.birds.length}` };
  }

  private overviewReadout(): Readout {
    const how = this.sensor
      ? 'Tournez sur vous-même : le téléphone vise.'
      : motion.state === 'refused'
        ? 'Le capteur est refusé : le doigt vise.'
        : 'Glissez le ciel, ou touchez une nuée.';
    return {
      eyebrow: 'Chapitre X',
      title: 'L’appel',
      body: `Tout autour, une journée entière. Visez une nuée : l’oiseau se rassemble et chante. ${how}`,
      modes: this.modes(),
      // A turning body never touches the glass, so the first bird puts it away.
      hint: this.sensor
        ? this.met.size > 0
          ? null
          : { gesture: 'turn', text: 'Tournez sur vous-même' }
        : undefined,
      stats: [this.count()],
      accent: PALETTE.gold,
    };
  }

  private birdReadout(bird: Bird): Readout {
    const species = atlas.species[bird.species];
    return {
      eyebrow: bird.scientific,
      title: species.name,
      // The one thing this chapter must never leave unsaid.
      body: this.standing
        ? 'Chant imité au synthétiseur. Un point par voix, à son heure.'
        : 'Chant imité au synthétiseur, note à note : le relevé n’a pas gardé de son. Autour de l’oiseau, ses heures — un point par détection.',
      modes: this.modes(),
      stats: [
        { label: 'Voix', value: String(species.heard) },
        { label: 'Heure de pointe', value: formatHour(bird.peak) },
        this.count(),
      ],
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

function createUniforms(touch: TouchUniforms) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uNarrow: { value: 0 },
    /** 0..1: how far the rest of the day has lowered its light. */
    uHush: { value: 0 },
    uForward: { value: new Vector3(0, 0, -1) },
    uHeld: { value: -1 },
    uGather: { value: 0 },
    uDial: { value: 0 },
    uStage: { value: new Matrix4() },
    uRadius: { value: 1 },
    uVoice: { value: 0 },
    uNow: { value: -1 },
    uFinest: { value: 30 },
    uWaves: { value: new Array<number>(WAVES).fill(99) },
    uAccent: { value: new Color() },
    uGuildColors: { value: guildColorArray() },
    uBone: { value: color(PALETTE.bone) },
    uGold: { value: color(PALETTE.gold) },
    ...touch,
  };
}

/** The middle of a species' day, going round midnight the short way. */
function meanHour(hourly: number[]): number {
  let x = 0;
  let y = 0;
  hourly.forEach((weight, hour) => {
    const angle = ((hour + 0.5) / 24) * Math.PI * 2;
    x += weight * Math.cos(angle);
    y += weight * Math.sin(angle);
  });
  return ((Math.atan2(y, x) / (Math.PI * 2)) * 24 + 24) % 24;
}

// ------------------------------------------------------------------- shaders --

const SKY_PARS = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uHush;
uniform float uNarrow;
uniform vec3 uForward;
uniform float uHeld;
uniform float uGather;
uniform vec3 uGuildColors[6];
uniform vec3 uBone;
uniform vec3 uGold;
const float SHELL = ${SHELL.toFixed(1)};
const float STAGE = ${STAGE.toFixed(1)};
${UNDER_TYPE}
`;

const FLOCK_VERTEX = /* glsl */ `
attribute vec4 aOrbit;
attribute vec4 aRing;
attribute vec3 aWho;
uniform mat4 uStage;
uniform float uRadius;
uniform float uDial;
varying vec3 vColor;

${SKY_PARS}
${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  float seed = aOrbit.z;
  float mote = 1.0 - step(0.5, aWho.z);
  float stray = step(1.5, aWho.z);
  float held = step(abs(aWho.x - uHeld), 0.5) * (1.0 - stray);

  // A flock at evening: everyone on their own ellipse, the whole of it folding
  // over itself and wandering a little about its place.
  float a = aOrbit.x + uTime * aOrbit.w;
  float r = aOrbit.y * (0.72 + 0.28 * sin(uTime * 0.6 + seed * 6.28));
  vec2 off = vec2(cos(a) * r, sin(a) * r * 0.55 + sin(a * 2.0 + uTime * 0.5 + aWho.x) * r * 0.42);
  off += 0.010 * vec2(sin(uTime * 0.31 + aWho.x * 2.0), cos(uTime * 0.23 + aWho.x * 1.7)) * (1.0 - stray);
  vec3 right = normalize(cross(position, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, position);

  // Called, it closes on the bird; the detections go on past it to the dial.
  float g = held * smoothstep(seed * 0.45, seed * 0.45 + 0.55, uGather);
  float air = g * (1.0 - g) * 4.0;
  vec3 seat = (uStage * vec4(cos(aRing.x) * aRing.y * uRadius, sin(aRing.x) * aRing.y * uRadius, -0.3, 1.0)).xyz;
  vec3 heart = (uStage * vec4(off * 9.0, -0.2, 1.0)).xyz;
  vec3 goal = mix(seat, heart, mote);
  off = mat2(cos(g * 2.4), sin(g * 2.4), -sin(g * 2.4), cos(g * 2.4)) * off * (1.0 + air * 1.6);
  vec3 dir = normalize(mix(normalize(position + right * off.x + up * off.y), normalize(goal), g));
  float away = mix(SHELL, length(goal), g);

  float sight = max(0.0, dot(dir, uForward));
  float pool = pow(sight, 60.0);
  vec3 tint = uGuildColors[int(aWho.y + 0.5)];
  vec3 c = mix(tint, uBone, 0.30 * (1.0 - mote) + 0.15 * pool);
  c = mix(c, mix(uGold, tint, 0.35), g * (1.0 - mote) * 0.7);

  float shine = mix(0.62, 0.20, mote) * mix(1.0, 0.5, stray);
  shine *= 0.62 + 0.38 * sin(uTime * (0.7 + seed) + seed * 40.0);
  shine *= 0.8 + pool * 0.5;
  shine *= mix(aRing.z, 0.62, g);
  shine *= mix(1.0, mix(0.35, 1.25, held), uHush);
  // The motes become the bird's own marks; the detections stay as its hours.
  shine *= 1.0 - g * mote;
  vColor = c * shine * uReveal;

  float size = mix(mix(0.0084, 0.0050, mote), 0.0052, stray) * (0.75 + 0.5 * seed);
  // Never wider than its place in the stack: one dot, one detection.
  size = mix(size, min(0.0074, aRing.w * uRadius / STAGE * 1.02), g * (1.0 - mote));
  vec4 mv = viewMatrix * vec4(dir * away, 1.0);
  gl_PointSize = pointSizeFor(size * away * 1.7, mv.z);
  gl_Position = projectionMatrix * mv;
  float clear = underType(gl_Position.xy / gl_Position.w, uNarrow);
  vColor *= clear * clear;
}
`;

const FLOCK_FRAGMENT = /* glsl */ `
varying vec3 vColor;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.28, 0.62, d)) + exp(-d * 3.2) * 0.22 * (1.0 - smoothstep(0.7, 1.0, d));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`;

const HALO_VERTEX = /* glsl */ `
attribute vec2 aWho;
attribute float aMet;
varying vec3 vColor;
varying float vMet;

${SKY_PARS}
${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  float held = step(abs(aWho.x - uHeld), 0.5);
  float near = pow(max(0.0, dot(position, uForward)), 40.0);
  vec3 tint = uGuildColors[int(aWho.y + 0.5)];
  vMet = aMet;
  vColor = mix(tint, uGold, aMet * 0.7) * (0.055 + 0.015 * sin(uTime * 0.9 + aWho.x) + 0.05 * near);
  vColor *= uReveal * (1.0 - held * uGather) * mix(1.0, 0.4, uHush);
  vec4 mv = viewMatrix * vec4(position * SHELL, 1.0);
  gl_PointSize = pointSizeFor(0.15 * SHELL, mv.z);
  gl_Position = projectionMatrix * mv;
  float clear = underType(gl_Position.xy / gl_Position.w, uNarrow);
  vColor *= clear * clear;
}
`;

const HALO_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vMet;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.2);
  a += vMet * 2.4 * smoothstep(0.035, 0.0, abs(d - 0.62));
  gl_FragColor = vec4(vColor * a, a);
}
`;

const NIMBUS_VERTEX = /* glsl */ `
varying vec2 vAt;
void main(){
  vAt = position.xy * 1.7;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** The dial behind the bird, in radii: its ring, its hours, the sound going out. */
const NIMBUS_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uGather;
uniform float uDial;
uniform float uVoice;
uniform float uWaves[${WAVES}];
uniform vec3 uAccent;
uniform vec3 uGold;
varying vec2 vAt;

void main(){
  float r = length(vAt);
  float turn = atan(vAt.x, vAt.y) / 6.2831853;
  if (turn < 0.0) turn += 1.0;
  float px = fwidth(r);

  float drawn = smoothstep(uDial * 1.02, uDial * 1.02 - 0.03, turn) * step(0.001, uDial);
  float line = smoothstep(px * 1.4, 0.0, abs(r - 1.0)) * drawn;
  float hour = abs(fract(turn * 24.0 + 0.5) - 0.5) / 24.0 * 6.2831853 * r;
  float six = step(abs(fract(turn * 4.0 + 0.5) - 0.5), 0.02);
  float tick = smoothstep(px * 1.4, 0.0, hour) * smoothstep(0.955 - six * 0.02, 0.965 - six * 0.02, r)
             * step(r, 1.0) * drawn;

  float glow = exp(-r * r * 2.6) * (0.10 + 0.20 * uVoice) * uGather;
  vec3 c = mix(uGold, uAccent, 0.4) * (line * 0.34 + tick * (0.30 + six * 0.3)) + mix(uAccent, uGold, 0.3) * glow;

  float sound = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    float age = uWaves[i];
    float front = 0.42 + age * 1.15;
    float band = (r - front) / (0.035 + age * 0.05);
    sound += exp(-band * band) * exp(-age * 2.6) * smoothstep(1.7, 1.25, r);
  }
  c += mix(uGold, uAccent, 0.5) * sound * 0.26 * uGather;
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

const SCORE_VERTEX = /* glsl */ `
attribute float aSide;
attribute vec4 aNote;
varying float vSide;
varying vec4 vNote;
void main(){
  vSide = aSide;
  vNote = aNote;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SCORE_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uDial;
uniform float uNow;
uniform float uFinest;
uniform vec3 uAccent;
uniform vec3 uBone;
uniform vec3 uGold;
varying float vSide;
varying vec4 vNote;

void main(){
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vSide));
  float pulse = 1.0;
  if (vNote.z > 0.0) pulse = 0.42 + 0.58 * smoothstep(0.25, 0.65, 0.5 + 0.5 * cos(vNote.x * min(vNote.z, uFinest) * 6.2831853));
  float since = uNow - vNote.x;
  float sung = smoothstep(-0.02, 0.03, since);
  float fresh = sung * exp(-max(0.0, since) * 3.2);
  // The whole phrase is there in pencil before it is sung.
  float shine = 0.13 + sung * 0.42 + fresh * 1.5;
  vec3 c = mix(mix(uAccent, uBone, 0.35), mix(uGold, uBone, 0.5), fresh);
  gl_FragColor = vec4(c * shine * edge * pulse * (0.55 + 0.45 * vNote.y) * uDial * uReveal, 1.0);
}
`;
