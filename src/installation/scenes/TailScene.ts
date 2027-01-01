import { Color, MathUtils, Vector3, type Vector2 } from 'three';
import { atlas, formatDay, formatHour, VOICES } from '../data/atlas';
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
import { Glasses, levelOf, row, type Setting, THREE, wineOf } from './glassware';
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
/** How many fill half of the cellar, and have a glass each. */
const HALF = 8;
/** Past this a creature is a mark in the dark, and is not drawn. */
const SIGHT = 34;
/** How much larger one is on the board than on its ledge. */
const SERVED = 1.3;
/** How tall the glasses are: to play on, to guess from, and to drink from. */
const TALLEST = { eight: 0.88, blind: 1.3, once: 0.62 };
/** And whoever sits on the rim of one, or stands in it. */
const ABOVE = { eight: 0.46, blind: 0.6 };
const WITHIN = 0.4;
/** How long a finger rests on a glass before its bird answers, in seconds. */
const PATIENCE = 0.3;
/** Seconds it is silent before it answers again, the finger still there. */
const BREATH = 1.1;
/** When the bottle of one heard once is set down, opened, leant over, and empty. */
const POURED = { down: 1.35, open: 1.55, lean: 1.85, runs: 2.4, stops: 3.5, back: 4.1 };

/** With nobody there: a walk in, a cask, the glasses, the hall, one of the twenty-nine. */
type Step = 'walk' | 'cask' | 'glasses' | 'hall' | 'single';
const PROGRAMME: [step: Step, seconds: number][] = [
  ['walk', 9],
  ['cask', 9],
  ['glasses', 15],
  ['hall', 6],
  ['single', 13],
];
/** What the glasses play by themselves, and how long a note of it is. */
const TUNE = [0, 2, 4, 5, 7, 5, 4, 2, 1, 3, 5, 6, 7, 4, 2, 0];
const BEAT = 0.66;
/** Of the twenty-nine, those the programme calls, in turn. */
const CALLED = [
  'Tadorna ferruginea',
  'Fringilla montifringilla',
  'Dryocopus martius',
  'Ardea purpurea',
];

/** On its own ledge; on the board; on the rim of a glass, or in the wine. */
type Where = 'home' | 'board' | 'rim' | 'well';

interface Guest {
  place: Place;
  creature: Creature | null;
  where: Where;
  /** Which glass, for one that has one. */
  cup: number;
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
 * board by the gate, its bottle is poured into a glass, and its one voice goes up
 * out of the wine and over the vineyard, at the minute it was heard.
 *
 * The eight who fill half of the cellar have a glass each there, filled by the same
 * measure, and glasses filled by measure are an instrument: a finger round the rim,
 * and the wine shakes, the glass sounds, and the bird on it answers. In the blind
 * tasting there are three, and the birds are shadows in the wine.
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
  private readonly glasses: Glasses;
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
  /** Its voice is out of the glass. */
  private risen = false;
  /** The eight glasses are out, and whose bird was asked for last. */
  private playing = false;
  private soloist: number | null = null;
  /** Which glass each finger is on, and for how long it has been. */
  private readonly fingers = new Map<number, { cup: number; since: number; rest: number }>();
  private note = -1;
  private round: Round | null = null;
  private answer: number | null = null;
  /** When the one to be guessed sings again, in seconds since the glasses came. */
  private encore = 0;
  private readonly score = { right: 0, of: 0 };
  private touched = false;
  private called = false;
  /** Whether one of the twenty-nine has been opened by a hand. */
  private opening = false;
  private played = false;
  private step = 0;
  private lap = 0;
  private rested = 0;
  private since = 0;
  private outer = 1;
  /** How far the camera still has to go. */
  private distance = 0;
  /** How much room a name takes, and what has been measured already. */
  private measure = (text: string, _strong: boolean): [number, number] => [text.length * 9.4, 16];
  private readonly widths = new Map<string, number>();
  /** Of the candles on the board: how much of each is there, and how tall it is. */
  private readonly ways = [0, 1, 2].map(() => ({ up: 1, tall: 1 }));

  private narrow = 0;
  private foot = -0.24;
  private ambience: Ambience | null = null;
  private readonly sound = new CellarSound(() => this.ambience);
  /** Who is singing, since when, and how to have them stop. */
  private readonly songs = new Map<number, { score: Song; from: number; stop: () => void }>();
  private nextDrip = 3;

  /** Across the board: where the glass, the bottle and the candle of one heard once go. */
  private readonly served = { glass: 0.55, bottle: 0.93, candle: -0.85 };
  private readonly flame = new Vector3();
  private readonly rest = new Vector3();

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
    this.glasses = new Glasses(cellar, this.uniforms, this.touch.uHalfHeight);
    this.tasting = new Tasting(cellar.places);
    this.sky.set(3.0, 5.3, cellar.gate - 10);
    this.guests = cellar.places.map(place => ({
      place,
      creature: place.scientific ? this.model(place, place.scientific) : null,
      where: 'home',
      cup: 0,
      share: 1,
    }));
    this.scene.add(
      createWalls(this.uniforms, cellar, this.outlook),
      this.ware.object,
      createMotes(this.uniforms, cellar, this.touch.uHalfHeight),
      this.voices.object,
      this.star.object,
      this.glasses.object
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
    this.playing = false;
    this.soloist = null;
    this.fingers.clear();
    this.touched = false;
    this.called = false;
    this.opening = false;
    this.played = false;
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
      guest.where = 'home';
      guest.creature?.cut(1, 0);
    }
    this.one(null);
    this.glasses.cut();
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
    this.play(ctx);
    this.glasses.update(ctx.delta);
    this.stand(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // ------------------------------------------------------------- the evening --

  setMode(id: string): void {
    this.handled();
    const { round, playing } = this;
    const inHall = this.hall;
    const alone = this.chosen === null;
    this.release();
    if (id === 'blind') {
      if (round && this.answer === null) this.leave();
      else this.deal(!round);
      return;
    }
    this.leave();
    if (id === 'eight' && !playing) this.bring();
    else if (id === 'once') {
      const back = inHall && !round && !playing && alone;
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

  /** Whether one is standing before the glasses, and is not to be walked about. */
  private get seated(): boolean {
    return this.round !== null || this.playing;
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
      if (this.chosen === null && !this.seated) {
        this.wanted += drag.y * 13;
        this.bearing -= drag.x * MathUtils.lerp(1.1, 0.8, this.narrow);
      }
    }
    const wheel = pointer.consumeWheel();
    if (wheel !== 0 && this.chosen === null && !this.seated) {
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
      !this.seated &&
      this.rested > 3.5
    ) {
      // Left alone in the hall, one looks about.
      this.bearing = damp(this.bearing, -Math.sin((this.rested - 3.5) * 0.17) * 1.05, 0.8, delta);
    }

    if (this.touched) {
      if (this.rested > LINGER + (this.round ? 25 : 0)) {
        this.release();
        this.leave();
        this.touched = false;
        this.called = false;
        this.opening = false;
        this.played = false;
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
    this.leave();
    this.bearing = 0;
    if (next === 'walk') {
      this.wanted = this.door;
      this.lap += 1;
    } else if (next === 'cask') this.call(this.lap % HALF);
    else if (next === 'glasses') this.bring();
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
      // On a tall panel the title stands higher, and would stand in the nearest candle.
      pitch: -Math.atan((above - 0.05) * base) - (this.standing ? 0.045 : 0),
      half: base,
    };
    // Coming out under the dome, one looks up a little; on a tall panel down, or the
    // candles of the ledge would stand behind the title.
    const inside = clamp((cellar.arch + 2 - this.walked) / 5, 0, 1);
    goal.pitch += inside * (this.standing ? -0.035 : 0.05);

    if (this.chosen !== null && !this.round) this.closeUp(goal, base, aside, above);
    else if (this.playing) {
      // All eight of them, between the type and the chapters.
      const [middle] = cellar.stands;
      const across = base * camera.aspect * MathUtils.lerp(0.455, 0.965, narrow);
      const d = Math.max(4.4, 1.86 / across);
      const at = MathUtils.lerp(0.09, this.standing ? 0.34 : 0.2, narrow);
      goal.z = middle.z + d;
      goal.y = 1.98;
      goal.heading = this.toward(0, MathUtils.lerp(0.125, 0, narrow), base);
      goal.pitch = Math.atan((1.76 - goal.y) / d) - Math.atan(at * base);
    } else if (this.round) {
      const [middle] = cellar.stands;
      const wide = MathUtils.lerp(3.9, 3.3, narrow);
      const d = Math.max(
        4.9,
        wide / 2 / (base * camera.aspect * MathUtils.lerp(0.56, 0.95, narrow))
      );
      goal.z = middle.z + d;
      goal.y = 1.95;
      goal.heading = this.toward(0, aside * 0.75, base);
      goal.pitch = Math.atan((1.86 - goal.y) / d) - Math.atan(above * base);
    }

    // The last of the way is eased; a long one is ridden along the vault.
    const far = Math.abs(goal.z - pose.z);
    this.distance = far;
    const rate = this.posed ? 2.3 : 1e4;
    this.posed = true;
    pose.x = damp(pose.x, far > 9 ? 0 : goal.x, rate, ctx.delta);
    pose.y = damp(pose.y, goal.y, rate, ctx.delta);
    if (this.chosen === null && !this.seated && far < 3)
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
    if (this.chosen !== null || this.seated) this.walked = pose.z;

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
      const { bottle, candle } = this.served;
      const size = Math.max(0.75, place.size * this.larger(guest));
      // From the board to the head of it, clear of the type above and below; and from
      // the candle to the bottle, clear of it on either side.
      const clear = MathUtils.lerp(0.72, this.standing ? 0.4 : 0.5, narrow);
      const half = (bottle - candle) / 2 + 0.12;
      const room = base * camera.aspect * MathUtils.lerp(0.405, 0.95, narrow);
      const d = Math.max(3.1, (size + 0.35) / (2 * base * clear), half / room);
      const at = MathUtils.lerp(0.055, this.standing ? 0.4 : 0.3, narrow);
      goal.z = stand.z + d;
      goal.y = 1.62;
      goal.heading = this.toward(Math.atan((bottle + candle) / 2 / d), aside * 1.15, base);
      goal.pitch = Math.atan((TABLE + size * 0.5 - goal.y) / d) - Math.atan(at * base);
      return;
    }
    const side = Math.sign(place.stand.x);
    // With room over the highest of them for the hour.
    const top = place.stand.y + place.size * 0.5 + this.outer + 0.24;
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
        // Of the three on the board, the first is for whoever is called there alone.
        const alone = i === places.length;
        high = 0.85;
        if (this.seated) high = alone ? 0 : !round ? 0.9 : this.answer === null ? 0.5 : 1.1;
        else if (single) high = alone ? 1.25 : 0.3;
      } else if (round) high = 0.16;
      else if (this.playing) high = 0.34;
      else if (chosen !== null) high = i === chosen && !single ? 1.35 : single ? 0.26 : 0.3;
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
    const first = places.length;
    const [{ z }] = cellar.stands;
    uniforms.uStands.value.forEach((stand, i) => {
      const { at, lit } = candles[first + i];
      const way = this.ways[i];
      const side = i === 1 ? -1 : 1;
      // Before the eight, two stumps low down between the stems; between the three, one
      // on either side of the middle; and for one called alone, nothing but its own.
      const x = i === 0 ? this.served.candle : side * (round ? 0.59 : this.playing ? 0.91 : 2.08);
      const off = i === 0 ? 0.1 : round ? -0.24 : this.playing ? 0.34 : 0.1;
      const tall = this.playing ? 0.34 : 1;
      const wanted = i === 0 ? !this.seated : this.seated || chosen === null;
      // One that has far to go is put out, and lit again where it belongs.
      const there = Math.abs(at.x - x) < 0.5 && Math.abs(at.z - z - off) < 0.1;
      way.up = damp(way.up, wanted && there ? 1 : 0, 7, ctx.delta);
      if (!there && way.up < 0.03) {
        this.flame.set(x, TABLE, z + off);
        way.tall = tall;
      } else this.flame.copy(at).setX(there ? damp(at.x, x, 5, ctx.delta) : at.x);
      this.ware.stand(first + i, this.flame, way.up, way.tall);
      stand.set(at.x, at.y + FLAME * way.tall - 0.08, at.z, lit * way.up);
    });
    this.ware.update();

    const reveal = damp(uniforms.uReveal.value, 1, 1.5, ctx.delta);
    uniforms.uReveal.value = reveal;
    uniforms.uTime.value = ctx.time;
    uniforms.uNarrow.value = this.narrow;
    uniforms.uLift.value = this.standing ? 0.22 : 0;
    uniforms.uCarried.value = damp(
      uniforms.uCarried.value,
      round && this.answer === null ? 0.3 : chosen !== null ? 0.62 : 0.5,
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
    const { chosen, cellar, glasses, served } = this;
    const { down, open, lean, runs, stops, back } = POURED;
    glasses.pour(null);
    if (chosen === null || this.round) return;
    const { place } = this.guests[chosen];
    if (place.kind !== 'single') return;
    const t = this.asked;
    const [{ z }] = cellar.stands;
    // The bottle comes over, and is set down on the far side of the glass.
    const s = smooth((t - 0.2) / (down - 0.2));
    this.rest.set(served.bottle, TABLE, z + 0.08);
    this.spot.copy(place.at).lerp(this.rest, s);
    this.spot.y += Math.sin(Math.PI * s) * 1.1;
    // Opened, it leans over until its mouth is above the wine, and comes back up.
    const over = smooth((t - lean) / (runs - lean)) * (1 - smooth((t - stops) / (back - stops)));
    const tilt = over * 1.74;
    const mouth = glasses.rim(0, this.lamp);
    mouth.x += 0.035;
    mouth.y += 0.1;
    if (over > 0)
      this.spot.lerp(
        this.probe.set(mouth.x + Math.sin(1.74) * TALL, mouth.y - Math.cos(1.74) * TALL, mouth.z),
        over
      );
    this.ware.carry(chosen, this.spot, t - open, tilt, this.rest);
    if (t > runs && t < stops + 0.1) {
      const { wine } = glasses.cups[0];
      glasses.pour(mouth, wine);
      glasses.fill(0, clamp((t - runs) / (stops - runs), 0, 1) * 0.52, true);
    }
    if (t <= open || this.opened) {
      if (t < stops || this.risen) return;
      this.risen = true;
      glasses.ask(0, 1);
      this.sound.ring(5);
      this.star.fly(glasses.face(0, this.spot), this.sky);
      if (ctx.delta >= 0) this.voice(chosen, 0.35, 0.9);
      return;
    }
    this.opened = true;
    this.sound.cork();
    this.sound.pourOut(runs - open, stops - runs);
  }

  // ------------------------------------------------------------- the glasses --

  /** The board laid for one: a glass, and room for a bottle and whoever is called. */
  private one(guest: Guest | null): void {
    const { served, narrow } = this;
    const reach = guest?.creature ? guest.creature.reach * this.larger(guest) : 0.4;
    const close = MathUtils.lerp(0.84, 0.78, narrow);
    served.glass = Math.max(0.3, reach * close) + 0.25;
    served.bottle = served.glass + 0.34;
    served.candle = -Math.max(0.32, reach * close) - 0.2;
    const hour = guest?.place.once?.hour ?? OUTSIDE;
    this.glasses.lay([
      { x: served.glass, z: 0.08, high: TALLEST.once, level: 0, wine: wineOf(lateness(hour)) },
    ]);
  }

  /** The eight glasses, and on the rim of each the bird that filled it. */
  private bring(): void {
    this.playing = true;
    this.soloist = null;
    this.fingers.clear();
    this.note = -1;
    this.asked = 0;
    this.pace = 0;
    this.wanted = this.end;
    this.bearing = 0;
    this.outlook.turn(19.75);
    const { guests, narrow } = this;
    const eight = guests.slice(0, HALF).map(({ place }) => place);
    const most = eight[0].count;
    // The darker the wine, the later in the day its bird is heard: of these eight,
    // from the one who stops soonest to the one who goes on longest.
    const late = eight.map(({ hourly }) => mean(hourly));
    const order = [...late].sort((a, b) => a - b);
    const high = MathUtils.lerp(TALLEST.eight, 1, narrow);
    const places = row(high, 0.455, MathUtils.lerp(0.07, 0.15, narrow));
    this.glasses.lay(
      eight.map(
        (place, i): Setting => ({
          ...places[i],
          high,
          level: levelOf(place.count / most),
          wine: wineOf(order.indexOf(late[i]) / (HALF - 1)),
        })
      )
    );
    eight.forEach((_, i) => this.move(guests[i], 'rim', i));
    this.sound.clink(0.3);
  }

  /** Fingers on the rims, or with nobody there the tune. */
  private play(ctx: FrameContext): void {
    const { glasses, camera, fingers, round } = this;
    if (round) {
      // All three of them shake alike until somebody has said which it is.
      const song = this.songs.get(round.singer);
      const loud = song ? loudness(song.score, (performance.now() - song.from) / 1000) : 0;
      round.guests.forEach((index, cup) => {
        const sounds = this.answer === null || index === round.singer;
        glasses.ask(cup, sounds ? clamp(loud * 0.7, 0, 0.8) : 0);
      });
      if (this.answer === null && this.asked > this.encore) this.again(round);
      return;
    }
    if (!this.playing) {
      if (this.risen && this.asked > POURED.stops + 1.6) glasses.ask(0, 0);
      return;
    }

    const held = new Array<number>(HALF).fill(0);
    for (const touch of ctx.pointer.touches.values()) {
      const cup = touch.down ? glasses.hit(touch.ndc, camera, ABOVE.eight) : null;
      const was = fingers.get(touch.id);
      if (cup === null) {
        fingers.delete(touch.id);
        continue;
      }
      this.handled();
      this.played = true;
      held[cup] = Math.max(held[cup], 0.62 + Math.min(0.38, touch.delta.length() * 9));
      if (was?.cup !== cup) {
        fingers.set(touch.id, { cup, since: 0, rest: 0 });
        this.sound.ring(cup);
        continue;
      }
      const before = was.since;
      was.since += ctx.delta;
      if (before < PATIENCE && was.since >= PATIENCE) this.solo(cup);
      // For as long as the glass is made to ring its bird answers, with a breath between.
      was.rest = this.songs.has(cup) ? 0 : was.rest + ctx.delta;
      if (was.since > PATIENCE && was.rest > BREATH) this.voice(cup, 0, 0.75, false);
    }

    if (!this.touched && this.asked > 3.2) {
      const t = (this.asked - 3.2) / BEAT;
      const note = Math.floor(t);
      const cup = TUNE[note % TUNE.length];
      if (t - note < 0.8) held[cup] = 0.85;
      if (note !== this.note) {
        this.note = note;
        this.sound.ring(cup);
        if (note % 4 === 0) this.solo(cup);
      }
    }
    held.forEach((value, i) => {
      // While its bird sings, the glass goes on by itself.
      const song = this.songs.get(i);
      const since = song ? (performance.now() - song.from) / 1000 : -1;
      const own = song && since > 0 ? 0.3 + 0.4 * loudness(song.score, since) : 0;
      glasses.ask(i, Math.max(value, own));
      this.sound.rub(i, value);
    });
  }

  /** The bird on a glass answers it. */
  private solo(cup: number): void {
    this.soloist = cup;
    speciesSelection.set(this.guests[cup].place.name);
    if (!this.songs.has(cup)) this.voice(cup, 0.15, 0.75, false);
  }

  /** The one to be guessed, once more. */
  private again({ singer }: Round): void {
    this.voice(singer, 0.1, 1);
    this.encore = this.asked + (this.songs.get(singer)?.score.length ?? 3) + 5;
  }

  // -------------------------------------------------------------- the animals --

  private seatOf({ where, cup, place }: Guest, out: Vector3): Vector3 {
    if (where === 'home') return out.copy(place.stand);
    if (where === 'rim') return this.glasses.rim(cup, out);
    if (where === 'well') return this.glasses.well(cup, out);
    return out.set(0, TABLE, this.cellar.stands[0].z - 0.04);
  }

  /** On the board one is brought closer; on a glass they are all of a size. */
  private larger({ where, place }: Guest): number {
    if (where === 'home') return 1;
    if (where === 'board') return Math.min(SERVED, 1.8 / place.size);
    if (where === 'well') return WITHIN / place.size;
    return (this.round ? ABOVE.blind : ABOVE.eight) / place.size;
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
      this.ware.flare(i, chosen === i ? clamp(this.asked * 2, 0, 1) : chosen !== null ? -0.85 : 0);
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

      const { where } = guest;
      const asked = chosen === i || where !== 'home';
      // In the wine it is a shadow, until somebody has said whose.
      const hidden = where === 'well' && !(this.answer === i && !this.right);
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
      const candle = where === 'home' ? candles[i] : candles[cellar.places.length];
      const lit = where === 'rim' ? 0.72 : where === 'well' ? 0.5 : Math.min(1.35, candle.lit);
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
      if (where === 'rim') {
        const sings = this.glasses.cups[guest.cup].sings;
        this.air.r += sings * 0.42;
        this.air.g += sings * 0.27;
        this.air.b += sings * 0.1;
        if (round) this.air.multiplyScalar(1.1);
      }
      if (hidden) this.air.setRGB(0.05, 0.014, 0.012);
      this.probe
        .copy(this.spot)
        .setY(this.spot.y + place.size * 0.55)
        .project(camera);
      // The glasses stand clear of the type already.
      creature.light =
        this.seated && where !== 'home'
          ? 1
          : Math.max(0.1, besideType(this.probe.x, this.probe.y, this.narrow, this.foot));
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

      const near = lit > 0.24 && ahead < 21 && (chosen === null || asked || lit > 0.5);
      creature.wake = !hidden && (where !== 'home' || near) ? 1 : 0;
      if (asked) creature.face(camera, ctx.time, ctx.delta * 2, 0.3);
      else creature.face(camera, ctx.time, ctx.delta, 0.34);

      const song = this.songs.get(i);
      creature.voice = song
        ? loudness(song.score, (now - song.from) / 1000 - 0.04) * (hidden ? 0 : 1)
        : asked
          ? 0
          : Math.max(0, Math.sin(ctx.time * 0.8 + i * 2.3) - 0.86) * 2.6;
      creature.update(ctx.time, ctx.delta, reveal);
      // A tail that hangs below the perch would come out through the bottom of a glass.
      const hangs = Math.min(place.drop * grown, guest.where === 'well' ? 0.02 : Infinity);
      creature.object.position.set(this.spot.x, this.spot.y - hangs, this.spot.z);
    });
  }

  // ---------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    this.handled();
    if (this.round) {
      const cup = this.glasses.hit(ndc, this.camera, ABOVE.blind);
      if (this.answer !== null) this.deal(false);
      else if (cup !== null) this.settle(this.round.guests[cup]);
      return;
    }
    if (this.playing) {
      // One touch on a glass is enough for its bird; beside them, one leaves them be,
      // unless one is still on the way there and has only missed.
      const cup = this.glasses.hit(ndc, this.camera, ABOVE.eight);
      if (cup === null) {
        if (this.distance < 0.6) this.leave();
      } else {
        if (!this.fingers.size) this.sound.ring(cup);
        this.played = true;
        this.glasses.strike(cup);
        this.solo(cup);
      }
      return;
    }
    const hit = this.under(ndc);
    if (hit !== null && hit !== this.chosen) {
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
      if (guest.where === 'home') {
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
    this.risen = false;
    const guest = this.guests[index];
    const { place } = guest;
    if (place.scientific) speciesSelection.set(place.name);
    this.pace = 0;
    if (place.kind === 'single') {
      this.wanted = this.end;
      this.bearing = 0;
      if (place.once) this.outlook.turn(place.once.hour);
      this.move(guest, 'board');
      this.one(guest);
      this.sound.clink(POURED.down);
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

  /** To the board, or home again: the marks of it cross the hall. */
  private move(guest: Guest, where: Where, cup = 0): void {
    const { creature } = guest;
    if (!creature || (guest.where === where && guest.cup === cup)) return;
    const from = this.seatOf(guest, new Vector3());
    if (guest.where !== 'well') from.y += guest.place.size * this.larger(guest) * 0.4;
    guest.where = where;
    guest.cup = cup;
    const there = Math.abs(from.z - this.pose.z) < 20;
    // Whoever comes to a glass comes up out of it.
    const out = where === 'rim' || where === 'well' ? this.glasses.well(cup, new Vector3()) : null;
    creature.setSources([there ? from : (out ?? new Vector3(0, 0.4, this.cellar.hall + 1))]);
    creature.cut(0, where === 'board' || where === 'rim' ? 1 : 0);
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
      this.move(guest, 'home');
      this.one(null);
    }
    this.walked = this.pose.z;
    this.wanted = this.pose.z;
  }

  // -------------------------------------------------------- the blind tasting --

  private deal(first: boolean): void {
    if (first) this.score.right = this.score.of = 0;
    this.empty();
    const round = this.tasting.deal();
    this.round = round;
    this.answer = null;
    this.asked = 0;
    this.wanted = this.end;
    this.outlook.turn(19.75);
    this.glasses.lay(
      THREE.map((at, i) => ({
        ...at,
        high: TALLEST.blind,
        level: 0.7,
        wine: wineOf([0.16, 0.74, 0.5][i]),
      }))
    );
    round.guests.forEach((index, cup) => this.move(this.guests[index], 'well', cup));
    this.sound.clink(0.4);
    const wait = first ? 1.9 : 1.2;
    this.voice(round.singer, wait, 1);
    this.encore = wait + (SONGS[this.guests[round.singer].place.scientific ?? '']?.length ?? 3) + 5;
  }

  private get right(): boolean {
    return this.round !== null && this.answer === this.round.singer;
  }

  private settle(index: number): void {
    const { round, glasses } = this;
    if (!round || this.answer !== null) return;
    this.answer = index;
    this.asked = 0;
    this.score.of += 1;
    const { right } = this;
    if (right) this.score.right += 1;
    speciesSelection.set(this.guests[round.singer].place.name);
    (right ? [5, 7, 9] : [3, 1]).forEach((note, i) => this.sound.pluck(note, i * 0.13, 0.07));
    // The one that sang comes up out of the wine and sits on the rim; a glass that was
    // touched for nothing runs empty, and there its bird stands.
    const cup = round.guests.indexOf(round.singer);
    this.move(this.guests[round.singer], 'rim', cup);
    if (!right) glasses.fill(round.guests.indexOf(index), 0);
    const { place } = this.guests[round.singer];
    const over = glasses.rim(cup, this.spot);
    this.voices.rise(
      glasses.face(cup, this.probe),
      over.setY(over.y + ABOVE.blind * 0.45),
      this.lamp.set(1, 0, 0),
      0.46,
      place.hourly.map(count => Math.ceil(count / 4))
    );
    if (right) this.sound.ring(7);
    else this.voice(round.singer, 0.5, 0.8);
  }

  /** Nobody on the glasses, and nobody in them. */
  private empty(): void {
    this.silence();
    this.voices.release();
    for (const guest of this.guests)
      if (guest.where === 'rim' || guest.where === 'well') this.move(guest, 'home');
    this.playing = false;
    this.soloist = null;
    this.fingers.clear();
  }

  private leave(): void {
    if (!this.seated) return;
    this.empty();
    this.round = null;
    this.answer = null;
    this.one(null);
    this.outlook.turn(OUTSIDE);
    this.walked = this.pose.z;
    this.wanted = this.end;
  }

  // --------------------------------------------------------------- the sound --

  /** `alone`, whoever was singing stops for it. */
  private voice(index: number, after: number, level: number, alone = true): void {
    const score = SONGS[this.guests[index].place.scientific ?? ''];
    if (!score) return;
    if (alone) this.silence();
    const from = performance.now() + after * 1000;
    const room = this.sound.room();
    let hush: (() => void) | null = null;
    const wait = window.setTimeout(() => {
      if (!room) return;
      const gain = room.context.createGain();
      gain.gain.value = level;
      gain.connect(room.into);
      hush = sing(room.context, gain, score);
    }, after * 1000);
    const over = window.setTimeout(
      () => this.songs.delete(index),
      (after + score.length + 0.4) * 1000
    );
    const stop = (): void => {
      window.clearTimeout(wait);
      window.clearTimeout(over);
      hush?.();
    };
    this.songs.get(index)?.stop();
    this.songs.set(index, { score, from, stop });
    if (room) this.ambience?.duck(after + score.length + 0.8, 0.3);
  }

  private silence(): void {
    for (const { stop } of this.songs.values()) stop();
    this.songs.clear();
    this.sound.still();
  }

  // --------------------------------------------------------------- the words --

  /** Asked several times a second, so a change of language is seen here too. */
  keepClear(_: unknown, measure: (text: string, strong: boolean) => [number, number]): void {
    this.measure = measure;
    this.widths.clear();
  }

  /** Pixels a name takes, in the language it will be read in. */
  private wide(text: string, strong: boolean): number {
    const key = `${strong}${text}`;
    const known = this.widths.get(key) ?? this.measure(text, strong)[0];
    this.widths.set(key, known);
    return known;
  }

  private write(ctx: FrameContext): void {
    this.labels.length = 0;
    if (this.uniforms.uReveal.value < 0.7) return;
    const { camera, chosen, round, cellar } = this;
    const put = (at: Vector3, text: string, strong: boolean, clear = true): boolean => {
      this.probe.copy(at).project(camera);
      if (this.probe.z > 1) return false;
      if (clear && besideType(this.probe.x, this.probe.y, this.narrow, this.foot) < 0.5)
        return false;
      const x = (this.probe.x + 1) / 2;
      const y = (1 - this.probe.y) / 2;
      // The date hangs lower where the screen is narrow.
      const top = MathUtils.lerp(0.03, 0.09, this.narrow);
      if (x < 0.02 || x > 0.98 || y < top || y > 0.97) return false;
      const half = this.wide(text, strong) / 2 + 8;
      const near = this.labels.some(
        other =>
          Math.abs(other.x - x) * ctx.width < half + this.wide(other.text, other.strong) / 2 &&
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

    const edge = cellar.stands[0].z + 0.47;
    if (round) {
      // Nor from afar, where the three would be written over each other.
      if (this.distance > 2.5 || (this.asked < 1.2 && this.answer === null)) return;
      // All three or it would be no game. Where two do not fit on a line, the overlay
      // sets the second a step lower.
      const [left, right] = this.narrow > 0.5 ? [0, 1] : [0.33, 0.785];
      for (const cup of [1, 0, 2]) {
        const text = this.guests[round.guests[cup]].place.name;
        const strong = this.answer !== null && round.guests[cup] === round.singer;
        // A long name is moved in from the type on either side.
        const half = this.wide(text, strong) / 2 / ctx.width;
        this.probe.set(THREE[cup].x, TABLE - 0.2, edge).project(camera);
        const x = clamp((this.probe.x + 1) / 2, left + half, right - half);
        this.labels.push({ text, x, y: (1 - this.probe.y) / 2, strong });
      }
      return;
    }
    if (this.playing) {
      if (this.distance > 2.5 || this.asked < 1.6) return;
      // Under each glass how many voices are in it, and over it who is singing: whoever
      // was touched last first, the others where there is room beside that name.
      this.glasses.cups.forEach(({ x, sings }, cup) => {
        const { count } = this.guests[cup].place;
        put(this.probe.set(x, TABLE - 0.17, edge).clone(), String(count), sings > 0.3, false);
      });
      const singing = [...this.songs.keys()].filter(cup => cup < this.glasses.cups.length);
      singing.sort((a, b) => Number(b === this.soloist) - Number(a === this.soloist));
      for (const cup of singing) {
        const over = this.glasses.rim(cup, this.spot);
        const { name } = this.guests[cup].place;
        put(over.setY(over.y + ABOVE.eight + 0.14), name, cup === this.soloist, false);
      }
      return;
    }
    if (chosen !== null) {
      const guest = this.guests[chosen];
      const { place } = guest;
      if (this.asked < 1.1) return;
      if (place.once) {
        // Over the glass, the minute it was filled.
        if (this.asked > POURED.stops + 0.5) {
          const over = this.glasses.rim(0, this.spot);
          put(over.setY(over.y + 0.2).clone(), clock(place.once.hour), true);
        }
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
    const key = `${this.zone}-${this.chosen}-${this.round?.singer}-${this.answer}-${this.playing}-${this.soloist}-${this.played}-${this.called}-${this.opening}-${this.score.of}-${this.narrow > 0.5}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = this.round
      ? this.blindReadout(this.round)
      : this.playing
        ? this.glassReadout()
        : this.chosen !== null
          ? this.placeReadout(this.guests[this.chosen].place)
          : this.wayReadout();
  }

  /** How many of the brass strips are behind, and past the last of them the hall. */
  private get zone(): number {
    // Where one is going and not every stretch on the way: a ride is one title.
    if (this.wanted < this.cellar.arch + 3) return 4;
    return this.cellar.marks.filter(mark => this.wanted < mark.z + 1.5).length;
  }

  private chapterFrame(): Readout {
    return {
      source: '115 oiseaux · BirdNET · 4 enregistreurs · chants imités au synthétiseur',
      legend: [],
      labels: this.labels,
      accent: PALETTE.gold,
      modes: [
        { id: 'eight', label: 'Les verres', active: this.playing },
        {
          id: 'once',
          label: 'Une seule fois',
          active: !this.seated && (this.zone === 4 || (this.chosen ?? 0) >= FIRST_SINGLE),
        },
        { id: 'blind', label: 'À l’aveugle', active: this.round !== null },
      ],
      hint: this.hint,
    };
  }

  /** What there is to do next, for a hand that has done nothing yet, or one thing. */
  private get hint(): Readout['hint'] {
    if (this.playing)
      return this.played ? null : { gesture: 'drag', text: 'Glissez le doigt sur les verres' };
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
    const [title, body, stats] = WAY[zone];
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
      body:
        place.kind === 'cask'
          ? `${count} voix, donc ${count} bouteilles : un tonneau de ${Math.round(litres)} litres.`
          : `${count} voix, donc ${count} bouteilles.`,
      stats: [
        { label: 'Rang', value: rank },
        { label: 'En vin', value: wine },
        ...(count > 6 ? [{ label: 'Heure de pointe', value: formatHour(peak) }] : []),
      ],
    };
  }

  /** The eight glasses, or whoever of them was asked last. */
  private glassReadout(): Readout {
    const legend = [
      { label: 'Chante plus tôt', color: '#e6c868' },
      { label: 'Chante plus tard', color: '#a3202f' },
    ];
    if (this.soloist === null)
      return {
        ...this.chapterFrame(),
        eyebrow: 'Chapitre VII',
        title: 'Huit verres',
        body: 'Plus on entend un oiseau, plus son verre est plein. Passez le doigt sur les bords.',
        legend,
      };
    const { place } = this.guests[this.soloist];
    const peak = place.hourly.indexOf(Math.max(...place.hourly));
    return {
      ...this.chapterFrame(),
      eyebrow: place.scientific ?? undefined,
      title: place.name,
      slim: true,
      stats: [
        { label: 'Voix', value: String(place.count) },
        { label: 'Rang', value: `${place.index + 1} / ${this.cellar.places.length}` },
        { label: 'Heure de pointe', value: formatHour(peak) },
      ],
      legend,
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
          ? 'Trois ombres dans le vin, une seule voix. Touchez celle que vous entendez.'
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
const FIRST_SINGLE = 86;

const SHARES: Record<number, string> = {
  0.5: 'La moitié des voix',
  0.75: 'Les trois quarts',
  0.9: 'Neuf voix sur dix',
};

const smooth = (t: number): number => {
  const s = clamp(t, 0, 1);
  return s * s * (3 - 2 * s);
};

/** The hour its voices balance on. */
const mean = (hourly: number[]): number =>
  hourly.reduce((sum, count, hour) => sum + count * (hour + 0.5), 0) /
  hourly.reduce((sum, count) => sum + count, 0);

/** How dark the wine of an hour is: palest at first light, darkest in the night. */
const lateness = (hour: number): number => (hour < 3.5 ? 1 : clamp((hour - 4.5) / 17, 0, 1));

/** 3.07 is four minutes past three. */
function clock(hour: number): string {
  const minutes = Math.round(hour * 60);
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

type Words = [title: string, body: string, stats: { label: string; value: string }[]];

/** Said at the door, past each strip of brass, and in the hall. */
const WAY: Words[] = [
  [
    'La traîne',
    'Dans cette cave, une voix est une bouteille. Huit tonneaux en gardent la moitié.',
    [
      { label: 'Voix', value: VOICES },
      { label: 'Oiseaux', value: '115' },
      { label: 'Une seule fois', value: '29' },
    ],
  ],
  [
    'Les huit',
    'Huit oiseaux ont rempli la moitié de la cave. Les cent sept autres se partagent le reste.',
    [
      { label: 'Voix', value: VOICES },
      { label: 'Les huit', value: '52 %' },
    ],
  ],
  [
    'Les trois quarts',
    'Douze tonneaux de plus, et les trois quarts des voix sont derrière vous.',
    [
      { label: 'Oiseaux', value: '20 / 115' },
      { label: 'Voix', value: '75 %' },
    ],
  ],
  [
    'Neuf voix sur dix',
    'Restent soixante-dix-sept oiseaux, et quelques bouteilles pour chacun.',
    [
      { label: 'Oiseaux', value: '38 / 115' },
      { label: 'Voix', value: '90 %' },
    ],
  ],
  [
    'Une seule fois',
    'Vingt-neuf oiseaux, une bouteille chacun. Touchez-en un : on l’ouvre.',
    [
      { label: 'Oiseaux', value: '25 %' },
      { label: 'Voix', value: '1 %' },
    ],
  ],
];
