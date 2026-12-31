import { Color, MathUtils, Matrix4, Vector3, type Vector2 } from 'three';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { atlas, formatHour, peakHour } from '../data/atlas';
import { beastSize } from '../data/bestiary';
import { SINGERS } from '../data/singers';
import { formatClock, solarDay } from '../data/solar';
import {
  besideType,
  createClockUniforms,
  createFlock,
  createLamps,
  createPlates,
  createPosts,
  createWires,
  type Flock,
  postOf,
  ringPoint,
  wireAt,
} from './birdClock';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, setHour, summer } from './chorusLand';
import { Creature } from './creature';

/**
 * One bird to an hour, every one of them really heard in it. Where an hour has a
 * clear leader it is the leader; where the same three finches lead all day, it
 * is somebody else from the list, so that twenty-four posts carry twenty-four
 * animals. The readout says how many of the hour's voices were its own.
 */
const WATCH = [
  'Blongios nain',
  'Bihoreau gris',
  'Chouette hulotte',
  "Engoulevent d'Europe",
  'Faisan de Colchide',
  "Loriot d'Europe",
  'Tourterelle des bois',
  'Hirondelle rustique',
  "Guêpier d'Europe",
  "Verdier d'Europe",
  'Rougequeue à front blanc',
  'Linotte mélodieuse',
  'Chardonneret élégant',
  'Hirondelle de fenêtre',
  'Gobemouche noir',
  'Pic syriaque',
  'Tourterelle turque',
  'Pouillot véloce',
  'Pigeon ramier',
  'Huppe fasciée',
  'Petit-duc scops',
  "Chevêche d'Athéna",
  'Coucou gris',
  'Héron cendré',
];

/** These swim. A post is no place for them. */
const AFLOAT = new Set(['Cygnus cygnus', 'Somateria mollissima']);

/** They hoot with the head down, and an owl with its face to the sky is a post. */
const OWLS = /^(Strix|Otus|Athene|Bubo|Tyto) /;

/** How many birds of one hour a visitor can call to its post, one after another. */
const CALLS = 6;

/**
 * Sunrise and sunset at the middle of the survey. The sun moves twenty minutes
 * across its seventeen days, less than the width of a lamp on the wire, so one
 * day stands for them all.
 */
const MID_DATE = atlas.days[Math.floor(atlas.days.length / 2)].date;
const SUN = solarDay(MID_DATE, atlas.meta.origin.lat, atlas.meta.origin.lon);
const SUNRISE = SUN.sunrise / 60;
const SUNSET = SUN.sunset / 60;

const QUIETEST = atlas.hourly.indexOf(Math.min(...atlas.hourly));
/** The quietest of the hours between the morning chorus and the evening one. */
const LULL = atlas.hourly.indexOf(Math.min(...atlas.hourly.slice(8, 18)), 8);

/** The hour the chapter opens on: the last of the night, with the dawn to come. */
const OPENING = 3;

/** Seconds an hour faces the visitor while nobody is turning the ring. */
const DWELL = 3.3;

/** Seconds a hand is waited for before the day goes on by itself. */
const STAY = 16;

/** Seconds between one phrase and the next of a bird that is being watched. */
const BREATH = 5;

interface Voice {
  species: number;
  name: string;
  scientific: string;
  song: Song;
  count: number;
}

/** A bird on its way off a post: gone when it has come apart. */
interface Leaving {
  creature: Creature;
  hour: number;
}

/**
 * Chapter II — Circadien.
 *
 * A clock made of birds, standing in the vineyard. Twenty-four posts in a ring,
 * one to an hour; on each a bird that was heard in that hour, cast in bronze
 * until its hour comes round, and then alive and singing. The posts are as tall
 * as their hours are loud, the wire between them is the curve of the day, and on
 * the wires sits the whole survey: 2,665 small birds, each at the minute it was
 * recorded. When an hour faces the visitor its birds take off.
 *
 * The sky is the hour's own, and it turns with the ring. That is the chapter's
 * whole argument, and it can be seen: the tallest posts of the twenty-four stand
 * at 04:00 and 05:00, where the wire is still violet and the sun is not up. A
 * quarter of the record is sung in the dark before dawn; four percent after dusk.
 *
 * Turn the ring and the day turns. Touch a bird and it comes round; touch the
 * one in front, and another voice of the same hour takes its post.
 */
export class CircadianScene extends ChapterBase {
  readonly id = 'circadian' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.6,
    grain: 0.018,
    aberration: 0.8,
    vignette: 0.8,
    trail: 0.3,
  };

  private readonly land = createLandUniforms();
  private readonly uniforms = createClockUniforms(this.land, SUNRISE, SUNSET);
  private readonly flock: Flock;

  /** For each hour, the birds that can stand there: its own first. */
  private readonly voices: Voice[][];
  /** Which of them does. */
  private readonly onPost = new Array<number>(24).fill(0);
  private readonly birds: Creature[] = [];
  private readonly leaving: Leaving[] = [];

  private ambience: Ambience | null = null;

  /** The moment facing the visitor, in hours, never wrapped. */
  private now = OPENING;
  private speed = 0;
  /** The hour the ring is on its way to, or null in a visitor's hand. */
  private bound: number | null = OPENING;
  /** Seconds since the ring came to rest there. */
  private rested = 0;
  /** A visitor has turned the ring, or called a bird. */
  private turned = false;
  private called = false;

  /** Wall-clock start of the phrase, so that picture and sound share one clock. */
  private sungAt: number | null = null;
  /** The hour whose bird is singing, or has just sung. */
  private sungIn: number | null = null;
  private loud = 0;
  private hush: (() => void) | null = null;

  private narrow = 0;
  private high = 2;
  private readonly air = new Color(1, 1, 1);
  private readonly probe = new Vector3();
  private readonly wheel = new Matrix4();
  private readonly labels: NonNullable<Readout['labels']> = [];

  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(46);
    this.yields = false;
    this.aside = 0.09;

    this.voices = castHours();
    this.flock = createFlock(this.uniforms);
    this.scene.add(
      createLand(this.land),
      createPosts(this.uniforms),
      createPlates(this.uniforms),
      createWires(this.uniforms),
      this.flock.object,
      createLamps(this.uniforms, [SUNRISE, SUNSET])
    );
    for (let hour = 0; hour < 24; hour += 1) {
      this.birds.push(this.perch(hour));
      this.flock.gild(hour, this.voices[hour][0].species);
    }
    this.cachedReadout = this.hourReadout(OPENING);
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  /** Puts the hour's bird on its post, to be made of the flock around it. */
  private perch(hour: number): Creature {
    const voice = this.voices[hour][this.onPost[hour]];
    const { height, length } = beastSize(voice.scientific);
    const creature = new Creature(voice.scientific, {
      // A heron is not a swallow, but on a clock every figure has to be read.
      size: 1 + 0.26 * clamp((Math.max(height, length) - 0.1) / 0.5, 0, 1),
      touch: this.touch,
      tint: PALETTE.gold,
      shadow: false,
      lift: OWLS.test(voice.scientific) ? -0.35 : 1,
    });
    creature.cut(0, 0);
    creature.form = 1;
    creature.formSeconds = 1.5;
    creature.wakeSeconds = 1.3;
    this.scene.add(creature.object);
    return creature;
  }

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.now = OPENING;
    this.speed = 0;
    this.bound = this.now;
    // The first hour is only there to be left: the dawn is what is coming.
    this.rested = DWELL * 0.35;
    this.turned = false;
    this.called = false;
    this.high = this.eyeOver(this.now);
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
    // On a tall panel the text and the whole chapter list are under the picture.
    this.uniforms.uFoot.value = this.standing ? -0.02 : -0.24;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.steer(ctx);

    const hour = wrap(this.now);
    setHour(this.land, hour);
    summer(this.land, hour);
    this.ambience?.follow(hour);
    this.setMoon(hour);
    this.takeLight();

    const u = this.uniforms;
    // The clouds run on when the day is turned, and back when it is turned back.
    this.land.uTime.value = ctx.time + this.now * 16;
    this.land.uReveal.value = damp(this.land.uReveal.value, 1, 1.4, ctx.delta);
    this.land.uNarrow.value = this.narrow;
    this.land.uHouse.value = MathUtils.lerp(0.3, 0.07, this.narrow);
    u.uTime.value = ctx.time;
    u.uNow.value = hour;
    u.uHalfHeight.value = ctx.pixelHeight * 0.5;

    this.frame(ctx);
    this.perform(ctx);
    this.write();
    this.refreshReadout();
  }

  // --------------------------------------------------------------- the ring --

  /** The hour a hand has turned to, or the next one when there is no hand. */
  private steer(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    // The nearest birds go where the finger goes, and a phone, which shows one
    // and a half of them, is given a longer stride.
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * ctx.aspect * this.distance;
    const stride = Math.max(2.4, (half / RING_STEP) * 1.15);
    const drag = pointer.dragWithInertia.x * stride;

    if (Math.abs(drag) > 0.002) {
      this.now -= drag;
      this.bound = null;
      this.speed = 0;
      this.turned = true;
    } else if (pointer.activeCount === 0) {
      this.bound ??= Math.round(this.now);
      this.rested += delta;
      const alone = !this.turned || pointer.idleTime > STAY;
      if (alone && this.rested > DWELL) this.goTo(this.bound + 1);
      this.glide(this.bound, delta);
    }
    if (this.bound === null || Math.abs(this.bound - this.now) > 0.2) this.rested = 0;
  }

  private goTo(moment: number): void {
    this.bound = moment;
    this.rested = 0;
  }

  /** A critically damped pull that never turns the sky faster than it can be seen. */
  private glide(to: number, delta: number): void {
    const steps = Math.ceil(delta / 0.02);
    const dt = delta / steps;
    for (let i = 0; i < steps; i += 1) {
      this.speed += ((to - this.now) * 9 - this.speed * 6) * dt;
      this.speed = clamp(this.speed, -6, 6);
      this.now += this.speed * dt;
    }
  }

  private get front(): number {
    return Math.round(wrap(this.now)) % 24;
  }

  private tap(ndc: Vector2): void {
    let nearest = -1;
    let best = 1.3;
    this.birds.forEach((bird, hour) => {
      // Of two in one line, the one in front.
      const reach = bird.hit(ndc.x, ndc.y, this.camera) + Math.abs(fromNow(hour, this.now)) * 0.02;
      if (reach < best) {
        best = reach;
        nearest = hour;
      }
    });
    if (nearest < 0) return;
    this.turned = true;
    // Not the one that is only passing: the one the ring has come to rest on.
    if (
      this.bound !== null &&
      wrap(this.bound) === nearest &&
      Math.abs(this.bound - this.now) < 0.4
    ) {
      if (this.birds[nearest].formed > 0.9) this.callAnother(nearest);
    } else {
      this.goTo(Math.round(this.now + fromNow(nearest, this.now)));
      this.stopSong();
    }
  }

  /** Another bird of the same hour takes the post; the last comes apart. */
  private callAnother(hour: number): void {
    this.called = true;
    const list = this.voices[hour];
    this.stopSong();
    if (list.length < 2) return;
    const old = this.birds[hour];
    old.form = 0;
    old.voice = 0;
    this.leaving.push({ creature: old, hour });
    this.onPost[hour] = (this.onPost[hour] + 1) % list.length;
    const voice = list[this.onPost[hour]];
    const next = this.perch(hour);
    next.wake = 1;
    this.birds[hour] = next;
    this.flock.gild(hour, voice.species);
    speciesSelection.set(voice.name);
    this.rested = 0;
    this.readoutKey = '';
  }

  // -------------------------------------------------------------- the frame --

  private get distance(): number {
    return MathUtils.lerp(6.5, 8.4, this.narrow);
  }

  /** How far over the wire the eye rides. */
  private get over(): number {
    return MathUtils.lerp(1.6, this.standing ? 1.9 : 2.4, this.narrow);
  }

  private eyeOver(moment: number): number {
    return wireAt(moment) + this.over;
  }

  /** The eye rides up the wire with the hour, and the frame stays composed. */
  private frame(ctx: FrameContext): void {
    this.high = damp(this.high, this.eyeOver(this.now), 3, ctx.delta);
    const top = this.high - this.over;
    const { distance } = this;
    const breath = Math.sin(ctx.time * 0.13);
    this.camera.position.set(breath * 0.12, this.high + Math.sin(ctx.time * 0.19) * 0.04, distance);

    // Where on the screen the bird in front stands, up from the middle.
    const stands = MathUtils.lerp(-0.12, this.standing ? 0.33 : 0.2, this.narrow);
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const down = Math.atan2(top + 0.85 - this.high, distance);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(down - Math.atan(stands * half), breath * 0.012, 0);
    this.land.uEye.value = this.high;
    aim(this.land, this.camera);

    const u = this.uniforms;
    u.uFlock.value.set(0, top + MathUtils.lerp(2.0, 2.2, this.narrow), -2.6);
    u.uSpread.value.set(
      MathUtils.lerp(3.1, 1.75, this.narrow),
      MathUtils.lerp(0.95, 1.15, this.narrow),
      1.7
    );
    // Fingers land in the plane the front bird stands in.
    this.interactionPlane.normal.set(0, 0, 1);
    this.interactionPlane.constant = 0;
  }

  /** The moon crosses while the sun is away, and the stars wheel with the ring. */
  private setMoon(hour: number): void {
    const night = clamp(wrap(hour - 20) / 9.3, 0, 1);
    const up = -0.08 + MathUtils.lerp(0.32, 0.215, this.narrow) * Math.sin(night * Math.PI);
    const across = MathUtils.lerp(-0.3, 0.34, night) * MathUtils.lerp(1, 0.45, this.narrow);
    this.land.uMoon.value
      .set(Math.sin(across) * Math.cos(up), Math.sin(up), -Math.cos(across) * Math.cos(up))
      .normalize();
    this.wheel.makeRotationAxis(POLE, (this.now / 24) * Math.PI * 2);
    this.land.uWheel.value.setFromMatrix4(this.wheel);
  }

  /** What the sky lends the birds: blue at night, rose at dawn, white at noon. */
  private takeLight(): void {
    const sun = this.land.uSunLight.value;
    const night = this.land.uNight.value;
    this.air
      .setRGB(0.8 + sun.r * 0.24, 0.78 + sun.g * 0.28, 0.84 + sun.b * 0.24)
      .lerp(NIGHT, night);
    this.uniforms.uAir.value.copy(this.air);
    this.uniforms.uMist.value
      .copy(this.land.uLow.value[0])
      .lerp(this.land.uLow.value[1], 0.5)
      .multiplyScalar(0.5);
  }

  // -------------------------------------------------------------- the birds --

  private perform(ctx: FrameContext): void {
    const { front } = this;
    const settled = this.bound !== null && Math.abs(this.bound - this.now) < 0.12;
    const reveal = this.land.uReveal.value;

    this.birds.forEach((bird, hour) => {
      this.stand(bird, hour, ctx);
      bird.wake = hour === front ? 1 : 0;
      bird.voice = hour === front ? this.loud : 0;
      bird.update(ctx.time, ctx.delta, reveal);
    });
    for (let i = this.leaving.length - 1; i >= 0; i -= 1) {
      const { creature, hour } = this.leaving[i];
      this.stand(creature, hour, ctx);
      creature.update(ctx.time, ctx.delta, reveal);
      if (creature.formed > 0.002) continue;
      creature.dispose();
      this.leaving.splice(i, 1);
    }

    // -- the song ---------------------------------------------------------------
    let heard = 0;
    if (this.sungAt !== null && this.sungIn !== null) {
      const { song } = this.voiceAt(this.sungIn);
      // The sound was put forty milliseconds ahead; the picture waits for it.
      const clock = (performance.now() - this.sungAt) / 1000 - 0.04;
      heard = loudness(song, clock);
      if (this.sungIn !== front) this.stopSong();
      else if (clock > song.length + BREATH && this.turned) this.stopSong();
    }
    if (settled && this.entered && this.sungIn !== front && this.birds[front].formed > 0.9)
      this.startSong(front);
    this.loud = damp(this.loud, heard, heard > this.loud ? 26 : 11, ctx.delta);
    this.uniforms.uVoice.value = this.loud;
  }

  /** Sets a bird on top of its post, wherever the ring has brought that. */
  private stand(bird: Creature, hour: number, ctx: FrameContext): void {
    ringPoint(hour, this.now, bird.object.position);
    bird.object.position.y = postOf(hour);
    if (bird.formed < 1 || bird.form < 1) {
      const { x, y, z } = bird.object.position;
      bird.setSources(
        SCATTER.map(([dx, dy, dz]) => new Vector3(x + dx, y + 0.9 + dy, z + dz - 0.8))
      );
    }
    // Going under the type it draws in on its post, and is gone before the text.
    this.probe
      .copy(bird.object.position)
      .setY(postOf(hour) + 0.4)
      .project(this.camera);
    const shows = besideType(this.probe.x, this.probe.y, this.narrow, this.uniforms.uFoot.value);
    bird.object.visible = shows > 0.03;
    // The hour steps forward: its bird is the one the picture is of.
    const near = clamp(1 - Math.abs(fromNow(hour, this.now)) / 0.75, 0, 1);
    bird.grown = (1 + 0.72 * near * near * (3 - 2 * near)) * Math.max(0.03, Math.sqrt(shows));
    bird.light = 0.4 + 0.6 * shows;
    bird.face(this.camera, ctx.time, ctx.delta, 0.3);
    bird.air = this.air;
  }

  private voiceAt(hour: number): Voice {
    return this.voices[hour][this.onPost[hour]];
  }

  private startSong(hour: number): void {
    this.stopSong();
    this.sungIn = hour;
    this.sungAt = performance.now();
    const { song } = this.voiceAt(hour);
    const bus = this.ambience?.bus;
    if (!bus) return;
    // In company it sings out; to an empty room, under its breath.
    const gain = bus.context.createGain();
    gain.gain.value = this.turned ? 0.9 : 0.4;
    gain.connect(bus.destination);
    this.hush = sing(bus.context, gain, song);
    if (this.turned) this.ambience?.duck(song.length + 0.6, 0.3);
  }

  private stopSong(): void {
    this.hush?.();
    this.hush = null;
    this.sungAt = null;
    this.sungIn = null;
  }

  // ----------------------------------------------------------------- readout --

  /** The two lamps on the wire say what they are when they come by. */
  private write(): void {
    this.labels.length = 0;
    const now = wrap(this.now);
    for (const [name, hour] of LAMPS) {
      if (Math.abs(fromNow(hour, now)) > 2.6) continue;
      ringPoint(hour, now, this.probe).setY(wireAt(hour) + 0.24);
      this.probe.project(this.camera);
      if (besideType(this.probe.x, this.probe.y, this.narrow, this.uniforms.uFoot.value) < 0.7)
        continue;
      this.labels.push({
        text: `${name} ${formatClock(hour * 60)}`,
        x: (this.probe.x + 1) / 2,
        y: (1 - this.probe.y) / 2,
        strong: false,
      });
    }
  }

  private refreshReadout(): void {
    const key = `${this.front}-${this.onPost[this.front]}-${this.turned}-${this.called}`;
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = this.hourReadout(this.front);
  }

  private hourReadout(hour: number): Readout {
    const { name, count } = this.voiceAt(hour);
    const total = atlas.hourly[hour];
    // How to read the ring, until somebody has it in hand; then only what is new.
    const more =
      remark(hour) ?? (this.turned ? undefined : 'Plus le poteau est haut, plus il y a de voix');
    return {
      eyebrow: name,
      title: formatHour(hour),
      body: `${[`${count} voix sur ${total}`, lightAt(hour), more].filter(Boolean).join('. ')}.`,
      stats: [
        { label: 'Voix', value: String(total) },
        { label: 'Espèces', value: String(speciesIn(hour)) },
      ],
      accent: hour < SUNRISE || hour > SUNSET ? PALETTE.aurora : PALETTE.gold,
      legend: [
        { label: name, color: PALETTE.gold },
        { label: 'Les autres voix', color: '#a99f92' },
      ],
      source: 'Every1Counts & BirdNET · chants imités au synthétiseur',
      labels: this.labels,
      hint: !this.turned
        ? undefined
        : this.called
          ? null
          : { gesture: 'tap', text: 'Touchez l’oiseau : une autre voix vient' },
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.stopSong();
    for (const bird of this.birds) bird.dispose();
    for (const { creature } of this.leaving) creature.dispose();
    super.dispose();
  }
}

/** Post to post along the front of the ring, in scene units. */
const RING_STEP = 2.14;

/** The stars turn about a point over the hills, not about the visitor. */
const POLE = new Vector3(0, 0.42, -0.91).normalize();

const NIGHT = new Color().setRGB(0.5, 0.58, 0.86);

/** Where round a post the marks of a bird come in from. */
const SCATTER = [
  [-1.6, 0.5, 0],
  [1.5, 0.9, -0.6],
  [0.3, 1.5, -1],
  [-0.7, 1.1, 0.4],
  [1.0, 0.1, 0.5],
] as const;

const LAMPS = [
  ['Lever', SUNRISE],
  ['Coucher', SUNSET],
] as const;

function wrap(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

/** Hours from `now` to an hour, by the shorter way round. */
function fromNow(hour: number, now: number): number {
  return wrap(hour - now + 12) - 12;
}

/** What the sun was doing while the recorders listened, at the top of the hour. */
function lightAt(hour: number): string {
  if (hour < SUNRISE && hour + 1 > SUNRISE)
    return `Le soleil se lève à ${formatClock(SUN.sunrise)}`;
  if (hour < SUNSET && hour + 1 > SUNSET) return `Le soleil se couche à ${formatClock(SUN.sunset)}`;
  if (hour > SUNRISE && hour < SUNSET) return 'En plein jour';
  return hour < 12 ? 'Avant le lever du soleil' : 'Après le coucher du soleil';
}

/** Something true and particular to the hour, for the hours that have it. */
function remark(hour: number): string | undefined {
  if (hour === peakHour) return 'C’est l’heure la plus sonore';
  if (hour === QUIETEST) return 'C’est l’heure la plus calme';
  if (hour === LULL) return 'C’est le creux de la journée';
  if (hour === 4) return `Déjà ${speciesIn(hour)} espèces chantent`;
  if (hour === 19) return 'En une heure, presque trois fois moins de voix';
  return undefined;
}

function speciesIn(hour: number): number {
  return atlas.species.filter(s => s.hourly[hour] > 0).length;
}

/** The birds of every hour that have a body and a song, its own bird first. */
function castHours(): Voice[][] {
  const singers = SINGERS.flatMap(([name, scientific]) => {
    const species = atlas.species.findIndex(s => s.name === name);
    return species < 0 || AFLOAT.has(scientific) ? [] : [{ species, name, scientific }];
  });
  return WATCH.map((own, hour) => {
    const heard = singers
      .map(s => ({ ...s, song: SONGS[s.scientific], count: atlas.species[s.species].hourly[hour] }))
      .filter(s => s.count > 0 && s.song)
      .sort((a, b) => Number(b.name === own) - Number(a.name === own) || b.count - a.count);
    if (heard[0]?.name !== own) throw new Error(`${own} was not heard at ${hour}:00`);
    return heard.slice(0, CALLS);
  });
}
