import {
  AlwaysDepth,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { UNDER_TYPE } from './callSky';
import { type Cellar, FRONT, GATE, HALL, LONG, STANDS, VAULT, WIDE } from './cellar';
import { clamp } from './ChapterBase';
import { aim, createLand, createLandUniforms, lend, setHour, summer } from './chorusLand';

/**
 * The cellar itself: its stone, and the light in it.
 *
 * Nothing here is a model. The vault is a half round on two walls, the hall is a
 * cylinder under a dome, and a ray finds where it meets either in a few lines, so
 * the whole of it is one triangle over the screen, painted per pixel. What makes
 * it a cellar is that it has no light of its own: every candle writes itself into
 * a small map, by how far down the vault it stands (`Glow`), and stone, casks,
 * bottles and animals all read their light from there. A candle put out is dark on
 * everything around it.
 */

/** A candle's flame above the ledge. */
export const FLAME = 0.4;

const SPAN = 1024;

export interface Candle {
  /** Where it stands: `y` is the foot of it. */
  at: Vector3;
  /** 0..1, and a little over for one that flares. */
  lit: number;
}

/** The light of every candle, laid out along the vault and round the hall. */
export class Glow {
  /**
   * First row, the vault: near and far light of the left side, then of the right.
   * Second row, the hall: near and far, by bearing.
   */
  readonly map = new DataTexture(new Uint16Array(SPAN * 2 * 4), SPAN, 2, RGBAFormat, HalfFloatType);
  private readonly sums = new Float32Array(SPAN * 2 * 4);
  private readonly near: number;
  private readonly far: number;
  private readonly hall: number;
  private readonly arch: number;

  constructor(cellar: Cellar) {
    this.near = FRONT;
    this.far = cellar.arch - 3;
    this.hall = cellar.hall;
    this.arch = cellar.arch;
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** The two ends of the first row, for the shaders. */
  get span(): Vector2 {
    return new Vector2(this.near, 1 / (this.far - this.near));
  }

  write(candles: Iterable<Candle>): void {
    const { sums } = this;
    sums.fill(0);
    for (const { at, lit } of candles) {
      if (lit < 0.004) continue;
      if (at.z > this.arch) {
        const unit = Math.abs(this.far - this.near) / SPAN;
        const x = ((at.z - this.near) / (this.far - this.near)) * SPAN - 0.5;
        this.splat(at.x < 0 ? 0 : 2, x, 0.42 / unit, lit, false);
        this.splat(at.x < 0 ? 1 : 3, x, 1.9 / unit, lit * 0.62, false);
      } else {
        const x = (Math.atan2(at.x, this.hall - at.z) / (Math.PI * 2) + 0.5) * SPAN - 0.5;
        const unit = (Math.PI * 2 * 5.95) / SPAN;
        this.splat(SPAN * 4, x, 0.42 / unit, lit * 0.6, true);
        this.splat(SPAN * 4 + 1, x, 1.9 / unit, lit * 0.42, true);
      }
    }
    const data = this.map.image.data as unknown as Uint16Array;
    for (let i = 0; i < sums.length; i += 1) data[i] = DataUtils.toHalfFloat(sums[i]);
    this.map.needsUpdate = true;
  }

  private splat(channel: number, x: number, soft: number, lit: number, round: boolean): void {
    const wide = Math.ceil(soft * 2.6);
    const middle = Math.round(x);
    for (let i = middle - wide; i <= middle + wide; i += 1) {
      if (!round && (i < 0 || i >= SPAN)) continue;
      const off = (i - x) / soft;
      this.sums[channel + (((i % SPAN) + SPAN) % SPAN) * 4] += lit * Math.exp(-off * off);
    }
  }

  dispose(): void {
    this.map.dispose();
  }
}

/**
 * What is seen through the gate: the vineyard and the house, at whatever hour is
 * asked for. The land is painted once for each and then only looked at, because
 * the land costs more than all of the cellar.
 */
export class Outlook {
  readonly uniforms = {
    tOut: { value: null as unknown },
    tOutNext: { value: null as unknown },
    uTurned: { value: 0 },
    /** The light that comes in with it. */
    uOutTone: { value: new Color() },
  };
  private readonly land = createLandUniforms();
  private readonly studio = new Scene();
  private readonly lens = new PerspectiveCamera((Math.atan(0.21) * 360) / Math.PI, 4 / 3, 0.1, 10);
  private readonly panes = [0, 1].map(
    () => new WebGLRenderTarget(1200, 900, { type: HalfFloatType, depthBuffer: false })
  );
  private readonly tones = [new Color(), new Color()];
  private shown = 0;
  private hour = -1;
  private wanted = -1;
  private turned = 1;

  constructor() {
    const { land, lens } = this;
    land.uReveal.value = 1;
    land.uPlain.value = 1;
    land.uHouse.value = 0;
    this.studio.add(createLand(land, 1));
    lens.rotation.x = 0.046;
    aim(land, lens);
  }

  turn(hour: number): void {
    this.wanted = hour;
  }

  /** Paints the next pane, if another hour has been asked for and the last has settled. */
  catch(renderer: WebGLRenderer, time: number): void {
    if (this.wanted < 0 || this.wanted === this.hour || (this.turned < 1 && this.hour >= 0)) return;
    const first = this.hour < 0;
    this.hour = this.wanted;
    const next = first ? this.shown : 1 - this.shown;
    const { land } = this;
    setHour(land, this.hour);
    summer(land, this.hour, 0.02);
    land.uTime.value = time;
    // The moon stands in the gate, over the house, for whoever spoke by night.
    land.uMoon.value.set(-0.105, 0.135, -1).normalize();
    lend(land, new Color(), this.tones[next]);
    const frame = renderer.getRenderTarget();
    renderer.setRenderTarget(this.panes[next]);
    renderer.render(this.studio, this.lens);
    renderer.setRenderTarget(frame);
    this.uniforms.tOut.value = this.panes[first ? next : this.shown].texture;
    this.uniforms.tOutNext.value = this.panes[next].texture;
    this.shown = next;
    this.turned = first ? 1 : 0;
    if (first) this.tones[1 - next].copy(this.tones[next]);
  }

  update(delta: number): void {
    this.turned = clamp(this.turned + delta / 1.6, 0, 1);
    const t = this.turned * this.turned * (3 - 2 * this.turned);
    this.uniforms.uTurned.value = t;
    this.uniforms.uOutTone.value.lerpColors(this.tones[1 - this.shown], this.tones[this.shown], t);
  }

  dispose(): void {
    this.panes.forEach(pane => pane.dispose());
    this.studio.traverse(child => {
      if (!(child instanceof Mesh)) return;
      child.geometry.dispose();
      (child.material as ShaderMaterial).dispose();
    });
  }
}

/** Everything that is lit by the cellar's own light shares these. */
export function createCellarUniforms(cellar: Cellar, glow: Glow, outlook: Outlook) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uNarrow: { value: 0 },
    /** How much higher than on a phone the type begins, where the screen is tall. */
    uLift: { value: 0 },
    tGlow: { value: glow.map },
    uSpan: { value: glow.span },
    /** Where the visitor stands, and how bright the lantern is they carry. */
    uAt: { value: new Vector3(0, 1.9, 0) },
    uCarried: { value: 0.5 },
    /** The candles on the board before the gate, and how brightly each burns. */
    uStands: {
      value: boardCandles(cellar).map(at => new Vector4(at.x, at.y + FLAME - 0.1, at.z, 0)),
    },
    /** Through the middle of the frame, and straight ahead: a shifted lens tells them apart. */
    uAhead: { value: new Vector3(0, 0, -1) },
    uSight: { value: new Vector3(0, 0, -1) },
    uRight: { value: new Vector3(1, 0, 0) },
    uUp: { value: new Vector3(0, 1, 0) },
    uHalf: { value: [1, 1] },
    /** What turns a distance along the view into a depth. */
    uDepth: { value: new Vector2(-1, -0.2) },
    /** Height of a pixel at unit distance. */
    uGrain: { value: 0.002 },
    /** Where half of all voices are passed, and three quarters, and nine tenths. */
    uMarks: { value: cellar.marks.map(mark => mark.z) },
    ...outlook.uniforms,
  };
}

/** The top of the board on the three stands. */
export const TABLE = LONG * STANDS.scale + 0.05;
/** The candles on it, as it is laid for nobody: one for whoever comes, and one at either end. */
export const boardCandles = ({ stands: [middle] }: Cellar): Vector3[] =>
  [-0.85, -2.08, 2.08].map(x => new Vector3(x, TABLE, middle.z + 0.1));

export type CellarUniforms = ReturnType<typeof createCellarUniforms>;

export function createWalls(uniforms: CellarUniforms, cellar: Cellar, outlook: Outlook): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  const walls = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: `${plan(cellar)}${FRAGMENT}`,
      depthFunc: AlwaysDepth,
    })
  );
  walls.frustumCulled = false;
  walls.renderOrder = -10;
  walls.onBeforeRender = renderer => outlook.catch(renderer, uniforms.uTime.value);
  return walls;
}

const n = (value: number): string => value.toFixed(4);

/** Hands the rays of the walls to the camera. */
export function lookThrough(uniforms: CellarUniforms, camera: PerspectiveCamera): void {
  const { elements: m } = camera.projectionMatrix;
  camera.updateMatrixWorld();
  const right = uniforms.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
  const up = uniforms.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
  const sight = uniforms.uSight.value.setFromMatrixColumn(camera.matrixWorld, 2).negate();
  uniforms.uAhead.value
    .copy(sight)
    .addScaledVector(right, m[8] / m[0])
    .addScaledVector(up, m[9] / m[5]);
  uniforms.uHalf.value = [1 / m[0], 1 / m[5]];
  uniforms.uDepth.value.set(m[10], m[14]);
  uniforms.uAt.value.copy(camera.position);
}

/** The measurements, in the shaders' own words. */
export const plan = (cellar: Cellar): string => /* glsl */ `
const float WALL = ${n(VAULT.wall)};
const float SPRING = ${n(VAULT.spring)};
const float LEDGE = ${n(VAULT.ledge)};
const float STEP = ${n(VAULT.step)};
const float BAY = ${n(VAULT.bay)};
const float RIB = ${n(VAULT.rib)};
const float ARCHED = ${n(VAULT.arch)};
const float ARCH = ${n(cellar.arch)};
const float FRONT = ${n(FRONT)};
const float CZ = ${n(cellar.hall)};
const float HR = ${n(HALL.r)};
const float HL = ${n(HALL.ledge)};
const float HSPRING = ${n(HALL.spring)};
const float GATE = ${n(GATE.half)};
const float GSPRING = ${n(GATE.spring)};
const float GZ = ${n(cellar.gate)};
const float CANDLE = ${n(VAULT.step + FLAME)};
const float CX = ${n(VAULT.ledge + 0.2)};
const float CR = 5.95;
const float FOOT = ${n(WIDE * STANDS.scale * 0.5)};
const float STAND = ${n(cellar.stands[0].z)};
const float APART = ${n(STANDS.apart)};
`;

/** The light of the place, for anything that stands in it. Needs `plan`. */
export const LIGHT = /* glsl */ `
uniform sampler2D tGlow;
uniform vec2 uSpan;
uniform vec3 uAt;
uniform float uCarried;
uniform vec4 uStands[3];
uniform vec3 uOutTone;

const vec3 FLAME = vec3(1.0, 0.54, 0.21);
const vec3 DARK = vec3(0.030, 0.024, 0.062);

/** What a flame at \`c\` gives a surface: all of it close by, and it wraps a little. */
float falls(vec3 p, vec3 n, vec3 c, float near){
  vec3 d = c - p;
  float d2 = dot(d, d) + 0.02;
  float turned = clamp(dot(n, d) / sqrt(d2) * 0.78 + 0.22, 0.0, 1.0);
  return turned / (0.24 + d2 * near);
}

/** \`flame\` is where the brightest candle near it stands. */
vec3 lightAt(vec3 p, vec3 n, out vec3 flame){
  float sum = 0.0;
  if (p.z > ARCH) {
    vec4 g = texture2D(tGlow, vec2((p.z - uSpan.x) * uSpan.y, 0.25));
    vec3 l = vec3(-CX, CANDLE, p.z), r = vec3(CX, CANDLE, p.z);
    sum += (g.x * 0.80 + g.y * 0.55) * falls(p, n, l, 1.15) * 0.62;
    sum += (g.z * 0.80 + g.w * 0.55) * falls(p, n, r, 1.15) * 0.62;
    // The vault gathers what is left of all of it.
    sum += (g.y + g.w) * 0.045 * (0.6 - 0.4 * n.y);
    flame = p.x < 0.0 ? l : r;
  } else {
    float turn = atan(p.x, CZ - p.z);
    vec4 g = texture2D(tGlow, vec2(turn / 6.2831853 + 0.5, 0.75));
    flame = vec3(sin(turn) * CR, CANDLE, CZ - cos(turn) * CR);
    sum += (g.x * 0.80 + g.y * 0.55) * falls(p, n, flame, 1.15) * 0.62;
    float all = textureLod(tGlow, vec2(0.25, 0.75), 0.0).y + textureLod(tGlow, vec2(0.75, 0.75), 0.0).y;
    sum += (g.y * 0.75 + all * 0.25) * 0.035;
  }
  for (int i = 0; i < 3; i++) sum += uStands[i].w * falls(p, n, uStands[i].xyz, 0.9) * 0.55;
  vec3 light = FLAME * sum;

  // The lantern in the visitor's hand.
  vec3 d = uAt + vec3(0.0, 0.25, 0.0) - p;
  float d2 = dot(d, d);
  light += vec3(1.0, 0.60, 0.28) * uCarried * clamp(dot(n, d) / sqrt(d2) * 0.8 + 0.2, 0.0, 1.0) / (2.6 + d2 * 0.20);

  // And whatever the hour sends in by the gate.
  vec3 g = vec3(clamp(p.x, -GATE, GATE) * 0.6, 2.1, GZ) - p;
  float g2 = dot(g, g);
  float open = clamp((p.z - GZ) / sqrt(g2), 0.0, 1.0) * clamp(dot(n, g) / sqrt(g2) * 0.85 + 0.15, 0.0, 1.0);
  light += uOutTone * open * 46.0 / (g2 + 9.0);
  return light + DARK * (0.75 + 0.25 * n.y);
}
`;

const VERTEX = /* glsl */ `
varying vec2 vScreen;
void main(){
  vScreen = position.xy;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uLift;
uniform vec3 uAhead;
uniform vec3 uSight;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uHalf[2];
uniform vec2 uDepth;
uniform float uGrain;
uniform float uMarks[3];
uniform sampler2D tOut;
uniform sampler2D tOutNext;
uniform float uTurned;
varying vec2 vScreen;

${LIGHT}
${UNDER_TYPE}

const int FLOOR = 0;
const int TOP = 1;
const int FACE = 2;
const int STONE = 3;
const int ROOF = 4;
const int CARVED = 5;
const int DOME = 6;
const int ROUND = 7;
const int OUTSIDE = 8;
const int DOOR = 9;

struct Hit { float t; int kind; vec3 n; };

float hash21(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float soft(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x), f.y);
}

void meet(inout Hit h, float t, int kind, vec3 n){
  if (t > 1e-3 && t < h.t) { h.t = t; h.kind = kind; h.n = n; }
}

/** Two walls and the half round on them, from inside, \`r\` off the axis. */
float shell(vec3 o, vec3 d, float r, out vec3 n, out bool up){
  float side = d.x < 0.0 ? -1.0 : 1.0;
  float t = (side * r - o.x) / (abs(d.x) < 1e-5 ? side * 1e-5 : d.x);
  up = o.y + d.y * t > SPRING;
  n = vec3(-side, 0.0, 0.0);
  if (up) {
    vec2 q = vec2(o.x, o.y - SPRING);
    float a = max(dot(d.xy, d.xy), 1e-7);
    float b = dot(q, d.xy);
    t = (-b + sqrt(max(0.0, b * b - a * (dot(q, q) - r * r)))) / a;
    n = vec3(-(q + d.xy * t) / r, 0.0);
  }
  return t;
}

void vault(vec3 o, vec3 d, inout Hit h){
  if (d.y < 0.0) {
    float t = -o.y / d.y;
    if (abs(o.x + d.x * t) < LEDGE) meet(h, t, FLOOR, vec3(0.0, 1.0, 0.0));
    t = (STEP - o.y) / d.y;
    if (abs(o.x + d.x * t) >= LEDGE) meet(h, t, TOP, vec3(0.0, 1.0, 0.0));
  }
  float side = d.x < 0.0 ? -1.0 : 1.0;
  float t = (side * LEDGE - o.x) / (abs(d.x) < 1e-5 ? side * 1e-5 : d.x);
  float y = o.y + d.y * t;
  if (y > 0.0 && y < STEP) meet(h, t, FACE, vec3(-side, 0.0, 0.0));

  // The arches stand in from the wall: a ray meets the round of one, or passes
  // between two and meets the wall, or the flank of the next.
  vec3 n, m; bool up, high;
  float inner = shell(o, d, WALL - RIB, m, high);
  float outer = shell(o, d, WALL, n, up);
  float z = mod(o.z + d.z * inner - ARCH, BAY);
  if (z < ARCHED) meet(h, inner, CARVED, m);
  else {
    float to = d.z < 0.0 ? (z - ARCHED) / -d.z : (BAY - z) / max(d.z, 1e-5);
    if (inner + to < outer) meet(h, inner + to, CARVED, vec3(0.0, 0.0, d.z < 0.0 ? 1.0 : -1.0));
    else meet(h, outer, up ? ROOF : STONE, n);
  }
  if (d.z > 0.0) meet(h, (FRONT - o.z) / d.z, DOOR, vec3(0.0, 0.0, -1.0));
}

bool inArch(vec3 p){
  float x = abs(p.x);
  return x < WALL - RIB && p.y < SPRING + sqrt(max(0.0, (WALL - RIB) * (WALL - RIB) - x * x));
}

void hall(vec3 o, vec3 d, inout Hit h){
  vec2 q = vec2(o.x, o.z - CZ);
  float a = max(dot(d.xz, d.xz), 1e-7);
  float b = dot(q, d.xz);
  float qq = dot(q, q);
  if (d.y < 0.0) {
    float t = -o.y / d.y;
    vec2 at = q + d.xz * t;
    if (length(at) < HL || abs(at.x) < LEDGE) meet(h, t, FLOOR, vec3(0.0, 1.0, 0.0));
    t = (STEP - o.y) / d.y;
    at = q + d.xz * t;
    if (length(at) >= HL && abs(at.x) >= LEDGE) meet(h, t, TOP, vec3(0.0, 1.0, 0.0));
  }
  float t = (-b + sqrt(max(0.0, b * b - a * (qq - HL * HL)))) / a;
  vec3 p = o + d * t;
  if (p.y > 0.0 && p.y < STEP && abs(p.x) > LEDGE) meet(h, t, FACE, vec3(-(q + d.xz * t) / HL, 0.0).xzy);

  t = (-b + sqrt(max(0.0, b * b - a * (qq - HR * HR)))) / a;
  p = o + d * t;
  if (p.y <= HSPRING || (p.z < CZ && abs(p.x) < GATE + 0.4 && p.y < 5.0)) {
    vec3 n = vec3(-(q + d.xz * t) / HR, 0.0).xzy;
    float x = abs(p.x);
    float top = GSPRING + sqrt(max(0.0, GATE * GATE - x * x));
    if (p.z < CZ && x < GATE && p.y < top) meet(h, t, OUTSIDE, n);
    else if (p.y <= HSPRING) meet(h, t, ROUND, n);
  }
  vec3 e = vec3(q.x, o.y - HSPRING, q.y);
  float c = dot(e, d);
  t = -c + sqrt(max(0.0, c * c - dot(e, e) + HR * HR));
  p = o + d * t;
  if (p.y > HSPRING) {
    float x = abs(p.x);
    bool open = p.z < CZ && x < GATE && p.y < GSPRING + sqrt(max(0.0, GATE * GATE - x * x));
    meet(h, t, open ? OUTSIDE : DOME, -(e + d * t) / HR);
  }
}

Hit trace(vec3 o, vec3 d){
  Hit h = Hit(1e6, ROOF, vec3(0.0, -1.0, 0.0));
  if (o.z > ARCH) {
    vault(o, d, h);
    if (o.z + d.z * h.t < ARCH) { h.t = 1e6; hall(o, d, h); }
  } else {
    hall(o, d, h);
    vec3 p = o + d * h.t;
    float t = (ARCH - o.z) / d.z;
    if (d.z > 0.0 && h.t > t && inArch(o + d * t)) { h.t = 1e6; vault(o, d, h); }
  }
  return h;
}

/**
 * Cut stone: blocks in courses, each its own tone and set by hand, with the marks
 * of the saw across it. \`mort\` is how deep in a joint this is.
 */
float blocks(vec2 at, vec2 size, float far, out float mort, out vec2 id){
  float row = floor(at.y / size.y);
  float x = at.x / size.x + 0.5 * mod(row, 2.0) + hash21(vec2(row, 3.7)) * 0.3;
  id = vec2(floor(x), row);
  float wear = soft(at * 11.0) * 0.022;
  vec2 edge = min(fract(vec2(x, at.y / size.y)), 1.0 - fract(vec2(x, at.y / size.y))) * size;
  float joint = min(edge.x, edge.y) - wear;
  float sharp = 0.014 + far * uGrain * 1.3;
  mort = (1.0 - smoothstep(0.004, 0.004 + sharp * 1.5, joint)) * smoothstep(0.16, 0.03, far * uGrain);
  float tone = 0.76 + 0.44 * hash21(id + 11.0);
  float saw = soft(vec2(at.x * 3.0 + at.y * 1.4, at.y * 30.0 + hash21(id) * 40.0));
  return tone * (0.86 + 0.22 * saw * smoothstep(0.05, 0.01, far * uGrain)) * (0.84 + 0.3 * soft(at * 2.3 + 4.0));
}

vec3 paint(vec3 o, vec3 d, Hit h){
  vec3 p = o + d * h.t;
  vec3 n = h.n;
  if (h.kind == OUTSIDE) {
    // The land hangs a little way beyond the gate, so that it moves as one walks.
    float t = (GZ - 11.0 - o.z) / d.z;
    vec2 at = (o + d * t).xy;
    vec2 uv = vec2(at.x / 13.2 + 0.5, (at.y - 3.0) / 9.9 + 0.5);
    vec3 c = mix(texture2D(tOut, uv).rgb, texture2D(tOutNext, uv).rgb, uTurned);
    c *= 1.35;
    return c / (1.0 + 0.22 * max(c.r, max(c.g, c.b)));
  }

  float mort = 0.0;
  vec2 id = vec2(0.0);
  vec3 stone = vec3(0.70, 0.61, 0.48);
  float tone = 1.0;
  float shade = 1.0;
  if (h.kind == FLOOR || h.kind == TOP) {
    tone = blocks(p.xz + 3.0, h.kind == TOP ? vec2(1.3, 0.95) : vec2(1.05, 0.8), h.t, mort, id);
    stone = h.kind == TOP ? stone * 0.80 : vec3(0.30, 0.26, 0.24);
  } else if (h.kind == FACE) {
    tone = blocks(vec2(p.z + p.x * step(p.z, ARCH), p.y + 0.02), vec2(1.1, 0.34), h.t, mort, id);
  } else if (h.kind == STONE) {
    tone = blocks(vec2(p.z, p.y), vec2(1.15, 0.52), h.t, mort, id);
  } else if (h.kind == ROOF) {
    // Brick overhead, laid along the vault.
    float turn = atan(p.x, p.y - SPRING) * WALL;
    tone = blocks(vec2(p.z, turn), vec2(0.62, 0.21), h.t, mort, id);
    stone = mix(vec3(0.60, 0.33, 0.20), vec3(0.62, 0.47, 0.33), 0.32 + 0.5 * hash21(id + 4.0));
  } else if (h.kind == CARVED) {
    float turn = atan(p.x, max(p.y - SPRING, 0.0)) * WALL + min(p.y - SPRING, 0.0) * -sign(p.x);
    float deep = abs(n.z) > 0.5 ? length(vec2(p.x, max(p.y - SPRING, 0.0))) : p.z;
    tone = blocks(vec2(deep, turn), vec2(1.6, 0.62), h.t, mort, id) * 1.12;
  } else if (h.kind == ROUND || h.kind == DOME) {
    float turn = atan(p.x, CZ - p.z);
    float rise = h.kind == ROUND ? p.y : HSPRING + asin(clamp((p.y - HSPRING) / HR, 0.0, 1.0)) * HR;
    float ring = max(0.24, h.kind == ROUND ? 1.0 : cos((rise - HSPRING) / HR));
    tone = blocks(vec2(turn * HR * ring, rise), vec2(1.15, 0.52), h.t, mort, id);
    // Blind arches all the way round, a hand deep in the wall.
    float bay = floor(turn / 0.5236 + 0.5);
    if (bay != 0.0 && abs(bay) < 4.5) {
      vec2 q = vec2((turn - bay * 0.5236) * HR, rise);
      float arch = q.y < 2.5 ? abs(q.x) - 1.42 : length(vec2(q.x, q.y - 2.5)) - 1.42;
      float side = q.y < 2.5 ? sign(q.x) : q.x / max(length(vec2(q.x, q.y - 2.5)), 0.01);
      float high = q.y < 2.5 ? 0.0 : (q.y - 2.5) / max(length(vec2(q.x, q.y - 2.5)), 0.01);
      vec3 along = vec3(-n.z, 0.0, n.x);
      if (arch < 0.0) {
        shade = mix(0.34, 0.80, smoothstep(0.0, -0.75, arch)) * mix(1.0, 0.72, high);
        // The reveal: what is left of the light on the thickness of the wall.
        float reveal = smoothstep(-0.16, -0.12, arch);
        n = normalize(mix(n, along * side - vec3(0.0, high, 0.0), reveal * 0.75));
        shade = mix(shade, 0.62, reveal);
      } else if (arch < 0.34) {
        float up = q.y < 2.5 ? q.y : 2.5 + atan(q.y - 2.5, abs(q.x)) * 1.42;
        tone = blocks(vec2(0.35 + arch, up + bay), vec2(1.7, 0.50), h.t, mort, id) * 1.22;
        mort = max(mort, smoothstep(0.30, 0.34, arch));
        mort = max(mort, smoothstep(0.03, 0.0, arch) * 0.6);
      }
    }
    // Dressed stone round the gate.
    float x = abs(p.x);
    float off = p.y < GSPRING ? x - GATE : length(vec2(x, p.y - GSPRING)) - GATE;
    if (p.z < CZ && off < 0.42) {
      float up = p.y < GSPRING ? p.y : GSPRING + atan(p.y - GSPRING, x) * GATE;
      tone = blocks(vec2(0.35, up), vec2(0.9, 0.58), h.t, mort, id) * 1.18;
      mort = max(mort, smoothstep(0.36, 0.42, off));
    }
  } else {
    // The front door: planks, and daylight under it.
    float plank = fract(p.x * 1.6);
    tone = 0.45 + 0.2 * hash21(vec2(floor(p.x * 1.6), 2.0));
    mort = smoothstep(0.08, 0.02, min(plank, 1.0 - plank));
    stone = vec3(0.36, 0.20, 0.10);
  }

  // No two blocks lie quite in the same plane.
  vec3 lean = vec3(hash21(id + 1.3), hash21(id + 7.9), hash21(id + 5.1)) - 0.5;
  n = normalize(n + lean * 0.30 * smoothstep(0.10, 0.02, h.t * uGrain) + (soft(p.zy * 6.0 + p.x * 5.0) - 0.5) * 0.18);
  vec3 flame;
  vec3 light = lightAt(p, n, flame);
  vec3 c = stone * tone * mix(1.0, 0.42, mort);
  // Soot on the crown of the vault, and damp along the foot of the walls.
  float high = h.kind == FLOOR ? 0.0 : smoothstep(2.6, 5.4, p.y);
  c *= mix(vec3(1.0), vec3(0.42, 0.38, 0.40), high * 0.8);
  float damp_ = smoothstep(1.3, 0.2, p.y + soft(p.xz * 1.3 + p.y) * 0.9 - 0.3);
  if (h.kind == STONE || h.kind == ROUND) c *= mix(vec3(1.0), vec3(0.50, 0.55, 0.44), damp_ * 0.75);
  if (h.kind == TOP) c *= 0.45 + 0.55 * smoothstep(0.0, 1.1, p.z > ARCH ? WALL - abs(p.x) : HR - length(vec2(p.x, p.z - CZ)));
  c *= light * shade;

  if (h.kind == FLOOR) {
    // Nine tenths, three quarters, half: a strip of brass let into the floor.
    for (int i = 0; i < 3; i++) {
      float off = abs(p.z - uMarks[i]);
      float strip = smoothstep(0.045 + h.t * uGrain, 0.03, off);
      c = mix(c, vec3(1.0, 0.70, 0.28) * (light * 0.75 + 0.05), strip * 0.9);
    }
    // The feet of the three stands, and the board over them.
    for (int i = 0; i < 3; i++) c *= 0.35 + 0.65 * smoothstep(FOOT * 0.8, FOOT * 1.9, distance(p.xz, vec2(float(i - 1) * APART, STAND)));
    vec2 under = max(abs(p.xz - vec2(0.0, STAND + 0.25)) - vec2(2.1, 0.35), 0.0);
    c *= 0.55 + 0.45 * smoothstep(0.0, 0.7, length(under));
  }
  return c;
}

void main(){
  vec3 o = uAt;
  vec3 d = normalize(uAhead + uRight * vScreen.x * uHalf[0] + uUp * vScreen.y * uHalf[1]);
  Hit h = trace(o, d);
  // What stands in here is hidden by the stone, and never by the stone it stands on.
  float deep = h.kind == OUTSIDE ? 200.0 : (h.t * 1.002 + 0.012) * dot(d, uSight);
  gl_FragDepth = clamp((uDepth.y / deep - uDepth.x) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = paint(o, d, h);

  if (h.kind == FLOOR) {
    // Two hundred years of washing down: the floor holds the vault, the candles and
    // the gate, as far as it is wet.
    vec3 p = o + d * h.t;
    float wet = 0.35 + 0.65 * smoothstep(0.34, 0.62, soft(p.xz * 0.9) * 0.6 + soft(p.xz * 2.7) * 0.4);
    vec2 rough = (vec2(soft(p.xz * 7.0), soft(p.zx * 7.0 + 9.0)) - 0.5) * 0.05;
    vec3 r = normalize(reflect(d, normalize(vec3(rough.x, 1.0, rough.y))));
    Hit g = trace(p + vec3(0.0, 2e-3, 0.0), r);
    float gloss = (0.10 + 0.85 * pow(1.0 - clamp(-d.y, 0.0, 1.0), 4.0)) * wet;
    vec3 seen = paint(p, r, g);
    if (p.z > ARCH) {
      // The flames themselves, drawn out along the way to the eye.
      for (int s = 0; s < 2; s++) {
        vec2 to = vec2(s == 0 ? -CX : CX, CANDLE) - p.xy;
        float t = max(0.0, dot(to, r.xy) / max(dot(r.xy, r.xy), 1e-4));
        vec2 miss = p.xy + r.xy * t - vec2(s == 0 ? -CX : CX, CANDLE);
        vec4 lit = texture2D(tGlow, vec2((p.z + r.z * t - uSpan.x) * uSpan.y, 0.25));
        float k = s == 0 ? lit.x : lit.z;
        seen += FLAME * 2.4 * k * k * exp(-dot(miss, miss) * 26.0);
      }
    }
    c += seen * gloss * 0.72;
  }

  // Smoke and breath: what is far is a little lost in it, and round the gate it is
  // the colour of the hour outside.
  float reach = min(h.t, 90.0);
  vec3 middle = vec3(0.0, 2.3, GZ) - o;
  float to = dot(middle, d);
  float off = length(middle - d * to);
  vec3 smoke = vec3(0.050, 0.024, 0.016) + uOutTone * 1.1 * exp(-off * off * 0.10) * step(1.0, to);
  if (h.kind != OUTSIDE) c = mix(c, smoke, 1.0 - exp(-reach * 0.011));
  c += uOutTone * 0.34 * exp(-off * 0.62) * smoothstep(0.4, 1.0, min(h.t + 2.0, to) / max(to, 1.0)) * (h.kind == OUTSIDE ? 0.25 : 1.0);

  c *= underType(vScreen - vec2(0.0, uLift), uNarrow);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;
