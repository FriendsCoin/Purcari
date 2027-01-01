import { Color, MathUtils, Vector2, Vector3 } from 'three';
import { atlas } from '../data/atlas';
import { CHATEAU, lonLatToScene, METRES_PER_UNIT } from '../data/basemap';
import { beast } from '../data/bestiary';
import { passages } from '../data/passages';
import { status, type StatusSpecies, TIER_COLORS, TIER_LABELS } from '../data/status';
import type { Ambience } from '../engine/Ambience';
import type { FrameContext, Readout } from '../engine/Scene';
import { speciesSelection } from '../engine/selection';
import { loudness, sing, type Song, SONGS } from '../engine/songs';
import { besideType } from './birdClock';
import { Book, BOOK, LAMP, leaning, RIBBONS, ribbonX } from './book';
import { ChapterBase, clamp, damp } from './ChapterBase';
import { aim, createLand, createLandUniforms, lend, setHour, summer } from './chorusLand';
import { Creature } from './creature';
import { Ink, type Lettering, titleTexture } from './ink';
import { Lantern } from './lantern';
import { Lawn } from './lawn';
import { MISSING } from './missing';
import { PaperSound } from './paperSound';
import { clearPopups, popup, POPUPS, type Popup } from './popups';
import { MARKS, type Shape, Silhouettes } from './silhouettes';

interface Spread {
  species: StatusSpecies;
  popup: Popup;
  creature: Creature;
  /** Metres from the house to the nearest post that met it. */
  away: number;
}

/** The last page, where those are who were not met. */
const LAST = RIBBONS.count - 1;

/** What makes each of them matter, in a breath. */
const STORY: Record<string, string> = {
  'Cygnus cygnus':
    'Le livre l’attend sur le bas Dniestr, au passage. Nos micros l’ont entendu ici, 21 fois.',
  'Bubo bubo': 'Le plus grand hibou d’Europe. Il dîne de rats et de campagnols.',
  'Hieraaetus pennatus':
    'Le plus petit aigle d’Europe. Un seul cri, à dix heures du matin, sûr à 97 %.',
  'Tyto alba':
    'Une famille avale des milliers de campagnols par an : la meilleure gardienne d’une vigne.',
  'Felis silvestris':
    'Ce n’est pas un chat perdu : c’est le vrai chat sauvage. Photographié deux nuits de juin.',
  'Dryocopus martius':
    'Il creuse les trous où dormiront, après lui, des pigeons, des chouettes et des martres.',
  'Columba oenas':
    'Le seul pigeon d’Europe qui niche dans les arbres creux. Souvent, c’est le pic noir qui a creusé.',
  'Streptopelia turtur':
    'En quarante ans, l’Europe en a perdu près de huit sur dix. Ici, elle chante encore.',
  'Martes martes': 'Elle court au sommet des arbres et sème les graines des fruits qu’elle mange.',
  'Numenius arquata': 'Son bec courbe va chercher les vers à 15 centimètres sous la vase.',
  'Calidris alpina': 'Pas plus lourd qu’un œuf de poule, il vole de l’Arctique jusqu’à l’Afrique.',
  'Somateria mollissima':
    'Son duvet est l’un des plus chauds du monde. Un canard de mer, entendu ici une seule fois.',
};

/** The four the national book has not: threatened elsewhere, and met here. */
const ROMANIAN: Record<string, string> = {
  'Streptopelia turtur': 'Turturică',
  'Numenius arquata': 'Culic mare',
  'Calidris alpina': 'Fugaci de țărm',
  'Somateria mollissima': 'Eider',
};

const OWLS = /^(Bubo|Tyto)/;

/** Seconds a page takes, picture and all; and a handful of them at once. */
const TURN = 3.1;
const FLUTTER = 3.5;
/** The parts of that: the old picture lies down, the leaf goes over, the new one stands up. */
const DOWN = 0.19;
const LEAF: [number, number] = [0.13, 0.56];
const UP = 0.46;

/** Seconds the cover takes, and how long the book lies shut before. */
const OPENING = 2.1;
const SHUT = 0.45;
/** Nobody asking: seconds before an animal wakes by itself, and how long it is looked at. */
const WAKES = 0.9;
const HOLD = 7.5;
/** The same, for a visitor who has turned to it and not touched it. */
const WAITS = 5;
/** Seconds after the last touch before the book goes on reading itself. */
const LINGER = 30;

/** Where the book lies, and how high the eye is over the page. */
const LAID = { wall: { z: 19, eye: 3.6 }, tall: { z: 17, eye: 5.2 }, phone: { z: 16, eye: 6.2 } };

const DAY = { key: new Color(0.63, 0.55, 0.43), fill: new Color(0.22, 0.24, 0.29) };
const NIGHT = { key: new Color(0.6, 0.43, 0.27), fill: new Color(0.1, 0.115, 0.2) };

/** What an animal has of the light at night: most of it, and warm. */
const MOONLIT = new Color(1.06, 0.92, 0.78);

const ease = (t: number): number => t * t * (3 - 2 * t);
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from), 0, 1);

/**
 * Chapter VIII — Livre rouge.
 *
 * The Red Book of Moldova, several metres across, lies open in a clearing of the
 * vineyard before the house. It is a pop-up book. Turn a page, and a place stands
 * up out of it in cut card: a pond with the house behind it, a rock under the moon,
 * the loft of a barn. In the middle of it is an animal that is in the book and was
 * met on this estate, or that the world's own list has as threatened.
 *
 * It is an engraving until it is touched. Then it fills out, takes its colours, and
 * sings; and the hour over the whole land is one it was really met at.
 *
 * Thirteen silk bookmarks hang out over the edge, the colour of how close each of
 * them is to being gone. The thirteenth is at the last spread, where a screen of
 * dark card has the other forty-four of the book cut out of it, with a light behind.
 * They were not met here, and a hole is all there is of them.
 *
 * The national list is a partial one, and the documentation says so: it is
 * transcribed from published tables, 39 birds and 14 mammals of the 62 and 30 that
 * the third edition has.
 */
export class StatusScene extends ChapterBase {
  readonly id = 'status' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.25,
    grain: 0.016,
    aberration: 0.5,
    vignette: 0.6,
    trail: 0,
  };

  private readonly land = createLandUniforms();
  private readonly lawn = new Lawn();
  private readonly book: Book;
  private readonly lantern: Lantern;
  private readonly marks: Silhouettes;
  private readonly ink: Ink;
  private readonly spreads: Spread[];

  /** The spread that is open, and the one being turned to, if one is. */
  private open = 0;
  private next: number | null = null;
  /** How far over it is, 0..1, and which way it is going by itself. */
  private over = 0;
  private falls: 1 | -1 = 1;
  /** A finger has the page, and how far across it has pulled it, in half screens. */
  private held = false;
  private pulled = 0;
  private heard = 0;
  /** 0 shut, 1 open; and seconds since the curtain went up. */
  private since = 0;
  /** Seconds the picture has been standing. */
  private stood = 0;
  private rested = 0;
  private touched = false;
  /** Whose hole in the last page has been touched. */
  private missing: number | null = null;
  private peel = 0;

  private hour = 5.5;
  private narrow = 0;
  private foot = -0.24;
  private readonly view = { yaw: 0, pitch: 0.2, half: 0.3, set: false };
  /** How far to the side the visitor has stepped, to look past the boards. */
  private step = 0;
  /** Half the book on the screen, for a finger that pulls a page over it. */
  private span = 0.5;

  private ambience: Ambience | null = null;
  private readonly sound = new PaperSound(() => this.ambience);
  private hush: (() => void)[] = [];
  private song: { score: Song; from: number } | null = null;

  private readonly at = new Vector3();
  private readonly air = new Color();
  private readonly sheet = new Color();
  private readonly mist = new Color();
  private readonly probe = new Vector3();
  private readonly labels: NonNullable<Readout['labels']> = [];

  private cachedReadout: Readout;
  private readoutKey = '';

  constructor() {
    super(34);
    this.yields = false;

    this.spreads = Object.entries(POPUPS).map(([scientific, place]) => {
      const species = status.species.find(s => s.scientific === scientific)!;
      const creature = new Creature(scientific, {
        size: place.place.size,
        touch: this.touch,
        tint: TIER_COLORS[species.tier],
        lift: OWLS.test(scientific) ? -0.35 : 1,
        shadow: false,
        paper: Book.grain,
      });
      creature.wakeSeconds = 2.2;
      creature.formSeconds = 0.01;
      creature.cut(1, 0);
      creature.lamp = LAMP;
      creature.object.visible = false;
      this.scene.add(creature.object);
      return { species, popup: place, creature, away: distance(species) };
    });

    const sewn: Shape[] = this.spreads.map(({ species }) => ({ beast: species.scientific }));
    const shapes: (Shape | null)[] = Array.from({ length: MARKS.across * 2 }, () => null);
    sewn.forEach((shape, i) => (shapes[i] = shape));
    shapes[LAST] = { blank: true };
    this.marks = new Silhouettes([...shapes, ...MISSING.map(({ shape }) => shape)]);
    this.ink = new Ink(i => this.letter(i));
    this.book = new Book(this.ink.texture, this.marks.texture, titleTexture());
    this.book.silk = [...this.spreads.map(({ species }) => TIER_COLORS[species.tier]), '#2b2030'];
    this.lantern = new Lantern(this.book.uniforms);
    this.book.object.add(this.lantern.object);
    // The lamp looks first, and then everybody else.
    const land = createLand(this.land, 0.75, undefined, this.lawn);
    const paint = land.onBeforeRender;
    land.onBeforeRender = (renderer, scene, ...rest) => {
      this.book.cast(renderer, scene);
      paint.call(land, renderer, scene, ...rest);
    };
    this.scene.add(land, this.book.object);
    this.cachedReadout = this.overviewReadout();
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  enter(): void {
    super.enter();
    this.land.uReveal.value = 0;
    this.book.uniforms.uReveal.value = 0;
    this.view.set = false;
    this.since = 0;
    this.stood = 0;
    this.rested = 0;
    this.next = null;
    this.over = 0;
    this.held = false;
    this.touched = false;
    this.missing = null;
    this.lantern.call(null);
    const sought = this.spreads.findIndex(s => s.species.fr === speciesSelection.name);
    this.open = Math.max(0, sought);
    this.touched = sought >= 0;
    this.hour = this.hourOf(this.open);
    for (const { creature } of this.spreads) creature.cut(1, 0);
    this.readoutKey = '';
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
    const { z, eye } = this.laid;
    const soil = eye + BOOK.thick + 0.1;
    this.at.set(0, 0, -z);
    this.book.place(this.at);
    this.lawn.lay(-z, 5.6);
    this.land.uEye.value = soil;
    this.land.uHouse.value = MathUtils.lerp(-0.11, 0.02, this.narrow);
    this.land.uBig.value = 0.56;
    this.view.set = false;
  }

  private get laid(): { z: number; eye: number } {
    const { narrow } = this;
    const other = this.standing ? LAID.tall : LAID.phone;
    return {
      z: MathUtils.lerp(LAID.wall.z, other.z, narrow),
      eye: MathUtils.lerp(LAID.wall.eye, other.eye, narrow),
    };
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    if (!this.marks.done) this.marks.step();
    for (const tap of ctx.pointer.consumeTaps()) this.tap(tap.ndc);
    this.read(ctx);
    this.frame(ctx);
    this.paint(ctx);
    this.set(ctx);
    this.write();
    this.refreshReadout();
  }

  // ------------------------------------------------------------- the reading --

  setMode(id: string): void {
    this.touch_();
    if (id === 'absent') this.go(this.open === LAST && this.next === null ? 0 : LAST);
    else this.go(this.open === LAST || this.next === LAST ? 0 : this.open);
  }

  /** Somebody is there. */
  private touch_(): void {
    this.touched = true;
    this.rested = 0;
  }

  private get opened(): number {
    return ease(part(this.since, SHUT, SHUT + OPENING));
  }

  /** Opens the book at a page, by way of all those between. */
  private go(to: number): void {
    if (to === this.open && this.next === null) return;
    if (this.next !== null) {
      // One thing at a time: what is in the air lands first.
      if (this.next === to) this.falls = 1;
      else if (to === this.open) this.falls = -1;
      else {
        this.settle(this.over > 0.3 ? this.next : this.open);
        this.go(to);
      }
      return;
    }
    this.next = to;
    this.over = 0;
    this.falls = 1;
    this.heard = 0;
    this.hushed();
  }

  private settle(at: number): void {
    const before = this.open;
    this.open = at;
    this.next = null;
    this.over = 0;
    this.held = false;
    if (before !== at) {
      if (before < LAST) this.spreads[before].creature.cut(1, 0);
      this.missing = null;
      this.lantern.call(null);
      this.stood = 0;
    }
  }

  private read(ctx: FrameContext): void {
    const { delta, pointer } = ctx;
    this.since += delta;
    this.rested += delta;

    // -- a finger on the page --
    const pull = pointer.activeCount > 0 ? pointer.drag.x : 0;
    this.pulled = pointer.activeCount > 0 ? this.pulled + pull : 0;
    if (!this.held && this.next === null && Math.abs(this.pulled) > 0.05 && this.opened > 0.98) {
      const to = this.open + (this.pulled < 0 ? 1 : -1);
      if (to >= 0 && to <= LAST) {
        this.touch_();
        this.go(to);
        this.held = true;
      }
    }
    if (this.held && this.next !== null) {
      this.rested = 0;
      const way = this.next > this.open ? -1 : 1;
      const across = clamp((this.pulled * way) / (this.span * 1.5), 0, 1);
      if (pointer.activeCount > 0) {
        this.over = damp(this.over, across * 0.56, 14, delta);
      } else {
        this.held = false;
        this.falls = this.over > 0.17 ? 1 : -1;
      }
    }

    // -- and a page by itself --
    if (this.next !== null && !this.held) {
      const long = Math.abs(this.next - this.open) > 1 ? FLUTTER : TURN;
      this.over += (delta / long) * this.falls * (this.falls < 0 ? 1.6 : 1);
      if (this.over >= 1) this.settle(this.next);
      else if (this.over <= 0) this.settle(this.open);
    }
    this.rustle();

    if (this.next === null && this.opened > 0.9) this.stood += delta;
    if (this.touched) {
      if (this.rested > LINGER) {
        this.touched = false;
        this.stood = 0;
        this.missing = null;
        this.lantern.call(null);
      }
    }
    if (this.next !== null) return;

    // -- nobody asking, the book reads itself --
    const standing = this.stood - (this.since < SHUT + OPENING + 4 ? 1.4 : 0);
    if (this.open < LAST) {
      const { creature } = this.spreads[this.open];
      if (standing > (this.touched ? WAITS : WAKES)) creature.wake = 1;
      if (!this.touched && standing > WAKES + HOLD) this.go(this.open + 1);
      return;
    }
    if (this.touched) return;
    const turn = Math.floor((standing - 1.6) / 2.9);
    if (turn > 3) this.go(0);
    else if (turn >= 0) this.ask([0, 27, 20, 15][turn], false);
  }

  /** The sounds of it, each at its own moment of the turn. */
  private rustle(): void {
    const moments: [number, () => void][] =
      this.next === null
        ? []
        : [
            [0.02, () => this.sound.thud(0, 0.14)],
            [0.12, () => this.sound.page(1.25)],
            [UP + 0.04, () => this.sound.rise(9)],
          ];
    while (this.heard < moments.length && this.over > moments[this.heard][0]) {
      if (this.falls > 0) moments[this.heard][1]();
      this.heard += 1;
    }
  }

  private tap(ndc: Vector2): void {
    this.touch_();
    if (this.opened < 0.98) return;
    const { camera } = this;

    // -- a bookmark --
    const ribbon = this.ribbonAt(ndc);
    if (ribbon !== null) {
      this.go(ribbon);
      return;
    }
    if (this.next !== null) return;

    if (this.open === LAST) {
      const which = this.lantern.hit(ndc, camera, this.at);
      if (which !== null || this.missing !== null) {
        this.ask(which === this.missing ? null : which, true);
        return;
      }
    } else {
      const { creature, species } = this.spreads[this.open];
      if (creature.hit(ndc.x, ndc.y, camera) < 1.05) {
        this.rouse(species, creature);
        return;
      }
    }

    // -- the page itself: one side goes on, the other goes back --
    this.probe.copy(this.at).project(camera);
    const side = ndc.x - this.probe.x;
    if (Math.abs(side) > this.span * 1.25 || ndc.y > 0.86) return;
    const to = this.open + (side > 0 ? 1 : -1);
    if (to >= 0 && to <= LAST) this.go(to);
  }

  private rouse(species: StatusSpecies, creature: Creature): void {
    creature.wake = 1;
    speciesSelection.set(species.fr);
    const score = SONGS[species.scientific];
    const bus = this.ambience?.bus;
    this.hushed();
    if (!score || !bus) return;
    const gain = bus.context.createGain();
    gain.gain.value = 0.9;
    gain.connect(bus.destination);
    this.hush.push(sing(bus.context, gain, score), () => gain.disconnect());
    this.ambience?.duck(score.length + 0.5, 0.3);
    this.song = { score, from: bus.context.currentTime + 0.04 };
  }

  /** Calls one of the absent forward, or sends it back. */
  private ask(which: number | null, aloud: boolean): void {
    if (which === this.missing) return;
    this.missing = which;
    this.lantern.call(which, which === null ? undefined : TIER_COLORS[MISSING[which].tier]);
    if (aloud && which !== null) this.sound.bell(which);
  }

  private ribbonAt(ndc: Vector2): number | null {
    let best: number | null = null;
    let least = Infinity;
    for (let i = 0; i < RIBBONS.count; i += 1) {
      this.probe.set(ribbonX(i), -0.46, BOOK.front + 0.1).add(this.at);
      const unit =
        1 /
        (Math.tan(MathUtils.degToRad(this.camera.fov) / 2) *
          this.probe.distanceTo(this.camera.position));
      this.probe.project(this.camera);
      const dx = Math.abs(ndc.x - this.probe.x) * this.camera.aspect;
      const dy = Math.abs(ndc.y - this.probe.y);
      if (dy > unit * 0.47 || dx > unit * RIBBONS.apart * 0.75) continue;
      if (dx < least) {
        least = dx;
        best = i;
      }
    }
    return best;
  }

  private hushed(): void {
    for (const stop of this.hush) stop();
    this.hush = [];
    this.song = null;
  }

  private silence(): void {
    this.hushed();
  }

  // ------------------------------------------------------------- the picture --

  private hourOf(spread: number): number {
    return spread < LAST ? this.spreads[spread].popup.hour : 22.6;
  }

  /** The whole book in the frame, clear of the type, and the hills over it. */
  private frame(ctx: FrameContext): void {
    const { narrow, view, camera } = this;
    const { z, eye } = this.laid;
    const near = z - BOOK.front;
    const wide = (BOOK.wide + 0.16) / near;
    const from = MathUtils.lerp(-0.37, this.standing ? -0.89 : -0.97, narrow);
    const to = MathUtils.lerp(0.56, this.standing ? 0.89 : 0.97, narrow);
    // Shut, it is only its right half: the frame has the middle of what there is.
    const half = (wide * 2) / (to - from) / camera.aspect;
    const across = half * camera.aspect;
    const yaw = -Math.atan(((from + to) / 2) * across);
    // The bookmarks end this far down the screen.
    const last = MathUtils.lerp(-0.66, this.standing ? -0.045 : -0.17, narrow);
    const down = (eye + BOOK.thick + 0.16) / (near - 0.3);
    const pitch = Math.atan(down) + Math.atan(last * half);

    const rate = view.set ? 1.9 : 1e4;
    view.set = true;
    view.yaw = damp(view.yaw, yaw, rate, ctx.delta);
    view.pitch = damp(view.pitch, pitch, rate, ctx.delta);
    view.half = damp(view.half, half, rate, ctx.delta);
    this.span = wide / across;

    const { centroid } = ctx.pointer;
    // A step to the side now and then: that is what shows the boards are boards.
    const aside = Math.sin(ctx.time * 0.23) * 0.34 + centroid.x * 0.55;
    this.step = damp(this.step, aside, 1.6, ctx.delta);
    camera.fov = MathUtils.radToDeg(Math.atan(view.half)) * 2;
    camera.updateProjectionMatrix();
    camera.position.set(this.step, eye, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      -view.pitch + Math.sin(ctx.time * 0.19) * 0.002,
      -view.yaw + Math.atan(this.step / z),
      0
    );
    this.land.uStand.value.set(this.step, 0);
    aim(this.land, camera);
  }

  private paint(ctx: FrameContext): void {
    const { land, book } = this;
    const reveal = damp(land.uReveal.value, 1, 1.5, ctx.delta);
    land.uTime.value = ctx.time;
    land.uReveal.value = reveal;
    land.uNarrow.value = this.narrow;

    // The day turns to the hour of whoever is next, by the shorter way round.
    const to = this.hourOf(this.next !== null && this.over > 0.3 ? this.next : this.open);
    const off = ((((to - this.hour) % 24) + 36) % 24) - 12;
    this.hour = (this.hour + off * (1 - Math.exp(-1.5 * ctx.delta)) + 24) % 24;
    setHour(land, this.hour);
    summer(land, this.hour, 0.03);
    lend(land, this.air, this.mist);
    this.ambience?.follow(Math.floor(this.hour));

    const u = book.uniforms;
    const dark = land.uNight.value;
    u.uTime.value = ctx.time;
    u.uReveal.value = reveal;
    u.uDark.value = dark;
    u.uKey.value.copy(DAY.key).lerp(NIGHT.key, dark);
    u.uFill.value.copy(DAY.fill).lerp(NIGHT.fill, dark);
    this.air.setRGB(1, 1, 1).lerp(MOONLIT, dark);
    this.sheet.copy(u.uKey.value).multiplyScalar(0.62).add(u.uFill.value);
  }

  /** Puts everything where the two numbers say it is: how open, and how far over. */
  private set(ctx: FrameContext): void {
    const { book, open, next, over, lantern } = this;
    book.shut = 1 - this.opened;
    book.hung = ease(part(this.since, SHUT + OPENING - 0.1, SHUT + OPENING + 0.8));
    const going = next !== null;
    const to = next ?? open;
    const forward = to > open;
    const leaf = going ? ease(part(over, LEAF[0], LEAF[1])) : 0;

    // At rest the corner of the page lifts a little, now and again.
    const invites =
      !going && this.opened > 0.99 && open < LAST && this.stood > 2.5
        ? Math.max(0, Math.sin(ctx.time * 1.15)) ** 3 * 0.55
        : 0;
    this.peel = damp(this.peel, invites, 5, ctx.delta);

    // -- the pages --
    const under = going ? to : Math.min(LAST, open + 1);
    const lifted = this.peel > 0.002;
    const pages = going
      ? forward
        ? [leaf < 1 ? open : to, leaf > 0 ? to : open, open, to]
        : [leaf > 0 ? to : open, leaf < 1 ? open : to, to, open]
      : [open, lifted ? under : open, open, open];
    const { uRows, uWash, uBurn } = book.uniforms;
    uRows.value.fromArray(pages.map(i => this.ink.row(i)));
    pages.forEach((i, k) =>
      uWash.value[k].set(i < LAST ? this.spreads[i].popup.ground : '#3a1418')
    );
    const more = Math.min(3, Math.abs(to - open) - 1);
    book.turn(going ? (forward ? leaf : 1 - leaf) : 0, going ? more : 0, this.peel);

    // -- the pictures --
    const down = part(over, 0, DOWN);
    const up = part(over, UP, 1);
    const standing = going ? 1 : part(this.since, SHUT + OPENING * 0.7, SHUT + OPENING + 1.3);
    const pose = (i: number): [number, number] =>
      i === open ? [standing, going ? down : 0] : [up, 0];
    book.stages[0].show(
      open < LAST ? popup(this.spreads[open].species.scientific) : null,
      ...pose(open)
    );
    book.stages[1].show(
      going && to < LAST ? popup(this.spreads[to].species.scientific) : null,
      ...pose(to)
    );
    const burning = open === LAST || to === LAST ? pose(LAST) : ([0, 0] as [number, number]);
    lantern.show(...burning);
    lantern.update(ctx.delta);
    uBurn.value = ease(part(burning[0], 0.5, 1)) * (1 - burning[1]);

    // -- the animals --
    this.spreads.forEach(({ popup: { place }, creature, species }, i) => {
      const seen = i === open || (going && i === to);
      creature.object.visible = seen;
      if (!seen) return;
      const angle = leaning(...pose(i), 0.5);
      // Lying down, it is between two pages.
      creature.object.visible = angle < 1.42;
      if (i !== open || going) creature.wake = 0;
      const z = this.at.z + place.z;
      const awake = creature.woken;
      creature.air = this.air;
      creature.sheet = this.sheet;
      creature.fold(angle, z);
      creature.grown = 1 + 0.16 * ease(awake);
      creature.object.position.set(place.x, place.y, z);
      if (creature.wake > 0.5 && place.turn === undefined)
        creature.face(this.camera, ctx.time, ctx.delta, 0.3);
      else
        creature.turn = damp(
          creature.turn,
          place.turn ?? (OWLS.test(species.scientific) ? creature.best : 0),
          creature.wake > 0 ? 3 : 30,
          ctx.delta
        );
      creature.voice = this.voice(i);
      creature.setSources([this.probe.set(place.x, 0.1, z + 0.5)]);
      creature.update(ctx.time, ctx.delta, 1);
      // One on the wing writes its own height; the page has one for it too.
      if (beast(species.scientific)?.flies) creature.object.position.y += place.y;
    });

    // -- the bookmarks --
    book.drawn.forEach((value, i) => {
      book.drawn[i] = damp(value, i === to ? 1 : 0, 4, ctx.delta);
    });
  }

  private voice(i: number): number {
    const bus = this.ambience?.bus;
    if (!this.song || !bus || i !== this.open) return 0;
    return loudness(this.song.score, bus.context.currentTime - this.song.from);
  }

  // ------------------------------------------------------------- the writing --

  private letter(i: number): Lettering {
    if (i === LAST)
      return {
        name: 'Cartea Roșie',
        latin: 'Republica Moldova',
        stamp: String(MISSING.length),
        tone: '#8a1a22',
        hours: null,
      };
    const { species } = this.spreads[i];
    const entry = status.redbook.find(
      e => e.scientific === species.scientific || e.accepted === species.scientific
    );
    return {
      name: entry?.ro ?? ROMANIAN[species.scientific],
      latin: species.scientific,
      stamp: species.tier,
      tone: TIER_COLORS[species.tier],
      hours: species.hourly,
    };
  }

  /** The name of whoever the book is showing by itself. */
  private write(): void {
    const { labels, camera, narrow } = this;
    labels.length = 0;
    const write = (text: string, at: Vector3, lift: number): void => {
      this.probe.copy(at);
      this.probe.y += lift;
      this.probe.project(camera);
      const { x, y } = this.probe;
      if (besideType(x, y, narrow, this.foot) < 0.5) return;
      labels.push({ text, x: x * 0.5 + 0.5, y: 0.5 - y * 0.5, strong: true });
    };
    if (this.next !== null || this.touched) return;
    if (this.open < LAST) {
      const { creature, species, popup: place } = this.spreads[this.open];
      if (creature.woken > 0.6)
        write(
          species.fr,
          this.probe
            .copy(creature.object.position)
            .setZ(this.at.z + place.place.z)
            .clone(),
          creature.height * (beast(species.scientific)?.flies ? 1.9 : 1.34) + 0.12
        );
    } else if (this.missing !== null) {
      write(MISSING[this.missing].fr, this.at.clone().setZ(this.at.z + 1), 0.2);
    }
  }

  private frameReadout(): Pick<Readout, 'period' | 'source' | 'labels' | 'legend' | 'modes'> {
    return {
      period: '29 mai — 16 août 2025',
      source:
        'Livre rouge de Moldavie · UICN · Every1Counts & BirdNET · chants imités au synthétiseur',
      labels: this.labels,
      legend: (Object.keys(TIER_LABELS) as (keyof typeof TIER_LABELS)[]).map(tier => ({
        label: TIER_LABELS[tier],
        color: TIER_COLORS[tier],
      })),
      modes: [
        { id: 'found', label: 'Rencontrés ici', active: (this.next ?? this.open) < LAST },
        { id: 'absent', label: 'Pas encore vus', active: (this.next ?? this.open) === LAST },
      ],
    };
  }

  private overviewReadout(): Readout {
    return {
      ...this.frameReadout(),
      eyebrow: 'Chapitre VIII',
      title: 'Livre rouge',
      body: 'Douze animaux protégés, rencontrés sur ce domaine. Tournez la page, touchez l’animal : il s’éveille.',
      stats: [
        { label: 'Protégés ici', value: String(status.species.length) },
        {
          label: 'Du livre national',
          value: `${status.meta.national.found} / ${status.meta.national.listed}`,
        },
      ],
      accent: '#d4af37',
      hint: { gesture: 'drag', text: 'Tournez la page' },
    };
  }

  private spreadReadout(i: number, awake: boolean): Readout {
    const { species, away } = this.spreads[i];
    return {
      ...this.frameReadout(),
      eyebrow: `${species.national ? 'Livre rouge de Moldavie' : 'Liste rouge mondiale'} · ${TIER_LABELS[species.tier]}`,
      title: species.fr,
      body: STORY[species.scientific],
      stats: [
        {
          label: species.survey === 'camera' ? 'Passages' : 'Détections',
          value: String(species.count),
        },
        { label: 'Distance au château', value: `${Math.round(away)} m` },
      ],
      accent: TIER_COLORS[species.tier],
      hint: awake
        ? { gesture: 'drag', text: 'Tournez la page' }
        : { gesture: 'tap', text: 'Touchez l’animal' },
    };
  }

  private absentReadout(): Readout {
    if (this.missing !== null) {
      const { fr, tier, place } = MISSING[this.missing];
      return {
        ...this.frameReadout(),
        eyebrow: `Livre rouge de Moldavie · ${TIER_LABELS[tier]}`,
        title: fr,
        body: place,
        stats: [{ label: 'À Purcari', value: 'pas encore vu' }],
        accent: TIER_COLORS[tier],
        hint: { gesture: 'tap', text: 'Touchez une silhouette' },
      };
    }
    return {
      ...this.frameReadout(),
      eyebrow: 'Livre rouge de Moldavie',
      title: 'Les absents',
      body: 'Quarante-quatre animaux du livre n’ont pas encore été vus ici. Leur place est gardée.',
      stats: [
        { label: 'Dans le livre', value: String(status.meta.national.listed) },
        { label: 'Vus ici', value: String(status.meta.national.found) },
      ],
      accent: '#d4af37',
      hint: { gesture: 'tap', text: 'Touchez une silhouette' },
    };
  }

  private refreshReadout(): void {
    const at = this.next !== null && this.over > 0.35 ? this.next : this.open;
    const awake = at < LAST && this.spreads[at].creature.wake > 0.5;
    const key = [this.touched, at, (this.next ?? this.open) === LAST, awake, this.missing].join();
    if (key === this.readoutKey) return;
    this.readoutKey = key;
    this.cachedReadout = !this.touched
      ? this.overviewReadout()
      : at === LAST
        ? this.absentReadout()
        : this.spreadReadout(at, awake);
  }

  readout(): Readout {
    return this.cachedReadout;
  }

  dispose(): void {
    this.silence();
    for (const { creature } of this.spreads) creature.dispose();
    clearPopups();
    this.book.dispose();
    this.marks.dispose();
    this.ink.dispose();
    this.lawn.dispose();
    super.dispose();
  }
}

/** Metres from the house to the nearest post that met it. */
function distance(species: StatusSpecies): number {
  const posts = [
    ...atlas.stations.map(s => ({ code: s.code, lon: s.lon, lat: s.lat })),
    ...passages.cameras.map(c => ({ code: c.code, lon: c.lon, lat: c.lat })),
  ];
  const house = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
  const all = species.stations.flatMap(code => {
    const post = posts.find(p => p.code.toUpperCase() === code.toUpperCase());
    if (!post) return [];
    const at = lonLatToScene(post.lon, post.lat);
    return [Math.hypot(at.x - house.x, at.z - house.z) * METRES_PER_UNIT];
  });
  return Math.min(...all);
}
