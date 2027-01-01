import { Color, Euler, MathUtils, Scene, Vector3, type Vector2 } from 'three';
import { atlas, formatDay, maxDaily, PICTURES, tally, VOICES } from '../data/atlas';
import { beast } from '../data/bestiary';
import { CAST } from '../data/cast';
import { formatClock } from '../data/solar';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { type Boat, embark, hourAt, IRONS, type Passenger, RECORDERS } from './ark';
import { APART, createVoices, Lanterns } from './arkLights';
import { besideType } from './birdClock';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, gild, lend, setHour, summer } from './chorusLand';
import { Creature } from './creature';
import { Mirror } from './mirror';
import { River } from './river';

/** The boat of the day the chapter opens on, in turn. Full ones: that is what it is about. */
const OPENINGS = [1, 4, 7, 10];

/** Kinds that came by on any of the days, without the animal nobody could name. */
const NAMED = CAST.filter(({ scientific }) => scientific !== null).length;

/** Units of river to a metre of boat. */
const SCALE = 1.2;
/** Seconds a boat lies before the visitor. */
const POSE = 7.5;
/** The same, for one somebody has touched. */
const LINGER = 12;
/** Boats a second, when nobody is in a hurry. */
const PACE = 0.27;
/** How far up the river a boat is drawn at all, and how far down. */
const HORIZON = 60;
const GONE = -17;
/** Animals made in one frame. The rest come aboard in the next. */
const HANDS = 14;
/** Units up the river from which a boat is reflected without its passengers. */
const DEEP = 20;
/** How much larger than the rest one is who has been called. */
const CALLED = 0.95;
/** Seconds the chapter speaks for itself before the days do. */
const PREFACE = 7;

/** An owl looks at whoever looks at it, whichever way it sits. */
const STARES = /^(Strix|Otus|Tyto|Bubo|Asio|Athene|Glaucidium|Aegolius) /;

interface Crew {
  passenger: Passenger;
  creature: Creature;
  detail: number;
  /** Whether it is drawn at all. */
  seen: boolean;
  /** 0..1: called forward by a hand. */
  called: number;
  seed: number;
}

interface Afloat {
  boat: Boat;
  hull: Creature;
  crew: Crew[];
  /** Those still on the bank. */
  waiting: Passenger[];
  /** Flames of its lanterns, 0..1. */
  flames: number[];
  heading: number;
}

/**
 * Chapter IV — Flux.
 *
 * Seventeen days, seventeen boats. Down the river from the house comes the whole
 * survey, a boat to a day, and aboard are all the kinds that were heard on it,
 * on the branches of an old vine that is the mast. The first carries a scops owl
 * and nobody else. The sixth carries sixty-three. The last three have a hare, a
 * fox and a hare.
 *
 * It looks as if the birds were leaving, and that is what the lanterns are for.
 * There are five over every side, one to a recorder, as bright as what it heard
 * that day, and it is they that go out one after another: the listening ended,
 * not the singing. Put one out by hand, and whoever only that recorder heard
 * goes with it.
 *
 * On the water between the boats floats every voice, at the minute it was heard,
 * and the sky over the river is the sky of that minute.
 */
export class FluxScene extends ChapterBase {
  readonly id = 'flux' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.36,
    grain: 0.018,
    aberration: 0.7,
    vignette: 0.85,
    trail: 0,
  };

  private readonly land = createLandUniforms();
  private readonly lit = { value: 1 };
  private readonly river = new River();
  /** Whatever stands on the water, and is seen in it. */
  private readonly fleet = new Scene();
  private readonly mirror: Mirror;
  private readonly voices: ReturnType<typeof createVoices>;
  private readonly lanterns: Lanterns;

  private readonly boats = embark();
  private readonly last = this.boats.length - 1;
  /** The most one recorder heard in a day. */
  private readonly most = Math.max(...this.boats.flatMap(boat => boat.heard));
  private readonly afloat = new Map<number, Afloat>();
  private readonly spare = new Map<string, Creature[]>();

  /** The place on the line of boats that is before the visitor. */
  private travel = 0;
  private speed = 0;
  private goal = 0;
  private rested = 0;
  private pose = POSE;
  private opening = 0;
  private since = 0;

  /** Recorders put out by hand. */
  private readonly out = new Array<boolean>(RECORDERS).fill(false);
  private kin: number | null = null;
  private touched = false;
  private called = false;
  private darkened = false;

  private hour = 23;
  private narrow = 0;
  private foot = -0.24;
  private eye = 5;

  private ambience: Ambience | null = null;
  private hush: (() => void) | null = null;
  private song: { score: Song; from: number; by: number } | null = null;

  private readonly air = new Color();
  private readonly mist = new Color();
  private readonly tone = new Color();
  private readonly probe = new Vector3();
  private readonly spot = new Vector3();
  private readonly tilt = new Euler(0, 0, 0, 'YXZ');
  private readonly labels: NonNullable<Readout['labels']> = [];

  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(46);
    this.yields = false;
    this.aside = 0.14;

    this.mirror = new Mirror(this.fleet, this.touch);
    this.mirror.around = drawing => {
      // Broken up by the waves as it is, a reflection needs few marks. Far up the
      // river nobody can tell a bird in it, and there it is the boats alone.
      for (const { boat, crew, hull } of this.afloat.values()) {
        const near = (boat.day - this.travel) * APART < DEEP;
        for (const each of crew) {
          each.creature.detail = each.detail * (drawing ? 0.3 : 1);
          each.creature.object.visible = each.seen && (near || !drawing);
        }
        hull.detail = this.hullDetail(hull) * (drawing ? 0.4 : 1);
      }
    };
    this.voices = createVoices(this.boats, this.river, this.touch.uHalfHeight);
    this.lanterns = new Lanterns(this.touch.uHalfHeight);
    this.fleet.add(this.lanterns.object);
    this.scene.add(
      createLand(this.land, 0.8, this.lit, this.river, this.mirror),
      this.voices.object,
      this.fleet
    );
    this.cachedReadout = this.overviewReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.since = 0;
    this.touched = false;
    this.called = false;
    this.darkened = false;
    this.readoutKey = '';
    this.out.fill(false);

    // A kind held in another chapter is looked for on the first boat it took.
    const held = atlas.species.findIndex(s => s.name === speciesSelection.name);
    const first = this.boats.findIndex(b => b.passengers.some(p => p.species === held));
    this.kin = held >= 0 && first >= 0 ? held : null;
    this.goal = this.kin === null ? OPENINGS[this.opening % OPENINGS.length] : first;
    this.opening += 1;
    this.travel = this.goal - 0.42;
    this.speed = 0;
    this.rested = 0;
    this.pose = POSE;
    this.hour = wrap(hourAt(this.boats, this.travel));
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
    this.foot = this.standing ? -0.02 : -0.24;
    this.eye = MathUtils.lerp(5, 5.8, this.narrow);
    this.land.uHouse.value = MathUtils.lerp(0.1, 0.06, this.narrow);
    this.river.lay(this.narrow);
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.since += ctx.delta;
    this.frame(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.steer(ctx);
    this.paint(ctx);
    this.sail(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // ------------------------------------------------------------- the water --

  setMode(id: string): void {
    if (id === 'species') this.release();
    else this.darken(Number(id));
  }

  /** The boat in front, or the one the visitor is on the way to. */
  private get front(): Boat {
    return this.boats[clamp(Math.round(this.goal), 0, this.last)];
  }

  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    // Down the frame or across it, the way the water goes: both pull the river.
    const drag = pointer.dragWithInertia;
    const pull = drag.x * (1 - 0.4 * this.narrow) - drag.y;
    if (Math.abs(pull) > 0.0015) {
      const rate = Math.abs(pull) / Math.max(delta, 1 / 120);
      this.travel += pull * 0.75 * (1 + Math.min(5, rate * rate * 0.2));
      this.travel = clamp(this.travel, -0.5, this.last + 0.5);
      this.speed = 0;
      this.goal = clamp(Math.round(this.travel), 0, this.last);
      this.rested = 0;
      this.pose = POSE;
      if (Math.abs(pull) > 0.004) this.touched = true;
    } else if (pointer.activeCount === 0) {
      if (Math.abs(this.goal - this.travel) < 0.02) this.rested += delta;
      if (this.rested > this.pose) this.onward();
      this.glide(delta);
    }
    // The last boat has gone by. They come down from the house again.
    if (this.goal > this.last && this.travel > this.goal - 0.1) {
      this.travel = -2.6;
      this.goal = 0;
      this.speed = 0;
    }
  }

  private onward(): void {
    this.goal += this.goal >= this.last ? 1.6 : 1;
    this.rested = 0;
    this.pose = POSE;
    this.stopSong();
  }

  private glide(delta: number): void {
    const to = this.goal;
    const most = Math.max(PACE, Math.abs(to - this.travel) / 1.8);
    const steps = Math.ceil(delta / 0.02);
    const dt = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      this.speed += ((to - this.travel) * 7 - this.speed * 5.4) * dt;
      this.speed = clamp(this.speed, -most, most);
      this.travel += this.speed * dt;
    }
  }

  private frame(ctx: FrameContext): void {
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    /** How high in the frame the river comes out of the hills. */
    const horizon = MathUtils.lerp(0.5, this.standing ? 0.72 : 0.56, this.narrow);
    const { centroid } = ctx.pointer;
    this.camera.position.set(0, this.eye + Math.sin(ctx.time * 0.37) * 0.03, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      -Math.atan(horizon * half) + Math.sin(ctx.time * 0.19) * 0.003 + centroid.y * 0.008,
      Math.sin(ctx.time * 0.13) * 0.006 - centroid.x * 0.014,
      0
    );
    this.land.uEye.value = this.camera.position.y;
    aim(this.land, this.camera);
  }

  /** The hour of the place on the river, and never faster than an eye can bear. */
  private paint(ctx: FrameContext): void {
    const { land } = this;
    const off = wrap(hourAt(this.boats, this.travel) - this.hour + 12) - 12;
    this.hour = wrap(this.hour + clamp(off * 6, -8, 8) * ctx.delta);
    setHour(land, this.hour);
    summer(land, this.hour, 0.16);
    gild(land, this.hour);
    lend(land, this.air, this.mist);
    this.ambience?.follow(this.hour);

    const reveal = damp(land.uReveal.value, 1, 1.4, ctx.delta);
    land.uTime.value = ctx.time + this.travel * 60;
    land.uReveal.value = reveal;
    land.uNarrow.value = this.narrow;
    this.lit.value = MathUtils.lerp(0.9, 1.14, land.uSummer.value);
    this.mirror.uniforms.uDrift.value = ctx.time * 0.16 + this.travel * APART;

    const { uniforms } = this.voices;
    uniforms.uTime.value = ctx.time;
    uniforms.uTravel.value = this.travel * APART;
    uniforms.uReveal.value = reveal;
    uniforms.uNight.value = land.uNight.value;
    uniforms.uNarrow.value = this.narrow;
    uniforms.uFoot.value = this.foot;
    uniforms.uKin.value = this.kin ?? -1;
    for (let s = 0; s < RECORDERS; s += 1)
      uniforms.uHears.value[s] = damp(
        uniforms.uHears.value[s],
        this.out[s] ? 0 : 1,
        this.out[s] ? 5 : 3,
        ctx.delta
      );
  }

  // ------------------------------------------------------------- the boats --

  private sail(ctx: FrameContext): void {
    const reveal = this.land.uReveal.value;
    const night = this.land.uNight.value;
    let hands = HANDS;
    // The nearest are manned first.
    const near = this.boats
      .map(boat => ({ boat, u: (boat.day - this.travel) * APART }))
      .sort((a, b) => Math.abs(a.u) - Math.abs(b.u));
    for (const { boat, u } of near) {
      const here = u > GONE && u < HORIZON;
      let afloat = this.afloat.get(boat.day);
      if (!here) {
        if (afloat) this.sink(afloat);
        continue;
      }
      afloat ??= this.launch(boat);
      while (afloat.waiting.length > 0 && hands > 0) {
        const passenger = afloat.waiting.pop();
        if (passenger) afloat.crew.push(this.board(passenger));
        hands -= 1;
      }
    }

    const heard = this.song
      ? loudness(this.song.score, (performance.now() - this.song.from) / 1000 - 0.04)
      : 0;
    this.lanterns.uniforms.uTime.value = ctx.time;
    this.lanterns.uniforms.uAir.value.copy(this.air);
    this.lanterns.uniforms.uNight.value = night;
    this.lanterns.begin();
    this.mirror.uniforms.uWakes.value.forEach(wake => wake.set(0, 1000, 0, 0));

    const fleet = [...this.afloat.values()].sort((a, b) => b.boat.day - a.boat.day);
    fleet.forEach((afloat, order) => {
      const { boat, hull, crew, flames } = afloat;
      const u = (boat.day - this.travel) * APART;
      const heading = this.river.at(u, hull.object.position);
      const { position } = hull.object;
      const phase = ctx.time * 0.8 + boat.day * 1.7;
      position.y = Math.sin(phase) * 0.035 - 0.02;
      const roll = Math.sin(phase * 0.83 + 1) * 0.016;
      const pitch = Math.cos(phase * 0.7) * 0.008 + clamp(this.speed, -1, 1) * 0.02;
      afloat.heading = heading + Math.sin(phase * 0.31) * 0.02;
      this.tilt.set(roll, afloat.heading, pitch, 'YXZ');

      const d = Math.hypot(position.x, position.z);
      this.probe.copy(position).setY(1.4).project(this.camera);
      // Beside the text it is dimmed, but never to a black shape on the water. Under
      // the list of chapters it may be one: that has to be read.
      const clear = Math.max(
        MathUtils.lerp(this.probe.x < 0 ? 0.5 : 0.07, 0.3, this.narrow),
        besideType(this.probe.x, this.probe.y, this.narrow, this.foot)
      );
      const arriving = ramp(HORIZON, HORIZON - 18, u);
      // It comes out of the mist, and not out of the dark.
      const haze = 1 - arriving * (1 - clamp(1 - Math.exp(-(d - 13) * 0.014), 0, 0.6));
      const push = 0.16 + Math.min(1.4, Math.abs(this.speed) * 4);
      const wake = this.mirror.uniforms.uWakes.value[order];
      wake?.set(position.x, position.z, afloat.heading, push * arriving);

      // -- the lanterns, and what they throw on everybody --
      let glow = 0;
      IRONS.forEach((iron, s) => {
        const flame = this.out[s] ? 0 : boat.heard[s] / this.most;
        const to = flame > 0 ? 0.34 + 0.66 * Math.sqrt(flame) : 0;
        flames[s] = damp(flames[s], to, to > flames[s] ? 2.2 : 5, ctx.delta);
        glow += flames[s];
        this.place(iron.x, iron.y, iron.z, position);
        this.spot.y += Math.sin(phase * 1.3 + s) * 0.012;
        this.lanterns.add(
          this.spot,
          0.135 * SCALE,
          flames[s],
          clear * arriving * reveal * (1 - haze * 0.5)
        );
      });
      this.lightOn(night, glow / RECORDERS);

      hull.object.rotation.order = 'YXZ';
      hull.object.rotation.set(roll, 0, pitch);
      hull.turn = afloat.heading;
      hull.light = clear;
      hull.haze(this.mist, haze);
      hull.air = this.tone;
      hull.detail = this.hullDetail(hull);
      hull.update(ctx.time, ctx.delta, reveal);

      const sought = this.kin !== null && this.passengerOf(boat, this.kin) !== undefined;
      for (const each of crew) {
        const { passenger, creature, seed } = each;
        const { seat } = passenger;
        const asked = this.kin === passenger.species;
        const forward = asked && boat === this.front ? 1 : 0;
        each.called = damp(each.called, forward, 4, ctx.delta);

        // One that is called comes out a little, over the heads of the others.
        this.place(
          seat.x,
          seat.y - passenger.drop * (1 + each.called * CALLED),
          seat.z + each.called * 0.5,
          position
        );
        creature.object.position.copy(this.spot);
        if (seat.kind === 'water')
          creature.object.position.y = Math.sin(phase * 1.1 + seed) * 0.03 - 0.02;
        if (seat.kind === 'air') creature.object.position.y += Math.sin(phase * 0.5) * 0.25;
        creature.grown = 1 + each.called * CALLED;

        const toward = Math.atan2(-this.spot.x, -this.spot.z);
        const glance = Math.sin(ctx.time * 0.21 + seed * 6) * 0.13;
        creature.turn = STARES.test(passenger.scientific)
          ? toward + (beast(passenger.scientific)?.yaw ?? -0.6) + glance
          : afloat.heading + (seat.ahead ? 0.02 : Math.PI + 0.42) + glance * 0.6;
        creature.object.rotation.x = roll;

        const missing = !this.hearing(passenger);
        creature.form = missing ? 0 : 1;
        if (creature.formed < 1) creature.setSources(this.lampsOf(afloat, passenger));
        each.seen = clear > 0.03 && creature.formed > 0.002;
        creature.object.visible = each.seen;
        const shy = sought && !asked ? 0.42 : 1;
        creature.light = clear * shy;
        each.detail = clamp(
          Math.pow((creature.height * (1 + each.called) * 25) / d, 1.8) * 0.36,
          0.03,
          1
        );
        creature.detail = each.detail;
        creature.haze(this.mist, haze);
        creature.air = this.tone;
        // Somebody is always singing on a boat like this.
        const solo = Math.max(0, Math.sin(ctx.time * (0.5 + seed * 0.4) + seed * 40) - 0.86) * 5;
        creature.voice =
          asked && this.song?.by === passenger.species && boat === this.front
            ? heard
            : solo * Math.abs(Math.sin(ctx.time * 9 + seed * 9));
        creature.update(ctx.time, ctx.delta, reveal);
      }
    });
    this.lanterns.end();
  }

  /** From metres of a boat to the river, for the boat being looked after. */
  private place(x: number, y: number, z: number, at: Vector3): Vector3 {
    return this.spot.set(x, y, z).multiplyScalar(SCALE).applyEuler(this.tilt).add(at);
  }

  /** The sky's light, and at night the lanterns' under it. */
  private lightOn(night: number, glow: number): Color {
    const warm = glow * (0.1 + 0.62 * night);
    this.tone.copy(this.air).multiplyScalar(1 - 0.22 * night);
    this.tone.r += warm + 0.05;
    this.tone.g += warm * 0.74 + 0.05;
    this.tone.b += warm * 0.4 + 0.05;
    return this.tone;
  }

  private hullDetail(hull: Creature): number {
    const { x, z } = hull.object.position;
    return clamp(Math.pow(14.5 / Math.max(1, Math.hypot(x, z)), 1.8), 0.06, 1);
  }

  private hearing(passenger: Passenger): boolean {
    for (let s = 0; s < RECORDERS; s += 1)
      if (passenger.heardBy & (1 << s) && !this.out[s]) return true;
    return false;
  }

  /** The lanterns of those who heard it: it goes into them, and comes back out. */
  private lampsOf(afloat: Afloat, passenger: Passenger): Vector3[] {
    const lamps: Vector3[] = [];
    IRONS.forEach((iron, s) => {
      if (passenger.heardBy & (1 << s))
        lamps.push(this.place(iron.x, iron.y, iron.z, afloat.hull.object.position).clone());
    });
    return lamps;
  }

  private launch(boat: Boat): Afloat {
    const afloat: Afloat = {
      boat,
      hull: this.fetch('Barque', HULL, 0),
      crew: [],
      waiting: [...boat.passengers],
      flames: new Array<number>(RECORDERS).fill(0),
      heading: 0,
    };
    this.afloat.set(boat.day, afloat);
    return afloat;
  }

  private board(passenger: Passenger): Crew {
    const { scientific, size, species } = passenger;
    return {
      passenger,
      creature: this.fetch(scientific, size * SCALE, this.hearing(passenger) ? 1 : 0),
      detail: 0.1,
      seen: false,
      called: 0,
      seed: (species * 0.618) % 1,
    };
  }

  private fetch(scientific: string, size: number, form: number): Creature {
    let creature = this.spare.get(scientific)?.pop();
    if (!creature) {
      creature = new Creature(scientific, {
        size,
        touch: this.touch,
        tint: PALETTE.gold,
        shadow: false,
        density: 0.1,
      });
      creature.formSeconds = 1.3;
      creature.object.rotation.order = 'YXZ';
    }
    creature.cut(scientific === 'Barque' ? 1 : form, 1);
    this.fleet.add(creature.object);
    return creature;
  }

  /** Out of sight. Everybody goes ashore, to wait for the next boat. */
  private sink(afloat: Afloat): void {
    this.afloat.delete(afloat.boat.day);
    for (const creature of [afloat.hull, ...afloat.crew.map(each => each.creature)]) {
      creature.object.removeFromParent();
      creature.voice = 0;
      creature.grown = 1;
      this.spare.set(creature.scientific, [
        ...(this.spare.get(creature.scientific) ?? []),
        creature,
      ]);
    }
  }

  // -------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    const { aspect } = this.camera;
    const near = [...this.afloat.values()].sort((a, b) => a.boat.day - b.boat.day);

    // The lanterns first: they are small, and they hang where nobody sits.
    for (const afloat of near) {
      if (afloat.boat !== this.front) continue;
      this.tilt.set(0, afloat.heading, 0, 'YXZ');
      let least = 0.05 + 0.014 * this.narrow;
      let found = -1;
      IRONS.forEach((iron, s) => {
        this.place(iron.x, iron.y, iron.z, afloat.hull.object.position).project(this.camera);
        const off = Math.hypot((this.spot.x - ndc.x) * Math.min(1.4, aspect), this.spot.y - ndc.y);
        if (off >= least) return;
        least = off;
        found = s;
      });
      if (found >= 0) {
        this.darken(found);
        return;
      }
      // Then whoever is aboard. Of two in one line, the nearer.
      let best = 1.3;
      let hit: Crew | null = null;
      for (const each of afloat.crew) {
        if (each.creature.formed < 0.6 || !each.creature.object.visible) continue;
        const reach =
          each.creature.hit(ndc.x, ndc.y, this.camera) - each.passenger.seat.z * 0.08 - each.called;
        if (reach >= best) continue;
        best = reach;
        hit = each;
      }
      if (hit) {
        this.call(hit.passenger);
        return;
      }
    }
    for (const { boat, hull } of near) {
      if (boat === this.front || hull.hit(ndc.x, ndc.y, this.camera) > 1) continue;
      this.touched = true;
      this.goal = boat.day;
      this.rested = 0;
      this.pose = LINGER;
      this.stopSong();
      return;
    }
    // Only the water. It has its rings; and whoever was held is let go.
    this.release();
  }

  private call(passenger: Passenger): void {
    this.touched = true;
    this.called = true;
    this.rested = 0;
    this.pose = LINGER;
    this.kin = passenger.species;
    speciesSelection.set(atlas.species[passenger.species].name);
    this.stopSong();
    const score = SONGS[passenger.scientific];
    if (!score) return;
    this.song = { score, from: performance.now(), by: passenger.species };
    const bus = this.ambience?.bus;
    if (!bus) return;
    const gain = bus.context.createGain();
    gain.gain.value = 0.85;
    gain.connect(bus.destination);
    this.hush = sing(bus.context, gain, score);
    this.ambience?.duck(score.length + 0.5, 0.3);
  }

  private release(): void {
    if (this.kin === null) return;
    this.kin = null;
    this.stopSong();
  }

  /** Puts a recorder out, or lights it again. */
  private darken(recorder: number): void {
    if (!(recorder >= 0 && recorder < RECORDERS)) return;
    this.out[recorder] = !this.out[recorder];
    this.touched = true;
    this.darkened = true;
    this.rested = 0;
    this.pose = LINGER;
    this.release();
    this.chime(this.out[recorder]);
  }

  /** Glass, once: down when a lantern goes out, up when it is lit. */
  private chime(out: boolean): void {
    const bus = this.ambience?.bus;
    if (!bus) return;
    const { context, destination } = bus;
    for (const [at, hz] of out
      ? [
          [0, 880],
          [0.11, 587],
        ]
      : [
          [0, 587],
          [0.11, 880],
        ]) {
      const from = context.currentTime + at;
      const tone = context.createOscillator();
      tone.frequency.value = hz;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.exponentialRampToValueAtTime(0.07, from + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0003, from + 0.9);
      tone.connect(gain).connect(destination);
      tone.start(from);
      tone.stop(from + 1);
    }
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.song = null;
  }

  // ------------------------------------------------------------- the words --

  private write(ctx: FrameContext): void {
    this.labels.length = 0;
    const afloat = this.afloat.get(this.front.day);
    if (!afloat || Math.abs(this.goal - this.travel) > 0.16 || this.land.uReveal.value < 0.7)
      return;
    this.tilt.set(0, afloat.heading, 0, 'YXZ');
    const put = (text: string, strong: boolean, rise: number): void => {
      this.probe.copy(this.spot).project(this.camera);
      this.labels.push({
        text,
        x: (this.probe.x + 1) / 2,
        y: (1 - this.probe.y) / 2 + rise / ctx.height,
        strong,
      });
    };
    for (const each of afloat.crew) {
      if (each.called < 0.5) continue;
      const { creature, passenger } = each;
      this.spot.copy(creature.object.position);
      this.spot.y += creature.height * (1 + each.called * CALLED) + 0.1;
      put(atlas.species[passenger.species].name, true, -10);
      return;
    }
    IRONS.forEach((iron, s) => {
      this.place(iron.x, iron.y - 0.2, iron.z, afloat.hull.object.position);
      put(atlas.stations[s].code, false, 16);
    });
  }

  private refreshReadout(): void {
    const speaks = this.touched || this.since > PREFACE;
    const key = `${speaks ? this.front.day : 'title'}-${this.kin}-${this.out.map(Number).join('')}-${this.touched}-${this.called}-${this.darkened}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = !speaks
      ? this.overviewReadout()
      : this.kin !== null && this.passengerOf(this.front, this.kin)
        ? this.speciesReadout(this.front, this.kin)
        : this.dayReadout(this.front);
  }

  private passengerOf(boat: Boat, species: number): Passenger | undefined {
    return boat.passengers.find(p => p.species === species);
  }

  private chapterFrame(): Readout {
    const chips = atlas.stations.map((station, s) => ({
      id: String(s),
      label: station.code,
      active: !this.out[s],
    }));
    return {
      source: `${VOICES} voix, ${PICTURES} photos · ${atlas.meta.stationCount} postes · Every1Counts & BirdNET · chants imités au synthétiseur`,
      legend: [],
      labels: this.labels,
      modes: chips,
      hint: !this.touched
        ? undefined
        : !this.called
          ? { gesture: 'tap', text: 'Touchez un passager : il chante' }
          : !this.darkened
            ? { gesture: 'tap', text: 'Éteignez une lanterne : qui part ?' }
            : null,
    };
  }

  private overviewReadout(): Readout {
    return {
      ...this.chapterFrame(),
      eyebrow: 'Chapitre IV',
      title: 'Flux',
      body: 'Dix-sept jours, dix-sept barques. À bord, tous ceux qu’on a entendus ou photographiés ce jour-là ; au flanc, une lanterne par poste.',
      stats: [
        { label: 'Voix', value: VOICES },
        { label: 'Espèces', value: String(NAMED) },
        { label: 'Jours', value: String(this.boats.length) },
      ],
      spark: this.boats.map(b => b.voices / maxDaily),
      accent: PALETTE.gold,
    };
  }

  private dayReadout(boat: Boat): Readout {
    const dark = this.out.flatMap((out, s) => (out ? [atlas.stations[s].code] : []));
    const lost = boat.passengers.filter(p => !this.hearing(p)).length;
    // Whoever is on the boat. A voice the model could not name is not on it.
    const aboard = boat.passengers.length;
    const kept = boat.heard.filter((_, s) => !this.out[s]);
    const listening = kept.filter(v => v > 0).length;
    const pictures = boat.pictures.reduce((sum, v, s) => sum + (this.out[s] ? 0 : v), 0);
    const voices = kept.reduce((sum, v) => sum + v, 0) - pictures;
    return {
      ...this.chapterFrame(),
      eyebrow: `Jour ${boat.day + 1} · ${formatClock(Math.floor(wrap(boat.hour) * 60))}`,
      title: formatDay(boat.date),
      body: dark.length
        ? missing(dark, lost)
        : (REMARKS[boat.day] ?? `${aboard} espèces à bord, relevées par ${listening} postes.`),
      stats: [
        {
          label: 'Voix',
          value: voices < boat.voices ? `${voices} / ${boat.voices}` : String(boat.voices),
        },
        ...(pictures ? [{ label: 'Photos', value: String(pictures) }] : []),
        {
          label: 'Espèces',
          value: lost ? `${aboard - lost} / ${aboard}` : String(aboard),
        },
        { label: 'Postes', value: `${listening} / ${RECORDERS}` },
      ],
      spark: this.boats.map(b => b.voices / maxDaily),
      sparkAt: boat.day,
      accent: PALETTE.gold,
    };
  }

  private speciesReadout(boat: Boat, species: number): Readout {
    const known = this.boats.map(b => this.passengerOf(b, species));
    const aboard = known.filter(Boolean).length;
    const most = Math.max(...known.map(p => p?.voices ?? 0), 1);
    const here = known[boat.day];
    const kind = atlas.species[species];
    const pictured = kind.heard === 0;
    const by = atlas.stations.filter((_, s) => (here?.heardBy ?? 0) & (1 << s));
    return {
      ...this.chapterFrame(),
      eyebrow: formatDay(boat.date),
      title: kind.name,
      body:
        aboard === 1
          ? `Un seul jour à bord. Relevé par ${by.map(s => s.code).join(' + ')}.`
          : `À bord ${aboard} jours sur ${this.boats.length}. Ce jour-là, relevé par ${by.map(s => s.code).join(' + ')}.`,
      stats: [
        { label: pictured ? 'Photos ce jour' : 'Voix ce jour', value: String(here?.voices ?? 0) },
        { label: pictured ? 'Photos en tout' : 'Voix en tout', value: String(tally(kind)) },
      ],
      spark: known.map(p => (p?.voices ?? 0) / most),
      sparkAt: boat.day,
      accent: PALETTE.gold,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.stopSong();
    for (const afloat of [...this.afloat.values()]) this.sink(afloat);
    for (const idle of this.spare.values()) for (const each of idle) each.dispose();
    this.river.dispose();
    this.mirror.dispose();
    super.dispose();
  }
}

/** The boat's size, by the same rule every sculpture is sized by. */
const HULL = (() => {
  const b = beast('Barque');
  if (!b) return 6;
  return Math.max(b.hi[1], (b.hi[0] - b.lo[0]) * 0.78) * SCALE;
})();

/** What a day has to say for itself, where it has something. */
const REMARKS: Record<number, string> = {
  0: 'La première voix, à 23 h 04 : un petit-duc.',
  1: 'Le premier jour entier.',
  4: 'Le jour le plus sonore : 347 voix.',
  5: 'La barque la plus pleine : 63 espèces.',
  7: 'Vingt espèces de ce jour n’ont été entendues que par AU-05.',
  8: 'Neuf minutes après minuit, AU-05 entend sa dernière voix.',
  9: 'Une lanterne de moins. À 11 h 08, CT47 se tait à son tour.',
  10: 'Deux lanternes de moins, et pourtant AU-03 entend 29 espèces : dix de plus que le premier jour entier.',
  12: 'À 9 h 07, AU-03 se tait.',
  13: 'Un seul micro écoute encore. Huit voix, toutes avant le lever du soleil.',
  14: 'Plus de voix : un lièvre, pris en photo à 5 h 04.',
  15: 'Plus de voix : un renard, pris en photo à 20 h 10.',
  16: 'Un dernier lièvre, pris en photo à 5 h 32. Puis les cinq lanternes sont éteintes.',
};

/** What we would not know without some of the recorders. */
function missing(dark: string[], lost: number): string {
  if (dark.length === RECORDERS) return 'Sans ces postes, nous ne saurions rien de ce jour.';
  const without = `Sans ${dark.join(' + ')}`;
  if (lost === 0) return `${without}, personne ne manquerait ce jour-là.`;
  return lost === 1
    ? `${without}, une espèce de ce jour serait restée inconnue.`
    : `${without}, ${lost} espèces de ce jour seraient restées inconnues.`;
}

function wrap(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

function ramp(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
