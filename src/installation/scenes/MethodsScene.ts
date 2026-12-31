import { Color, MathUtils, Vector2, Vector3 } from 'three';
import { beast } from '../data/bestiary';
import senses from '../data/senses.json';
import { formatPassageDate, passages } from '../data/passages';
import type { Ambience } from '../engine/Ambience';
import { PALETTE } from '../engine/palette';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { besideType } from './birdClock';
import { hash } from './callSky';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, setHour } from './chorusLand';
import { Creature } from './creature';
import { EYE, gather, Glade, type Member, SHARED, sitDown } from './glade';
import { createFrame } from './moonlets';
import { createOak, STUMP } from './oak';
import { EYES } from './procession';
import { type Beam, createBeam, createSenses, seamAt, throughBoth, WAVES } from './senses';
import { FLIGHT, Songline } from './songline';

/** Seconds after the last touch before the glade shows itself round again. */
const LINGER = 28;
/** The night they are all met in: late, before the moon is down. */
const HOUR = 22.7;
/** How far a sound goes in a second, in halves of the screen; and how long it lasts. */
const SPEED = 0.66;
const LASTS = 3.1;
/** Between two flashes nobody asked for: slower than anything that can hurt. */
const RECHARGE = 7.5;
/** Where the called one stands, when it is not on the stump. */
const STAGE = new Vector3(0.4, 0, -8.3);
/** The recorder on its stake, and the camera on its own. */
const RECORDER = { x: -1.95, z: -10.3, size: 2.0 };
const TRAP = { x: 3.05, z: -10.2, size: 1.6 };

type Mode = 'ear' | 'eye' | 'both';

/** With nobody there: the line goes over it once, then a bird, an animal, the four. */
type Step = 'sweep' | 'bird' | 'animal' | 'both';
const PROGRAMME: [step: Step, seconds: number][] = [
  ['sweep', 10.5],
  ['bird', 9],
  ['animal', 8],
  ['both', 8.5],
];
const CALLED_BIRDS = ['Oriolus oriolus', 'Strix aluco', 'Cuculus canorus', 'Merops apiaster'];
const CALLED_ANIMALS = ['Vulpes vulpes', 'Meles meles', 'Canis aureus', 'Capreolus capreolus'];

interface Shot {
  post: string;
  day: string;
  minute: number;
}
interface Voice {
  voices: number;
  sure: number;
  day: string;
  minute: number;
  post: string;
}
const SEEN = senses.seen as Record<string, Shot[]>;
const HEARD = senses.heard as Record<string, Voice>;

interface Guest {
  member: Member;
  creature: Creature;
  /** On the stump, or before it, and not at home. */
  staged: boolean;
  grown: number;
  share: number;
  /** Seconds since it last sang for itself. */
  sung: number;
  /** Which way it faces at home. */
  mirrored: boolean;
}

/** A sound on its way out. */
interface Wave {
  x: number;
  y: number;
  age: number;
  strength: number;
}

/**
 * Chapter IX — Méthodes.
 *
 * How any of this is known. There were two instruments on the estate, an ear and
 * an eye, and neither found what the other did: of a hundred and fifteen birds and
 * fifteen animals, four are in both lists. So here is one glade, at night, with a
 * line of light in it, and either side of the line is the glade as one of the two
 * has it. The microphone's side is dark until somebody sings, and what is seen is
 * seen by the sound going over it; there the fox is a hole in the light. The
 * camera's side is silver and waits for its flash, and there it is the oriole that
 * is missing.
 *
 * The line goes with the hand. Touch somebody, and it goes to whoever knows them.
 */
export class MethodsScene extends ChapterBase {
  readonly id = 'methods' as const;
  readonly look = {
    exposure: 1.12,
    bloom: 0.34,
    grain: 0.02,
    aberration: 0.5,
    vignette: 0.62,
    trail: 0,
  };

  private readonly senses = createSenses();
  private readonly land = createLandUniforms();
  private readonly glade = new Glade();
  private readonly beam: Beam;
  private readonly songline = new Songline();
  private readonly finder = createFrame();
  private readonly guests: Guest[];
  private readonly recorder: Creature;
  private readonly trap: Creature;
  private readonly oak: ReturnType<typeof createOak>;
  private readonly oakUniforms = {
    ...this.senses,
    uTime: { value: 0 },
    uReveal: this.land.uReveal,
    uHalfHeight: this.touch.uHalfHeight,
    uNarrow: this.land.uNarrow,
    uFoot: { value: -0.24 },
  };

  // -- the line --
  /** Across the middle of the screen, in halves of its height. */
  private line = 2;
  private held = false;
  private pulled = 0;
  /** Where a hand has left it, in halves of the width. */
  private left: number | null = null;

  // -- what is going on --
  private mode: Mode | null = null;
  private chosen: number | null = null;
  private asked = 0;
  private shot = 0;
  private taken = false;
  private flash = 0;
  private sinceFlash = 0;
  private song: { score: Song; from: number } | null = null;
  private hush: (() => void)[] = [];
  private readonly waves: Wave[] = Array.from({ length: WAVES }, () => ({
    x: 0,
    y: 0,
    age: 99,
    strength: 0,
  }));
  private nextVoice = 0.6;
  private lastWave = 0;
  private touched = false;
  private pulledOnce = false;
  private called = false;
  private step = 0;
  private lap = 0;
  private rested = 0;

  private narrow = 0;
  private foot = -0.24;
  private zoom = 0;
  private ambience: Ambience | null = null;

  /** From the glade's own places to the visitor's: a phone stands further back. */
  private readonly shift = new Vector3();
  private readonly spot = new Vector3();
  private readonly probe = new Vector3();
  private readonly beak = new Vector3();
  private readonly foam = new Vector3();
  private readonly glass = new Vector3();
  private readonly air = new Color();
  private readonly tone = new Color();
  private readonly labels: NonNullable<Readout['labels']> = [];
  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(44);
    this.yields = false;
    this.land.uEye.value = EYE;
    this.land.uHouse.value = -0.17;
    this.land.uMoon.value.set(0.1, 0.36, -0.92).normalize();
    setHour(this.land, HOUR);
    const painted = createLand(this.land, 1, { value: 1 }, this.glade);
    this.beam = createBeam(this.senses);
    this.oak = createOak(this.oakUniforms);
    this.scene.add(
      throughBoth(painted as Parameters<typeof throughBoth>[0], this.senses, {}, 0.5),
      this.oak,
      this.songline.object,
      this.finder.object,
      this.beam.object
    );
    this.finder.uniforms.uTone.value.setRGB(0.72, 0.9, 1);
    this.guests = gather().map((member, i) => ({
      member,
      creature: this.model(member),
      staged: false,
      grown: 1,
      share: 0,
      sung: 9,
      mirrored: hash(i * 7.3 + 1) > 0.5,
    }));
    this.recorder = this.instrument('Enregistreur', RECORDER.size);
    this.trap = this.instrument('Piège photo', TRAP.size);
    this.cachedReadout = this.gladeReadout();
  }

  private model(member: Member): Creature {
    const creature = new Creature(member.body, {
      size: member.size,
      touch: this.touch,
      tint: PALETTE.gold,
      eyes: member.seen ? EYES[member.body] : undefined,
      shadow: member.on === 'ground' ? 0.5 : false,
      senses: this.senses,
    });
    creature.formSeconds = 1.1;
    creature.cut(1, 1);
    this.scene.add(creature.object);
    return creature;
  }

  private instrument(name: string, size: number): Creature {
    const it = new Creature(name, {
      size,
      touch: this.touch,
      tint: PALETTE.gold,
      senses: this.senses,
    });
    it.cut(1, 1);
    this.scene.add(it.object);
    return it;
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.beam.uniforms.uShown.value = 0;
    this.release();
    this.mode = null;
    this.left = null;
    this.held = false;
    this.touched = false;
    this.pulledOnce = false;
    this.called = false;
    this.step = 0;
    this.rested = 0;
    this.flash = 0;
    this.sinceFlash = 0;
    this.nextVoice = 0.5;
    this.zoom = 0;
    for (const wave of this.waves) wave.age = 99;
    this.line = this.limits[1] * this.camera.aspect;
    for (const guest of this.guests) this.home(guest);
    this.readoutKey = '';
    const sought = this.guests.findIndex(({ member }) => member.name === speciesSelection.name);
    if (sought >= 0 && this.guests[sought].member.here) this.call(sought);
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
    this.shift.set(-0.9 * this.narrow, 0, -2.5 * this.narrow);
    this.glade.lay(2.5 * this.narrow, this.land.uHouse.value);
    this.oak.position.copy(this.shift);
    this.aimAt(0, 0);
    this.camera.updateMatrixWorld();
    sitDown(
      this.guests.map(guest => guest.member),
      at => {
        this.probe
          .copy(at)
          .add(this.shift)
          .setY(at.y + 0.4)
          .project(this.camera);
        const { x, y } = this.probe;
        if (Math.abs(x) > (this.narrow > 0.5 ? 0.9 : 0.94) || y > 0.86) return 0;
        return besideType(x, y, this.narrow, this.foot);
      }
    );
    for (const guest of this.guests) this.home(guest);
    this.recorder.object.position.set(RECORDER.x, 0, RECORDER.z).add(this.shift);
    this.trap.object.position.set(TRAP.x, 0, TRAP.z).add(this.shift);
    this.senses.uLine.value.w = this.camera.aspect;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.direct(ctx);
    this.look_(ctx);
    this.draw(ctx);
    this.stand(ctx);
    this.perform(ctx);
    this.write(ctx);
    this.refreshReadout();
  }

  // -------------------------------------------------------------- the evening --

  setMode(id: string): void {
    this.handled();
    const again = this.mode === id && this.chosen === null;
    this.release();
    this.left = null;
    this.mode = again ? null : (id as Mode);
  }

  private handled(): void {
    this.touched = true;
    this.rested = 0;
  }

  /** How far to either side the line can be put, and where it rests, in halves of the width. */
  private get limits(): [number, number, number] {
    const n = this.narrow;
    return [
      MathUtils.lerp(-0.27, -0.88, n),
      MathUtils.lerp(0.5, 0.88, n),
      MathUtils.lerp(0.12, 0.02, n),
    ];
  }

  private direct(ctx: FrameContext): void {
    const { pointer, delta } = ctx;
    this.asked += delta;
    this.rested += delta;
    this.sinceFlash += delta;

    const drag = pointer.dragWithInertia;
    this.pulled = pointer.activeCount > 0 ? this.pulled + Math.abs(drag.x) : 0;
    this.held = this.pulled > 0.035;
    if (this.held) {
      this.handled();
      this.pulledOnce = true;
      const [least, most] = this.limits;
      for (const touch of pointer.touches.values())
        if (touch.down) this.left = clamp(touch.ndc.x, least, most);
      this.mode = null;
    }

    if (!this.touched) this.show();
    else if (this.rested > LINGER) {
      this.release();
      this.mode = null;
      this.left = null;
      this.touched = false;
      this.step = 0;
      this.rested = 0;
    }
    this.ambience?.follow(HOUR);
  }

  /** The programme, for a room with nobody in it. */
  private show(): void {
    if (this.rested < PROGRAMME[this.step][1]) return;
    this.step = (this.step + 1) % PROGRAMME.length;
    this.rested = 0;
    this.release();
    this.mode = null;
    const [next] = PROGRAMME[this.step];
    if (next === 'sweep') this.lap += 1;
    else if (next === 'both') this.mode = 'both';
    else {
      const from = next === 'bird' ? CALLED_BIRDS : CALLED_ANIMALS;
      const name = from[this.lap % from.length];
      const i = this.guests.findIndex(guest => guest.member.scientific === name);
      if (this.guests[i]?.member.here) this.call(i);
    }
  }

  /** Where the line wants to be, in halves of the width. */
  private get wanted(): number {
    const [least, most, rest] = this.limits;
    if (this.held && this.left !== null) return this.left;
    if (this.chosen !== null && this.left === null) {
      const { member, creature } = this.guests[this.chosen];
      this.probe.copy(this.spotFor(this.guests[this.chosen])).project(this.camera);
      const wide = (creature.reach * this.larger(this.guests[this.chosen])) / this.breadth;
      // Through its breast; a long tail is behind that.
      if (member.heard && member.seen)
        return this.probe.x + (member.on === 'ground' ? wide * 0.3 : 0);
      return clamp(
        member.heard ? this.probe.x + wide + 0.24 : this.probe.x - wide - 0.1,
        least,
        most
      );
    }
    if (this.left !== null) return this.left;
    if (this.mode === 'ear') return most;
    if (this.mode === 'eye') return least;
    if (this.mode === 'both' || this.touched) return rest;
    // The sweep: over it all from one side to the other, and back to the middle.
    const t = this.rested;
    if (t < 2.2) return most;
    if (t < 5.6) return MathUtils.lerp(most, least, MathUtils.smootherstep(t, 2.2, 5.6));
    return MathUtils.lerp(least, rest, MathUtils.smootherstep(t, 6.6, 9.2));
  }

  // ---------------------------------------------------------------- the frame --

  private half = 0.4;
  /** Half the width of what is in view where the called one stands. */
  private breadth = 5;

  private aimAt(zoom: number, sway: number): void {
    const { camera, narrow } = this;
    const base = Math.tan(MathUtils.degToRad(MathUtils.lerp(44, 60, narrow) / 2));
    // Going closer, one looks down a little: at whoever has come, and not over it.
    const horizon =
      MathUtils.lerp(-0.1, this.standing ? 0.27 : 0.11, narrow) +
      zoom * MathUtils.lerp(0.13, 0.1, narrow);
    this.half = base * (1 - MathUtils.lerp(0.17, 0.08, narrow) * zoom);
    this.breadth = this.half * camera.aspect * (8.7 + 2.5 * narrow);
    camera.fov = MathUtils.radToDeg(Math.atan(this.half)) * 2;
    camera.updateProjectionMatrix();
    camera.position.set(sway * 0.1, EYE, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      Math.atan(-horizon * this.half),
      zoom * MathUtils.lerp(0.07, 0, narrow) - sway * 0.004,
      0
    );
  }

  private look_(ctx: FrameContext): void {
    this.zoom = damp(this.zoom, this.chosen !== null ? 1 : 0, 1.9, ctx.delta);
    this.aimAt(this.zoom, Math.sin(ctx.time * 0.17) + ctx.pointer.centroid.x * 1.2);
    aim(this.land, this.camera);
  }

  // ----------------------------------------------------------- sound and light --

  private draw(ctx: FrameContext): void {
    const { senses: s, land, camera, beam } = this;
    const { delta } = ctx;
    land.uTime.value = ctx.time;
    land.uNarrow.value = this.narrow;
    land.uReveal.value = damp(land.uReveal.value, 1, 1.5, delta);
    this.oakUniforms.uTime.value = ctx.time;
    this.oakUniforms.uFoot.value = this.foot;

    const goal = this.wanted * camera.aspect;
    this.line = damp(this.line, goal, this.held ? 16 : 2.1, delta);
    s.uLine.value.set(this.line, 0.05, 0.004, camera.aspect);
    s.uTick.value = ctx.time;

    // -- the sounds on their way --
    this.waves.forEach((wave, i) => {
      wave.age += delta;
      const left = clamp(1 - wave.age / LASTS, 0, 1);
      s.uWaves.value[i].set(wave.x, wave.y, wave.age * SPEED, wave.strength * left ** 1.4);
    });

    // -- the flash --
    this.flash = Math.max(0, this.flash - delta * (0.22 + this.flash * 1.35));
    const [least, , rest] = this.limits;
    const open = this.line / camera.aspect < Math.max(rest + 0.16, least + 0.1);
    if (this.chosen === null && open && this.sinceFlash > RECHARGE) this.flare(0.85);
    s.uFlash.value = this.flash;
    this.trap.centre(this.glass);
    this.glass.y = this.trap.object.position.y + TRAP.size * 0.62;
    this.glass.x -= 0.1;
    this.glass.z += 0.16;
    this.probe.copy(this.glass).project(camera);
    s.uLens.value.set(this.probe.x * camera.aspect, this.probe.y, 0);

    // -- the grip --
    const { uniforms } = beam;
    uniforms.uShown.value = land.uReveal.value;
    uniforms.uHeld.value = damp(uniforms.uHeld.value, this.held ? 1 : 0, 8, delta);
    uniforms.uGrip.value.set(
      MathUtils.lerp(-0.36, this.foot + 0.1, this.narrow),
      Math.max(0.048, 54 / ctx.height)
    );
    uniforms.uFoot.value = this.narrow > 0.5 ? this.foot - 0.12 : -2;
  }

  private flare(strength: number): void {
    this.flash = strength;
    this.sinceFlash = 0;
  }

  /** Somebody has made a sound: from here it goes out over everything. */
  private ring(guest: Guest, strength: number): void {
    this.probe.copy(guest.creature.object.position);
    this.probe.y += guest.creature.height * guest.grown * 0.7;
    this.probe.project(this.camera);
    let oldest = this.waves[0];
    for (const wave of this.waves) if (wave.age > oldest.age) oldest = wave;
    oldest.x = this.probe.x * this.camera.aspect;
    oldest.y = this.probe.y;
    oldest.age = 0;
    oldest.strength = strength;
  }

  // --------------------------------------------------------------- the animals --

  private larger(guest: Guest): number {
    const { creature, member } = guest;
    if (this.chosen !== null && this.guests[this.chosen] === guest) {
      if (member.on === 'ground')
        return Math.min(2.6 / creature.height, (3.5 - 0.7 * this.narrow) / (creature.reach * 2));
      return Math.min(2.45 / creature.height, 3 / (creature.reach * 2));
    }
    const kin = member.heard && member.seen;
    return this.mode === 'both' && kin ? 1.55 : 1;
  }

  /** Under its feet, wherever it is to be now. */
  private spotFor(guest: Guest): Vector3 {
    const { member, staged } = guest;
    if (!staged) this.spot.copy(member.home);
    else if (member.on === 'ground') this.spot.copy(STAGE);
    else this.spot.set(STUMP.x, STUMP.top, STUMP.z + 0.04);
    return this.spot.add(this.shift);
  }

  private home(guest: Guest): void {
    guest.staged = false;
    guest.grown = this.larger(guest);
    guest.creature.object.visible = guest.member.here;
    guest.creature.cut(1, 1);
  }

  private stand(ctx: FrameContext): void {
    const { camera, chosen, mode } = this;
    const reveal = this.land.uReveal.value;
    const lead = chosen === null ? null : this.guests[chosen];
    const loud = this.song
      ? loudness(this.song.score, (performance.now() - this.song.from) / 1000 - 0.04)
      : 0;

    this.guests.forEach((guest, i) => {
      const { member, creature } = guest;
      if (!member.here) {
        creature.object.visible = false;
        return;
      }
      const leads = chosen === i;
      // The one who lives on the stump gives it up while it is wanted.
      const away = member.on === 'stump' && lead !== null && !leads && lead.member.on !== 'ground';
      if (away !== (creature.form === 0)) {
        creature.setSources([this.spotFor(guest).clone().setY(0.4)]);
        creature.form = away ? 0 : 1;
      }

      guest.grown = guest.staged
        ? this.larger(guest)
        : damp(guest.grown, this.larger(guest), 2.6, ctx.delta);
      creature.grown = guest.grown;
      const at = this.spotFor(guest);
      const far = at.distanceTo(camera.position);
      const pixels = ((member.size * guest.grown) / (far * 2 * this.half)) * ctx.pixelHeight;
      const share = clamp(Math.ceil((pixels / 300) ** 1.25 * 8) / 8, 0.125, 1);
      if (share !== guest.share) {
        guest.share = share;
        creature.detail = share;
      }

      this.probe
        .copy(at)
        .setY(at.y + member.size * 0.5)
        .project(camera);
      const clear = besideType(this.probe.x, this.probe.y, this.narrow, this.foot);
      creature.object.visible = clear > 0.03;
      creature.light = clear * (lead && !leads ? 0.42 : 1);
      creature.air = this.air.setRGB(1.12, 1.06, 1.02);

      const four = mode === 'both' && lead === null;
      creature.known.set(
        damp(creature.known.x, member.heard && (!four || member.seen) ? 1 : 0, 3, ctx.delta),
        damp(creature.known.y, member.seen && (!four || member.heard) ? 1 : 0, 3, ctx.delta)
      );
      const seen = this.probe.x * camera.aspect > seamAt(this.senses, this.probe.y);
      creature.shine = seen ? 0.25 + 0.75 * clamp(this.flash * 1.6, 0, 1) : 0.1;

      // -- which way it looks: birds that are called, to the microphone --
      guest.sung += ctx.delta;
      const left = guest.staged ? member.on !== 'ground' : guest.mirrored && member.on !== 'trunk';
      if (left) {
        const sway = Math.sin(ctx.time * 0.23 + i * 2.1) * (guest.staged ? 0.12 : 0.3);
        // Its best side, in a mirror: an owl is seen by its face, a dove from the side.
        creature.turn = Math.PI - (beast(member.body)?.yaw ?? -0.42) + sway;
      } else creature.face(camera, ctx.time, ctx.delta, guest.staged ? 0.16 : 0.3);

      creature.voice = leads
        ? loud
        : Math.max(0, Math.sin(guest.sung * 17)) * Math.exp(-guest.sung * 2.2) * 1.4;
      creature.update(ctx.time, ctx.delta, reveal);
      creature.object.position.set(at.x, at.y - member.drop * guest.grown, at.z);
    });

    for (const it of [this.recorder, this.trap]) {
      it.air = this.air.setRGB(1.25, 1.18, 1.12);
      it.update(ctx.time, ctx.delta, reveal);
    }
    this.recorder.face(camera, ctx.time, ctx.delta, 0.1);
    const { x, z } = this.trap.object.position;
    this.trap.turn = Math.atan2(-(STAGE.z + this.shift.z - z), STAGE.x + this.shift.x - x) - 0.35;
  }

  // ----------------------------------------------------------- the performance --

  private perform(ctx: FrameContext): void {
    const { chosen, camera } = this;
    // -- everybody else, now and then: the dark side is lit by nothing but them --
    this.nextVoice -= ctx.delta;
    if (this.nextVoice < 0) {
      this.nextVoice = chosen === null ? 0.85 + Math.random() * 0.5 : 2.6;
      const able = this.guests.filter((guest, i) => {
        if (!guest.member.here || i === chosen || guest.creature.known.x < 0.6 || guest.staged)
          return false;
        this.probe.copy(this.spotFor(guest)).project(camera);
        return (
          this.probe.x * camera.aspect < this.line - 0.04 &&
          besideType(this.probe.x, this.probe.y + 0.05, this.narrow, this.foot) > 0.5
        );
      });
      const singer = able[Math.floor(Math.random() * able.length)];
      if (singer && (chosen === null || !this.song)) {
        singer.sung = 0;
        this.ring(singer, chosen === null ? 0.85 : 0.35);
      }
    }

    const it = chosen === null ? null : this.guests[chosen];
    const now = this.song ? (performance.now() - this.song.from) / 1000 : -1;
    if (it && this.song) {
      const loud = loudness(this.song.score, now - 0.04);
      if (loud > 0.25 && ctx.time - this.lastWave > 0.62) {
        this.lastWave = ctx.time;
        this.ring(it, 0.75 + 0.35 * loud);
      }
      if (now > this.song.score.length + FLIGHT + 0.3) this.song = null;
    }

    // -- the score, from the beak to the foam --
    const n = this.recorder.object.position;
    this.foam.set(n.x + 0.24, n.y + RECORDER.size * 0.745, n.z + 0.12);
    if (it) {
      it.creature.centre(this.beak);
      const { height, reach } = it.creature;
      const g = it.grown;
      const p = it.creature.object.position;
      this.beak.set(
        p.x + (it.member.on === 'ground' ? 0.7 : -0.62) * reach * g,
        p.y + height * g * 0.86,
        p.z + 0.2
      );
    }
    this.songline.update(
      this.beak,
      this.foam,
      this.song ? now : -1,
      MathUtils.lerp(0.95, 0.85, this.narrow),
      this.land.uReveal.value,
      ctx.pixelHeight * 0.5
    );

    // -- the picture --
    if (it?.member.seen && !this.taken) {
      const after = it.member.heard && this.scoreOf(it) ? this.scoreOf(it)!.length + 1.9 : 1.35;
      if (this.asked > after) this.photograph(it);
    }

    // -- the two small lamps --
    const arriving = this.song && now > FLIGHT ? loudness(this.song.score, now - FLIGHT) : 0;
    const blink = Math.max(0, Math.sin(ctx.time * 2.4)) ** 8 * 0.35;
    this.probe.set(n.x + 0.02, n.y + RECORDER.size * 0.84, n.z + 0.2);
    this.songline.shine(
      0,
      this.probe,
      this.tone
        .setRGB(1, 0.42, 0.12)
        .multiplyScalar((blink + arriving * 1.2) * this.land.uReveal.value),
      0.34 + arriving * 0.5
    );
    this.songline.shine(
      1,
      this.glass,
      this.tone.setRGB(0.78, 0.92, 1).multiplyScalar(this.flash ** 1.6 * 1.5),
      0.7 + this.flash * 1.5
    );
    this.focus(ctx, it);
  }

  private scoreOf(guest: Guest): Song | undefined {
    return SONGS[guest.member.scientific];
  }

  private photograph(guest: Guest): void {
    if (this.taken && this.sinceFlash < 1.6) return;
    if (this.taken) this.shot += 1;
    this.taken = true;
    this.flare(1);
    guest.creature.shine = 1;
    this.click();
  }

  /** The corners of the picture, round whoever is in it. */
  private focus(ctx: FrameContext, it: Guest | null): void {
    const { uniforms } = this.finder;
    const shows = it !== null && it.member.seen && this.taken;
    uniforms.uShown.value = damp(uniforms.uShown.value, shows ? 0.9 : 0, shows ? 9 : 12, ctx.delta);
    uniforms.uPixel.value.set(2 / ctx.width, 2 / ctx.height);
    if (!it || !shows) return;
    const { creature, grown } = it;
    const p = creature.object.position;
    this.probe.set(p.x, p.y + it.member.drop * grown * 0.5 + (creature.height * grown) / 2, p.z);
    const far = this.probe.distanceTo(this.camera.position);
    this.probe.project(this.camera);
    uniforms.uAt.value.set(this.probe.x, this.probe.y);
    uniforms.uHalf.value.set(
      (creature.reach * grown * 1.12) / (far * this.half * this.camera.aspect),
      (creature.height * grown * 0.6) / (far * this.half)
    );
  }

  // ----------------------------------------------------------------- the hand --

  private tap(ndc: Vector2): void {
    this.handled();
    const hit = this.under(ndc);
    if (hit === 'ear' || hit === 'eye') {
      this.setMode(hit);
      return;
    }
    if (hit !== null && hit === this.chosen) {
      const guest = this.guests[hit];
      this.left = null;
      if (guest.member.seen && this.taken) this.photograph(guest);
      else if (!this.song) this.speak(guest, 0.1);
      return;
    }
    if (hit !== null) {
      this.called = true;
      this.left = null;
      this.call(hit);
    } else if (this.chosen !== null) this.release();
  }

  private under(ndc: Vector2): number | 'ear' | 'eye' | null {
    const { camera } = this;
    let best = 1.2;
    let found: number | 'ear' | 'eye' | null = null;
    this.guests.forEach(({ member, creature }, i) => {
      if (!member.here || !creature.object.visible || creature.formed < 0.3) return;
      const off = creature.hit(ndc.x, ndc.y, camera);
      const reach = off - creature.object.position.z * 0.012;
      if (reach < best) {
        best = reach;
        found = i;
      }
    });
    for (const [mode, it] of [
      ['ear', this.recorder],
      ['eye', this.trap],
    ] as const) {
      const off = it.hit(ndc.x, ndc.y, camera) * 0.8;
      if (off < Math.min(best, 0.85)) {
        best = off;
        found = mode;
      }
    }
    return found;
  }

  private call(index: number): void {
    this.release();
    const guest = this.guests[index];
    const { member, creature } = guest;
    // It goes there as what it is made of.
    const from = this.spotFor(guest).clone();
    from.y += member.size * 0.4;
    this.chosen = index;
    this.asked = 0;
    this.taken = false;
    this.shot = 0;
    guest.staged = true;
    creature.setSources([from]);
    creature.cut(0, 1);
    creature.form = 1;
    // What the programme calls for itself is nobody's choice.
    if (this.touched) speciesSelection.set(member.name);
    if (member.heard) this.speak(guest, 1.25);
  }

  private release(): void {
    this.silence();
    if (this.chosen === null) return;
    const guest = this.guests[this.chosen];
    this.chosen = null;
    this.taken = false;
    const from = this.spotFor(guest).clone();
    from.y += 0.8;
    guest.staged = false;
    guest.grown = this.larger(guest);
    guest.creature.setSources([from]);
    guest.creature.cut(0, 1);
    guest.creature.form = 1;
  }

  // ---------------------------------------------------------------- the sound --

  private speak(guest: Guest, after: number): void {
    const score = this.scoreOf(guest);
    if (!score) return;
    this.silence();
    this.songline.score(score);
    this.song = { score, from: performance.now() + after * 1000 };
    this.lastWave = 0;
    const bus = this.ambience?.bus;
    if (!bus || !this.touched) return;
    const wait = window.setTimeout(
      () => this.hush.push(sing(bus.context, bus.destination, score)),
      after * 1000
    );
    this.hush.push(() => window.clearTimeout(wait));
    this.ambience?.duck(after + score.length + 0.8, 0.3);
  }

  private silence(): void {
    for (const stop of this.hush) stop();
    this.hush = [];
    this.song = null;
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
      tick.frequency.value = hz;
      const gain = context.createGain();
      gain.gain.setValueAtTime(level, from);
      gain.gain.exponentialRampToValueAtTime(0.0002, from + 0.035);
      tick.connect(gain).connect(destination);
      tick.start(from);
      tick.stop(from + 0.05);
    }
  }

  // ---------------------------------------------------------------- the words --

  private write(ctx: FrameContext): void {
    this.labels.length = 0;
    if (this.land.uReveal.value < 0.7) return;
    const put = (at: Vector3, text: string, strong: boolean): void => {
      this.probe.copy(at).project(this.camera);
      const x = (this.probe.x + 1) / 2;
      const y = (1 - this.probe.y) / 2;
      if (this.probe.z < 1 && y > 0.03 && y < 0.97) this.labels.push({ text, x, y, strong });
    };
    const it = this.chosen === null ? null : this.guests[this.chosen];
    if (it) {
      if (it.member.seen && this.taken) {
        const shots = SEEN[it.member.scientific];
        const shot = shots[this.shot % shots.length];
        const { uAt, uHalf } = this.finder.uniforms;
        this.labels.push({
          text: `${shot.post} · ${formatPassageDate(shot.day, true)} · ${clock(shot.minute)}`,
          x: (uAt.value.x + 1) / 2,
          y: (1 - uAt.value.y - uHalf.value.y) / 2 - 16 / ctx.height,
          strong: true,
        });
      }
      const heard = HEARD[it.member.name];
      if (heard && this.arrived(it) > 0) {
        // At the microphone; upright it stands at the very edge, and the bird has it instead.
        if (this.narrow > 0.5) {
          this.spot.copy(it.creature.object.position);
          this.spot.y += it.creature.height * it.grown + 0.42;
        } else {
          this.spot.copy(this.recorder.object.position);
          this.spot.y += RECORDER.size + 0.34;
        }
        put(this.spot, `${Math.floor(heard.sure * 100 * this.arrived(it))} %`, true);
        this.spot.y -= 0.2;
        put(this.spot, `${formatPassageDate(heard.day, true)} · ${clock(heard.minute)}`, false);
      }
    } else if (this.mode === 'both') {
      for (const { member, creature, grown } of this.guests) {
        if (!member.heard || !member.seen || !member.here) continue;
        this.spot.copy(creature.object.position);
        this.spot.y += creature.height * grown + 0.16;
        put(this.spot, member.name, true);
      }
    } else {
      this.spot.copy(this.recorder.object.position);
      this.spot.y += RECORDER.size + 0.16;
      put(this.spot, `${Object.keys(HEARD).length} espèces`, this.mode === 'ear');
      this.spot.copy(this.trap.object.position);
      this.spot.y += TRAP.size + 0.16;
      put(this.spot, `${passages.species.length} espèces`, this.mode === 'eye');
    }
  }

  /** How much of the song has got to the microphone, 0..1; all of it, once it has been sung. */
  private arrived(guest: Guest): number {
    const score = this.scoreOf(guest);
    if (!score) return 0;
    if (!this.song) return this.asked > 1.3 ? 1 : 0;
    const now = (performance.now() - this.song.from) / 1000;
    return clamp((now - FLIGHT) / Math.max(0.8, score.length * 0.8), 0, 1);
  }

  private refreshReadout(): void {
    const key = [
      this.chosen,
      this.mode,
      this.touched,
      this.pulledOnce,
      this.called,
      this.taken,
    ].join('|');
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout =
      this.chosen !== null
        ? this.guestReadout(this.guests[this.chosen].member)
        : this.mode
          ? this.modeReadout(this.mode)
          : this.gladeReadout();
  }

  private chapterFrame(): Readout {
    return {
      period: `${formatPassageDate(passages.meta.start, true)} — ${formatPassageDate(passages.meta.end, true)} 2025`,
      source:
        'Every1Counts · BirdNET · 8 pièges photo, 4 enregistreurs · chants imités au synthétiseur',
      legend: [],
      labels: this.labels,
      accent: PALETTE.gold,
      modes: [
        { id: 'ear', label: 'L’oreille', active: this.mode === 'ear' },
        { id: 'eye', label: 'L’œil', active: this.mode === 'eye' },
        { id: 'both', label: 'Les deux', active: this.mode === 'both' },
      ],
      hint:
        this.chosen !== null
          ? null
          : !this.touched || !this.pulledOnce
            ? undefined
            : this.called
              ? null
              : { gesture: 'tap', text: 'Touchez un animal' },
    };
  }

  private gladeReadout(): Readout {
    return {
      ...this.chapterFrame(),
      eyebrow: 'Chapitre IX',
      title: 'Méthodes',
      body: 'À gauche, ce que le micro entend. À droite, ce que la caméra voit. En ombre, ceux qu’ils manquent.',
      stats: [
        { label: 'Entendues', value: String(Object.keys(HEARD).length) },
        { label: 'Vues', value: String(passages.species.length) },
        { label: 'Les deux', value: String(SHARED.length) },
      ],
    };
  }

  private modeReadout(mode: Mode): Readout {
    const frame = this.chapterFrame();
    if (mode === 'ear')
      return {
        ...frame,
        eyebrow: 'Enregistreurs',
        title: 'L’oreille',
        body: 'Dix minutes au début de chaque heure, jour et nuit. BirdNET a mis un nom sur chaque voix : rien que des oiseaux.',
        stats: [
          { label: 'Micros', value: String(senses.recorders) },
          { label: 'Jours', value: String(senses.nights) },
          { label: 'Voix', value: senses.sounds.toLocaleString('fr-FR') },
        ],
      };
    if (mode === 'eye')
      return {
        ...frame,
        eyebrow: 'Pièges photo',
        title: 'L’œil',
        body: 'Quelqu’un passe, la caméra se déclenche. Jamais le loriot, ni le hibou : presque tous les oiseaux lui échappent.',
        stats: [
          { label: 'Caméras', value: String(passages.meta.cameraCount) },
          { label: 'Jours', value: String(passages.meta.dayCount) },
          { label: 'Animaux', value: String(passages.meta.total) },
        ],
      };
    return {
      ...frame,
      eyebrow: 'Entendus et vus',
      title: 'Les deux',
      body: 'Quatre espèces seulement. Sans les micros, on en perdrait cent onze ; sans les caméras, onze.',
      stats: [
        {
          label: 'Espèces en tout',
          value: String(Object.keys(HEARD).length + passages.species.length - SHARED.length),
        },
        { label: 'Les deux', value: String(SHARED.length) },
      ],
    };
  }

  private guestReadout(member: Member): Readout {
    const heard = HEARD[member.name];
    const taxon = passages.species.find(each => each.scientific === member.scientific);
    const stats: NonNullable<Readout['stats']> = [];
    if (heard) stats.push({ label: 'Voix', value: String(heard.voices) });
    if (taxon) stats.push({ label: 'Passages', value: String(taxon.count) });
    if (heard) stats.push({ label: 'Certitude', value: `${Math.floor(heard.sure * 100)} %` });
    if (taxon && !heard) stats.push({ label: 'Caméras', value: String(taxon.cameras.length) });
    return {
      ...this.chapterFrame(),
      eyebrow: member.scientific,
      title: member.name,
      body:
        heard && taxon
          ? `Entendu ${heard.voices} fois, vu ${taxon.count} fois. Ils ne sont que quatre dans ce cas.`
          : heard
            ? `Entendu ${heard.voices} fois, jamais sur une photo.`
            : `Vu ${taxon?.count ?? 0} fois, jamais entendu.`,
      stats,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.silence();
    for (const { creature } of this.guests) creature.dispose();
    this.recorder.dispose();
    this.trap.dispose();
    this.glade.dispose();
    super.dispose();
  }
}

function clock(minute: number): string {
  const two = (v: number): string => String(v).padStart(2, '0');
  return `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;
}
