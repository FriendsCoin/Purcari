import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  Object3D,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Ambience } from '../engine/Ambience';
import { ADDITIVE } from '../engine/blending';
import { HASH, POINT_SIZE, SPRITE, TOUCH_UNIFORMS } from '../engine/glsl';
import { color, guildColorArray, guildIndex, PALETTE } from '../engine/palette';
import type { ChapterId, FrameContext, Readout } from '../engine/Scene';
import { sing, SONGS } from '../engine/songs';
import { atlas, formatHour, points } from '../data/atlas';
import { beast, beastGeometry } from '../data/bestiary';
import { SINGERS } from '../data/singers';
import { ChapterBase, clamp, damp, type TouchUniforms } from './ChapterBase';
import { hash, UNDER_TYPE } from './callSky';
import { aim, createLand, createLandUniforms, LAND, setHour } from './chorusLand';

/** The bird the record is gathered into, as `npm run bestiary` fired it. */
const STORK = 'Ciconia ciconia volans';

/** Brush marks a detection is worth, once it is a part of the bird. */
const STROKES = 3;

/**
 * One day, and what the flock does with it. Seconds against the hour: dawn and
 * dusk are given the time, noon and midnight are hurried through.
 */
const CLOCK: [second: number, hour: number][] = [
  [0, 4.75],
  [7, 5.95],
  [17, 7.9],
  [26, 17.6],
  [34, 20.35],
  [38, 21.7],
  [47, 28.75],
];
const DAY = CLOCK[CLOCK.length - 1][0];

/** Units a second the land goes by. */
const SPEED = 1.7;

/** Where the bird flies, ahead of the visitor. */
const DEPTH = 14;

/** Seconds from the touch to the map: long enough to see the flock come down. */
const LANDING = 1.7;

/**
 * Prologue — Le chœur.
 *
 * The attract state, and the first thing anyone sees: dawn over the vineyard.
 * All 2,665 detections are asleep in the rows as points of light. As the hour of
 * each one comes round it lifts out of the leaves, the lights run together into
 * a flock, and the flock closes into a white stork — the bird of Moldovan wine,
 * and one of the 121 species in the record — which carries the day across the
 * estate. At dusk it comes apart and the lights go back down into the vines.
 *
 * A touch brings the flock down early, onto the map: this is the way in.
 */
export class ChorusScene extends ChapterBase {
  readonly id = 'chorus' as const;
  readonly look = {
    exposure: 1.06,
    bloom: 0.62,
    grain: 0.018,
    aberration: 0.8,
    vignette: 0.8,
    trail: 0.45,
  };

  private readonly land = createLandUniforms();
  private readonly uniforms: ReturnType<typeof createUniforms>;
  private readonly bird = new Object3D();
  private readonly turnMatrix = new Matrix4();
  private cachedReadout: Readout = { eyebrow: '', title: '' };
  private readoutHour = -1;

  private ambience: Ambience | null = null;
  private navigate: ((id: ChapterId) => void) | null = null;

  /** Seconds into the day. */
  private clock = 0;
  private hour = CLOCK[0][1];
  private passed = 0;
  /** Seconds since the touch that called the flock down, or null. */
  private landing: number | null = null;

  /** Where the visitor has turned their head to. */
  private readonly gaze = new Vector2();
  private nextVoice = 0;
  private hush: (() => void)[] = [];

  constructor() {
    super(46);
    this.yields = false;
    this.interactionPlane.normal.set(0, 0, 1);
    this.interactionPlane.constant = DEPTH;
    this.uniforms = createUniforms(this.touch, this.land);
    this.scene.add(createLand(this.land));
    this.bird.rotation.order = 'YXZ';
    this.bird.matrixAutoUpdate = false;

    beastGeometry(STORK).then(
      shared => this.buildFlock(shared),
      error => console.error(error)
    );
  }

  setAmbience(ambience: Ambience): void {
    this.ambience = ambience;
  }

  setNavigator(go: (id: ChapterId) => void): void {
    this.navigate = go;
  }

  /**
   * Every detection holds three marks of the bird. Asleep and in the flock the
   * three are one spark; it is only in the bird that they part, into feathers.
   */
  private buildFlock(shared: BufferGeometry): void {
    const voices = points.count;
    const count = Math.min(voices * STROKES, shared.getAttribute('position').count);
    const rest = new Float32Array(count * 3);
    const body = new Float32Array(count * 3);
    const voice = new Float32Array(count * 4);

    // The order they wake in: the first birds of the morning lift first.
    const rank = new Float32Array(voices);
    Array.from({ length: voices }, (_, i) => i)
      .sort((a, b) => ((points.minute[a] + 1200) % 1440) - ((points.minute[b] + 1200) % 1440))
      .forEach((detection, position) => {
        rank[detection] = position / voices;
      });

    for (let i = 0; i < count; i += 1) {
      const d = i % voices;
      // Thinned with distance the way the rows themselves are, so the lights
      // lie evenly on the picture rather than evenly on the ground.
      const run = 5.5 * (52 / 5.5) ** hash(d * 1.37 + 0.2);
      const width = Math.ceil((run * 2.1) / LAND.row) + 6;
      rest[i * 3] = Math.floor(hash(d * 7.91) * width);
      rest[i * 3 + 1] = run;
      rest[i * 3 + 2] = width;

      const along = hash(d * 3.19) * 2 - 1;
      const angle = hash(d * 5.77) * Math.PI * 2;
      const out = Math.sqrt(hash(d * 9.13)) * Math.sqrt(1 - along * along * 0.9);
      body[i * 3] = along;
      body[i * 3 + 1] = Math.cos(angle) * out;
      body[i * 3 + 2] = Math.sin(angle) * out;

      const species = atlas.species[points.species[d]];
      voice[i * 4] = points.minute[d] / 60;
      voice[i * 4 + 1] = rank[d];
      voice[i * 4 + 2] = guildIndex(species.guild);
      voice[i * 4 + 3] = points.species[d];
    }

    const geometry = new BufferGeometry();
    for (const name of ['position', 'normal', 'aFlow', 'aCoat', 'aRig'])
      geometry.setAttribute(name, shared.getAttribute(name).clone());
    geometry.setAttribute('aRest', new BufferAttribute(rest, 3));
    geometry.setAttribute('aBody', new BufferAttribute(body, 3));
    geometry.setAttribute('aVoice', new BufferAttribute(voice, 4));
    const seed = Float32Array.from({ length: count }, (_, i) => hash((i % voices) * 2.71 + 0.5));
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));

    const feathers = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: FEATHER_VERTEX,
        fragmentShader: FEATHER_FRAGMENT,
      })
    );
    feathers.geometry.setDrawRange(0, count);
    feathers.frustumCulled = false;
    feathers.renderOrder = 1;

    // The first mark of each detection is the one that carries its light.
    const sparkGeometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes))
      sparkGeometry.setAttribute(name, attribute);
    sparkGeometry.setDrawRange(0, voices);
    const sparks = new Points(
      sparkGeometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: SPARK_VERTEX,
        fragmentShader: SPARK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    sparks.frustumCulled = false;
    sparks.renderOrder = 2;
    this.scene.add(feathers, sparks);
  }

  enter(): void {
    super.enter();
    this.clock = 0;
    this.landing = null;
    this.uniforms.uReveal.value = 0;
    this.uniforms.uLift.value = 0;
    this.uniforms.uForm.value = 0;
    this.uniforms.uFall.value = 0;
    this.gaze.set(0, 0);
    this.nextVoice = 2.5;
  }

  exit(): void {
    super.exit();
    this.ambience?.follow(null);
    this.hush.forEach(stop => stop());
    this.hush = [];
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    const u = this.uniforms;
    const narrow = clamp((1.25 - ctx.aspect) / 0.5, 0, 1);

    this.clock = (this.clock + ctx.delta) % DAY;
    this.hour = hourAt(this.clock);
    setHour(this.land, this.hour);
    this.ambience?.follow(this.hour);

    // ---- what the flock is doing ---------------------------------------------
    const t = this.clock;
    const up = ramp(t, 0.6, 6.4) * (1 - ramp(t, 34.5, 41));
    const whole = ramp(t, 3.8, 9.4) * (1 - ramp(t, 32, 36));
    u.uLift.value = up;
    u.uForm.value = whole;

    if (this.landing === null) {
      if (this.entered && ctx.elapsed > 0.6 && ctx.pointer.consumeTaps().length > 0)
        this.landing = 0;
    } else {
      this.landing += ctx.delta;
      u.uFall.value = clamp(this.landing / LANDING, 0, 1);
      if (this.landing >= LANDING && this.entered) {
        this.landing = null;
        this.navigate?.('terroir');
      }
    }

    // ---- the day --------------------------------------------------------------
    this.passed = (this.passed + SPEED * ctx.delta) % (LAND.row * LAND.wrap);
    this.land.uTime.value = ctx.time;
    this.land.uReveal.value = damp(this.land.uReveal.value, 1, 1.1, ctx.delta);
    this.land.uNarrow.value = narrow;
    this.land.uPassed.value = this.passed;
    // Clear of the masthead, on a frame either way up.
    this.land.uMoon.value.set(-0.13 + 0.17 * narrow, 0.33, -0.93).normalize();
    this.land.uHouse.value = 0.2 + (0.05 - 0.2) * narrow;
    u.uHour.value = this.hour % 24;

    // ---- where the visitor looks ----------------------------------------------
    // A drag turns the head; let go, and it comes back to the composed view.
    const drag = ctx.pointer.dragWithInertia;
    const back = ctx.pointer.activeCount > 0 ? 0 : 0.7;
    this.gaze.x = damp(clamp(this.gaze.x - drag.x * 0.5, -0.5, 0.5), 0, back, ctx.delta);
    this.gaze.y = damp(clamp(this.gaze.y + drag.y * 0.35, -0.12, 0.3), 0, back, ctx.delta);
    const breath = Math.sin(ctx.time * 0.11) * 0.012;
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      0.098 + (0.028 - 0.098) * narrow + this.gaze.y + Math.sin(ctx.time * 0.17) * 0.004,
      -this.gaze.x + breath,
      0
    );
    aim(this.land, this.camera);

    this.fly(ctx, narrow);
    this.speakUp(ctx);
    this.refreshReadout();
  }

  /** Holds the bird in the air: a slow bank, a climb, a beat and a glide. */
  private fly(ctx: FrameContext, narrow: number): void {
    const { time } = ctx;
    const u = this.uniforms;
    const found = beast(STORK);
    if (!found) return;

    // Beats come in runs with a glide between them, as a stork's do.
    const effort = 0.24 + 0.76 * ramp(Math.sin(time * 0.42 + 0.6), -0.35, 0.45);
    u.uEffort.value = damp(u.uEffort.value, effort, 1.6, ctx.delta);
    u.uBeat.value += ctx.delta * (2.7 + 1.0 * u.uEffort.value);
    const heave = Math.sin(u.uBeat.value + 0.5) * u.uEffort.value;

    const wide = clamp(ctx.aspect / 1.78, 0.62, 1.1);
    const size = narrow > 0.5 ? 2.7 : 4.5 * wide;
    this.bird.scale.setScalar(size);
    this.bird.position.set(
      (narrow > 0.5 ? -0.05 : 1.35) + Math.sin(time * 0.13) * (narrow > 0.5 ? 0.12 : 0.8),
      (narrow > 0.5 ? 2.45 : 1.95) - heave * 0.16 + Math.sin(time * 0.23 + 1.0) * 0.28,
      -DEPTH + Math.sin(time * 0.09) * 0.7
    );
    // Coming on, and banked over the visitor: the whole span of the wings is in
    // the picture, the white and the black of them both.
    this.bird.rotation.set(
      0,
      -0.78 + Math.sin(time * 0.13 + 1.2) * 0.22 + narrow * 0.12,
      0.12 + Math.sin(time * 0.23) * 0.05
    );
    this.bird.rotateX(0.5 + 0.16 * Math.sin(time * 0.19 + 0.4) + narrow * 0.2);
    this.bird.updateMatrix();
    u.uBird.value.copy(this.bird.matrix);
    this.turnMatrix.extractRotation(this.bird.matrix);
    u.uTurn.value.copy(this.turnMatrix);
    u.uScale.value = size;

    // The flock flies where the bird will be, and is longer than it is deep.
    u.uCentre.value.copy(this.bird.position);
    const loose = 1 - 0.18 * Math.sin(time * 0.7);
    u.uAxes.value.set(narrow > 0.5 ? 2.1 : 5.2 * loose, narrow > 0.5 ? 2.0 : 1.7 / loose, 1.9);

    // Lit by the same sun the land is, plus the sky it is flying through.
    u.uLamp.value.copy(this.land.uSun.value).multiplyScalar(0.8);
    u.uLamp.value.add(KEY).normalize();
    u.uSky.value.copy(this.land.uHigh.value[1]).lerp(this.land.uLow.value[1], 0.5);
  }

  /**
   * The chorus itself: birds of the hour, one after another, each singing its
   * own phrase. The sparks of the one that sings light up, sound or no sound.
   */
  private speakUp(ctx: FrameContext): void {
    const u = this.uniforms;
    u.uSang.value += ctx.delta;
    this.nextVoice -= ctx.delta;
    if (this.nextVoice > 0 || !this.entered || this.landing !== null) return;
    const now = Math.floor(this.hour) % 24;
    const cast = CAST.filter(s => s.hourly[now] > 0);
    const busy = atlas.hourly[now] / Math.max(...atlas.hourly);
    this.nextVoice = 0.9 + (1 - busy) * 2.6 + Math.random() * 0.8;
    if (cast.length === 0) return;
    // The common ones sing more often, but not so much that they are all you hear.
    const total = cast.reduce((sum, s) => sum + Math.sqrt(s.hourly[now]), 0);
    let pick = Math.random() * total;
    const singer = cast.find(s => (pick -= Math.sqrt(s.hourly[now])) <= 0) ?? cast[0];
    u.uSinger.value = singer.index;
    u.uSang.value = 0;

    const bus = this.ambience?.bus;
    if (!bus || !singer.song) return;
    const gain = bus.context.createGain();
    gain.gain.value = 0.12 + Math.random() * 0.16;
    const pan = bus.context.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    gain.connect(pan);
    pan.connect(bus.destination);
    const stop = sing(bus.context, gain, singer.song);
    this.hush.push(stop);
    if (this.hush.length > 8) this.hush.shift();
  }

  private refreshReadout(): void {
    const hour = Math.floor(this.hour) % 24;
    if (hour === this.readoutHour) return;
    this.readoutHour = hour;
    this.cachedReadout = {
      eyebrow: 'Château Purcari · Biodiversité',
      title: 'Le chœur',
      body:
        'Des voix entendues ici en dix-sept jours. Elles se lèvent des vignes et deviennent ' +
        'cigogne, l’oiseau du vin moldave.',
      stats: [
        { label: 'Voix', value: atlas.meta.total.toLocaleString('fr-FR') },
        { label: 'Espèces', value: String(atlas.meta.speciesCount) },
        { label: 'Heure', value: formatHour(hour) },
      ],
      accent: PALETTE.gold,
      // Nothing here is coloured by guild that a key would help with.
      legend: [],
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }
}

/** Over the visitor's left shoulder: the sun is behind the bird half the day. */
const KEY = new Vector3(-0.42, 0.62, 0.72);

const CAST = SINGERS.map(([name, scientific]) => {
  const index = atlas.species.findIndex(s => s.name === name);
  return { index, hourly: atlas.species[index]?.hourly ?? [], song: SONGS[scientific] };
}).filter(s => s.index >= 0);

function ramp(v: number, from: number, to: number): number {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** The hour at a second of the day: through every key, and never backwards. */
function hourAt(second: number): number {
  let i = 0;
  while (i < CLOCK.length - 2 && CLOCK[i + 1][0] <= second) i += 1;
  const slope = (k: number): number => {
    const last = CLOCK.length - 1;
    const rate = (a: number): number =>
      (CLOCK[a + 1][1] - CLOCK[a][1]) / (CLOCK[a + 1][0] - CLOCK[a][0]);
    // The day joins on to the next one, so its two ends share a speed.
    const before = rate(k === 0 ? last - 1 : k - 1);
    const after = rate(k === last ? 0 : k);
    return (2 * before * after) / (before + after);
  };
  const [t0, h0] = CLOCK[i];
  const [t1, h1] = CLOCK[i + 1];
  const span = t1 - t0;
  const x = (second - t0) / span;
  const x2 = x * x;
  const x3 = x2 * x;
  return (
    (2 * x3 - 3 * x2 + 1) * h0 +
    (x3 - 2 * x2 + x) * span * slope(i) +
    (3 * x2 - 2 * x3) * h1 +
    (x3 - x2) * span * slope(i + 1)
  );
}

function createUniforms(touch: TouchUniforms, land: ReturnType<typeof createLandUniforms>) {
  const found = beast(STORK);
  return {
    uTime: land.uTime,
    uReveal: land.uReveal,
    uNarrow: land.uNarrow,
    uPassed: land.uPassed,
    uSunLight: land.uSunLight,
    uNight: land.uNight,
    uHour: { value: 0 },
    uLift: { value: 0 },
    uForm: { value: 0 },
    uFall: { value: 0 },
    uBeat: { value: 0 },
    uEffort: { value: 0.6 },
    uSinger: { value: -1 },
    uSang: { value: 99 },
    uBird: { value: new Matrix4() },
    uTurn: { value: new Matrix4() },
    uScale: { value: 1 },
    uCentre: { value: new Vector3() },
    uAxes: { value: new Vector3(4, 2, 2) },
    uLamp: { value: new Vector3(0, 1, 0) },
    uSky: { value: new Color() },
    uDab: { value: found?.dab ?? 0.02 },
    uHeadAt: { value: new Vector3().fromArray(found?.head ?? [0, 0, 0]) },
    uGuildColors: { value: guildColorArray() },
    uGold: { value: color(PALETTE.gold) },
    ...touch,
  };
}

// ------------------------------------------------------------------ shaders --

const n = (value: number): string => value.toFixed(4);

/** Where a detection is, from the vine it sleeps in to its place in the wing. */
const JOURNEY = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uPassed;
uniform float uNight;
uniform vec3 uSunLight;
uniform float uHour;
uniform float uLift;
uniform float uForm;
uniform float uFall;
uniform float uBeat;
uniform float uEffort;
uniform float uSinger;
uniform float uSang;
uniform mat4 uBird;
uniform mat4 uTurn;
uniform float uScale;
uniform vec3 uCentre;
uniform vec3 uAxes;
uniform float uDab;
uniform vec3 uHeadAt;
uniform vec3 uGold;
attribute vec3 aFlow;
attribute vec4 aCoat;
attribute vec4 aRig;
attribute vec3 aRest;
attribute vec3 aBody;
attribute vec4 aVoice;
attribute float aSeed;

const vec3 ALONG = vec3(${n(Math.sin(LAND.lean))}, 0.0, ${n(-Math.cos(LAND.lean))});
const vec3 ACROSS = vec3(${n(Math.cos(LAND.lean))}, 0.0, ${n(Math.sin(LAND.lean))});

/** In the leaves, going by with the row it is in. */
vec3 asleep(){
  float row = mod(aRest.x - uPassed / ${n(LAND.row)}, aRest.z) - aRest.z * 0.5;
  float y = ${n(-LAND.eye + LAND.vine * 0.86)} + (aSeed - 0.5) * 0.35;
  return ACROSS * (row + 0.5) * ${n(LAND.row)} + ALONG * aRest.y + vec3(0.0, y, 0.0)
       + ACROSS * (fract(aSeed * 17.0) - 0.5) * 0.7;
}

/** In the flock: a long loose body that never stops turning over. */
vec3 aloft(){
  float a = aSeed * 40.0;
  float roll = uTime * 0.55 + aBody.x * 1.6;
  vec3 b = aBody;
  b.yz = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * b.yz;
  b.y += 0.42 * sin(aBody.x * 3.2 - uTime * 1.1);
  b.x += 0.12 * sin(uTime * 0.8 + a);
  return uCentre + b * uAxes
    + vec3(sin(uTime * 0.9 + a), sin(uTime * 1.2 + a * 1.7), cos(uTime * 0.7 + a * 2.3)) * 0.38;
}

/** Bends a wing: the arm swings from the shoulder and the hand follows late. */
void beat(inout vec3 p, inout vec3 nn, inout vec3 f){
  float out_ = max(0.0, abs(p.z) - 0.07);
  float arm = 0.10 + uEffort * 0.62 * sin(uBeat);
  float hand = 0.16 + uEffort * 0.86 * sin(uBeat - 0.95);
  float s1 = min(out_, 0.52);
  float s2 = max(0.0, out_ - 0.52);
  float side = p.z < 0.0 ? -1.0 : 1.0;
  float turn = mix(arm, hand, smoothstep(0.40, 0.66, out_)) * smoothstep(0.0, 0.10, out_);
  if (out_ > 0.0) {
    p.y += s1 * sin(arm) + s2 * sin(hand);
    p.z = side * (0.07 + s1 * cos(arm) + s2 * cos(hand));
    // On the way up the hand folds back a little, and the wing is narrower.
    p.x -= s2 * 0.34 * max(0.0, cos(uBeat - 0.95)) * uEffort;
  }
  float c = cos(turn), s = sin(turn) * side;
  nn = vec3(nn.x, nn.y * c + nn.z * s, nn.z * c - nn.y * s);
  f = vec3(f.x, f.y * c + f.z * s, f.z * c - f.y * s);
  // The neck gives against each beat, so the head stays where it is looking.
  float nod = -0.05 * uEffort * sin(uBeat + 0.5) * aRig.y;
  p.y += nod * (p.x - uHeadAt.x);
}

/** x: out of the vines; y: into the bird; z: called down again. */
vec3 stage(float h){
  float lift = smoothstep(aVoice.y * 0.62, aVoice.y * 0.62 + 0.38, uLift);
  // The body first, then out along the wings to the last finger.
  float turn = clamp(abs(position.z) * 0.62 + abs(position.x) * 0.25, 0.0, 1.0) * 0.45 + h * 0.2;
  float form = smoothstep(turn, turn + 0.35, uForm) * smoothstep(0.7, 1.0, lift);
  float fall = smoothstep(h * 0.45, h * 0.45 + 0.55, uFall);
  return vec3(lift, form, fall);
}

vec3 travel(vec3 home, vec3 st, float h){
  vec3 rest = asleep();
  vec3 sky = aloft();
  vec3 p = mix(rest, sky, st.x);
  float rising = st.x * (1.0 - st.x) * 4.0;
  // They leave the row in a curl, not in a line.
  p += vec3(sin(st.x * 7.0 + aSeed * 30.0), 0.25, cos(st.x * 6.0 + aSeed * 50.0)) * rising * vec3(1.7, 0.7, 1.0);
  p = mix(p, home, st.y);
  float closing = st.y * (1.0 - st.y) * 4.0;
  p += vec3(sin(st.y * 6.0 + h * 40.0), cos(st.y * 5.0 + h * 31.0), sin(h * 60.0)) * closing * 0.55;
  // Called down: a scatter, then a rain into the land.
  vec3 burst = p + vec3(sin(h * 91.0) * 3.4, 1.2 + h * 1.4, cos(h * 57.0) * 2.0) * smoothstep(0.0, 0.5, st.z);
  vec3 ground = vec3(p.x * 1.35 + sin(h * 91.0) * 4.0, ${n(-LAND.eye)}, p.z + cos(h * 57.0) * 5.0);
  return mix(p, mix(burst, ground, st.z * st.z), smoothstep(0.0, 0.25, st.z));
}

/** 1 while the clock stands at this detection's own minute, then dying away. */
float ownHour(){
  float past = mod(uHour - aVoice.x + 24.0, 24.0);
  return exp(-past * 2.4) + smoothstep(23.75, 24.0, past);
}
float singing(){
  return (1.0 - step(0.5, abs(aVoice.w - uSinger))) * smoothstep(0.0, 0.12, uSang) * exp(-uSang * 1.1);
}
`;

const FEATHER_VERTEX = /* glsl */ `
uniform vec3 uLamp;
uniform vec3 uSky;
varying vec3 vColor;
varying vec4 vStroke;
varying float vGlint;

${HASH}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${JOURNEY}

void main(){
  float h = hash11(dot(position, vec3(127.1, 311.7, 74.7)) * 3.1);
  float h2 = hash11(h * 91.7 + 0.31);
  vec3 p = position, nn = normal, f = aFlow;
  beat(p, nn, f);
  vec3 st = stage(h);
  vec3 world = travel((uBird * vec4(p, 1.0)).xyz, st, h);
  // A finger is a falcon: the bird gives round it and closes behind it.
  vec3 push = touchDisplace(world, 2.3, 1.5);
  world += push * (0.6 + 0.8 * h2);

  nn = normalize((uTurn * vec4(nn, 0.0)).xyz);
  f = normalize((uTurn * vec4(f, 0.0)).xyz);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vec3 nv = normalize((viewMatrix * vec4(nn, 0.0)).xyz);
  vec3 fv = normalize((viewMatrix * vec4(f, 0.0)).xyz);
  vec3 toEye = normalize(-mv.xyz);
  float facing = dot(nv, toEye);
  float loose = clamp(1.0 - st.y + st.z * 3.0 + length(push) * 0.8, 0.0, 1.0);

  // -- paint ---------------------------------------------------------------
  vec3 coat = pow(aCoat.rgb, vec3(2.2));
  coat /= 1.0 + 1.5 * dot(coat, vec3(0.3, 0.59, 0.11));
  coat *= 0.84 + 0.32 * h2;
  float lamp = max(0.0, dot(nn, uLamp));
  float rim = pow(1.0 - clamp(facing, 0.0, 1.0), 2.5);
  // A quill lets the sun through from behind; a body does not.
  float thin = smoothstep(0.10, 0.22, abs(position.z)) * smoothstep(0.24, -0.05, position.x);
  vec3 light = uSky * 0.95 + vec3(0.09, 0.08, 0.13)
             + mix(vec3(0.50, 0.48, 0.52), uSunLight * vec3(0.95, 0.90, 0.84) + 0.25, 0.72) * (0.10 + 1.05 * lamp) * mix(0.55, 1.0, aRig.x);
  vec3 c = coat * light;
  c += uSunLight * (rim * 0.16 + thin * 0.05);
  c = c / (1.0 + dot(c, vec3(0.3, 0.59, 0.11)) * 0.75);
  // Its own hour runs through the bird as light.
  float now = max(ownHour() * 0.10, singing() * 0.55) * (0.35 + 0.65 * h2);
  c += mix(uGold, vec3(1.0, 0.86, 0.58), 0.35) * now * 0.62;
  float glint = step(0.75, aRig.w);
  vGlint = step(0.25, aRig.w);
  c = mix(c, vec3(1.0, 0.95, 0.85) * 0.7, glint);
  // On its way in or out it is still a light.
  // Called down all at once they would burn the sky out between them.
  float ember = mix(0.85, 0.4, smoothstep(0.0, 0.2, uFall));
  vColor = mix(c, mix(uGold, coat + 0.15, 0.4) * ember, loose * 0.8) * uReveal;

  // Long marks for the quills, short ones for the down.
  float quill = smoothstep(0.10, 0.20, abs(position.z));
  // -- stroke --------------------------------------------------------------
  float along = length(fv.xy);
  float stretch = mix(1.0, 1.0 + (1.0 + quill) * along, 1.0 - vGlint);
  vec2 lay = along > 0.02 ? fv.xy / along : vec2(1.0, 0.0);
  float tilt = (h - 0.5) * 0.4 * (1.0 - vGlint);
  lay = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * lay;
  vStroke = vec4(lay.x, -lay.y, stretch * 1.12, h * 61.0);
  float radius = aCoat.a * uDab * uScale * mix(1.05, 1.5, quill) * mix(1.0, 0.5, loose) * (1.0 - 0.2 * vGlint);
  radius *= smoothstep(0.02, 0.35, st.y) * (1.0 - smoothstep(0.35, 0.9, st.z));
  gl_PointSize = pointSizeFor(radius * 2.0 * stretch, mv.z);
  mv.xyz += toEye * vGlint * uDab * uScale;
  gl_Position = projectionMatrix * mv;
  if ((facing < -0.12 && loose < 0.05) || radius < 1e-4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FEATHER_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec4 vStroke;
varying float vGlint;

void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float u = dot(q, vStroke.xy);
  float v = dot(q, vec2(-vStroke.y, vStroke.x)) * vStroke.z;
  float hair = sin(v * 9.0 + vStroke.w) * 0.5 + sin(v * 21.0 + vStroke.w * 1.7) * 0.3;
  float edge = u * u + v * v + hair * 0.34 * smoothstep(0.25, 1.0, u);
  if (mix(edge, dot(q, q), vGlint) > 1.0) discard;
  gl_FragColor = vec4(vColor * (1.0 + hair * 0.16 * (1.0 - vGlint)), 1.0);
}
`;

const SPARK_VERTEX = /* glsl */ `
uniform vec3 uGuildColors[6];
varying vec3 vColor;
varying float vAlpha;

${HASH}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${JOURNEY}
${UNDER_TYPE}

void main(){
  float h = hash11(dot(position, vec3(127.1, 311.7, 74.7)) * 3.1);
  vec3 p = position, nn = normal, f = aFlow;
  beat(p, nn, f);
  vec3 st = stage(h);
  vec3 world = travel((uBird * vec4(p, 1.0)).xyz, st, h);
  world += touchDisplace(world, 2.3, 1.5) * 1.3;

  // Once it is a feather, one light in three is let go of now and again: it
  // streams off behind the bird and is gone.
  float shed = step(aSeed, 0.34) * smoothstep(0.96, 1.0, st.y);
  float age = fract(uTime * (0.10 + aSeed * 0.24) + aSeed * 37.0);
  vec3 wake = vec3(-1.0, -0.10, 0.12) * age * 6.5
            + vec3(0.0, sin(age * 5.0 + aSeed * 90.0), cos(age * 4.0 + aSeed * 70.0)) * age * 0.7;
  world += wake * shed;

  float now = ownHour();
  float voice = singing();
  float twinkle = 0.62 + 0.38 * sin(uTime * (1.1 + aSeed * 2.2) + aSeed * 90.0);
  float resting = (1.0 - st.x) * (0.34 + 0.66 * uNight) * twinkle;
  float flying = st.x * (1.0 - st.y) * (0.62 + 0.38 * twinkle);
  float feather = st.y * max(shed * smoothstep(0.0, 0.12, age) * (1.0 - age) * (1.0 - age) * 0.42, max(now * 0.03, voice * 0.30));
  // Dim while they are still one on top of another, bright once they are rain.
  float falling = smoothstep(0.12, 0.62, st.z) * (1.0 - smoothstep(0.86, 1.0, st.z));
  vAlpha = max(max(resting * 0.62, flying * mix(0.30, 0.15, uNarrow)), max(feather, falling * 0.45));
  vAlpha *= 1.0 + 0.8 * now * (1.0 - st.y) + 1.6 * voice;
  vAlpha *= uReveal;

  vec3 guild = uGuildColors[int(aVoice.z)];
  vColor = mix(mix(guild, uGold, 0.30), vec3(1.0, 0.86, 0.58), clamp(0.18 + now * 0.4 + voice * 0.5 + falling * 0.3, 0.0, 1.0));

  vec4 mv = viewMatrix * vec4(world, 1.0);
  float size = mix(0.12, 0.125, st.x) * (0.75 + 0.6 * aSeed) * (1.0 + 0.5 * voice + 0.4 * falling);
  // The far rows are a haze of light, not a carpet of dots.
  gl_PointSize = max(pointSizeFor(size, mv.z), 1.6);
  gl_Position = projectionMatrix * mv;
  // Out of the way of the type, and clear of the bird's own surface.
  vec2 screen = gl_Position.xy / gl_Position.w;
  vAlpha *= mix(1.0, underType(screen, uNarrow), 0.85);
  vAlpha *= smoothstep(-0.6, -2.2, mv.z);
  gl_Position.z -= 0.004 * gl_Position.w;
}
`;

const SPARK_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
${SPRITE}

void main(){
  float a = spriteAlpha(gl_PointCoord, 0.6) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a * 0.85, a);
}
`;
