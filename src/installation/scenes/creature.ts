import {
  AddEquation,
  BufferGeometry,
  type Camera,
  Color,
  CustomBlending,
  Group,
  MathUtils,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
} from 'three';
import { beast, type Beast, beastGeometry } from '../data/bestiary';
import { ADDITIVE } from '../engine/blending';
import { HASH, POINT_SIZE, TOUCH_UNIFORMS } from '../engine/glsl';
import { color, PALETTE } from '../engine/palette';
import { damp, type TouchUniforms } from './ChapterBase';
import { type Senses, SENSES } from './senses';

/** Places a creature's own evidence can stream in from. */
const MAX_SOURCES = 5;

/** Dabs spent on the shadow. It is a blur; it does not need the whole coat. */
const SHADOW_DABS = 1100;

/** The marks of an eye come first in every animal, and there are never more. */
const EYE_DABS = 8;

/** How far a leg swings either way, in radians. */
const SWING = 0.4;

export interface CreatureOptions {
  /** How tall it stands, in scene units — or how long, if it is longer. */
  size: number;
  touch: TouchUniforms;
  /** Its colour at rest and along its lit edge. */
  tint?: string;
  /** Share of the dabs to draw. The rest are made larger to cover for them. */
  density?: number;
  /**
   * False for an animal with no ground under it to throw a shadow on; a share of
   * the marks for something thin, whose shadow they would otherwise ink in.
   */
  shadow?: boolean | number;
  /** How far the head goes back when it sings, -1..1. An owl bows instead. */
  lift?: number;
  /** What its eyes throw back at a lamp in the dark: see `shine`. */
  eyes?: Color;
  /** True for one that goes in bounds, both hind legs together. */
  bounds?: boolean;
  /** For Chapter IX, where it is lit by a sound or by a flash: see `known`. */
  senses?: Senses;
  /**
   * For Chapter VIII, where it is a picture cut out of card until it wakes: see
   * `fold`. How many pixels a unit is on the sheet its shadow is caught on.
   */
  paper?: number;
}

/**
 * One animal, standing in the scene.
 *
 * It is not a mesh and not a sprite: it is a few thousand brush marks laid on
 * the skin of a sculpture, each turned the way the coat grows there and lit as
 * the surface under it would be. They are opaque and they hide one another, so
 * the animal has a near side and a far side and can be walked around.
 *
 * Two dials drive it. `form` gathers the marks out of the places that recorded
 * the animal; `wake` turns the standing figure from dark bronze to its living
 * coat, foot to head, each mark lifting off and settling back in colour.
 */
export class Creature {
  readonly object = new Group();
  readonly scientific: string;
  /** Scene units from the ground to the top of it. */
  readonly height: number;
  /** Half its width, for spacing and for picking. */
  readonly reach: number;

  /** Where the dials are heading; `update` walks them there. */
  form = 1;
  wake = 1;
  /** Seconds the two take. A performance has a length, not a half-life. */
  formSeconds = 2.4;
  wakeSeconds = 2.6;
  /** Turn on the spot, in radians. */
  turn = 0;

  private readonly beast: Beast;
  private readonly scale: number;
  private readonly lift: number;
  private readonly uniforms: ReturnType<typeof createUniforms>;
  private readonly body: ShaderMaterial;
  private readonly shade: ShaderMaterial;
  private readonly glint: ShaderMaterial | null = null;
  /** Scene units covered while one leg goes from its hindmost to its foremost. */
  private readonly stride: number;
  private shadow: Points | null = null;
  private readonly shadowDabs: number;
  private shown = 1;
  private gone = false;
  private figure: Points | null = null;
  /** The card round a cut-out one, and what the lamp sees of it. */
  private readonly card: ShaderMaterial[] = [];
  private share = 1;

  constructor(scientific: string, options: CreatureOptions) {
    const found = beast(scientific);
    if (!found) throw new Error(`no sculpture of ${scientific}`);
    this.scientific = scientific;
    this.beast = found;

    const floor = found.water ? 0 : found.lo[1];
    const tall = found.hi[1] - floor;
    const long = found.hi[0] - found.lo[0];
    this.scale = options.size / Math.max(tall, long * 0.78);
    this.height = tall * this.scale;
    this.reach = (long * this.scale) / 2;
    this.lift = found.flies ? this.height * 0.55 : 0;

    this.uniforms = createUniforms(options.touch);
    this.shadowDabs = SHADOW_DABS * (typeof options.shadow === 'number' ? options.shadow : 1);
    this.detail = options.density ?? 1;
    this.uniforms.uLift.value = options.lift ?? 1;
    this.uniforms.uSpan.value = Math.max(tall, long);
    this.uniforms.uFloor.value = floor;
    this.uniforms.uTall.value = tall;
    this.uniforms.uScale.value = this.scale;
    this.uniforms.uHeadAt.value.fromArray(found.head);
    this.uniforms.uTailAt.value.fromArray(found.tail);
    this.uniforms.uTint.value.copy(color(options.tint ?? PALETTE.gold));
    this.uniforms.uSeed.value = (scientific.length * 1.37 + scientific.charCodeAt(1) * 0.61) % 6.28;

    const legs = found.legs ?? [0, tall, 0, tall];
    this.uniforms.uLegs.value.fromArray(legs);
    this.uniforms.uBound.value = options.bounds ? 1 : 0;
    this.stride =
      2 *
      Math.sin(SWING) *
      (Math.min(legs[1], legs[3]) - floor) *
      this.scale *
      (options.bounds ? 2 : 1);

    this.body = new ShaderMaterial({
      uniforms: options.senses ? { ...this.uniforms, ...options.senses } : this.uniforms,
      defines: { ...(options.senses && { SENSE: '' }), ...(options.paper && { PAPER: '' }) },
      vertexShader: BODY_VERTEX,
      fragmentShader: BODY_FRAGMENT,
    });
    if (options.paper) {
      this.uniforms.uGrain.value = options.paper;
      for (const part of ['MARGIN', 'CAST'])
        this.card.push(
          new ShaderMaterial({
            uniforms: this.uniforms,
            defines: { PAPER: '', [part]: '' },
            vertexShader: BODY_VERTEX,
            fragmentShader: BODY_FRAGMENT,
          })
        );
    }
    // Multiplied into whatever is under it: a cast shadow is an absence, and
    // the additive blend the rest of the piece uses cannot draw one.
    this.shade = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SHADE_VERTEX,
      fragmentShader: SHADE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: ZeroFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    if (options.eyes) {
      this.uniforms.uEyes.value.copy(options.eyes);
      this.glint = new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: EYE_VERTEX,
        fragmentShader: EYE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      });
    }

    // The marks sit in metres about the sculptor's own origin; the group puts
    // the animal's middle over its spot and its feet on the ground.
    const inner = new Group();
    inner.scale.setScalar(this.scale);
    inner.position.set(
      (-(found.lo[0] + found.hi[0]) / 2) * this.scale,
      -floor * this.scale + this.lift,
      (-(found.lo[2] + found.hi[2]) / 2) * this.scale
    );
    this.object.add(inner);

    beastGeometry(scientific).then(
      shared => {
        if (this.gone) return;
        const figure = new Points(sharing(shared), this.body);
        figure.frustumCulled = false;
        figure.renderOrder = 1;
        this.figure = figure;
        inner.add(figure);
        if (options.shadow !== false) {
          this.shadow = new Points(sharing(shared), this.shade);
          this.shadow.frustumCulled = false;
          this.shadow.renderOrder = 1;
          inner.add(this.shadow);
        }
        if (options.paper) this.uniforms.uMean.value = paleness(shared);
        this.card.forEach((material, i) => {
          const sheet = new Points(sharing(shared), material);
          sheet.geometry.setDrawRange(0, Math.round(found.count * 0.45));
          sheet.frustumCulled = false;
          sheet.layers.set(i);
          inner.add(sheet);
        });
        this.detail = this.share;
        if (!this.glint) return;
        const eyes = new Points(sharing(shared), this.glint);
        eyes.geometry.setDrawRange(0, EYE_DABS);
        eyes.frustumCulled = false;
        eyes.renderOrder = 2;
        inner.add(eyes);
      },
      error => console.error(error)
    );
  }

  /** Where its evidence comes from, in scene coordinates. */
  setSources(places: Vector3[]): void {
    const list = this.uniforms.uSource.value;
    list.forEach((slot, i) =>
      slot.copy(places[i % Math.max(1, places.length)] ?? this.object.position)
    );
  }

  /** Puts both dials where they are told, with nothing performed. */
  cut(form: number, wake: number): void {
    this.form = form;
    this.wake = wake;
    this.uniforms.uForm.value = form;
    this.uniforms.uWake.value = wake;
  }

  /** 0 in the dark, 1 in full light. Eased, so a held animal steps forward. */
  set light(value: number) {
    this.shown = value;
  }

  /** 0..1: how hard it is singing. The head goes up and the throat fills. */
  set voice(value: number) {
    this.uniforms.uVoice.value = value;
  }

  /**
   * The colour of the light it stands in. White is the lamp it was painted
   * under; a chapter with a sky of its own passes the sky's.
   */
  set air(tone: Color) {
    this.uniforms.uAir.value.copy(tone);
  }

  /** Which way the lamp is, as the visitor sees it: right, up, and toward them. */
  set lamp(toward: Vector3) {
    this.uniforms.uLamp.value.copy(toward).normalize();
  }

  /**
   * Share of its marks that are drawn, 0..1; the fewer, the larger, so that they
   * still cover it. For an animal in a crowd, until somebody looks at it.
   */
  set detail(share: number) {
    this.share = share;
    this.uniforms.uDab.value = this.beast.dab / Math.sqrt(share);
    this.figure?.geometry.setDrawRange(0, Math.round(this.beast.count * share));
    this.shadow?.geometry.setDrawRange(0, Math.round(this.shadowDabs * Math.max(0.12, share)));
  }

  /** 0..1: how brightly its eyes give back a light, for one made with `eyes`. */
  set shine(value: number) {
    this.uniforms.uShine.value = value;
  }

  /** For one made with `senses`: whether the ear knows it, and the eye, 0..1. */
  get known(): Vector2 {
    return this.uniforms.uKnown.value;
  }

  /** What lies between it and the eye: a colour, and how much of it, 0..1. */
  haze(colour: Color, amount: number): void {
    this.uniforms.uHaze.value.set(colour.r, colour.g, colour.b, amount);
  }

  /**
   * On foot: `advance` is the ground covered since the last frame, in scene
   * units, backwards if negative, so that no foot ever slides; `effort` is 0 for
   * one standing on all four and 1 for one in full stride.
   */
  walk(advance: number, effort: number): void {
    const u = this.uniforms;
    u.uStep.value = (u.uStep.value + (advance / this.stride) * Math.PI) % (Math.PI * 200);
    u.uWalk.value = effort;
  }

  /**
   * For one made of `paper`: how far it lies over toward the reader, in radians,
   * about a hinge across the page at `z`, the page being the scene's own zero.
   */
  fold(angle: number, z: number): void {
    this.uniforms.uFold.value.set(angle, z);
  }

  /** The light the card is in, as against `air`, which the animal has. */
  set sheet(tone: Color) {
    this.uniforms.uSheet.value.copy(tone);
  }

  /** Larger than it was made, about its own feet: 1 is as it was made. */
  set grown(times: number) {
    this.object.scale.setScalar(times);
    this.uniforms.uScale.value = this.scale * times;
  }

  get formed(): number {
    return this.uniforms.uForm.value;
  }

  /** How far it has woken by now, 0..1; `wake` is where that is going. */
  get woken(): number {
    return this.uniforms.uWake.value;
  }

  /** The turn that shows it best to somebody in front of it. */
  get best(): number {
    return this.beast.yaw;
  }

  /** The middle of the animal, for picking and for the overlay's marker. */
  centre(out: Vector3): Vector3 {
    return out
      .copy(this.object.position)
      .setY(this.object.position.y + this.lift + this.height * 0.52);
  }

  /**
   * How far a tap is from the animal, where 1 is its own edge. The target is
   * the whole body — an ellipse in its real size on the screen — because that
   * is what a hand reaches for.
   */
  hit(ndcX: number, ndcY: number, camera: PerspectiveCamera): number {
    const middle = this.centre(new Vector3());
    const unit =
      1 / (Math.tan(MathUtils.degToRad(camera.fov) / 2) * middle.distanceTo(camera.position));
    middle.project(camera);
    if (middle.z > 1) return Infinity;
    const least = this.height * 0.3;
    return Math.hypot(
      ((middle.x - ndcX) * camera.aspect) / (unit * Math.max(least, this.reach * 0.95)),
      (middle.y - ndcY) / (unit * Math.max(least, this.height * 0.62))
    );
  }

  /** Turns to be seen by `camera`, with a slow sway so it stays a solid thing. */
  face(camera: Camera, time: number, delta: number, sway = 0.42): void {
    const dx = camera.position.x - this.object.position.x;
    const dz = camera.position.z - this.object.position.z;
    const wanted =
      Math.atan2(dx, dz) +
      this.beast.yaw +
      Math.sin(time * 0.17 + this.uniforms.uSeed.value) * sway;
    let off = (wanted - this.turn) % (Math.PI * 2);
    if (off > Math.PI) off -= Math.PI * 2;
    if (off < -Math.PI) off += Math.PI * 2;
    this.turn += off * (1 - Math.exp(-1.6 * delta));
  }

  update(time: number, delta: number, reveal = 1): void {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uReveal.value = damp(u.uReveal.value, this.shown * reveal, 3.2, delta);
    u.uForm.value = walk(u.uForm.value, this.form, delta / this.formSeconds);
    u.uWake.value = walk(u.uWake.value, this.wake, delta / this.wakeSeconds);
    this.object.rotation.y = this.turn;
    if (this.beast.flies)
      this.object.position.y = Math.sin(time * 0.6 + u.uSeed.value) * this.height * 0.05;
  }

  dispose(): void {
    this.gone = true;
    this.object.traverse(child => {
      if (!(child instanceof Points)) return;
      // Every animal of a kind is drawn from one coat. Disposing of a geometry
      // takes its buffers with it, so the coat is handed back first.
      for (const name of Object.keys(child.geometry.attributes))
        child.geometry.deleteAttribute(name);
      child.geometry.dispose();
    });
    this.body.dispose();
    this.shade.dispose();
    this.glint?.dispose();
    for (const material of this.card) material.dispose();
    this.object.removeFromParent();
  }
}

/** A geometry with its own draw range over marks that belong to the whole cast. */
function sharing(coat: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(coat.attributes))
    geometry.setAttribute(name, attribute);
  return geometry;
}

function walk(from: number, to: number, step: number): number {
  return from < to ? Math.min(to, from + step) : Math.max(to, from - step * 1.7);
}

/** How light a coat is in the middle, as the shader has it: a few hundred of its dabs. */
function paleness(geometry: BufferGeometry): number {
  const coat = geometry.getAttribute('aCoat');
  const step = Math.max(1, Math.floor(coat.count / 400));
  let sum = 0;
  let count = 0;
  for (let i = 0; i < coat.count; i += step) {
    const light =
      0.3 * coat.getX(i) ** 2.2 + 0.59 * coat.getY(i) ** 2.2 + 0.11 * coat.getZ(i) ** 2.2;
    sum += Math.sqrt(light / (1 + 1.9 * light));
    count += 1;
  }
  return Math.max(0.05, sum / count);
}

function createUniforms(touch: TouchUniforms) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uForm: { value: 0 },
    uWake: { value: 0 },
    uSeed: { value: 0 },
    uVoice: { value: 0 },
    uLift: { value: 1 },
    uSpan: { value: 1 },
    uFloor: { value: 0 },
    uTall: { value: 1 },
    uDab: { value: 0.01 },
    uScale: { value: 1 },
    uHeadAt: { value: new Vector3() },
    uTailAt: { value: new Vector3() },
    uTint: { value: new Color() },
    uAir: { value: new Color(1, 1, 1) },
    uLamp: { value: new Vector3(-0.52, 0.72, 0.52).normalize() },
    uGold: { value: color(PALETTE.gold) },
    uSource: { value: Array.from({ length: MAX_SOURCES }, () => new Vector3()) },
    /** Where the legs swing from: x and height of the fore pair, then the hind. */
    uLegs: { value: new Vector4() },
    uStep: { value: 0 },
    uWalk: { value: 0 },
    uBound: { value: 0 },
    uShine: { value: 0 },
    uEyes: { value: new Color() },
    uHaze: { value: new Vector4(0, 0, 0, 0) },
    uKnown: { value: new Vector2(1, 1) },
    uFold: { value: new Vector2(0, 0) },
    uGrain: { value: 1 },
    uSheet: { value: new Color(1, 1, 1) },
    uMean: { value: 0.5 },
    ...touch,
  };
}

/** The pose, shared by the animal and the shadow it throws. */
const POSE = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uForm;
uniform float uWake;
uniform float uSeed;
uniform float uVoice;
uniform float uLift;
uniform float uSpan;
uniform float uFloor;
uniform float uTall;
uniform float uDab;
uniform float uScale;
uniform vec3 uHeadAt;
uniform vec3 uTailAt;
uniform vec3 uSource[5];
uniform vec4 uLegs;
uniform float uStep;
uniform float uWalk;
uniform float uBound;
attribute vec3 aFlow;
attribute vec4 aCoat;
attribute vec4 aRig;

vec3 yawed(vec3 v, float a){
  float c = cos(a), s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}
vec3 pitched(vec3 v, float a){
  float c = cos(a), s = sin(a);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}

/**
 * The gait. A leg is a straight thing hung from the shoulder or the hip: it goes
 * back under the animal with the foot on the ground, then folds and comes
 * forward. Four legs a quarter of a beat apart are a walk; both pairs together,
 * one after the other, are a bound, and the back goes over them like a wave.
 */
void stride(inout vec3 p, inout vec3 n, inout vec3 f){
  if (uWalk < 0.002) return;
  float leg = floor(aRig.w * 15.0 + 0.5);
  float fore = step(0.5, leg) * step(leg, 1.5);
  float hind = step(1.5, leg) * step(leg, 2.5);
  float left = step(0.0, p.z);
  if (fore + hind > 0.5) {
    vec2 hinge = mix(uLegs.zw, uLegs.xy, fore);
    float walks = uStep - fore * 1.5708 - (1.0 - left) * 3.1416;
    float bounds = uStep - fore * 2.5 - (1.0 - left) * 0.45;
    float beat = mix(walks, bounds, uBound);
    // They were modelled in mid-step. Take that out before putting one in.
    float set = 0.11 * (left * 2.0 - 1.0) * (fore * 2.0 - 1.0);
    float swing = (sin(beat) * 0.40 - set) * uWalk;
    float lifted = max(0.0, cos(beat)) * uWalk;
    float down = clamp((hinge.y - p.y) / max(1e-4, hinge.y - uFloor), 0.0, 1.0);
    vec3 at = vec3(hinge, p.z);
    p = at + pitched(p - at, swing);
    n = pitched(n, swing);
    f = pitched(f, swing);
    float shin = smoothstep(0.42, 0.85, down);
    p.y += lifted * shin * 0.17 * (hinge.y - uFloor);
    p.x -= lifted * smoothstep(0.35, 0.6, down) * (1.0 - shin * 0.6) * 0.10 * (hinge.y - uFloor);
  }
  // On two legs the head keeps its place in the air while the body goes under.
  float two = step(abs(uLegs.x - uLegs.z), 1e-4);
  p.x += two * aRig.y * sin(uStep * 2.0) * 0.035 * uSpan * uWalk;
  float roll = sin(uStep * 2.0) * 0.5 + 0.5;
  p.y += roll * 0.012 * uTall * uWalk * (1.0 - uBound);
  float rock = uBound * uWalk * sin(uStep - 0.6) * 0.13;
  p = pitched(p, rock);
  n = pitched(n, rock);
  f = pitched(f, rock);
  p.y += uBound * uWalk * max(0.0, cos(uStep - 1.4)) * 0.16 * uTall;
}

/** Local animal space: it looks about, breathes, and swings its tail. */
void pose(float h, inout vec3 p, inout vec3 n, inout vec3 f){
  // Looks, not wobbles: two slow sines out of step hold a direction for a
  // while and then change their mind, which is what a wary animal does.
  float t = uTime + uSeed * 9.0;
  float look = (sin(t * 0.43) * 0.6 + sin(t * 1.07 + 1.3) * 0.28) * 0.42 * aRig.y;
  float nod = (sin(t * 0.61 + 2.0) * 0.5 - 0.25 * sin(t * 1.9)) * 0.11 * aRig.y;
  // Singing, it stops looking about, throws its head back and fills its throat.
  look *= 1.0 - uVoice * 0.6;
  nod += uVoice * 0.26 * uLift * aRig.y;
  p += n * uVoice * 0.075 * uSpan * aRig.y * (1.0 - aRig.y);
  p = uHeadAt + yawed(pitched(p - uHeadAt, nod), look);
  n = yawed(pitched(n, nod), look);
  f = yawed(pitched(f, nod), look);

  float sway = sin(t * 1.5) * 0.24 * aRig.z;
  p = uTailAt + yawed(p - uTailAt, sway);

  float still = 1.0 - max(aRig.y, aRig.z) * 0.7;
  p += n * sin(t * 1.7) * 0.0045 * uSpan * still;
  // A breath of wind across the coat.
  float gust = max(0.0, sin(dot(p, vec3(4.0, 1.5, 2.0)) / uSpan - uTime * 1.4));
  p += n * gust * gust * 0.0035 * uSpan * (0.4 + h);
  stride(p, n, f);
}

/** How far the coat has turned to colour under this mark, and mid-lift. */
void waking(float h, vec3 p, out float woke, out float lifted){
  float up = clamp((p.y - uFloor) / uTall, 0.0, 1.0);
  float turn = (up * 0.62 + h * 0.38) * 0.72;
  woke = smoothstep(turn, turn + 0.28, uWake);
  lifted = woke * (1.0 - woke) * 4.0;
}
`;

const BODY_VERTEX = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uAir;
uniform vec3 uLamp;
uniform vec3 uGold;
uniform vec4 uHaze;
varying vec3 vColor;
varying vec4 vStroke;
varying float vGlint;

${HASH}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${POSE}
#ifdef SENSE
uniform vec2 uKnown;
${SENSES}
#endif
#ifdef PAPER
uniform vec2 uFold;
uniform float uGrain;
uniform vec3 uSheet;
uniform float uMean;
#endif

void main(){
  float h = hash11(dot(position, vec3(127.1, 311.7, 74.7)) * 3.1);
  float h2 = hash11(h * 91.7 + 0.31);
  vec3 p = position, n = normal, f = aFlow;
#ifdef PAPER
  // A picture does not breathe, and it has no other side.
  float card_ = 1.0 - smoothstep(0.02, 0.42, uWake);
  vec3 still_ = p;
  pose(h, p, n, f);
  p = mix(p, still_, card_);
#else
  pose(h, p, n, f);
#endif

  float woke, lifted;
  waking(h, p, woke, lifted);
  vec3 whirl = vec3(sin(h * 40.0 + uTime * 2.0), 0.6 + h2, cos(h * 53.0 + uTime * 1.7));
  p += (n * 0.10 + whirl * 0.075) * uSpan * lifted * (0.25 + h2);

  vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;

  // The evidence. Gathering, every mark flies in from a place that recorded
  // the animal; waking, one in four leaves its place and is flown in again.
  int from = int(mod(floor(h * 499.0), 5.0));
  vec3 source = uSource[from] + vec3(h - 0.5, 0.02, h2 - 0.5) * 0.5 * uSpan * uScale;
  float turn = (clamp((position.y - uFloor) / uTall, 0.0, 1.0) * 0.5 + h * 0.5) * 0.6;
  float gathered = smoothstep(turn, turn + 0.4, uForm);
  float flown = step(h2, 0.25) * step(0.002, woke) * (1.0 - woke);
  float home = gathered * (1.0 - flown);
  float air = home * (1.0 - home) * 4.0;
  world = mix(source, world, home);
  world.y += air * uSpan * uScale * (0.18 + h2 * 0.5);
  world.xz += vec2(sin(home * 6.0 + h * 40.0), cos(home * 5.0 + h2 * 40.0)) * air * uSpan * uScale * 0.16;
  world += touchDisplace(world, uSpan * uScale * 0.45, uSpan * uScale * 0.05);
#ifdef PAPER
  // It stands up with the page it is glued to, and lies down with it.
  vec2 lie_ = vec2(cos(uFold.x), sin(uFold.x));
  world.z = (world.z - uFold.y) * mix(1.0, 0.03, card_);
  world.yz = vec2(world.y * lie_.x - world.z * lie_.y, world.y * lie_.y + world.z * lie_.x);
  world.z += uFold.y;
#endif

#ifdef SENSE
  // Which instrument has this mark, and whether it knows the animal. One that is
  // known on the one side only comes apart as the line goes over it.
  vec4 at_ = projectionMatrix * viewMatrix * vec4(world, 1.0);
  vec2 screen_ = vec2(at_.x / at_.w * uLine.w, at_.y / at_.w);
  float off_ = screen_.x - seamAt(screen_.y) + (h - 0.5) * 0.05;
  float eye_ = smoothstep(-0.012, 0.012, off_);
  float seam_ = exp(-off_ * off_ * 700.0) * abs(uKnown.x - uKnown.y) * step(h2, 0.55);
  world += (n * 0.07 + whirl * 0.05) * uSpan * uScale * seam_;
#endif

  vec4 mv = viewMatrix * vec4(world, 1.0);
  vec3 nv = normalize((viewMatrix * modelMatrix * vec4(n, 0.0)).xyz);
  vec3 fv = normalize((viewMatrix * modelMatrix * vec4(f, 0.0)).xyz);
  vec3 toEye = normalize(-mv.xyz);
  float facing = dot(nv, toEye);
  float loose = max(air, lifted);
#ifdef SENSE
  loose = max(loose, seam_);
#endif

  // -- paint ---------------------------------------------------------------
  vec3 coat = pow(aCoat.rgb, vec3(2.2));
  // White is held well under the lamp's full value: a swan has to have a
  // shaded side, and paper white has nowhere left to go.
  coat /= 1.0 + 1.9 * dot(coat, vec3(0.3, 0.59, 0.11));
  // No two brush loads are the same.
  coat *= 0.84 + 0.32 * h2;
  float sky = aRig.x;
  // One lamp, high on the visitor's left unless told otherwise; a cellar's violet
  // in the shade; and a little warmth thrown back up off the ground.
  float lamp = max(0.0, dot(nv, uLamp));
  float bounce = max(0.0, -dot(nv, vec3(0.0, 1.0, 0.0))) * 0.5 + 0.5;
  float rim = pow(1.0 - clamp(facing, 0.0, 1.0), 3.0);
  vec3 light = vec3(0.24, 0.20, 0.30) * (0.5 + 0.5 * sky)
             + vec3(1.22, 1.06, 0.82) * lamp * mix(0.35, 1.0, sky)
             + vec3(0.17, 0.10, 0.05) * bounce * (1.0 - lamp);
  vec3 alive = (coat * light * 1.2 + mix(uGold, uTint, 0.35) * rim * 0.16 * sky) * uAir;
  // A shoulder, so a white coat in full lamplight is still a coat with hair in
  // it and not a hole burnt in the picture.
  alive = mix(vec3(dot(alive, vec3(0.3, 0.59, 0.11))), alive, 0.88);
  alive = alive / (1.0 + dot(alive, vec3(0.3, 0.59, 0.11)) * 0.7);

  // At rest: the same animal cast in dark bronze, its markings only just
  // legible in the metal, and an edge of its own colour to find it by.
  float mark = sqrt(dot(coat, vec3(0.3, 0.59, 0.11)));
  float gleam = pow(max(0.0, dot(reflect(-toEye, nv), uLamp)), 7.0);
  vec3 metal = mix(vec3(0.155, 0.100, 0.062), uTint * 0.3, 0.16) * (0.35 + 1.0 * mark);
  vec3 bronze = metal * (0.28 + lamp * 1.15) * (0.4 + 0.6 * sky)
              + mix(uGold, uTint, 0.25) * gleam * 0.30 * sky
              + uTint * rim * 0.55;
  bronze *= uAir;
#ifdef PAPER
  // An engraving instead: the animal in dots of brown ink on cream card, the
  // darker the coat the closer together, and the light all on one sheet.
  // A pale owl and a dark cat are drawn alike: each by its own middle tone.
  float dark_ = 1.0 - smoothstep(0.07, 0.58, mark / uMean * (0.24 + 0.36 * lamp));
  float inked_ = smoothstep(-0.10, 0.10, dark_ - h2 * 0.92);
  float line_ = 0.5 + 0.5 * sin((position.x * 0.8 + position.y * 1.5) / uSpan * 110.0);
  inked_ = max(inked_, step(0.55, dark_) * line_ * 0.8);
  vec3 card = mix(vec3(0.74, 0.62, 0.44), vec3(0.105, 0.050, 0.030), inked_ * 0.90);
  bronze = mix(card, coat * 1.3, 0.14) * uSheet;
#endif

  vColor = mix(bronze, alive, woke);
#ifdef SENSE
  float known_ = mix(uKnown.x, uKnown.y, eye_);
  vec3 ear_ = vColor * vec3(1.06, 0.94, 0.88) * (0.62 + 1.25 * sounding(screen_));
  vec3 seen_ = mix(vec3(dot(vColor, vec3(0.3, 0.59, 0.11))), vColor, 0.86) * vec3(0.90, 1.0, 1.10)
             * (0.66 + 1.15 * flashed(screen_));
  vec3 shut_ = mix(vec3(0.0065, 0.0030, 0.0145), vec3(0.0030, 0.0060, 0.0085), eye_) * (0.45 + 3.2 * rim);
  vColor = mix(shut_, mix(ear_, seen_, eye_), known_);
#endif
  // In the air a mark is light, not pigment.
  vColor = mix(vColor, mix(uGold, coat + 0.12, 0.45) * 1.15, clamp(loose * 0.75, 0.0, 1.0));
  // Round marks: a pupil keeps its paint, a glint is light.
  float glint = step(0.75, aRig.w);
  vGlint = step(0.25, aRig.w);
#ifdef SENSE
  // Of somebody in the dark, the eyes are still there.
  glint *= 0.35 + 0.65 * known_;
#endif
  vColor = mix(vColor, vec3(1.0, 0.95, 0.85) * mix(0.2, 0.75, woke), glint);
  vColor = mix(vColor, uHaze.rgb, uHaze.a);
  vColor *= uReveal;

  // -- stroke --------------------------------------------------------------
  float along = length(fv.xy);
  float stretch = mix(1.0, 1.0 + 0.95 * along, 1.0 - vGlint);
  vec2 lay = along > 0.02 ? fv.xy / along : vec2(1.0, 0.0);
  float tilt = (h - 0.5) * 0.5 * (1.0 - vGlint);
  lay = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * lay;
  vStroke = vec4(lay.x, -lay.y, stretch * 1.12, h * 61.0);

  float radius = aCoat.a * uDab * uScale * 1.12 * mix(1.0, 0.45, loose) * (1.0 - 0.25 * vGlint);
  radius *= smoothstep(0.0, 0.12, gathered) * mix(1.0, smoothstep(0.02, 0.25, woke), flown);
  radius *= smoothstep(0.0, 0.05, uReveal);
#ifdef MARGIN
  // The card was cut a finger's breadth outside the line.
  radius = (uSpan * uScale * 0.019 + uDab * uScale * 0.5) * card_;
  stretch = 1.0;
  vStroke.z = 1.0;
  vGlint = 1.0;
  vColor = vec3(0.78, 0.67, 0.49) * uSheet * uReveal;
  mv.xyz -= toEye * uScale * (uSpan * 0.034 + uDab * 1.6);
#endif
  gl_PointSize = pointSizeFor(radius * 2.0 * stretch, mv.z);
  // An eye lies on the feathers round it. Those are flat to the visitor and
  // half as wide as it is deep, so it is brought out along the line of sight.
  mv.xyz += toEye * vGlint * uDab * uScale;
  gl_Position = projectionMatrix * mv;
  // The far side of a solid thing is not drawn.
  if ((facing < -0.12 && loose < 0.05) || radius < 1e-5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#ifdef CAST
  // What the lamp sees of it, which looks straight down its own light.
  gl_PointSize = radius * 3.5 * uGrain;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#endif
}
`;

const BODY_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec4 vStroke;
varying float vGlint;

void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float u = dot(q, vStroke.xy);
  float v = dot(q, vec2(-vStroke.y, vStroke.x)) * vStroke.z;
  // A brush, not a disc: the hairs leave grooves along the stroke and break up
  // where it lifts off the surface.
  float hair = sin(v * 9.0 + vStroke.w) * 0.5 + sin(v * 21.0 + vStroke.w * 1.7) * 0.3;
  float edge = u * u + v * v + hair * 0.34 * smoothstep(0.25, 1.0, u);
  if (mix(edge, dot(q, q), vGlint) > 1.0) discard;
  gl_FragColor = vec4(vColor * (1.0 + hair * 0.16 * (1.0 - vGlint)), 1.0);
}
`;

/**
 * A layer behind the retina of whatever hunts or is hunted at night sends the
 * light back the way it came. It is seen before the animal is.
 */
const EYE_VERTEX = /* glsl */ `
uniform float uShine;
varying float vWeight;

${HASH}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${POSE}

void main(){
  float h = hash11(dot(position, vec3(127.1, 311.7, 74.7)) * 3.1);
  vec3 p = position, n = normal, f = aFlow;
  pose(h, p, n, f);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 toEye = normalize(-mv.xyz);
  float facing = dot(normalize((modelViewMatrix * vec4(n, 0.0)).xyz), toEye);
  vWeight = uShine * uReveal * smoothstep(0.05, 0.45, facing) * smoothstep(0.7, 1.0, uForm);
  mv.xyz += toEye * uDab * uScale * 2.5;
  gl_PointSize = max(pointSizeFor(uTall * uScale * 0.20, mv.z), 5.0);
  gl_Position = projectionMatrix * mv;
  if (aRig.w < 0.75 || vWeight < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const EYE_FRAGMENT = /* glsl */ `
uniform vec3 uEyes;
varying float vWeight;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 60.0) * 1.5 + exp(-d * 6.5) * 0.35 * smoothstep(1.0, 0.6, d);
  gl_FragColor = vec4((uEyes + vec3(0.35) * exp(-d * d * 90.0)) * a * vWeight, 1.0);
}
`;

const SHADE_VERTEX = /* glsl */ `
varying float vWeight;

${HASH}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${POSE}

void main(){
  float h = hash11(dot(position, vec3(127.1, 311.7, 74.7)) * 3.1);
  vec3 p = position, n = normal, f = aFlow;
  pose(h, p, n, f);
  vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
  // Laid down along the lamp's own direction, softening as it leaves the feet.
  float high = max(0.0, world.y);
  vec3 right = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
  vec3 away = normalize(vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]));
  world.xz += (normalize(right).xz * 0.6 + away.xz * 0.5) * high;
  world.y = 0.02;
  float far = high / (uTall * uScale);
  vWeight = uReveal * smoothstep(0.35, 1.0, uForm) * mix(0.17, 0.075, far);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_PointSize = pointSizeFor(uSpan * uScale * mix(0.075, 0.15, far), mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const SHADE_FRAGMENT = /* glsl */ `
varying float vWeight;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = vWeight * (1.0 - smoothstep(0.1, 1.0, d));
  if (a < 0.002) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`;
