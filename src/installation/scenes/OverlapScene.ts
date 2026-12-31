import { Color, MathUtils, Vector3, type Vector2 } from 'three';
import { beast } from '../data/bestiary';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { besideType } from './birdClock';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, lend, setHour, summer } from './chorusLand';
import { Clearing, type Floor, RISE } from './clearing';
import { Creature } from './creature';
import { createGarland } from './garland';
import {
  bond,
  type Dancer,
  DANCERS,
  FOX,
  gathered,
  HANDS,
  HOLDS,
  lilt,
  PAIRS,
  rank,
  RINGS,
  turned,
} from './hora';

/** Which of the two is being danced. Nobody asking, they take turns. */
type Act = 'both' | 'night' | 'day';
const PROGRAMME: [act: Act, seconds: number][] = [
  ['both', 13],
  ['night', 10],
  ['day', 10],
];
/** Seconds after the last touch before the programme goes on. */
const LINGER = 28;

/** The two hours there are here: the middle of the night, and a late afternoon. */
const NIGHT = 23.6;
const DAY = 18.3;

/** Share of a floor's radius the ring is danced at. */
const RING = 0.8;
/** How much larger than the rest one is who has been called. */
const CALLED = 0.42;
/** Units a second across the grass, for whoever has somewhere to be. */
const HURRY = 3.6;
/** How high in the tub the grapes lie, as a share of it. */
const LEVEL = 0.92;
/** Seconds of night, and then of day, for two who never meet. */
const SHIFT = 3.4;

interface Mover {
  dancer: Dancer;
  creature: Creature;
  place: Vector3;
  heading: number;
  pace: number;
  /** 0..1: called forward by a hand. */
  called: number;
  /** Seconds since it was, for the turn it makes. */
  since: number;
  /** 0..1: 0 stands still, 1 dances. */
  lively: number;
  goal: { x: number; z: number; face: number; awake: boolean; dances: boolean; up: boolean };
  /** Whether it was in front of the ring the last time anybody looked. */
  front: boolean;
}

/**
 * Chapter V — Chevauchement.
 *
 * Two floors are laid in a clearing before the house, and between them runs the
 * road. On one side of it it is night and on the other it is day, all the way up
 * the sky. On either floor they dance a hora, the ring dance of this country, and
 * everybody holds by the hand somebody who keeps the same hours: seven beasts in
 * the night, nine birds and a dog in the day. Of the 41 hands there are to hold
 * among the eighteen, not one reaches over the road. The fox walks on it.
 *
 * Touch one, and it goes to the middle; those who share its hours dance round it
 * on a garland each, the closest nearest, and the hour of the whole land becomes
 * theirs. Touch a second, and the two of them show what they are to each other.
 * For a pheasant and a boar that is: when one has the light, the other has not.
 */
export class OverlapScene extends ChapterBase {
  readonly id = 'overlap' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.28,
    grain: 0.018,
    aberration: 0.7,
    vignette: 0.6,
    trail: 0,
  };

  private readonly land = createLandUniforms();
  private readonly clearing = new Clearing();
  private readonly garland: ReturnType<typeof createGarland>;
  private readonly movers: Mover[];
  /** 0..1 for every hand there is: how firmly it is held. */
  private readonly tubs: { night: Creature; day: Creature };
  private readonly held = new Float32Array(HANDS.length);
  /** 0..1 for either floor: whether its lamps are lit. */
  private readonly lit = { night: 1, day: 1 };

  private act: Act = 'both';
  private turn = 0;
  private rested = 0;
  private host: number | null = null;
  private guest: number | null = null;
  /** Seconds the two of them have been together. */
  private together = 0;
  private touched = false;
  private called = false;
  private paired = false;
  private pulling = false;
  /** How far the finger that is down has gone sideways, in half screens. */
  private pulled = 0;

  /** What each ring has danced so far, in seconds, and how fast it goes on. */
  private readonly clock = { night: 0, day: 0 };
  private readonly pace = { night: 1, day: 1 };
  private readonly stroll = { d: 12, way: 1, wait: 0 };

  private narrow = 0;
  private foot = -0.24;
  private readonly view = { yaw: 0, pitch: 0.2, half: 0.42, set: false };

  private ambience: Ambience | null = null;
  private hush: (() => void)[] = [];
  private songs: { score: Song; from: number; by: number }[] = [];

  private readonly airs = [new Color(), new Color()];
  private readonly mists = [new Color(), new Color()];
  private readonly air = new Color();
  private readonly mist = new Color();
  private readonly probe = new Vector3();
  private readonly here = new Vector3();
  private readonly there = new Vector3();
  private readonly labels: NonNullable<Readout['labels']> = [];

  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(44);
    this.yields = false;
    const { land, clearing } = this;

    // Both halves of the picture, painted once. Only the line between them moves.
    const night = createLandUniforms();
    const day = createLandUniforms();
    setHour(night, NIGHT);
    setHour(day, DAY);
    summer(day, DAY, 0.02);
    // Blue above and gold along the hills, more of either than the hour has: it is
    // half a picture, and the other half is midnight.
    day.uHigh.value[1].setRGB(0.025, 0.17, 0.52);
    day.uLow.value[1].setRGB(0.66, 0.42, 0.17);
    day.uLow.value[0].copy(day.uLow.value[1]);
    lend(night, this.airs[0], this.mists[0]);
    lend(day, this.airs[1], this.mists[1]);
    land.uHigh.value[0].copy(night.uHigh.value[0]);
    land.uLow.value[0].copy(night.uLow.value[0]);
    land.uHigh.value[1].copy(day.uHigh.value[1]);
    land.uLow.value[1].copy(day.uLow.value[1]);

    this.garland = createGarland(this.touch.uHalfHeight);
    this.garland.uniforms.uAirs.value.forEach((tone, i) => tone.copy(this.airs[i]));
    this.scene.add(
      createLand(land, 0.8, undefined, clearing, undefined, {
        ...clearing.uniforms,
        uSunNow: { value: day.uSunLight.value },
        uSummers: { value: day.uSummer.value },
      }),
      this.garland.object
    );

    // A tub of grapes on either floor, for whoever is called to dance on.
    const tub = (): Creature => {
      const it = new Creature('Cuve', { size: 1.02, touch: this.touch, tint: PALETTE.gold });
      it.formSeconds = 0.8;
      it.cut(0, 1);
      this.scene.add(it.object);
      return it;
    };
    this.tubs = { night: tub(), day: tub() };
    this.movers = DANCERS.map(dancer => {
      const creature = new Creature(dancer.body, {
        size: dancer.size,
        touch: this.touch,
        tint: PALETTE.gold,
        bounds: dancer.bounds,
        eyes: dancer.eyes,
      });
      creature.formSeconds = 1.6;
      creature.wakeSeconds = 1.1;
      creature.cut(0, 0);
      this.scene.add(creature.object);
      return {
        dancer,
        creature,
        place: new Vector3(),
        heading: 0,
        pace: 0,
        called: 0,
        since: 99,
        lively: 1,
        goal: { x: 0, z: 0, face: 0, awake: true, dances: true, up: false },
        front: true,
      };
    });
    this.cachedReadout = this.overviewReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.view.set = false;
    this.touched = false;
    this.called = false;
    this.paired = false;
    this.act = 'both';
    this.turn = 0;
    this.rested = 0;
    this.guest = null;
    const sought = DANCERS.findIndex(d => d.fr === speciesSelection.name);
    this.host = sought >= 0 ? sought : null;
    this.clearing.uniforms.uShare.value = 0;
    this.readoutKey = '';

    // They are all in their places when the curtain goes up, and come out of the dark.
    this.seat(0);
    for (const mover of this.movers) {
      mover.place.set(mover.goal.x, 0, mover.goal.z);
      mover.heading = mover.goal.face;
      mover.called = 0;
      mover.since = 99;
      mover.creature.cut(0, 0);
      mover.creature.form = 1;
      mover.creature.setSources([mover.place.clone().setY(0.5)]);
    }
    this.held.fill(0);
    for (const tub of [this.tubs.night, this.tubs.day]) tub.cut(0, 1);
  }

  exit(): void {
    super.exit();
    this.silence();
    this.ambience?.follow(null);
  }

  resize(width: number, height: number): void {
    this.narrow = clamp((1.25 - width / Math.max(1, height)) / 0.5, 0, 1);
    super.resize(width, height);
    this.foot = this.standing ? -0.02 : -0.24;
    this.clearing.lay(this.narrow);
    this.land.uEye.value = this.clearing.eye;
    // The edge of the night runs through the middle of the house.
    this.land.uHouse.value = 0;
    // The moon over the one side and the sun over the other, both in the frame.
    const { narrow } = this;
    this.land.uMoon.value
      .set(MathUtils.lerp(-0.24, -0.16, narrow), MathUtils.lerp(0.085, 0.13, narrow), -1)
      .normalize();
    this.land.uSun.value
      .set(MathUtils.lerp(0.28, 0.17, narrow), MathUtils.lerp(0.108, 0.1, narrow), -1)
      .normalize();
    this.view.set = false;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.direct(ctx);
    this.frame(ctx);
    this.paint(ctx);
    this.dance(ctx);
    this.serve(ctx);
    this.join(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // ------------------------------------------------------------ the evening --

  setMode(id: string): void {
    this.touched = true;
    this.rested = 0;
    if (id === 'night' || id === 'day') {
      const again = this.act === id && this.host === null;
      this.release();
      this.act = again ? 'both' : id;
    } else if (id === 'fox') {
      if (this.host === FOX && this.guest === null) this.release();
      else this.call(FOX);
    } else if (this.host !== null) {
      const { closest, furthest } = DANCERS[this.host];
      const wanted = id === 'closest' ? closest : furthest;
      if (this.guest === wanted) this.guest = null;
      else this.meet(wanted);
    }
  }

  /** What two of them are to one another; with one, or none, nothing. */
  private get between(): number | null {
    return this.host === null || this.guest === null ? null : bond(this.host, this.guest);
  }

  /** Two on the same floor dance there. Otherwise each keeps to its own side. */
  private get couple(): boolean {
    return (
      this.host !== null &&
      this.guest !== null &&
      DANCERS[this.host].team === DANCERS[this.guest].team
    );
  }

  /** Where the edge of the night belongs: -1 all day, 0 on the road, 1 all night. */
  private get share(): number {
    const { host, guest, between } = this;
    const sideOf = (i: number): number =>
      DANCERS[i].team === 'night' ? 1 : DANCERS[i].team === 'day' ? -1 : 0;
    if (host !== null && guest !== null && !this.couple) {
      if (between === null || between > -HOLDS) return 0;
      const turn = Math.floor(this.together / SHIFT) % 2;
      const first = sideOf(host) || -sideOf(guest);
      return turn === 0 ? first : -first;
    }
    if (host !== null) return sideOf(host);
    return this.act === 'night' ? 1 : this.act === 'day' ? -1 : 0;
  }

  private direct(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    const { uShare } = this.clearing.uniforms;
    // A hand laid on the picture takes the night with it.
    const pull = pointer.dragWithInertia.x;
    this.pulled = pointer.activeCount > 0 ? this.pulled + pull : 0;
    // A tap is never quite still: it takes more than that to move the night.
    if (Math.abs(this.pulled) > 0.07 || (this.pulling && pointer.activeCount > 0)) {
      this.pulling = true;
      this.touched = true;
      this.rested = 0;
      uShare.value = clamp(uShare.value + pull * 1.5, -1, 1);
    } else if (this.pulling && pointer.activeCount === 0) {
      this.pulling = false;
      const to = uShare.value;
      if (this.host !== null) this.release();
      this.act = to > 0.3 ? 'night' : to < -0.3 ? 'day' : 'both';
    }
    this.together = this.guest === null ? 0 : this.together + delta;
    if (!this.pulling) uShare.value = damp(uShare.value, this.share, 1.9, delta);

    this.rested += delta;
    if (this.touched && this.rested > LINGER) {
      // Whoever comes next is told again what there is to touch.
      this.touched = false;
      this.called = false;
      this.paired = false;
      this.release();
      this.act = 'both';
      this.turn = 0;
      this.rested = 0;
    }
    if (this.touched || this.host !== null) {
      if (!this.touched && this.rested > LINGER) this.release();
      return;
    }
    if (this.rested > PROGRAMME[this.turn][1]) {
      this.turn = (this.turn + 1) % PROGRAMME.length;
      [this.act] = PROGRAMME[this.turn];
      this.rested = 0;
    }
  }

  /** Both floors in the frame, or the one that matters, clear of the type. */
  private frame(ctx: FrameContext): void {
    const { night, day, eye } = this.clearing;
    const { narrow, view, camera } = this;
    const base = Math.tan(MathUtils.degToRad(MathUtils.lerp(44, 57, narrow) / 2));
    const only: Floor | null =
      this.host === null
        ? this.act === 'both'
          ? null
          : this.clearing[this.act]
        : DANCERS[this.host].team === 'fox' || (this.guest !== null && !this.couple)
          ? null
          : DANCERS[this.host].team === 'night'
            ? night
            : day;

    const left = only ? (only.x - only.r - 0.5) / -only.z : (night.x - night.r - 0.2) / -night.z;
    const right = only ? (only.x + only.r + 0.5) / -only.z : (day.x + day.r + 0.2) / -day.z;
    const from = MathUtils.lerp(only === night ? -0.34 : -0.26, -0.96, narrow);
    const to = MathUtils.lerp(only === night ? 0.48 : 0.56, 0.96, narrow);
    const fits = (right - left) / (to - from) / camera.aspect;
    // The hills stay in sight, whoever is asked: the hour is written over them.
    const hills = MathUtils.lerp(
      only === night ? 0.82 : only ? 0.72 : 0.6,
      this.standing ? (only === night ? 0.82 : 0.76) : 0.57,
      narrow
    );
    let half = Math.max(fits, base * (only === night ? 0.68 : only ? 0.86 : 1));
    if (this.standing) {
      // On a panel the lower half is type, and the nearer floor ends above it.
      const last = only ?? day;
      half = Math.max(fits, (0.95 * eye) / (-last.z - last.r) / hills);
    }
    const wide = half * camera.aspect;
    const yaw = Math.atan((left + right) / 2) - Math.atan(((from + to) / 2) * wide);
    const pitch = Math.atan(hills * half);

    const rate = view.set ? 1.9 : 1e4;
    view.set = true;
    view.yaw = damp(view.yaw, yaw, rate, ctx.delta);
    view.pitch = damp(view.pitch, pitch, rate, ctx.delta);
    view.half = damp(view.half, half, rate, ctx.delta);

    const { centroid } = ctx.pointer;
    camera.fov = MathUtils.radToDeg(Math.atan(view.half)) * 2;
    camera.updateProjectionMatrix();
    camera.position.set(0, eye - RISE, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      -view.pitch + Math.sin(ctx.time * 0.19) * 0.003 + centroid.y * 0.006,
      -view.yaw + Math.sin(ctx.time * 0.13) * 0.005 - centroid.x * 0.01,
      0
    );
    aim(this.land, camera);
  }

  /** Whether anybody is up on this floor to need its lamps. */
  private burns(team: 'night' | 'day'): boolean {
    if (this.host === null) return this.act === 'both' || this.act === team;
    const asked = DANCERS[this.host].team;
    if (asked === 'fox' || asked === team) return true;
    return this.guest !== null && !this.couple;
  }

  private paint(ctx: FrameContext): void {
    const { land, clearing, garland } = this;
    const reveal = damp(land.uReveal.value, 1, 1.4, ctx.delta);
    land.uTime.value = ctx.time;
    land.uReveal.value = reveal;
    land.uNarrow.value = this.narrow;
    const lamps = clearing.uniforms.uLamps.value;
    [clearing.night, clearing.day].forEach((floor, i) => {
      const team = i === 0 ? 'night' : 'day';
      this.lit[team] = damp(this.lit[team], this.burns(team) ? 1 : 0, 2.6, ctx.delta);
      lamps[i] =
        (1 - clearing.daylight(floor.x, floor.z)) * (i === 0 ? 0.95 : 0.6) * this.lit[team];
    });
    garland.uniforms.uTime.value = ctx.time;
    garland.uniforms.uReveal.value = reveal;
    const { value } = clearing.uniforms.uShare;
    this.ambience?.follow(value > 0.5 ? 2 : value < -0.5 ? 9 : 5);
  }

  // ------------------------------------------------------------ the dancing --

  /** Tells everybody where to be, and what for. */
  private seat(delta: number): void {
    const { clearing, host, guest, act } = this;
    const asked = host === null ? null : DANCERS[host];

    for (const team of ['night', 'day'] as const) {
      const floor = clearing[team];
      const way = team === 'night' ? 1 : -1;
      const chosen = asked?.team === team;
      const visited = guest !== null && DANCERS[guest].team === team;
      // Those of the other hour have stopped, and stand as they stood.
      const lit = clearing.daylight(floor.x, floor.z);
      const dark = team === 'night' ? 1 - lit : lit;
      const resting = dark < 0.5;
      // And nobody else dances while two are looked at.
      const still = resting || guest !== null;
      this.pace[team] = damp(this.pace[team], still ? 0 : 1, 2.4, delta);
      this.clock[team] += delta * this.pace[team];
      const time = this.clock[team];
      const spin = turned(time) * way + (team === 'night' ? 0.4 : 2.1);

      let ring: number[] = RINGS[team];
      let apart: number[] = [];
      const middle: number[] = [];
      if (chosen && host !== null && guest === null) {
        ring = ring.filter(i => asked?.friends.includes(i));
        apart = RINGS[team].filter(i => i !== host && !ring.includes(i));
        middle.push(host);
      } else if (chosen || visited) {
        for (const i of [host, guest]) if (i !== null && DANCERS[i].team === team) middle.push(i);
        ring = ring.filter(i => !middle.includes(i));
      }

      // -- round and round: the longer the animal, the more room it has --
      const gap = 0.35;
      const total = ring.reduce((sum, i) => sum + DANCERS[i].reach * 2 + gap, 0);
      let along = 0;
      for (const i of ring) {
        const { goal, dancer } = this.movers[i];
        const wide = dancer.reach * 2 + gap;
        const angle = spin + ((along + wide / 2) / total) * Math.PI * 2 * way;
        along += wide;
        let radius = floor.r * RING * (1 - 0.13 * gathered(time));
        // The closer they are to whoever is in the middle, the nearer they dance.
        if (middle.length === 1 && chosen && guest === null && host !== null)
          radius *= 1.05 - 0.3 * clamp((bond(host, i) - HOLDS) / 0.6, 0, 1);
        goal.x = floor.x + Math.cos(angle) * radius;
        goal.z = floor.z + Math.sin(angle) * radius;
        goal.face = Math.atan2(-Math.cos(angle) * way, -Math.sin(angle) * way) - 0.22 * way;
        goal.dances = !still;
        goal.up = false;
        goal.awake =
          asked === null
            ? act === 'both' || act === team
            : asked.team === 'fox'
              ? guest === null
              : chosen && guest === null;
      }

      // -- and those who do not hold its hand, off to the side, their backs turned --
      apart.forEach((i, n) => {
        const { goal } = this.movers[i];
        const share = apart.length > 1 ? n / (apart.length - 1) : 0.5;
        const angle =
          team === 'night'
            ? MathUtils.lerp(0.97, 1.5, share) * Math.PI
            : MathUtils.lerp(-0.64, 0.08, share) * Math.PI;
        const radius = floor.r + 0.82;
        goal.x = floor.x + Math.cos(angle) * radius;
        goal.z = floor.z + Math.sin(angle) * radius;
        goal.face = Math.atan2(-Math.sin(angle), Math.cos(angle)) + (n % 2 ? 0.5 : -0.5);
        goal.awake = false;
        goal.dances = false;
        goal.up = false;
      });

      // -- the middle of the floor --
      middle.forEach((i, n) => {
        const { goal, dancer } = this.movers[i];
        goal.awake = true;
        goal.dances = true;
        goal.up = middle.length === 1;
        if (middle.length === 2) {
          const wide =
            0.18 + (DANCERS[middle[0]].reach + DANCERS[middle[1]].reach) * 0.5 * (1 + CALLED);
          const angle = this.together * 0.62 * way + n * Math.PI + 0.3;
          goal.x = floor.x + Math.cos(angle) * wide;
          goal.z = floor.z + Math.sin(angle) * wide * 0.92;
          goal.face = Math.atan2(-Math.cos(angle) * way, -Math.sin(angle) * way) - 0.3 * way;
          return;
        }
        goal.x = floor.x;
        goal.z = floor.z;
        goal.face = this.toward(floor.x, floor.z, dancer.body, i);
        // Of two who never meet, the one whose hour it is not has gone to bed.
        if (guest !== null && (this.between ?? 0) <= -HOLDS) goal.awake = dark > 0.5;
        if (!goal.awake) goal.dances = false;
      });
    }

    this.walkFox(delta);
  }

  /** The fox: up the road, and down the road, and nobody comes. */
  private walkFox(delta: number): void {
    const { clearing, stroll } = this;
    const { goal, dancer } = this.movers[FOX];
    const [, , from, to] = clearing.uniforms.uEdge.value.toArray();
    goal.dances = true;
    if (this.host === FOX || this.guest === FOX) {
      stroll.d = MathUtils.lerp(from, to, 0.42);
      goal.x = clearing.road(stroll.d);
      goal.z = -stroll.d;
      goal.face = this.toward(goal.x, goal.z, dancer.body, FOX);
      goal.awake = true;
      return;
    }
    if (stroll.wait > 0) stroll.wait -= delta;
    else stroll.d += stroll.way * 0.62 * delta;
    if ((stroll.way > 0 && stroll.d > to + 4.5) || (stroll.way < 0 && stroll.d < from - 1.6)) {
      stroll.way *= -1;
      stroll.wait = 2.5;
    }
    goal.x = clearing.road(stroll.d);
    goal.z = -stroll.d;
    const ahead = clearing.road(stroll.d + 0.3 * stroll.way) - goal.x;
    goal.face = Math.atan2(0.3 * stroll.way, ahead);
    goal.dances = stroll.wait <= 0;
    goal.awake = this.host === null;
  }

  /** Turned to be seen from here, with a slow sway in it. */
  private toward(x: number, z: number, body: string, seed: number): number {
    const t = this.clock.night + this.clock.day;
    return Math.atan2(-x, -z) + (beast(body)?.yaw ?? -0.42) + Math.sin(t * 0.5 + seed) * 0.34;
  }

  private dance(ctx: FrameContext): void {
    const { clearing } = this;
    const { delta } = ctx;
    this.seat(delta);
    const reveal = this.land.uReveal.value;
    const now = performance.now();

    for (const mover of this.movers) {
      const { dancer, creature, goal, place } = mover;
      const { index, team } = dancer;
      const asked = index === this.host || index === this.guest;

      // -- the way there --
      const dx = goal.x - place.x;
      const dz = goal.z - place.z;
      const far = Math.hypot(dx, dz);
      mover.pace = damp(mover.pace, Math.min(HURRY, far * 7), 7, delta);
      const step = Math.min(far, mover.pace * delta);
      const going = Math.atan2(-dz, dx);
      if (far > 1e-4) {
        place.x += (dx / far) * step;
        place.z += (dz / far) * step;
      }
      const face = mover.pace > 1.1 && far > 0.3 ? going : goal.face;
      mover.heading += turnTo(mover.heading, face) * (1 - Math.exp(-6 * delta));
      const effort = clamp(step / Math.max(delta, 1e-4) / 0.3, 0, 1);
      creature.walk(step * Math.cos(turnTo(mover.heading, going)), effort);

      // -- the step --
      const clock =
        team === 'fox' ? ctx.time : asked && this.guest !== null ? this.together : this.clock[team];
      mover.lively = damp(mover.lively, goal.dances && mover.pace < 1.4 ? 1 : 0, 4, delta);
      const lift = team === 'fox' ? 0 : dancer.bird ? 0.13 : 0.05;
      const high = lilt(clock, (index % 2) * 0.5) * (lift + 0.1 * gathered(clock));
      mover.called = damp(mover.called, asked ? 1 : 0, 3.6, delta);
      mover.since += delta;
      const grown = 1 + CALLED * mover.called;
      creature.grown = grown;

      const ground = Math.min(
        Math.hypot(place.x - clearing.night.x, place.z - clearing.night.z) - clearing.night.r,
        Math.hypot(place.x - clearing.day.x, place.z - clearing.day.z) - clearing.day.r
      );
      const onto = goal.up && far < 0.5 && team !== 'fox' ? this.tubs[team] : null;
      const under = onto ? onto.height * LEVEL * onto.formed : ground < 0 ? 0 : -RISE;
      place.y = damp(place.y, under, 7, delta);
      creature.object.position.set(place.x, place.y + high * mover.lively * grown, place.z);
      // Whoever is called turns once on the spot, as one does.
      const twirl = clamp(mover.since / 1.1, 0, 1);
      creature.turn = mover.heading + (1 - (1 - twirl) ** 3) * Math.PI * 2;

      // -- the light it stands in --
      const day = clearing.daylight(place.x, place.z);
      this.probe
        .copy(creature.object.position)
        .setY(creature.height * 0.5)
        .project(this.camera);
      const clear = Math.max(
        MathUtils.lerp(this.probe.x < 0 ? 0.34 : 0.1, 0.3, this.narrow),
        besideType(this.probe.x, this.probe.y, this.narrow, this.foot)
      );
      creature.wake = goal.awake ? 1 : 0;
      creature.light = clear * (goal.awake ? 1 : 0.55);
      this.air.lerpColors(this.airs[0], this.airs[1], day);
      const lamp = (1 - day) * (ground < 0.6 ? 0.46 : 0.16);
      this.air.r += lamp + 0.05;
      this.air.g += lamp * 0.66 + 0.04;
      this.air.b += lamp * 0.3 + 0.05;
      creature.air = this.air;
      creature.haze(
        this.mist.lerpColors(this.mists[0], this.mists[1], day),
        clamp((-place.z - 12) * 0.022, 0, 0.3)
      );
      creature.shine = (1 - day) * (goal.awake ? 0.12 : team === 'day' ? 0 : 0.6);

      const singing = this.songs.find(song => song.by === index);
      creature.voice = singing
        ? loudness(singing.score, (now - singing.from) / 1000 - 0.04)
        : goal.awake
          ? Math.max(0, Math.sin(ctx.time * 0.9 + index * 2.3) - 0.8) * 2.4
          : 0;
      creature.update(ctx.time, delta, reveal);
      this.chimeOf(mover);
    }
  }

  /** The tubs: brought when somebody is called up alone, and taken away again. */
  private serve(ctx: FrameContext): void {
    for (const team of ['night', 'day'] as const) {
      const tub = this.tubs[team];
      const { x, z } = this.clearing[team];
      const wanted = [this.host, this.guest].some(
        i => i !== null && DANCERS[i].team === team && this.movers[i].goal.up
      );
      tub.form = wanted ? 1 : 0;
      tub.object.position.set(x, 0, z);
      tub.object.visible = wanted || tub.formed > 0.01;
      const day = this.clearing.daylight(x, z);
      this.air.lerpColors(this.airs[0], this.airs[1], day);
      this.air.r += (1 - day) * 0.5 + 0.05;
      this.air.g += (1 - day) * 0.33 + 0.04;
      this.air.b += (1 - day) * 0.15 + 0.05;
      tub.air = this.air;
      tub.light = 1;
      tub.haze(
        this.mist.lerpColors(this.mists[0], this.mists[1], day),
        clamp((-z - 12) * 0.022, 0, 0.3)
      );
      tub.update(ctx.time, ctx.delta, this.land.uReveal.value);
    }
  }

  /** The hands: hung wherever two who hold one another have come close enough. */
  private join(ctx: FrameContext): void {
    const { garland, movers, clearing } = this;
    garland.begin();
    HANDS.forEach(({ a, b, team }, n) => {
      const from = movers[a];
      const to = movers[b];
      const near = from.pace < 1.6 && to.pace < 1.6;
      const firm = near && this.holds(a, b, team as 'night' | 'day') ? 1 : 0;
      this.held[n] = damp(this.held[n], firm, firm ? 2.6 : 9, ctx.delta);
      if (this.held[n] < 0.01) return;
      const thick = 0.12 + 0.88 * clamp((bond(a, b) - HOLDS) / 0.62, 0, 1);
      this.hand(from, this.here);
      this.hand(to, this.there);
      const day = clearing.daylight(
        (this.here.x + this.there.x) / 2,
        (this.here.z + this.there.z) / 2
      );
      garland.hang(
        this.here,
        this.there,
        thick * this.held[n],
        day,
        this.lit[team as 'night' | 'day']
      );
    });
    garland.end();
  }

  /** Whether these two are, just now, a place where a hand is shown. */
  private holds(a: number, b: number, team: 'night' | 'day'): boolean {
    const { host, guest } = this;
    const own = host !== null && DANCERS[host].team === team;
    if (own && guest === null) return a === host || b === host;
    if (own && this.couple) return (a === host && b === guest) || (a === guest && b === host);
    if (a === host || b === host || a === guest || b === guest) return false;
    const ring = RINGS[team];
    const off = Math.abs(ring.indexOf(a) - ring.indexOf(b));
    return off === 1 || off === ring.length - 1;
  }

  private hand(mover: Mover, out: Vector3): void {
    const { creature, dancer } = mover;
    out.copy(creature.object.position);
    out.y += creature.height * (1 + CALLED * mover.called) * (dancer.bird ? 0.5 : 0.62) + 0.06;
  }

  // -------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    this.rested = 0;
    let best = 1.35;
    let hit: Mover | null = null;
    for (const mover of this.movers) {
      if (mover.creature.formed < 0.6) continue;
      // Of two in one line, the nearer.
      const reach = mover.creature.hit(ndc.x, ndc.y, this.camera) + mover.place.z * -0.022;
      if (reach >= best + 0.3) continue;
      best = reach - 0.3;
      hit = mover;
    }
    if (hit) {
      const { index } = hit.dancer;
      if (this.host === null) this.call(index);
      else if (index === this.host) {
        if (this.guest === null) this.release();
        else this.guest = null;
      } else if (index === this.guest) this.call(index);
      else this.meet(index);
      return;
    }
    // Only the floor: then it is the hour of that floor.
    this.probe.set(ndc.x, ndc.y, 0.5).unproject(this.camera).sub(this.camera.position);
    if (this.probe.y < -1e-4 && this.host === null) {
      const t = -this.camera.position.y / this.probe.y;
      const x = this.probe.x * t;
      const z = this.probe.z * t;
      for (const team of ['night', 'day'] as const) {
        const floor = this.clearing[team];
        if (Math.hypot(x - floor.x, z - floor.z) > floor.r) continue;
        this.touched = true;
        this.act = this.act === team ? 'both' : team;
        return;
      }
    }
    this.release();
    this.act = 'both';
  }

  private call(index: number): void {
    this.touched = true;
    this.called = true;
    this.rested = 0;
    this.act = 'both';
    this.host = index;
    this.guest = null;
    this.movers[index].since = 0;
    speciesSelection.set(DANCERS[index].fr);
    this.silence();
    this.voice(index, 0, 0.85);
    // A note for every hand it is given.
    DANCERS[index].friends.forEach((_, n) => this.pluck(n + 1, 0.5 + n * 0.17, 0.05));
    if (index === FOX) this.pluck(0, 0.9, 0.05);
  }

  private meet(index: number): void {
    if (this.host === null || index === this.host) return;
    this.touched = true;
    this.paired = true;
    this.rested = 0;
    this.guest = index;
    this.together = 0;
    this.movers[index].since = 0;
    this.silence();
    const close = bond(this.host, index) >= HOLDS;
    // Friends speak at once. The others wait until one has gone.
    this.voice(this.host, 0, 0.7);
    this.voice(index, close ? 0.55 : SHIFT + 0.5, 0.7);
  }

  private release(): void {
    this.host = null;
    this.guest = null;
    this.silence();
  }

  // ------------------------------------------------------------- the sound --

  private voice(index: number, after: number, level: number): void {
    const score = SONGS[DANCERS[index].scientific];
    if (!score) return;
    this.songs.push({ score, from: performance.now() + after * 1000, by: index });
    const bus = this.ambience?.bus;
    if (!bus) return;
    const gain = bus.context.createGain();
    gain.gain.value = level;
    gain.connect(bus.destination);
    if (after === 0) this.hush.push(sing(bus.context, gain, score));
    else {
      const wait = window.setTimeout(
        () => this.hush.push(sing(bus.context, gain, score)),
        after * 1000
      );
      this.hush.push(() => window.clearTimeout(wait));
    }
    this.ambience?.duck(after + score.length + 0.5, 0.3);
  }

  private silence(): void {
    for (const stop of this.hush) stop();
    this.hush = [];
    this.songs = [];
  }

  /** The ring is a musical box: whoever comes round to the front strikes a note. */
  private chimeOf(mover: Mover): void {
    const { team, index } = mover.dancer;
    if (team === 'fox') return;
    const front = mover.place.z > this.clearing[team].z;
    const came = front && !mover.front;
    mover.front = front;
    if (!came || !mover.goal.awake || mover.pace > 1 || this.host !== null || !this.touched) return;
    this.pluck(RINGS[team].indexOf(index), 0, 0.022, team === 'night' ? 0.5 : 1);
  }

  /** A string, plucked: `note` counts up the scale the whole piece is tuned to. */
  private pluck(note: number, after: number, level: number, octave = 1): void {
    const bus = this.ambience?.bus;
    if (!bus) return;
    const { context, destination } = bus;
    const from = context.currentTime + after;
    const hz = SCALE[note % SCALE.length] * octave * (note >= SCALE.length ? 2 : 1);
    for (const [times, share] of [
      [1, 1],
      [2.01, 0.35],
      [3.02, 0.12],
    ]) {
      const string = context.createOscillator();
      string.frequency.value = hz * times;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.exponentialRampToValueAtTime(level * share, from + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0002, from + 1.3 / times);
      string.connect(gain).connect(destination);
      string.start(from);
      string.stop(from + 1.4 / times);
    }
  }

  // ------------------------------------------------------------- the words --

  private write(ctx: FrameContext): void {
    this.labels.length = 0;
    if (this.land.uReveal.value < 0.7 || this.host === null) return;
    const put = (mover: Mover, text: string, strong: boolean): void => {
      const { creature } = mover;
      this.probe.copy(creature.object.position);
      this.probe.y = mover.place.y + creature.height * (1 + CALLED * mover.called) + 0.16;
      this.probe.project(this.camera);
      const x = (this.probe.x + 1) / 2;
      let y = (1 - this.probe.y) / 2 - (strong ? 12 : 4) / ctx.height;
      // Two that would be written over one another make room, up or down.
      for (const other of this.labels) {
        const beside = clamp(3 - (Math.abs(x - other.x) * ctx.width) / 32, 0, 1);
        const over = 25 / ctx.height - Math.abs(y - other.y);
        if (over > 0) y += (y > other.y ? 1 : -1) * over * beside;
      }
      this.labels.push({ text, x, y, strong });
    };
    for (const index of [this.host, this.guest]) {
      if (index === null) continue;
      const mover = this.movers[index];
      if (mover.called > 0.5 && mover.pace < 1.6) put(mover, mover.dancer.fr, true);
    }
    if (this.guest !== null || this.narrow > 0.5) return;
    for (const index of DANCERS[this.host].friends) {
      const mover = this.movers[index];
      // Whoever is just now behind the one in the middle has nothing to be read over.
      const { x, z } = this.movers[this.host].place;
      const hidden = mover.place.z < z && Math.abs(mover.place.x - x) < 0.5;
      if (mover.pace < 1.4 && !hidden) put(mover, signed(bond(this.host, index)), false);
    }
  }

  private refreshReadout(): void {
    const key = `${this.act}-${this.host}-${this.guest}-${this.touched}-${this.called}-${this.paired}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout =
      this.host === null
        ? this.act === 'both'
          ? this.overviewReadout()
          : this.ringReadout(this.act)
        : this.guest === null
          ? this.hostReadout(DANCERS[this.host])
          : this.pairReadout(DANCERS[this.host], DANCERS[this.guest]);
  }

  private chapterFrame(): Readout {
    const { host, guest } = this;
    const asked = host === null ? null : DANCERS[host];
    return {
      // Another survey than the rest of the piece, and the masthead has to say so.
      period: 'juin 2025 — mars 2026',
      source:
        '18 espèces · pièges photographiques · Every1Counts · un lien dès +0,3 · chants imités au synthétiseur',
      legend: [],
      labels: this.labels,
      accent: PALETTE.gold,
      modes: asked
        ? [
            { id: 'closest', label: 'Le plus proche', active: guest === asked.closest },
            { id: 'furthest', label: 'Le plus loin', active: guest === asked.furthest },
          ]
        : [
            { id: 'night', label: 'La nuit', active: this.act !== 'day' },
            { id: 'day', label: 'Le jour', active: this.act !== 'night' },
            { id: 'fox', label: 'Le renard', active: false },
          ],
      hint: !this.called
        ? undefined
        : !this.paired
          ? { gesture: 'tap', text: 'Touchez-en un second' }
          : null,
    };
  }

  private overviewReadout(): Readout {
    return {
      ...this.chapterFrame(),
      eyebrow: 'Chapitre V',
      title: 'Chevauchement',
      body: 'Deux horas, l’une de nuit, l’autre de jour. Chacun donne la main à qui partage ses heures. Au renard, personne.',
      stats: [
        { label: 'Espèces', value: String(DANCERS.length) },
        { label: 'Liens', value: String(HANDS.length) },
        { label: 'De la nuit au jour', value: '0' },
      ],
    };
  }

  private ringReadout(team: 'night' | 'day'): Readout {
    const hands = HANDS.filter(hand => hand.team === team);
    return {
      ...this.chapterFrame(),
      eyebrow: 'Chapitre V',
      title: team === 'night' ? 'Ronde de nuit' : 'Ronde de jour',
      body:
        team === 'night'
          ? 'Sept mammifères. Les plus inséparables : le blaireau et le sanglier.'
          : 'Neuf oiseaux et un chien. Les plus inséparables : le merle et le faisan.',
      stats: [
        { label: 'Espèces', value: String(RINGS[team].length) },
        { label: 'Liens', value: String(hands.length) },
        {
          label: 'Le plus fort',
          value: signed(Math.max(...hands.map(hand => bond(hand.a, hand.b)))),
        },
      ],
    };
  }

  private hostReadout(dancer: Dancer): Readout {
    const { index, closest, furthest, friends, team } = dancer;
    return {
      ...this.chapterFrame(),
      eyebrow:
        team === 'fox'
          ? 'Entre la nuit et le jour'
          : team === 'night'
            ? 'Ronde de nuit'
            : 'Ronde de jour',
      title: dancer.fr,
      body:
        team === 'fox'
          ? 'Pas tout à fait de la nuit, pas tout à fait du jour. Des dix-sept autres, aucun ne tient ses heures.'
          : `Au plus près : ${DANCERS[closest].fr}. Au plus loin : ${DANCERS[furthest].fr}.`,
      stats: [
        { label: 'Liens', value: String(friends.length) },
        { label: 'Le plus proche', value: signed(bond(index, closest)) },
        { label: 'Le plus loin', value: signed(bond(index, furthest)) },
      ],
    };
  }

  private pairReadout(a: Dancer, b: Dancer): Readout {
    const rho = bond(a.index, b.index);
    const [title, body] = verdict(rho);
    return {
      ...this.chapterFrame(),
      eyebrow: `${a.fr} · ${b.fr}`,
      title,
      body,
      stats: [
        { label: 'Lien', value: signed(rho) },
        { label: 'Rang', value: `${rank(a.index, b.index)} / ${PAIRS}` },
      ],
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.silence();
    for (const { creature } of this.movers) creature.dispose();
    this.tubs.night.dispose();
    this.tubs.day.dispose();
    this.clearing.dispose();
    super.dispose();
  }
}

/** The pentatonic on D of the whole soundscape: see `Ambience`. */
const SCALE = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];

/** What two are to each other, by how far their hours go together. */
function verdict(rho: number): [title: string, body: string] {
  if (rho >= 0.7) return ['Inséparables', 'Quand l’un est dehors, l’autre l’est aussi.'];
  if (rho >= HOLDS) return ['Main dans la main', 'Souvent dehors aux mêmes heures.'];
  if (rho > -HOLDS)
    return ['Au hasard', 'Leurs heures ne se cherchent pas, et ne se fuient pas non plus.'];
  if (rho > -0.7)
    return ['À chacun son heure', 'Quand l’un sort, l’autre est le plus souvent rentré.'];
  return ['Le jour et la nuit', 'Quand l’un entre en scène, l’autre la quitte.'];
}

/** A correlation, with its sign and a decimal comma. */
function signed(rho: number): string {
  return `${rho < 0 ? '−' : '+'}${Math.abs(rho).toFixed(2).replace('.', ',')}`;
}

/** The short way round from one heading to another. */
function turnTo(from: number, to: number): number {
  let off = (to - from) % (Math.PI * 2);
  if (off > Math.PI) off -= Math.PI * 2;
  if (off < -Math.PI) off += Math.PI * 2;
  return off;
}
