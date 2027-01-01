import { Color, MathUtils, Vector3, type Vector2 } from 'three';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { formatPassageDate, passageSolar, passages } from '../data/passages';
import { formatClock } from '../data/solar';
import { besideType } from './birdClock';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, lend, setHour, summer } from './chorusLand';
import { Creature } from './creature';
import { createFrame, Moonlets } from './moonlets';
import {
  afterSunset,
  BOUNDING,
  EYES,
  type Kept,
  line,
  midnights,
  type Midnight,
  muster,
  type Passage,
} from './procession';
import { EYE, Road } from './road';

/** Where the chapter opens, in turn: an evening each, with company to come. */
const OPENINGS = [
  ['2025-06-13', 18 * 60 + 2],
  ['2025-06-20', 18 * 60 + 44],
  ['2025-06-10', 19 * 60 + 30],
  ['2025-06-01', 18 * 60 + 58],
] as const;

/** Seconds the procession stands still for a picture. */
const POSE = 2.3;
/** The same, for an animal somebody has asked for. */
const LINGER = 7;
/** Units a second at a walk. */
const PACE = 1.75;
/** How far back along the road an animal is drawn at all. */
const HORIZON = 82;
/** Seconds the chapter speaks for itself before the animals do. */
const PREFACE = 8;
/** The least time between two flashes: slower than anything that can hurt. */
const RECHARGE = 0.55;

/** What the land takes for sunrise and sunset. The nights of the survey differ. */
const PAINTED = { sunrise: 5 + 49 / 60, sunset: 20 + 24 / 60 };

/** The animals of one record, on the road. */
interface Troop {
  passage: Passage;
  creatures: Creature[];
  /** Where it stood in the last frame, for the feet. */
  at: number;
  effort: number;
  /** 0..1, how much the light is on it. */
  lit: number;
}

/**
 * Chapter VI — Passages.
 *
 * The other half of the survey. While the microphones listened for seventeen
 * days, eight camera traps watched for eighty, and photographed the animals no
 * recorder ever hears: 258 of them, fox and hare, jackal, boar, badger, roe.
 *
 * Here they all come by. The road runs down from the house through the vines,
 * and on it walks the whole survey, one after another in the order the pictures
 * were taken. Whoever reaches the camera is photographed, and the sky over the
 * hill is the sky of that minute. Between one date and the next goes a small
 * moon with the face the real one had that night: where the animals were many
 * the moons are far apart, and by August they follow each other almost alone.
 *
 * Pull the line and the summer runs forward or back. Touch an animal and it
 * comes to the front. Keep only its own kind, or only the night, and the rest
 * step off the road and the ranks close.
 *
 * Source: Every1Counts camera-trap export, the same survey as Chapter V.
 */
export class PassagesScene extends ChapterBase {
  readonly id = 'passages' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.5,
    grain: 0.018,
    aberration: 0.7,
    vignette: 0.85,
    trail: 0,
  };

  private readonly land = createLandUniforms();
  private readonly lit = { value: 1 };
  private readonly road = new Road();
  private readonly lights = new Moonlets();
  private readonly finder = createFrame();
  private readonly trap: Creature;

  private readonly ranks = muster();
  private readonly moons = midnights();
  /** Units of road from the first to the last. */
  private whole = 0;
  private kept: Kept = 'all';
  /** The kind the visitor has picked out, for the chip that keeps only it. */
  private kin: number | null = null;

  private readonly troops = new Map<Passage, Troop>();
  private readonly spare = new Map<string, Creature[]>();

  /** The place on the procession that is at the camera. */
  private travel = 0;
  private speed = 0;
  private goal: Passage | null = null;
  private front: Passage;
  private rested = 0;
  private pose = POSE;
  private opening = 0;
  private since = 0;
  private touched = false;
  private called = false;

  private photographed: Passage | null = null;
  private sincePhoto = 10;
  private flash = 0;

  private hour = 18;
  private high = 0;
  private narrow = 0;
  private foot = -0.24;

  private ambience: Ambience | null = null;
  private hush: (() => void) | null = null;
  private song: { score: Song; from: number; by: Passage } | null = null;

  private readonly air = new Color();
  private readonly mist = new Color();
  private readonly tone = new Color();
  private readonly probe = new Vector3();
  private readonly spot = new Vector3();
  private readonly beads: { x: number; z: number; glow: number }[] = [];
  private readonly labels: NonNullable<Readout['labels']> = [];

  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(46);
    this.yields = false;
    this.aside = 0.14;

    this.trap = new Creature('Piège photo', {
      size: 1.75,
      touch: this.touch,
      eyes: new Color(1, 0.12, 0.08),
      shadow: 0.3,
    });
    this.trap.cut(1, 1);
    this.scene.add(
      createLand(this.land, 0.8, this.lit, this.road),
      this.lights.object,
      this.trap.object,
      this.finder.object
    );
    // No moon in this sky but the ones that walk under it.
    this.land.uMoon.value.set(0, -1, 0);

    this.whole = line(this.ranks, this.moons, () => true);
    this.front = this.ranks[0];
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
    this.photographed = null;
    this.flash = 0;
    this.readoutKey = '';
    for (const troop of [...this.troops.values()]) this.dismiss(troop);

    // A kind held in another chapter walks alone, if the cameras saw it.
    const held = passages.species.findIndex(s => s.fr === speciesSelection.name);
    this.kin = held >= 0 ? held : null;
    this.kept = this.kin === null ? 'all' : 'species';
    this.whole = line(this.ranks, this.moons, this.wanted);

    const [date, minute] = OPENINGS[this.opening % OPENINGS.length];
    this.opening += 1;
    const day = passages.days.findIndex(d => d.date === date);
    const here = this.ranks.filter(p => p.here);
    this.front =
      (this.kept === 'all'
        ? here.find(p => p.day > day || (p.day === day && p.minute >= minute))
        : undefined) ?? here[0];
    this.goal = this.front;
    this.travel = this.front.slot - 4.5;
    this.speed = 0;
    this.rested = 0;
    this.pose = POSE;
    this.hour = paintedHour(this.front) - 0.6;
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
    this.land.uHouse.value = MathUtils.lerp(0.2, 0.06, this.narrow);
    this.road.lay(this.narrow, this.land.uHouse.value);
    this.finder.uniforms.uPixel.value.set(2 / width, 2 / height);
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.since += ctx.delta;
    this.sincePhoto += ctx.delta;
    this.frame(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.steer(ctx);
    this.paint(ctx);
    this.shoot(ctx);
    this.string(ctx);
    this.march(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // --------------------------------------------------------------- the line --

  private readonly wanted = (passage: Passage): boolean => {
    if (this.kept === 'night') return passage.dark;
    if (this.kept === 'day') return !passage.dark;
    if (this.kept === 'species') return passage.species === this.kin;
    return true;
  };

  setMode(id: string): void {
    if (id === this.kept) return;
    this.kept = id as Kept;
    this.touched = true;
    this.reform();
  }

  /**
   * The unwanted step off the road, those who stay close up. Everybody keeps the
   * spot he stands on, and the distance to his new place is walked off.
   */
  private reform(): void {
    const places = new Map([...this.ranks, ...this.moons].map(p => [p, p.slot + p.gap]));
    const was = new Set([...this.ranks, ...this.moons].filter(p => p.here));
    const before = this.travel;
    this.whole = line(this.ranks, this.moons, this.wanted);
    this.front = this.front.here ? this.front : this.nearestTo(this.front);
    this.travel =
      this.front.slot +
      (this.front.here && was.has(this.front) ? before - (places.get(this.front) ?? 0) : 0);
    if (!was.has(this.front)) this.travel = this.front.slot;
    for (const each of [...this.ranks, ...this.moons]) {
      const now = (places.get(each) ?? 0) - before;
      if (!each.here) {
        // Left where it stood, on the new line's count.
        each.slot = now + this.travel;
        each.gap = 0;
      } else each.gap = was.has(each) ? clamp(now - (each.slot - this.travel), -14, 46) : 0;
    }
    this.goal = this.front;
    this.rested = 0;
    this.pose = POSE;
    this.photographed = null;
    this.stopSong();
    this.readoutKey = '';
  }

  /** The one still here that passed closest in time. */
  private nearestTo(passage: Passage): Passage {
    const time = (p: Passage): number => p.day * 1440 + p.minute;
    let best = this.ranks[0];
    let least = Infinity;
    for (const each of this.ranks) {
      if (!each.here) continue;
      const off = Math.abs(time(each) - time(passage));
      if (off >= least) continue;
      least = off;
      best = each;
    }
    return best;
  }

  private neighbour(passage: Passage, step: 1 | -1): Passage | null {
    for (let i = this.ranks.indexOf(passage) + step; i >= 0 && i < this.ranks.length; i += step)
      if (this.ranks[i].here) return this.ranks[i];
    return null;
  }

  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    // Down the frame or across it, the way they are going: both pull the line.
    const drag = pointer.dragWithInertia;
    const pull = drag.x * (1 - 0.4 * this.narrow) - drag.y;
    if (Math.abs(pull) > 0.0015) {
      const rate = Math.abs(pull) / Math.max(delta, 1 / 120);
      this.travel += pull * 5.5 * (1 + Math.min(9, rate * rate * 0.35));
      this.travel = clamp(this.travel, -3, this.whole + 1);
      this.speed = 0;
      this.goal = null;
      this.rested = 0;
      this.pose = POSE;
      if (!this.touched && Math.abs(pull) > 0.004) this.touched = true;
    } else if (pointer.activeCount === 0) {
      this.goal ??= this.closest();
      const off = Math.abs(this.goal.slot - this.travel);
      if (off < 0.12) this.rested += delta;
      if (this.rested > this.pose) this.onward();
      this.glide(this.goal.slot, delta);
    }

    this.front = this.closest();
  }

  private onward(): void {
    const next = this.neighbour(this.goal ?? this.front, 1);
    this.rested = 0;
    this.pose = POSE;
    if (next) this.goal = next;
    else {
      // The summer is over. It comes down the road again from the beginning.
      this.goal = this.ranks.find(p => p.here) ?? this.ranks[0];
      this.travel = this.goal.slot - 40;
      this.speed = 0;
    }
    this.stopSong();
  }

  private closest(): Passage {
    let best = this.front;
    let least = Infinity;
    for (const each of this.ranks) {
      if (!each.here) continue;
      const off = Math.abs(each.slot - this.travel);
      if (off >= least) continue;
      least = off;
      best = each;
    }
    return best;
  }

  /** At a walk to the next; at a run to one that was called from far back. */
  private glide(to: number, delta: number): void {
    const most = Math.max(PACE, Math.abs(to - this.travel) / 1.1);
    const steps = Math.ceil(delta / 0.02);
    const dt = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      this.speed += ((to - this.travel) * 14 - this.speed * 7.5) * dt;
      this.speed = clamp(this.speed, -most, most);
      this.travel += this.speed * dt;
    }
  }

  // --------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    let best = 1.25;
    let found: Troop | null = null;
    for (const troop of this.troops.values()) {
      if (!troop.passage.here) continue;
      for (const creature of troop.creatures) {
        if (creature.formed < 0.6 || !creature.object.visible) continue;
        // Of two in one line, the nearer.
        const far = -creature.object.position.z;
        const reach = creature.hit(ndc.x, ndc.y, this.camera) + far * 0.006;
        if (reach >= best) continue;
        best = reach;
        found = troop;
      }
    }
    if (!found) {
      if (this.trap.hit(ndc.x, ndc.y, this.camera) < 1.2) this.photograph(true);
      return;
    }
    const { passage } = found;
    this.touched = true;
    this.called = true;
    this.kin = passage.species;
    speciesSelection.set(passage.taxon.fr);
    this.readoutKey = '';
    this.goal = passage;
    this.rested = 0;
    this.pose = LINGER;
    if (Math.abs(passage.slot - this.travel) < 0.5) {
      this.photograph(true);
      this.speak(passage);
    } else this.photographed = null;
  }

  // ------------------------------------------------------------- the camera --

  /** The eye stays where it is, among the vines. It is they who move. */
  private frame(ctx: FrameContext): void {
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    // How far down the frame the animal in front has its feet.
    const stands = MathUtils.lerp(-0.57, this.standing ? -0.035 : -0.12, this.narrow);
    const pitch = -Math.atan2(EYE, this.road.distance) - Math.atan(stands * half);
    const { centroid } = ctx.pointer;
    this.camera.position.set(0, EYE, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      pitch + Math.sin(ctx.time * 0.19) * 0.003 + centroid.y * 0.008,
      Math.sin(ctx.time * 0.13) * 0.006 - centroid.x * 0.014,
      0
    );
    this.land.uEye.value = EYE;
    aim(this.land, this.camera);
  }

  /** The hour of the picture being taken, reached the short way round the clock. */
  private paint(ctx: FrameContext): void {
    const to = paintedHour(this.goal ?? this.front);
    const off = wrap(to - this.hour + 12) - 12;
    this.hour = wrap(this.hour + clamp(off * 2.2, -7, 7) * ctx.delta);
    this.high += off * ctx.delta;

    const { land } = this;
    setHour(land, this.hour);
    summer(land, this.hour);
    lend(land, this.air, this.mist);
    this.ambience?.follow(this.hour);
    land.uTime.value = ctx.time + this.high * 9;
    land.uReveal.value = damp(land.uReveal.value, 1, 1.4, ctx.delta);
    land.uNarrow.value = this.narrow;
    this.lit.value = MathUtils.lerp(0.84, 1.16, land.uSummer.value) + this.flash * 0.3;

    this.lights.uniforms.uTime.value = ctx.time;
    this.lights.uniforms.uHalfHeight.value = ctx.pixelHeight * 0.5;
    this.lights.uniforms.uDaylight.value = 1 - land.uNight.value;
  }

  /** A picture of whoever stands before the lens, once each. */
  private shoot(ctx: FrameContext): void {
    this.flash = Math.max(0, this.flash - ctx.delta * (0.6 + this.flash * 5));
    const near = Math.abs(this.front.slot - this.travel) < 0.16;
    if (near && this.photographed !== this.front && this.entered) this.photograph(false);

    const { uniforms } = this.finder;
    const posing = this.photographed === this.front && this.photographed !== null;
    const reveal = posing ? clamp(1.25 - Math.abs(this.front.slot - this.travel) * 2.2, 0, 1) : 0;
    uniforms.uShown.value = damp(uniforms.uShown.value, reveal * 0.8, posing ? 9 : 14, ctx.delta);
  }

  private photograph(again: boolean): void {
    if (this.sincePhoto < RECHARGE) return;
    this.sincePhoto = 0;
    this.photographed = this.front;
    // By day they work without a light. What is left is the click.
    this.flash = 0.18 + 0.82 * this.land.uNight.value;
    this.click();
    if (!again && this.pose === LINGER) this.speak(this.front);
  }

  /** Two dry ticks: a small mechanism at the height of a fox. */
  private click(): void {
    const bus = this.ambience?.bus;
    if (!bus || !this.touched) return;
    const { context, destination } = bus;
    for (const [at, hz, level] of [
      [0, 2600, 0.05],
      [0.07, 1700, 0.035],
    ]) {
      const from = context.currentTime + at;
      const tick = context.createOscillator();
      tick.type = 'square';
      tick.frequency.setValueAtTime(hz, from);
      tick.frequency.exponentialRampToValueAtTime(hz * 0.35, from + 0.02);
      const gain = context.createGain();
      gain.gain.setValueAtTime(level, from);
      gain.gain.exponentialRampToValueAtTime(0.0004, from + 0.03);
      tick.connect(gain).connect(destination);
      tick.start(from);
      tick.stop(from + 0.05);
    }
  }

  private speak(passage: Passage): void {
    this.stopSong();
    const score = SONGS[passage.taxon.scientific];
    if (!score) return;
    this.song = { score, from: performance.now(), by: passage };
    const bus = this.ambience?.bus;
    if (!bus) return;
    const gain = bus.context.createGain();
    gain.gain.value = 0.85;
    gain.connect(bus.destination);
    this.hush = sing(bus.context, gain, score);
    this.ambience?.duck(score.length + 0.5, 0.3);
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.song = null;
  }

  // ------------------------------------------------------------- the lights --

  /** Hangs the midnights over the road, the far ones first. */
  private string(ctx: FrameContext): void {
    const { lights, road } = this;
    const night = this.land.uNight.value;
    lights.begin();
    this.beads.length = 0;
    this.labels.length = 0;
    const seen = this.moons
      .map(moon => {
        close(moon, ctx.delta);
        moon.shown = damp(moon.shown, moon.here ? 1 : 0, moon.here ? 1.6 : 4, ctx.delta);
        return { moon, u: moon.slot + moon.gap - this.travel };
      })
      .filter(({ moon, u }) => u > road.nearest + 0.4 && u < HORIZON && moon.shown > 0.01)
      .sort((a, b) => b.u - a.u);

    for (const { moon, u } of seen) {
      road.at(u, this.spot, 0);
      const d = -this.spot.z;
      const bob = Math.sin(ctx.time * 0.7 + moon.day * 1.9) * 0.06;
      this.spot.y = 2.02 + 0.012 * d + bob;
      this.probe.copy(this.spot).project(this.camera);
      const clear = besideType(this.probe.x, this.probe.y, this.narrow, this.foot);
      const arriving = ramp(HORIZON, HORIZON - 26, u);
      // Past the visitor's shoulder it goes out, or it would fill the frame.
      const passing = ramp(-1.9, -0.5, u);
      const shown = moon.shown * arriving * clear * passing * this.land.uReveal.value;
      const full = 0.5 - 0.5 * Math.cos(moon.phase);
      lights.add({
        place: this.spot,
        radius: 0.2 + 0.0028 * d,
        phase: moon.phase,
        shown,
        glow: 1,
        pool: (0.3 + 0.7 * full) * night,
      });
      this.beads.push({
        x: this.spot.x,
        z: this.spot.z,
        glow: shown * (0.35 + 0.65 * full) * night,
      });
      this.dateOf(moon, u, clear * moon.shown * passing);
    }

    // What the flash throws: on the ground before it, and in its own glass.
    if (this.flash > 0.01) {
      road.at(0, this.spot);
      this.spot.y = 0.4;
      lights.add({ place: this.spot, radius: 0.01, shown: 1, glow: 0, pool: this.flash * 5 });
      this.trap.centre(this.spot);
      lights.add({
        place: this.spot,
        radius: 0.24,
        shown: Math.min(1, this.flash * 1.4),
        glow: 3.2 * this.flash,
        pool: 0,
      });
    }
    lights.end();
  }

  private dateOf(moon: Midnight, u: number, clear: number): void {
    if (u > 17 || u < -1.6 || clear < 0.72) return;
    // Two moons running have one date between them that can be read.
    this.probe
      .copy(this.spot)
      .setY(this.spot.y + 0.62)
      .project(this.camera);
    const x = (this.probe.x + 1) / 2;
    const y = (1 - this.probe.y) / 2;
    if (this.labels.some(l => Math.abs(l.x - x) < 0.13 && Math.abs(l.y - y) < 0.045)) return;
    this.labels.push({
      text: formatPassageDate(passages.days[moon.day].date, true),
      x,
      y,
      strong: false,
    });
  }

  // ------------------------------------------------------------ the animals --

  private march(ctx: FrameContext): void {
    const { road } = this;
    const reveal = this.land.uReveal.value;
    for (const passage of this.ranks) {
      close(passage, ctx.delta);
      const u = passage.slot + passage.gap - this.travel;
      const near = u > road.nearest + 0.3 && u < HORIZON;
      const troop = this.troops.get(passage);
      if (near && passage.here && !troop) this.call(passage, u);
      else if (troop && (!near || (!passage.here && troop.creatures[0].formed < 0.004)))
        this.dismiss(troop);
    }

    const heard = this.song
      ? loudness(this.song.score, (performance.now() - this.song.from) / 1000 - 0.04)
      : 0;
    for (const troop of this.troops.values()) {
      const { passage } = troop;
      const u = passage.slot + passage.gap - this.travel;
      const advance = troop.at - u;
      troop.at = u;
      const pace = Math.abs(advance) / Math.max(ctx.delta, 1e-3);
      troop.effort = damp(troop.effort, clamp(pace / 0.9, 0, 1), 7, ctx.delta);
      const posing = passage === this.front ? clamp(1 - Math.abs(u) / 1.5, 0, 1) : 0;
      troop.lit = damp(troop.lit, posing, 5, ctx.delta);

      troop.creatures.forEach((creature, i) => {
        const [back, aside] = FORMATION[troop.creatures.length - 1][i];
        // Over a jump in the line nobody runs: they are elsewhere, that is all.
        creature.walk(Math.abs(advance) < 3 ? advance : 0, troop.effort);
        const heading = road.at(u + back, creature.object.position, aside);
        const d = -creature.object.position.z;
        // Standing for the picture it turns to the light a little.
        const toward = Math.atan2(-creature.object.position.x, d);
        creature.turn = heading + (toward * 0.25 - 0.18) * troop.lit * (1 - troop.effort);

        this.probe.copy(creature.object.position).setY(0.6).project(this.camera);
        const clear = besideType(this.probe.x, this.probe.y, this.narrow, this.foot);
        creature.object.visible = clear > 0.04;
        creature.light = clear * ramp(HORIZON, HORIZON - 22, u);
        creature.detail = clamp(Math.pow(6.4 / Math.max(d, 1), 1.7), 0.03, 1);
        creature.haze(this.mist, clamp(1 - Math.exp(-(d - 9) * 0.017), 0, 0.72));
        creature.air = this.lightOn(creature.object.position, troop.lit);
        creature.shine = this.land.uNight.value * (1 - 0.72 * troop.lit) * 0.9;
        creature.form = passage.here ? 1 : 0;
        creature.voice = this.song?.by === passage ? heard : 0;
        if (creature.formed < 1) creature.setSources(this.dust(creature));
        creature.update(ctx.time, ctx.delta, reveal);
      });
    }

    // The camera on its stake, across the road from whoever is in front.
    const bank = MathUtils.lerp(1.72, 1.2, this.narrow);
    road.at(MathUtils.lerp(0.35, 0.9, this.narrow), this.trap.object.position, -bank);
    road.at(0, this.spot);
    const { x, z } = this.trap.object.position;
    this.trap.turn = Math.atan2(-(this.spot.z - z), this.spot.x - x);
    this.trap.air = this.lightOn(this.trap.object.position, 0.19);
    this.trap.shine = 0.35 + 0.65 * Math.max(0, Math.sin(ctx.time * 2.2)) ** 6;
    this.probe.copy(this.trap.object.position).setY(0.8).project(this.camera);
    this.trap.light = besideType(this.probe.x, this.probe.y, this.narrow, this.foot);
    this.trap.update(ctx.time, ctx.delta, reveal);
  }

  /** The sky's light, the light of the moons going by, and the flash. */
  private lightOn(place: Vector3, posing: number): Color {
    const night = this.land.uNight.value;
    this.tone.copy(this.air).multiplyScalar(1 - 0.36 * night);
    let glow = 0;
    for (const bead of this.beads)
      glow += bead.glow / (1 + ((bead.x - place.x) ** 2 + (bead.z - place.z) ** 2) * 0.55);
    this.tone.r += glow * 0.62;
    this.tone.g += glow * 0.55;
    this.tone.b += glow * 0.42;
    const lamp = posing * (0.16 + 0.3 * night);
    const burst = this.flash * (posing > 0.2 ? 1.5 : 0.35);
    this.tone.r += lamp + burst;
    this.tone.g += lamp * 0.95 + burst;
    this.tone.b += lamp * 0.82 + burst * 1.05;
    return this.tone;
  }

  private call(passage: Passage, u: number): void {
    const creatures = Array.from({ length: passage.animals }, () => {
      const creature = this.spare.get(passage.body)?.pop() ?? this.model(passage);
      // Those who were on the road all along are simply there; the ones the
      // visitor has just let back on are made out of its dust.
      creature.cut(passage.gap === 0 && this.since > 1 && u < HORIZON - 4 ? 0 : 1, 1);
      this.scene.add(creature.object);
      return creature;
    });
    this.troops.set(passage, { passage, creatures, at: u, effort: 0, lit: 0 });
  }

  private model(passage: Passage): Creature {
    const creature = new Creature(passage.body, {
      size: passage.size,
      touch: this.touch,
      tint: PALETTE.gold,
      eyes: EYES[passage.body],
      bounds: BOUNDING.has(passage.body),
    });
    creature.formSeconds = 1.1;
    return creature;
  }

  /** Off the road; a few of each kind are kept for the next who come by. */
  private dismiss(troop: Troop): void {
    this.troops.delete(troop.passage);
    const idle = this.spare.get(troop.passage.body) ?? [];
    this.spare.set(troop.passage.body, idle);
    for (const creature of troop.creatures) {
      creature.object.removeFromParent();
      creature.voice = 0;
      if (idle.length < 5) idle.push(creature);
      else creature.dispose();
    }
  }

  private dust(creature: Creature): Vector3[] {
    const { x, z } = creature.object.position;
    return SCATTER.map(([dx, dy, dz]) => new Vector3(x + dx, dy, z + dz));
  }

  // -------------------------------------------------------------- the words --

  /** The brackets close on the animal, and under them is what a camera prints. */
  private write(ctx: FrameContext): void {
    const troop = this.troops.get(this.front);
    const { uniforms } = this.finder;
    if (!troop || uniforms.uShown.value < 0.02) return;
    const lo = this.probe.set(9, 9, 0).clone();
    const hi = this.probe.set(-9, -9, 0).clone();
    for (const creature of troop.creatures) {
      const { position } = creature.object;
      const spread = creature.reach * 0.9;
      const c = Math.cos(creature.turn) * spread;
      const s = -Math.sin(creature.turn) * spread;
      for (const side of [-1, 1])
        for (const y of [0.02, creature.height * 0.98]) {
          // Its length counts across the frame; what it adds up and down is depth.
          this.probe.set(position.x + c * side, y, position.z + s * side).project(this.camera);
          lo.x = Math.min(lo.x, this.probe.x);
          hi.x = Math.max(hi.x, this.probe.x);
          this.probe.set(position.x, y, position.z + (y < 0.1 ? 0.25 : 0)).project(this.camera);
          lo.y = Math.min(lo.y, this.probe.y);
          hi.y = Math.max(hi.y, this.probe.y);
        }
    }
    // A sounder of boar is wider than the room between the text and the list.
    hi.x = Math.min(hi.x, MathUtils.lerp(0.5, 0.86, this.narrow));
    const room = 1.1 + 0.35 * Math.max(0, 1 - this.sincePhoto * 5);
    uniforms.uAt.value.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2);
    uniforms.uHalf.value.set(((hi.x - lo.x) / 2) * room, ((hi.y - lo.y) / 2) * room);
    if (uniforms.uShown.value < 0.4 || this.sincePhoto < 0.12) return;
    const { event, minute } = this.front;
    const code = passages.cameras[passages.events.camera[event]].code;
    this.labels.push({
      text: `${code} · ${formatClock(minute)}`,
      x: (uniforms.uAt.value.x + 1) / 2,
      // Over the picture on a wall, where the hint lies under it; on a phone
      // the hint is at the top, and so it is the other way about.
      y:
        (1 - uniforms.uAt.value.y) / 2 +
        (this.narrow > 0.5
          ? uniforms.uHalf.value.y / 2 + 34 / ctx.height
          : -uniforms.uHalf.value.y / 2 - 8 / ctx.height),
      strong: true,
    });
  }

  private refreshReadout(): void {
    const speaks = this.touched || this.since > PREFACE;
    // Pulled past at a run, nobody can be read: whoever is stood by is.
    const at = this.photographed ?? this.goal ?? this.front;
    const key = `${this.kept}-${this.kin}-${this.called}-${this.touched}-${speaks ? at.event : ''}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = speaks ? this.passageReadout(at) : this.overviewReadout();
  }

  private chapterFrame(): Readout {
    const chips: [string, Kept][] = [
      ['Tous', 'all'],
      ['La nuit', 'night'],
      ['Le jour', 'day'],
    ];
    if (this.kin !== null) chips.push([passages.species[this.kin].fr, 'species']);
    return {
      period: `${formatPassageDate(passages.meta.start, true)} — ${formatPassageDate(passages.meta.end, true)} 2025`,
      source: `${passages.meta.total} passages · ${passages.meta.cameraCount} pièges photo · Every1Counts · cris imités au synthétiseur`,
      legend: [],
      labels: this.labels,
      modes: chips.map(([label, id]) => ({ id, label, active: id === this.kept })),
      hint: this.called
        ? null
        : this.touched
          ? { gesture: 'tap', text: 'Touchez un animal : il vient à vous' }
          : undefined,
    };
  }

  private overviewReadout(): Readout {
    return {
      ...this.chapterFrame(),
      eyebrow: 'Chapitre VI',
      title: 'Passages',
      body: 'Tous ceux que les pièges photo ont vus passer, dans l’ordre. Chaque petite lune est un minuit, avec sa vraie phase.',
      stats: [
        { label: 'Passages', value: String(passages.meta.total) },
        {
          label: 'Esp. sauvages',
          value: `${passages.meta.wildSpeciesCount} / ${passages.meta.speciesCount}`,
        },
        { label: 'Après le coucher', value: afterSunset(this.ranks) },
      ],
      accent: PALETTE.gold,
    };
  }

  private passageReadout(passage: Passage): Readout {
    const { taxon, animals } = passage;
    const camera = passages.cameras[passages.events.camera[passage.event]];
    const date = formatPassageDate(passages.days[passage.day].date, true);
    const most = Math.max(...taxon.hourly, 1);
    return {
      ...this.chapterFrame(),
      eyebrow: `${date} · ${formatClock(passage.minute)}`,
      title: taxon.fr,
      body: `Piège ${camera.code}${animals > 1 ? ` · ${animals} animaux` : ''}. ${REMARKS[taxon.scientific]}`,
      stats: [
        { label: 'Passages', value: String(taxon.count) },
        {
          label: 'Après le coucher',
          value: afterSunset(this.ranks.filter(each => each.species === passage.species)),
        },
        { label: 'Pièges', value: `${taxon.cameras.length} / ${passages.meta.cameraCount}` },
      ],
      spark: taxon.hourly.map(v => v / most),
      accent: passage.dark ? PALETTE.aurora : PALETTE.gold,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.stopSong();
    for (const troop of this.troops.values()) for (const each of troop.creatures) each.dispose();
    for (const idle of this.spare.values()) for (const each of idle) each.dispose();
    this.trap.dispose();
    this.road.map.dispose();
    super.dispose();
  }
}

/** Something true of each, and short. The figures are the cameras' own. */
const REMARKS: Record<string, string> = {
  'Vulpes vulpes': 'Personne ne passe plus souvent.',
  'Lepus europaeus': 'Surtout à l’aube et le soir.',
  'Phasianus colchicus': 'Un animal du plein jour.',
  'Canis aureus': 'Parfois à deux.',
  'Sus scrofa': 'Une nuit de juin, ils étaient quatre.',
  'Meles meles': 'Jamais avant le coucher du soleil.',
  'Capreolus capreolus': 'Surtout entre minuit et l’aube.',
  'Canis lupus': 'Un matin d’août, ils étaient trois.',
  'Parus major': 'Toujours devant le même piège.',
  'Martes martes': 'Une semaine de juin, puis plus rien.',
  'Lanius collurio': 'Elle ne passe que le jour.',
  'Felis catus': 'Passé une seule fois.',
  'Equus caballus': 'Deux matins de suite.',
  'Felis silvestris': 'Deux rencontres, toutes deux avant le lever du soleil.',
  'Erithacus rubecula': 'Passé une seule fois.',
};

/** Where the members of a group go: back along the road, and to its side. */
const FORMATION: [number, number][][] = [
  [[0, 0]],
  [
    [-0.42, 0.3],
    [0.42, -0.3],
  ],
  [
    [-0.4, 0.05],
    [0.55, 0.42],
    [0.95, -0.42],
  ],
  [
    [-0.3, 0.2],
    [0.3, -0.45],
    [0.95, 0.42],
    [1.5, -0.3],
  ],
];

const SCATTER = [
  [-0.9, 0.05, 0.3],
  [0.8, 0.02, -0.4],
  [0.1, 0.9, 0.2],
  [-0.4, 0.04, -0.7],
  [0.5, 0.5, 0.6],
] as const;

/** Walks off what is left of the way to its place, briskly and never in a leap. */
function close(each: { gap: number }, delta: number): void {
  if (each.gap === 0) return;
  const step = Math.min(Math.abs(each.gap) * 1.9 + 0.25, 15) * delta;
  each.gap = Math.abs(each.gap) <= step ? 0 : each.gap - Math.sign(each.gap) * step;
}

function wrap(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

function ramp(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * The minute of a picture on the painted clock. The land has one sunrise and one
 * sunset; the survey had eighty of each, an hour apart from end to end, and an
 * animal that passed before its own sunset must not pass here in the dark.
 */
function paintedHour(passage: Passage): number {
  const sun = passageSolar[passage.day];
  const hour = passage.minute / 60;
  const up = sun.sunrise / 60;
  const down = sun.sunset / 60;
  if (hour > up && hour < down)
    return PAINTED.sunrise + ((hour - up) / (down - up)) * (PAINTED.sunset - PAINTED.sunrise);
  const night = wrap(hour - down) / wrap(up - down);
  return wrap(PAINTED.sunset + night * wrap(PAINTED.sunrise - PAINTED.sunset));
}
