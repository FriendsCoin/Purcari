import { Color, MathUtils, Vector3, type Vector2 } from 'three';
import { atlas, formatDay, formatHour } from '../data/atlas';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { besideType } from './birdClock';
import { type Cellar, layCellar, LITRES, LONG, type Place, VAULT, WIDE } from './cellar';
import { CellarSound } from './cellarSound';
import {
  type Candle,
  type CellarUniforms,
  createCellarUniforms,
  createWalls,
  FLAME,
  Glow,
  lookThrough,
  Outlook,
  TABLE,
} from './cellarWalls';
import { createMotes, Star, TALL, Voices, Ware } from './cellarware';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { Creature } from './creature';
import { type Round, Tasting } from './tasting';

/** Seconds after the last touch before the cellar shows itself round again. */
const LINGER = 30;
/** Where the visitor comes in, and how fast one can be taken anywhere, in units a second. */
const DOOR = 1.4;
/** Upright screens are narrow: there one starts from further back. */
const PORCH = 3.6;
const RIDE = 19;
/** How fast the candles are lit, down the vault, on arrival. */
const LIGHTING = 15;
/** What time it is outside when nobody has been asked for. */
const OUTSIDE = 5.35;
/** How many fill half of the cellar. */
const HALF = 8;
/** Past this a creature is a mark in the dark, and is not drawn. */
const SIGHT = 34;
/** How much larger one is on the stand than on its ledge. */
const SERVED = 1.3;

/** With nobody there: a walk in, a cask, the hall, one of the twenty-nine. */
type Step = 'walk' | 'cask' | 'hall' | 'single';
const PROGRAMME: [step: Step, seconds: number][] = [
  ['walk', 9],
  ['cask', 9],
  ['hall', 7],
  ['single', 11],
];
/** Of the twenty-nine, those the programme calls, in turn. */
const CALLED = [
  'Tadorna ferruginea',
  'Fringilla montifringilla',
  'Dryocopus martius',
  'Ardea purpurea',
];

interface Guest {
  place: Place;
  creature: Creature | null;
  /** 0 on its own ledge; 1 to 3, on that stand. */
  seat: number;
  /** Share of its marks drawn, as last set. */
  share: number;
}

interface Pose {
  x: number;
  y: number;
  z: number;
  /** To the right, and up. */
  heading: number;
  pitch: number;
  half: number;
}

/**
 * Chapter VII — La traîne.
 *
 * The cellar under the house. A voice is a bottle: whoever was heard 255 times
 * fills a cask, whoever was heard five times has five bottles standing beside it.
 * They are laid down along a vault in the order of how often they were heard, and
 * a strip of brass in the floor says where half of everything is behind you, which
 * is after eight casks. A hundred and eleven kinds share the rest of the way. At
 * the end is a round hall for the twenty-nine that were heard once.
 *
 * Touch a cask and its voices come out of it, a spark for each, and hang over the
 * animal at the hour each was heard. Touch one of the twenty-nine: it comes to the
 * stand by the gate, its bottle is opened, and its one voice goes out, over the
 * vineyard, at the minute it was heard.
 */
export class TailScene extends ChapterBase {
  readonly id = 'tail' as const;
  readonly look = {
    exposure: 1.08,
    bloom: 0.3,
    grain: 0.018,
    aberration: 0.6,
    vignette: 0.75,
    trail: 0,
  };

  private readonly cellar: Cellar = layCellar();
  private readonly glow = new Glow(this.cellar);
  private readonly outlook = new Outlook();
  private readonly uniforms: CellarUniforms;
  private readonly ware: Ware;
  private readonly voices: Voices;
  private readonly star: Star;
  private readonly guests: Guest[];
  private readonly tasting: Tasting;

  // -- where the visitor is --
  private walked = DOOR;
  private wanted = DOOR;
  private turned = 0;
  private bearing = 0;
  private pace = 0;
  private readonly pose: Pose = { x: 0, y: 1.9, z: DOOR, heading: 0, pitch: 0, half: 0.4 };
  private posed = false;
  private pulled = 0;

  // -- what is going on --
  private chosen: number | null = null;
  /** Seconds since it was asked for. */
  private asked = 0;
  private opened = false;
  private eight = false;
  private round: Round | null = null;
  private answer: number | null = null;
  private readonly score = { right: 0, of: 0 };
  private touched = false;
  private called = false;
  /** Whether one of the twenty-nine has been opened by a hand. */
  private opening = false;
  private step = 0;
  private lap = 0;
  private rested = 0;
  private since = 0;
  private outer = 1;

  private narrow = 0;
  private foot = -0.24;
  private ambience: Ambience | null = null;
  private readonly sound = new CellarSound(() => this.ambience);
  private hush: (() => void)[] = [];
  private song: { score: Song; from: number; by: number } | null = null;
  private nextDrip = 3;

  private readonly probe = new Vector3();
  private readonly spot = new Vector3();
  private readonly lamp = new Vector3();
  /** Where in the sky a voice goes that was heard once. */
  private readonly sky = new Vector3();
  private readonly air = new Color();
  private readonly mist = new Color(0.05, 0.024, 0.016);
  private readonly labels: NonNullable<Readout['labels']> = [];
  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(44);
    this.yields = false;
    const { cellar } = this;
    this.uniforms = createCellarUniforms(cellar, this.glow, this.outlook);
    this.ware = new Ware(cellar, this.uniforms, this.touch.uHalfHeight);
    this.voices = new Voices(this.uniforms, this.touch.uHalfHeight);
    this.star = new Star(this.uniforms, this.touch.uHalfHeight);
    this.tasting = new Tasting(cellar.places);
    this.sky.set(3.0, 5.3, cellar.gate - 10);
    this.guests = cellar.places.map(place => ({
      place,
      creature: place.scientific ? this.model(place, place.scientific) : null,
      seat: 0,
      share: 1,
    }));
    this.scene.add(
      createWalls(this.uniforms, cellar, this.outlook),
      this.ware.object,
      createMotes(this.uniforms, cellar, this.touch.uHalfHeight),
      this.voices.object,
      this.star.object
    );
    this.cachedReadout = this.wayReadout();
  }

  private model(place: Place, scientific: string): Creature {
    const creature = new Creature(scientific, {
      size: place.size,
      touch: this.touch,
      tint: PALETTE.gold,
      shadow: false,
    });
    creature.formSeconds = 1.5;
    creature.wakeSeconds = 1.3;
    creature.cut(1, 0);
    creature.object.position.copy(place.stand);
    this.scene.add(creature.object);
    return creature;
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  enter(): void {
    super.enter();
    this.uniforms.uReveal.value = 0;
    this.walked = this.wanted = this.door;
    this.turned = this.bearing = this.pace = 0;
    this.posed = false;
    this.chosen = null;
    this.round = null;
    this.answer = null;
    this.eight = false;
    this.touched = false;
    this.called = false;
    this.opening = false;
    this.step = 0;
    this.lap = 0;
    this.rested = 0;
    this.since = 0;
    this.nextDrip = 3;
    this.outlook.turn(OUTSIDE);
    this.voices.object.visible = false;
    this.star.object.visible = false;
    this.ware.carry(null, this.spot, 0);
    for (const candle of this.ware.candles) candle.lit = 0;
    for (const guest of this.guests) {
      guest.seat = 0;
      guest.creature?.cut(1, 0);
    }
    this.readoutKey = '';
    // Whoever was being looked at somewhere else is gone to at once.
    const sought = this.guests.find(guest => guest.place.name === speciesSelection.name);
    if (sought?.creature) this.call(sought.place.index);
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
    this.posed = false;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.direct(ctx);
    this.frame(ctx);
    this.burn(ctx);
    this.serve(ctx);
    this.stand(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // ------------------------------------------------------------- the evening --

  setMode(id: string): void {
    this.handled();
    const { round, eight } = this;
    const inHall = this.hall;
    const alone = this.chosen === null;
    this.release();
    if (id === 'blind') {
      if (round && this.answer === null) this.leave();
      else this.deal(!round);
      return;
    }
    this.leave();
    if (id === 'eight' && !eight) {
      this.eight = true;
      this.wanted = this.door;
      this.bearing = 0;
      this.sound.pluck(2);
    } else if (id === 'once') {
      const back = inHall && !round && alone;
      this.wanted = back ? this.door : this.end;
      this.bearing = 0;
    }
  }

  private handled(): void {
    this.touched = true;
    this.rested = 0;
  }

  /** As far as one can walk: a few steps into the hall, with the gate ahead. */
  private get end(): number {
    return this.cellar.hall + MathUtils.lerp(3.4, 5.2, this.narrow);
  }

  private get door(): number {
    return MathUtils.lerp(DOOR, PORCH, this.narrow);
  }

  private get hall(): boolean {
    return this.wanted < this.cellar.arch;
  }

  private direct(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    this.since += delta;
    this.asked += delta;
    this.rested += delta;

    // The floor goes with the hand: pulled toward oneself, one walks on.
    const drag = pointer.dragWithInertia;
    this.pulled = pointer.activeCount > 0 ? this.pulled + Math.hypot(drag.x, drag.y) : 0;
    const pulling = this.pulled > 0.08 || (pointer.activeCount === 0 && drag.lengthSq() > 0);
    if (pulling) {
      this.handled();
      if (this.chosen !== null && this.pulled > 0.2) this.release();
      if (this.chosen === null && !this.round) {
        this.wanted += drag.y * 13;
        this.bearing -= drag.x * MathUtils.lerp(1.1, 0.8, this.narrow);
      }
    }
    const wheel = pointer.consumeWheel();
    if (wheel !== 0 && this.chosen === null && !this.round) {
      this.handled();
      this.wanted -= wheel * 2.4;
    }
    this.wanted = clamp(this.wanted, this.end, this.door);
    const free = this.hall ? 2.7 : 0.62;
    this.bearing = clamp(this.bearing, -free, free);
    if (!this.hall && pointer.activeCount === 0) this.bearing = damp(this.bearing, 0, 0.5, delta);
    else if (
      this.hall &&
      this.touched &&
      this.chosen === null &&
      !this.round &&
      this.rested > 3.5
    ) {
      // Left alone in the hall, one looks about.
      this.bearing = damp(this.bearing, -Math.sin((this.rested - 3.5) * 0.17) * 1.05, 0.8, delta);
    }

    if (this.touched) {
      if (this.rested > LINGER + (this.round ? 25 : 0)) {
        this.release();
        this.leave();
        this.eight = false;
        this.touched = false;
        this.called = false;
        this.opening = false;
        this.step = 0;
        this.rested = 0;
        this.wanted = this.door;
        this.bearing = 0;
      }
    } else this.show(ctx);

    this.nextDrip -= delta;
    if (this.nextDrip < 0) {
      this.nextDrip = 3.5 + Math.random() * 6;
      this.sound.drip();
    }
    this.ambience?.follow(2);
  }

  /** The programme, for a room with nobody in it. */
  private show(ctx: FrameContext): void {
    const [step, seconds] = PROGRAMME[this.step];
    if (step === 'walk') this.wanted = Math.max(-5, this.wanted - ctx.delta * 1.05);
    if (step === 'hall' && this.chosen === null)
      this.bearing = Math.sin(this.rested * 0.7) * 0.5 * clamp(this.rested - 3, 0, 1);
    if (this.rested < seconds) return;
    this.step = (this.step + 1) % PROGRAMME.length;
    this.rested = 0;
    const [next] = PROGRAMME[this.step];
    this.release();
    this.bearing = 0;
    if (next === 'walk') {
      this.wanted = this.door;
      this.lap += 1;
    } else if (next === 'cask') this.call(this.lap % HALF);
    else if (next === 'hall') this.wanted = this.end;
    else {
      const name = CALLED[this.lap % CALLED.length];
      this.call(this.cellar.places.findIndex(place => place.scientific === name));
    }
  }

  // --------------------------------------------------------------- the frame --

  /** Turned so that a bearing falls `at` in the frame, -1 to 1 across it. */
  private toward(bearing: number, at: number, half: number): number {
    return bearing - Math.atan(at * half * this.camera.aspect);
  }

  private frame(ctx: FrameContext): void {
    const { camera, pose, narrow, cellar } = this;
    const base = Math.tan(MathUtils.degToRad(MathUtils.lerp(44, 60, narrow) / 2));
    const aside = MathUtils.lerp(0.13, 0, narrow);
    const above = MathUtils.lerp(0.02, this.standing ? 0.36 : 0.3, narrow);

    // One does not start or stop at once, and nobody is carried faster than this.
    const away = this.wanted - this.walked;
    this.pace = damp(this.pace, clamp(away * 2.1, -RIDE, RIDE), 5, ctx.delta);
    this.walked += this.pace * ctx.delta;
    this.turned = damp(this.turned, this.bearing, 3.2, ctx.delta);

    const goal: Pose = {
      x: 0,
      y: 1.9,
      z: this.walked,
      heading: this.toward(this.turned, aside, base),
      pitch: -Math.atan((above - 0.05) * base),
      half: base,
    };
    // Coming out under the dome, one looks up a little.
    const inside = clamp((cellar.arch + 2 - this.walked) / 5, 0, 1);
    goal.pitch += inside * 0.05;

    if (this.chosen !== null && !this.round) this.closeUp(goal, base, aside, above);
    else if (this.round) {
      const [middle] = cellar.stands;
      const wide = MathUtils.lerp(3.9, 3.35, narrow);
      const d = Math.max(
        4.9,
        wide / 2 / (base * camera.aspect * MathUtils.lerp(0.56, 0.95, narrow))
      );
      goal.z = middle.z + d;
      goal.y = 1.75;
      goal.heading = this.toward(0, aside * 0.75, base);
      goal.pitch = Math.atan((1.62 - goal.y) / d) - Math.atan(above * base);
    }

    // The last of the way is eased; a long one is ridden along the vault.
    const far = Math.abs(goal.z - pose.z);
    const rate = this.posed ? 2.3 : 1e4;
    this.posed = true;
    pose.x = damp(pose.x, far > 9 ? 0 : goal.x, rate, ctx.delta);
    pose.y = damp(pose.y, goal.y, rate, ctx.delta);
    if (this.chosen === null && !this.round && far < 3)
      pose.z = damp(pose.z, goal.z, rate * 5, ctx.delta);
    else {
      const go = clamp((goal.z - pose.z) * rate, -RIDE, RIDE);
      pose.z += rate > 100 ? goal.z - pose.z : go * Math.min(ctx.delta, 0.1);
    }
    const looking = far > 9 ? this.toward(0, aside, base) : goal.heading;
    pose.heading = damp(pose.heading, looking, rate, ctx.delta);
    pose.pitch = damp(pose.pitch, goal.pitch, rate, ctx.delta);
    pose.half = damp(pose.half, goal.half, rate, ctx.delta);
    // Let go, one walks on from where one has been taken.
    if (this.chosen !== null || this.round) this.walked = pose.z;

    const { centroid } = ctx.pointer;
    const sway = Math.min(1, Math.abs(this.pace) / 4) * 0.02;
    camera.fov = MathUtils.radToDeg(Math.atan(pose.half)) * 2;
    camera.updateProjectionMatrix();
    camera.position.set(
      pose.x + Math.sin(ctx.time * 0.21) * 0.03,
      pose.y + Math.sin(ctx.time * 0.33) * 0.012 + Math.sin(this.walked * 2.6) * sway,
      pose.z
    );
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      pose.pitch + centroid.y * 0.012,
      -pose.heading - centroid.x * 0.016 + Math.sin(ctx.time * 0.13) * 0.004,
      0
    );
    lookThrough(this.uniforms, camera);
  }

  /** The cask, the animal and its hours, or the stand with the gate behind it. */
  private closeUp(goal: Pose, base: number, aside: number, above: number): void {
    const guest = this.guests[this.chosen ?? 0];
    const { place } = guest;
    const { narrow, camera } = this;
    const across = base * camera.aspect * MathUtils.lerp(0.5, 0.92, narrow);
    if (place.kind === 'single') {
      const [stand] = this.cellar.stands;
      const size = place.size * this.larger(guest);
      // From the top of the stand to the head of it, clear of the type above and below.
      const clear = MathUtils.lerp(0.72, this.standing ? 0.4 : 0.54, narrow);
      const d = Math.max(3.1, (size + 0.35) / (2 * base * clear), (size * 0.62) / across);
      const at = MathUtils.lerp(0.055, this.standing ? 0.4 : 0.3, narrow);
      goal.z = stand.z + d;
      goal.y = 1.5;
      goal.heading = this.toward(0, aside, base);
      goal.pitch = Math.atan((TABLE + size * 0.5 - goal.y) / d) - Math.atan(at * base);
      return;
    }
    const side = Math.sign(place.stand.x);
    const top = place.stand.y + place.size * 0.5 + this.outer;
    const middle = (top + VAULT.step) / 2;
    const d = Math.max(
      2.5,
      (top - VAULT.step) / (2 * base * MathUtils.lerp(0.84, 0.56, narrow)),
      this.outer / across
    );
    goal.x = clamp(place.stand.x - side * d * 0.72, -1.45, 1.45);
    const dx = place.stand.x - goal.x;
    goal.z = place.stand.z + Math.sqrt(Math.max(1, d * d - dx * dx));
    goal.y = clamp(middle + 0.3, 1.15, 2.2);
    goal.heading = this.toward(Math.atan2(dx, goal.z - place.stand.z), aside, base);
    goal.pitch = Math.atan((middle - goal.y) / d) - Math.atan(above * base);
  }

  // --------------------------------------------------------------- the light --

  /** Which candles burn, and how high: everything there is to see hangs on it. */
  private burn(ctx: FrameContext): void {
    const { cellar, uniforms, chosen, round } = this;
    const { candles } = this.ware;
    const front = this.door - (this.since - 0.35) * LIGHTING;
    const { places } = cellar;
    const single = chosen !== null && places[chosen].kind === 'single';

    candles.forEach((candle: Candle, i) => {
      const reached = candle.at.z > front ? 1 : 0;
      let high = 1;
      if (i >= places.length) {
        const stand = i - places.length;
        high = 0.85;
        if (round) high = this.answer === null ? 0 : 1.15;
        else if (single) high = stand === 0 ? 1.25 : 0.12;
      } else if (round) high = 0.1;
      else if (chosen !== null) high = i === chosen && !single ? 1.35 : single ? 0.26 : 0.3;
      else if (this.eight) high = i < HALF ? 1.3 : 0.12;
      const flicker =
        0.94 +
        0.06 * Math.sin(ctx.time * (5 + (i % 7) * 0.6) + i * 2.4) * Math.sin(ctx.time * 2.3 + i);
      candle.lit = damp(
        candle.lit,
        reached * high * flicker,
        reached > candle.lit ? 3.4 : 2.6,
        ctx.delta
      );
    });
    this.glow.write(candles.slice(0, places.length));
    uniforms.uStands.value.forEach((stand, i) => {
      stand.w = candles[places.length + i].lit;
    });
    this.ware.update();

    const reveal = damp(uniforms.uReveal.value, 1, 1.5, ctx.delta);
    uniforms.uReveal.value = reveal;
    uniforms.uTime.value = ctx.time;
    uniforms.uNarrow.value = this.narrow;
    uniforms.uCarried.value = damp(
      uniforms.uCarried.value,
      round && this.answer === null ? 0.05 : chosen !== null ? 0.62 : 0.5,
      2,
      ctx.delta
    );
    this.outlook.update(ctx.delta);
    this.voices.update(ctx.delta);
    this.star.update(ctx.delta, single && this.opened);
  }

  // ------------------------------------------------------- bottles and voices --

  /** What happens to whoever has been asked for, one thing after the other. */
  private serve(ctx: FrameContext): void {
    const { chosen, cellar } = this;
    if (chosen === null || this.round) return;
    const { place } = this.guests[chosen];
    if (place.kind !== 'single') return;
    const [stand] = cellar.stands;
    // The bottle comes over, and is set down beside the bird.
    const t = clamp((this.asked - 0.25) / 1.35, 0, 1);
    const s = t * t * (3 - 2 * t);
    this.spot.copy(place.at).lerp(this.probe.set(stand.x + 0.21, TABLE, stand.z + 0.16), s);
    this.spot.y += Math.sin(Math.PI * s) * 1.1;
    const open = this.asked - 2.1;
    this.ware.carry(chosen, this.spot, open);
    if (open <= 0 || this.opened) return;
    this.opened = true;
    this.sound.cork();
    this.sound.pluck(7, 0.25, 0.05);
    this.sound.pluck(9, 0.9, 0.04);
    this.spot.y += TALL + 0.05;
    this.star.fly(this.spot, this.sky);
    if (ctx.delta >= 0) this.voice(chosen, 0.5, 0.9);
  }

  // -------------------------------------------------------------- the animals --

  private seatOf(guest: Guest, out: Vector3): Vector3 {
    if (guest.seat === 0) return out.copy(guest.place.stand);
    const stand = this.cellar.stands[guest.seat - 1];
    return out.set(stand.x + (this.round ? 0 : -0.02), TABLE, stand.z - 0.04);
  }

  /** On the stand one is brought closer; and three to be guessed are all of a size. */
  private larger(guest: Guest): number {
    if (guest.seat === 0) return 1;
    return this.round
      ? Math.min(1.15, 0.98 / guest.place.size)
      : Math.min(SERVED, 1.8 / guest.place.size);
  }

  private stand(ctx: FrameContext): void {
    const { camera, uniforms, chosen, round, cellar } = this;
    const { candles } = this.ware;
    const reveal = uniforms.uReveal.value;
    const tone = uniforms.uOutTone.value;
    const now = performance.now();
    const eye = camera.position;

    this.guests.forEach((guest, i) => {
      const { creature, place } = guest;
      this.ware.flare(
        i,
        chosen === i ? clamp(this.asked * 2, 0, 1) * 0.55 : this.eight && i < HALF ? 0.3 : 0
      );
      if (!creature) return;
      this.seatOf(guest, this.spot);
      const ahead = eye.z - this.spot.z;
      // The hall is wider than the vault: from in there its sides are behind stone.
      const seen =
        ahead > -6 &&
        ahead < SIGHT &&
        (ahead > 0.25 || eye.z < cellar.arch) &&
        (this.spot.z > cellar.arch || eye.z < cellar.arch + 26);
      creature.object.visible = seen;
      if (!seen) {
        creature.update(ctx.time, ctx.delta, 0);
        return;
      }

      const asked = chosen === i || guest.seat > 0;
      const grown = this.larger(guest);
      creature.grown = grown;
      const far = this.spot.distanceTo(eye);
      const pixels = ((place.size * grown) / (far * 2 * this.pose.half)) * ctx.pixelHeight;
      const share = asked ? 1 : pixels > 210 ? 1 : pixels > 120 ? 0.6 : pixels > 60 ? 0.32 : 0.16;
      if (share !== guest.share) {
        guest.share = share;
        creature.detail = share;
      }

      // -- the light on it: its own candle, the one in the hand, and the gate --
      const candle = guest.seat > 0 ? candles[cellar.places.length + guest.seat - 1] : candles[i];
      const lit = Math.min(1.35, candle.lit);
      const hand = uniforms.uCarried.value / (2.6 + far * far * 0.2);
      this.air.setRGB(
        0.1 + lit * 1.04 + hand * 1.4,
        0.085 + lit * 0.83 + hand * 1.05,
        0.17 + lit * 0.54 + hand * 0.75
      );
      const gate = clamp(1 - (this.spot.z - cellar.gate) / 18, 0, 1);
      this.air.r += tone.r * gate * 0.7;
      this.air.g += tone.g * gate * 0.7;
      this.air.b += tone.b * gate * 0.7;
      if (round && this.answer === null) this.air.multiplyScalar(guest.seat > 0 ? 0.16 : 1);
      this.probe
        .copy(this.spot)
        .setY(this.spot.y + place.size * 0.55)
        .project(camera);
      creature.light = Math.max(
        0.1,
        besideType(this.probe.x, this.probe.y, this.narrow, this.foot)
      );
      creature.air = this.air;
      creature.haze(this.mist, 1 - Math.exp(-far * 0.011));
      this.lamp
        .copy(candle.at)
        .setY(candle.at.y + FLAME + 0.35)
        .sub(this.spot);
      this.lamp.y -= place.size * 0.35;
      this.lamp.normalize().transformDirection(camera.matrixWorldInverse);
      this.lamp.z += 0.55;
      this.lamp.y += 0.25;
      creature.lamp = this.lamp;

      creature.wake =
        round && this.answer === null
          ? 0
          : lit > 0.24 && ahead < 21 && (chosen === null || asked || lit > 0.5)
            ? 1
            : 0;
      if (chosen === i || guest.seat > 0) creature.face(camera, ctx.time, ctx.delta * 2, 0.3);
      else creature.face(camera, ctx.time, ctx.delta, 0.34);

      creature.voice =
        this.song?.by === i
          ? loudness(this.song.score, (now - this.song.from) / 1000 - 0.04)
          : asked && !round
            ? 0
            : Math.max(0, Math.sin(ctx.time * 0.8 + i * 2.3) - 0.86) * 2.6;
      creature.update(ctx.time, ctx.delta, reveal);
      creature.object.position.set(this.spot.x, this.spot.y - place.drop * grown, this.spot.z);
    });
  }

  // ---------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    this.handled();
    const hit = this.under(ndc);
    if (this.round) {
      if (this.answer !== null) this.deal(false);
      else if (hit !== null && this.guests[hit].seat > 0) this.settle(hit);
      return;
    }
    if (hit !== null && hit !== this.chosen) {
      this.eight = false;
      this.call(hit);
    } else if (this.chosen !== null) this.release();
    else if (this.hall) {
      // Round the hall, to wherever the hand points; behind one is the way back.
      this.bearing += Math.atan((ndc.x - 0.13) * this.pose.half * this.camera.aspect) * 1.1;
      if (Math.abs(this.bearing) > 2.3) {
        this.wanted = this.cellar.arch + 9;
        this.bearing = 0;
      }
    } else {
      this.eight = false;
      this.wanted -= 8.5;
      if (this.wanted < this.cellar.arch + 4) this.wanted = this.end;
    }
  }

  /** Whose animal, or cask, or bottles a finger is on. */
  private under(ndc: Vector2): number | null {
    const { camera } = this;
    const eye = camera.position;
    let best = 1.25;
    let found: number | null = null;
    this.guests.forEach((guest, i) => {
      const { creature, place } = guest;
      if (creature && !creature.object.visible) return;
      this.seatOf(guest, this.spot);
      const ahead = eye.z - this.spot.z;
      if (ahead > 24 || (ahead < 0.3 && eye.z > this.cellar.arch)) return;
      if (this.spot.z < this.cellar.arch && eye.z > this.cellar.arch + 3) return;
      let off = creature ? creature.hit(ndc.x, ndc.y, camera) : Infinity;
      if (guest.seat === 0) {
        const wide = place.kind === 'cask' ? place.scale * (LONG + WIDE) * 0.27 : 0.3;
        this.probe.copy(place.at);
        this.probe.y += place.kind === 'cask' ? (place.scale * WIDE) / 2 : TALL / 2;
        const size = wide / (this.probe.distanceTo(eye) * this.pose.half);
        this.probe.project(camera);
        if (this.probe.z < 1)
          off = Math.min(
            off,
            Math.hypot((this.probe.x - ndc.x) * camera.aspect, this.probe.y - ndc.y) / size
          );
      }
      // Of two in one line, the nearer.
      const reach = off + ahead * 0.012;
      if (reach < best) {
        best = reach;
        found = i;
      }
    });
    return found;
  }

  private call(index: number): void {
    this.release();
    this.called = this.called || this.touched;
    if (this.touched && this.cellar.places[index].kind === 'single') this.opening = true;
    this.chosen = index;
    this.asked = 0;
    this.opened = false;
    const guest = this.guests[index];
    const { place } = guest;
    if (place.scientific) speciesSelection.set(place.name);
    this.pace = 0;
    if (place.kind === 'single') {
      this.wanted = this.end;
      this.bearing = 0;
      if (place.once) this.outlook.turn(place.once.hour);
      this.move(guest, 1);
      this.sound.clink(1.55);
      return;
    }
    this.wanted = clamp(place.stand.z + 4, this.end, this.door);
    // -- the voices, each to its own hour --
    const from = this.probe.copy(place.at);
    from.y += place.kind === 'cask' ? place.scale * WIDE : TALL;
    const over = this.spot.copy(place.stand);
    over.y += place.size * 0.42;
    const side = Math.sign(place.stand.x);
    const bearing = side * MathUtils.lerp(0.62, 0.42, this.narrow);
    const across = this.lamp.set(Math.cos(bearing), 0, Math.sin(bearing));
    const inner = place.size * 0.66 + 0.24;
    this.outer = this.voices.rise(from, over, across, inner, place.hourly) + 0.12;
    if (place.kind === 'cask') this.sound.knock(place.scale);
    else this.sound.clink();
    // One string for every hour it was heard in.
    place.hourly.forEach((count, hour) => {
      if (count > 0)
        this.sound.pluck(
          hour < 12 ? hour >> 2 : 5 - ((hour - 12) >> 2),
          0.35 + hour * 0.055,
          0.026
        );
    });
    this.voice(index, 0.7, 0.85);
  }

  /** To a stand, or home again: the marks of it cross the hall. */
  private move(guest: Guest, seat: number): void {
    const { creature } = guest;
    if (!creature || guest.seat === seat) return;
    const from = this.seatOf(guest, new Vector3()).setY(
      guest.place.stand.y + guest.place.size * 0.4
    );
    guest.seat = seat;
    const there = Math.abs(from.z - this.pose.z) < 20;
    creature.setSources([there ? from : new Vector3(0, 0.4, this.cellar.hall + 1)]);
    creature.cut(0, seat > 0 && !this.round ? 1 : 0);
    creature.form = 1;
  }

  private release(): void {
    this.silence();
    this.voices.release();
    if (this.chosen === null) return;
    const guest = this.guests[this.chosen];
    this.chosen = null;
    if (guest.place.kind === 'single') {
      this.ware.carry(null, this.spot, 0);
      this.outlook.turn(OUTSIDE);
      this.move(guest, 0);
    }
    this.walked = this.pose.z;
    this.wanted = this.pose.z;
  }

  // -------------------------------------------------------- the blind tasting --

  private deal(first: boolean): void {
    if (first) this.score.right = this.score.of = 0;
    this.eight = false;
    this.empty();
    const round = this.tasting.deal();
    this.round = round;
    this.answer = null;
    this.asked = 0;
    this.wanted = this.end;
    this.outlook.turn(19.75);
    round.guests.forEach((index, seat) => this.move(this.guests[index], seat + 1));
    this.sound.clink(0.4);
    this.voice(round.singer, 1.7, 1);
  }

  private settle(index: number): void {
    const { round } = this;
    if (!round || this.answer !== null) return;
    this.answer = index;
    this.asked = 0;
    this.score.of += 1;
    const right = index === round.singer;
    if (right) this.score.right += 1;
    speciesSelection.set(this.guests[round.singer].place.name);
    (right ? [5, 7, 9] : [3, 1]).forEach((note, i) => this.sound.pluck(note, i * 0.13, 0.07));
    const seat = this.guests[round.singer].seat - 1;
    const stand = this.cellar.stands[seat];
    // Every voice of the one that sang, over its head.
    const { place } = this.guests[round.singer];
    this.voices.rise(
      this.probe.set(stand.x, TABLE, stand.z),
      this.spot.set(stand.x, TABLE + place.size * 0.42, stand.z),
      this.lamp.set(1, 0, 0),
      Math.min(0.62, place.size * 0.5 + 0.1),
      place.hourly.map(count => Math.ceil(count / 4))
    );
    if (!right) this.voice(round.singer, 0.5, 0.8);
  }

  /** Off the stands, all three. */
  private empty(): void {
    this.silence();
    this.voices.release();
    for (const guest of this.guests) if (guest.seat > 0) this.move(guest, 0);
  }

  private leave(): void {
    this.eight = false;
    if (!this.round) return;
    this.empty();
    this.round = null;
    this.answer = null;
    this.outlook.turn(OUTSIDE);
    this.walked = this.pose.z;
  }

  // --------------------------------------------------------------- the sound --

  private voice(index: number, after: number, level: number): void {
    const score = SONGS[this.guests[index].place.scientific ?? ''];
    if (!score) return;
    this.silence();
    this.song = { score, from: performance.now() + after * 1000, by: index };
    const room = this.sound.room();
    if (!room) return;
    const wait = window.setTimeout(() => {
      const gain = room.context.createGain();
      gain.gain.value = level;
      gain.connect(room.into);
      this.hush.push(sing(room.context, gain, score));
    }, after * 1000);
    this.hush.push(() => window.clearTimeout(wait));
    this.ambience?.duck(after + score.length + 0.8, 0.3);
  }

  private silence(): void {
    for (const stop of this.hush) stop();
    this.hush = [];
    this.song = null;
  }

  // --------------------------------------------------------------- the words --

  private write(ctx: FrameContext): void {
    this.labels.length = 0;
    if (this.uniforms.uReveal.value < 0.7) return;
    const { camera, chosen, round, cellar } = this;
    const put = (at: Vector3, text: string, strong: boolean): boolean => {
      this.probe.copy(at).project(camera);
      if (this.probe.z > 1) return false;
      if (besideType(this.probe.x, this.probe.y, this.narrow, this.foot) < 0.5) return false;
      const x = (this.probe.x + 1) / 2;
      const y = (1 - this.probe.y) / 2;
      if (x < 0.02 || x > 0.98 || y < 0.03 || y > 0.97) return false;
      // Capitals set wide: half of one is about this many pixels.
      const half = text.length * 4.7 + 8;
      const near = this.labels.some(
        other =>
          Math.abs(other.x - x) * ctx.width < half + other.text.length * 4.7 &&
          Math.abs(other.y - y) * ctx.height < 22
      );
      if (!near) this.labels.push({ text, x, y, strong });
      return !near;
    };
    const head = (guest: Guest, more = 0.1): Vector3 => {
      this.seatOf(guest, this.spot);
      this.spot.y +=
        (guest.creature?.height ?? TALL) * this.larger(guest) - guest.place.drop + more;
      return this.spot;
    };

    if (round) {
      // All three or it would be no game: the middle one hangs lower, to leave them room.
      if (this.asked > 1.2 || this.answer !== null)
        for (const index of round.guests) {
          const guest = this.guests[index];
          const lower = guest.seat === 1 ? 0.2 : 0;
          this.seatOf(guest, this.probe).setY(TABLE - 0.2 - lower).z += 0.34;
          this.probe.project(camera);
          this.labels.push({
            text: guest.place.name,
            x: (this.probe.x + 1) / 2,
            y: (1 - this.probe.y) / 2,
            strong: this.answer !== null && index === round.singer,
          });
        }
      return;
    }
    if (chosen !== null) {
      const guest = this.guests[chosen];
      const { place } = guest;
      if (this.asked < 1.1) return;
      if (place.once) {
        // Beside its bottle, the minute it was filled.
        const [stand] = this.cellar.stands;
        if (this.asked > 2.4)
          put(
            this.probe.set(stand.x + 0.6, TABLE + TALL * 0.5, stand.z + 0.16),
            clock(place.once.hour),
            true
          );
        return;
      }
      // The hours round the half round.
      const side = Math.sign(place.stand.x);
      const bearing = side * MathUtils.lerp(0.62, 0.42, this.narrow);
      for (const hour of [0, 6, 12, 18, 24]) {
        const turn = Math.PI * (1 - hour / 24);
        const r = hour % 24 === 0 ? place.size * 0.66 + 0.24 : this.outer + 0.08;
        this.spot.copy(place.stand);
        this.spot.x += Math.cos(turn) * r * Math.cos(bearing);
        this.spot.z += Math.cos(turn) * r * Math.sin(bearing);
        this.spot.y += place.size * 0.42 + Math.sin(turn) * r - (hour % 24 === 0 ? 0.13 : 0);
        put(this.spot, `${hour} h`, false);
      }
      return;
    }

    // The strips of brass, as one comes up to them.
    for (const mark of cellar.marks) {
      const ahead = camera.position.z - mark.z;
      if (ahead < 2.4 || ahead > 13) continue;
      put(this.spot.set(0, 0.06, mark.z), SHARES[mark.share], true);
    }
    // And whoever is near enough to be told apart, by name.
    const near = this.guests
      .filter(({ place, creature }) => {
        const ahead = camera.position.z - place.stand.z;
        const inside = place.kind === 'single';
        return (
          (creature?.object.visible ?? true) &&
          ahead > 1.6 &&
          ahead < (inside ? 14 : 9.5) &&
          (!inside || camera.position.z < cellar.arch + 1)
        );
      })
      .sort((a, b) => b.place.stand.z - a.place.stand.z);
    let left = this.narrow > 0.5 ? 3 : 6;
    for (const guest of near) {
      if (put(head(guest), guest.place.name, false)) left -= 1;
      if (left === 0) break;
    }
  }

  private refreshReadout(): void {
    const key = `${this.zone}-${this.chosen}-${this.round?.singer}-${this.answer}-${this.eight}-${this.called}-${this.opening}-${this.score.of}-${this.narrow > 0.5}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = this.round
      ? this.blindReadout(this.round)
      : this.chosen !== null
        ? this.placeReadout(this.guests[this.chosen].place)
        : this.wayReadout();
  }

  /** How many of the brass strips are behind, and past the last of them the hall. */
  private get zone(): number {
    if (this.eight) return 1;
    // Where one is going and not every stretch on the way: a ride is one title.
    if (this.wanted < this.cellar.arch + 3) return 4;
    return this.cellar.marks.filter(mark => this.wanted < mark.z + 1.5).length;
  }

  private chapterFrame(): Readout {
    return {
      source:
        '119 espèces · BirdNET · 8 pièges photo, 4 enregistreurs · chants imités au synthétiseur',
      legend: [],
      labels: this.labels,
      accent: PALETTE.gold,
      modes: [
        { id: 'eight', label: 'Les huit', active: this.eight },
        {
          id: 'once',
          label: 'Une seule fois',
          active: !this.round && (this.zone === 4 || (this.chosen ?? 0) >= FIRST_SINGLE),
        },
        { id: 'blind', label: 'À l’aveugle', active: this.round !== null },
      ],
      hint: this.hint,
    };
  }

  /** What there is to do next, for a hand that has done nothing yet, or one thing. */
  private get hint(): Readout['hint'] {
    if (this.chosen !== null || this.round) return null;
    if (this.zone === 4) {
      if (this.opening) return null;
      return this.narrow > 0.5
        ? { gesture: 'drag', text: 'Faites tourner la salle' }
        : { gesture: 'tap', text: 'Touchez un oiseau' };
    }
    if (!this.called) return undefined;
    return this.zone === 0 ? { gesture: 'tap', text: 'Touchez le fond de la cave' } : null;
  }

  /** What the cellar says for itself, as one walks down it. */
  private wayReadout(): Readout {
    const { zone } = this;
    const all = atlas.meta.total.toLocaleString('fr-FR');
    const [title, body, stats] = WAY[zone](all);
    return { ...this.chapterFrame(), eyebrow: 'Chapitre VII', title, body, stats };
  }

  private placeReadout(place: Place): Readout {
    const { count, once } = place;
    const rank = `${place.index + 1} / ${this.cellar.places.length}`;
    if (once) {
      return {
        ...this.chapterFrame(),
        eyebrow: `Une seule fois · ${place.scientific}`,
        title: place.name,
        body: `Entendu une seule fois, le ${formatDay(atlas.days[once.day].date)} à ${clock(once.hour)}.`,
        stats: [
          { label: 'Voix', value: '1' },
          { label: 'Confiance BirdNET', value: once.sure.toFixed(2).replace('.', ',') },
          { label: 'En vin', value: '0,75 l' },
        ],
      };
    }
    const litres = count * LITRES;
    const wine =
      litres < 10
        ? `${litres.toFixed(1).replace('.', ',').replace(',0', '')} l`
        : `${Math.round(litres)} l`;
    const peak = place.hourly.indexOf(Math.max(...place.hourly));
    return {
      ...this.chapterFrame(),
      eyebrow: place.scientific ?? undefined,
      title: place.name,
      body: place.seen
        ? `${count} photos, ${count} bouteilles.`
        : place.kind === 'cask'
          ? `${count} voix, donc ${count} bouteilles : un tonneau de ${Math.round(litres)} litres.`
          : `${count} voix, donc ${count} bouteilles.`,
      stats: [
        { label: 'Rang', value: rank },
        { label: 'En vin', value: wine },
        ...(count > 6 ? [{ label: 'Heure de pointe', value: formatHour(peak) }] : []),
      ],
    };
  }

  private blindReadout(round: Round): Readout {
    const { answer, score } = this;
    const singer = this.guests[round.singer].place.name;
    const right = answer === round.singer;
    return {
      ...this.chapterFrame(),
      eyebrow: 'Dégustation à l’aveugle',
      title: answer === null ? 'Qui chante ?' : singer,
      body:
        answer === null
          ? 'Trois ombres, une seule voix. Touchez celle que vous entendez.'
          : right
            ? 'Bien entendu ! Touchez pour la suivante.'
            : 'Raté cette fois. Touchez pour la suivante.',
      stats: score.of > 0 ? [{ label: 'Reconnus', value: `${score.right} / ${score.of}` }] : [],
      hint: null,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.silence();
    this.sound.dispose();
    for (const { creature } of this.guests) creature?.dispose();
    this.outlook.dispose();
    this.glow.dispose();
    super.dispose();
  }
}

/** The first of those heard once, in the order of the cellar. */
const FIRST_SINGLE = 90;

const SHARES: Record<number, string> = {
  0.5: 'La moitié des voix',
  0.75: 'Les trois quarts',
  0.9: 'Neuf voix sur dix',
};

/** 3.07 is four minutes past three. */
function clock(hour: number): string {
  const minutes = Math.round(hour * 60);
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

type Words = [title: string, body: string, stats: { label: string; value: string }[]];

/** Said at the door, past each strip of brass, and in the hall. */
const WAY: ((all: string) => Words)[] = [
  all => [
    'La traîne',
    'Dans cette cave, une voix est une bouteille. Huit tonneaux en gardent la moitié.',
    [
      { label: 'Voix', value: all },
      { label: 'Espèces', value: '119' },
      { label: 'Une seule fois', value: '29' },
    ],
  ],
  all => [
    'Les huit',
    'Huit espèces ont rempli la moitié de la cave. Les cent onze autres se partagent le reste.',
    [
      { label: 'Voix', value: all },
      { label: 'Les huit', value: '52 %' },
    ],
  ],
  () => [
    'Les trois quarts',
    'Douze tonneaux de plus, et les trois quarts des voix sont derrière vous.',
    [
      { label: 'Espèces', value: '20 / 119' },
      { label: 'Voix', value: '75 %' },
    ],
  ],
  () => [
    'Neuf voix sur dix',
    'Restent quatre-vingts espèces, et quelques bouteilles pour chacune.',
    [
      { label: 'Espèces', value: '39 / 119' },
      { label: 'Voix', value: '90 %' },
    ],
  ],
  () => [
    'Une seule fois',
    'Vingt-neuf oiseaux, une bouteille chacun. Touchez-en un : on l’ouvre.',
    [
      { label: 'Espèces', value: '24 %' },
      { label: 'Voix', value: '1 %' },
    ],
  ],
];
