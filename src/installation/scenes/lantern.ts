import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { type BookUniforms, RAISE, SCREEN, SHADE_LAYER } from './book';
import { SKY_NOISE } from './callSky';
import { damp } from './ChapterBase';
import { MARKS } from './silhouettes';

/**
 * The last spread of the Red Book: a screen of dark card with forty-four animals cut
 * out of it, and a light behind. They are in the book, and nobody has met them here,
 * so this is the one page where there is nothing but the holes they leave.
 *
 * Touch one, and the light that comes through it comes forward, and stands over the
 * page as large as the animals of the other spreads do.
 */
const COUNT = MARKS.across * MARKS.absent;
const n = (value: number): string => value.toFixed(4);

export class Lantern {
  readonly object = new Group();
  private readonly own = {
    uUp: { value: 0 },
    uDown: { value: 0 },
    /** Whose light has been called forward, and how far it has come. */
    uWho: { value: new Vector2(0, 0) },
    uCalled: { value: 0 },
    uGhost: { value: 0 },
    uTone: { value: new Color() },
  };
  private readonly sheet: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly caster: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly beams: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly ghost: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly probe = new Vector3();
  private held: number | null = null;

  constructor(shared: BookUniforms) {
    const uniforms = { ...shared, ...this.own };
    const paper = new PlaneGeometry(SCREEN.wide + 0.26, SCREEN.high + SCREEN.foot + 0.3, 36, 2);
    paper.translate(0, (SCREEN.high + SCREEN.foot + 0.3) / 2 - 0.16, 0);
    const material = (fragmentShader: string): ShaderMaterial =>
      new ShaderMaterial({
        uniforms,
        vertexShader: SHEET_VERTEX,
        fragmentShader,
        side: DoubleSide,
      });
    this.sheet = new Mesh(paper, material(SHEET_FRAGMENT));
    this.caster = new Mesh(paper, material(CAST_FRAGMENT));
    this.caster.layers.set(SHADE_LAYER);

    const light = (vertexShader: string, fragmentShader: string): ShaderMaterial =>
      new ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      });
    this.beams = new Mesh(new PlaneGeometry(1, 1), light(BEAM_VERTEX, BEAM_FRAGMENT));
    this.beams.renderOrder = 3;
    this.ghost = new Mesh(new PlaneGeometry(1, 1), light(GHOST_VERTEX, GHOST_FRAGMENT));
    this.ghost.renderOrder = 4;
    this.object.add(this.sheet, this.caster, this.beams, this.ghost);
    for (const child of this.object.children) child.frustumCulled = false;
    this.object.visible = false;
  }

  show(up: number, down: number): void {
    this.object.visible = up > 0.001 && down < 0.999;
    this.own.uUp.value = up;
    this.own.uDown.value = down;
  }

  /** Whose light comes forward; null sends it back. */
  call(which: number | null, tone = '#ffffff'): void {
    this.held = which;
    if (which === null) return;
    const { uWho, uTone, uGhost } = this.own;
    const at = new Vector2(which % MARKS.across, Math.floor(which / MARKS.across));
    if (!uWho.value.equals(at)) uGhost.value = 0;
    uWho.value.copy(at);
    uTone.value.set(tone);
  }

  update(delta: number): void {
    const { uCalled, uGhost } = this.own;
    const to = this.held === null ? 0 : 1;
    uCalled.value = damp(uCalled.value, to, 4, delta);
    uGhost.value = damp(uGhost.value, to, to ? 2.3 : 5, delta);
    this.ghost.visible = uGhost.value > 0.004;
  }

  /** The middle of a hole, in the book's own space. */
  place(which: number, out: Vector3): Vector3 {
    const u = ((which % MARKS.across) + 0.5) / MARKS.across - 0.5;
    const v = (Math.floor(which / MARKS.across) + 0.5) / MARKS.absent;
    const x = u * SCREEN.wide;
    return out.set(x, SCREEN.foot + (1 - v) * SCREEN.high, SCREEN.z + bend(x));
  }

  /** The hole nearest to a tap, or null if it is on none of them. */
  hit(ndc: Vector2, camera: PerspectiveCamera, book: Vector3): number | null {
    let best: number | null = null;
    let least = 1;
    const reach = new Vector2();
    for (let i = 0; i < COUNT; i += 1) {
      this.place(i, this.probe).add(book);
      const unit =
        1 / (Math.tan((camera.fov * Math.PI) / 360) * this.probe.distanceTo(camera.position));
      this.probe.project(camera);
      reach.set(
        ((ndc.x - this.probe.x) * camera.aspect) / (unit * (SCREEN.wide / MARKS.across) * 0.62),
        (ndc.y - this.probe.y) / (unit * (SCREEN.high / MARKS.absent) * 0.62)
      );
      if (reach.length() < least) {
        least = reach.length();
        best = i;
      }
    }
    return best;
  }
}

function bend(x: number): number {
  return 0.34 * (x / (SCREEN.wide / 2)) ** 2;
}

const CELL = /* glsl */ `
uniform sampler2D tMarks;
uniform vec2 uWho;
uniform float uCalled;
const vec2 CELLS = vec2(${n(MARKS.across)}, ${n(MARKS.absent)});
const float SHARE = ${n(MARKS.absent / MARKS.up)};
/** How much of a hole there is here; \`soft\` is how far out of focus. */
float hole(vec2 uv, float soft){
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return texture2D(tMarks, vec2(uv.x, uv.y * SHARE), soft).r;
}
/** 1 in the cell of whoever has been called. */
float whose(vec2 uv){
  vec2 cell = floor(vec2(uv.x, 1.0 - uv.y) * CELLS);
  return step(abs(cell.x - uWho.x) + abs(cell.y - uWho.y), 0.5);
}
`;

const SHEET_VERTEX = /* glsl */ `
uniform float uUp;
uniform float uDown;
varying vec3 vWorld;
varying vec2 vAt;
varying vec2 vUv_;
varying vec3 vTurned;
${RAISE}
void main(){
  float up = raise(uUp, uDown, 0.15);
  float a = (1.0 - up) * 1.5707963;
  vec3 p = position;
  vAt = p.xy;
  vUv_ = vec2(p.x / ${n(SCREEN.wide)} + 0.5, (p.y - ${n(SCREEN.foot)}) / ${n(SCREEN.high)});
  float u = p.x / ${n(SCREEN.wide / 2)};
  p.z = 0.34 * u * u;
  p.yz = vec2(p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a));
  p.z += ${n(SCREEN.z)};
  vTurned = normalize(vec3(-u * 0.27, -sin(a), cos(a)));
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const SHEET_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform vec3 uFill;
uniform vec3 uKey;
uniform vec3 uLamp;
uniform vec3 uTone;
varying vec3 vWorld;
varying vec2 vAt;
varying vec2 vUv_;
varying vec3 vTurned;
${SKY_NOISE}
${CELL}
void main(){
  vec3 up = normalize(vTurned);
  float wash = ring(vAt * vec2(2.0, 5.0) + 20.0, 512.0) * 0.6 + ring(vAt * vec2(9.0, 17.0) + 70.0, 512.0) * 0.4;
  // Oxblood card, with a line of gold round it.
  vec3 card = vec3(0.115, 0.012, 0.022) * (0.62 + 0.76 * wash);
  vec2 edge = vec2(${n(SCREEN.wide / 2 + 0.13)} - abs(vAt.x), min(vAt.y, ${n(SCREEN.high + SCREEN.foot + 0.14)} - vAt.y));
  float rim = min(edge.x, edge.y);
  card = mix(card, vec3(0.52, 0.31, 0.08) * (0.7 + 0.6 * wash), smoothstep(0.016, 0.006, abs(rim - 0.055)));
  vec3 c = card * (uFill + uKey * max(0.0, dot(up, uLamp)) * 1.1);

  float mine = whose(vUv_);
  float dim = mix(1.0, mix(0.16, 1.0, mine), uCalled);
  float through = smoothstep(0.40, 0.60, hole(vUv_, 0.0));
  // The thickness of the card, seen on one side of every hole.
  float lip = smoothstep(0.40, 0.60, hole(vUv_ + vec2(0.0011, -0.0030), 0.0));
  float halo = hole(vUv_, 3.6);
  float breath = 0.80 + 0.20 * sin(uTime * 0.9 + floor(vUv_.x * CELLS.x) * 2.1 + floor(vUv_.y * CELLS.y) * 1.3);
  float flame = ring(vec2(vAt.x * 1.6 + uTime * 0.05, vAt.y * 1.4 - uTime * 0.16 + 40.0), 512.0);
  vec3 gold = mix(vec3(1.15, 0.44, 0.07), vec3(1.55, 0.98, 0.42), flame);
  c += vec3(0.62, 0.22, 0.04) * halo * 0.30 * dim * breath;
  c = mix(c, gold * vec3(0.52, 0.42, 0.36) * dim, max(0.0, lip - through) * 0.9);
  c = mix(c, gold * (0.30 + 0.28 * breath) * dim, through);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

const CAST_FRAGMENT = /* glsl */ `
varying vec2 vUv_;
${CELL}
void main(){
  if (hole(vUv_, 0.0) > 0.5) discard;
  gl_FragColor = vec4(1.0);
}
`;

/** The light in the air before the screen: every hole, drawn out away from the lamp. */
const BEAM_VERTEX = /* glsl */ `
uniform float uUp;
uniform float uDown;
varying vec2 vUv_;
${RAISE}
void main(){
  vec3 p = vec3(position.x * 6.4, position.y * 4.6 + 1.9, ${n(SCREEN.z + 0.5)});
  vUv_ = vec2(p.x / ${n(SCREEN.wide)} + 0.5, (p.y - ${n(SCREEN.foot)}) / ${n(SCREEN.high)});
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  if (raise(uUp, uDown, 0.15) < 0.6) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const BEAM_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uUp;
uniform float uDown;
varying vec2 vUv_;
${SKY_NOISE}
${CELL}
void main(){
  vec2 lamp = vec2(0.5 + 0.05 * sin(uTime * 0.21), 0.86);
  vec2 to = lamp - vUv_;
  float start = hash21(gl_FragCoord.xy);
  float sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float t = (float(i) + start) / 14.0;
    vec2 at = vUv_ + to * t * 0.46;
    sum += hole(at, 2.0) * mix(1.0, mix(0.12, 1.5, whose(at)), uCalled) * (1.0 - t * 0.8);
  }
  float dust = 0.65 + 0.7 * ring(vec2(vUv_.x * 9.0 + uTime * 0.11, vUv_.y * 6.0 - uTime * 0.07 + 30.0), 512.0);
  float on = smoothstep(0.55, 1.0, uUp) * (1.0 - smoothstep(0.0, 0.35, uDown));
  gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * sum / 14.0 * 0.20 * dust * on * uReveal, 1.0);
}
`;

const GHOST_VERTEX = /* glsl */ `
uniform float uGhost;
uniform vec2 uWho;
varying vec2 vQ;
void main(){
  float u = (uWho.x + 0.5) / ${n(MARKS.across)} - 0.5;
  float v = 1.0 - (uWho.y + 0.5) / ${n(MARKS.absent)};
  vec3 from = vec3(u * ${n(SCREEN.wide)}, ${n(SCREEN.foot)} + v * ${n(SCREEN.high)}, ${n(SCREEN.z + 0.1)});
  vec3 to = vec3(0.0, 1.62, 1.05);
  float g = uGhost * uGhost * (3.0 - 2.0 * uGhost);
  vec3 at = mix(from, to, g) + vec3(0.0, sin(g * 3.14159) * 0.5, 0.0);
  float size = mix(${n(SCREEN.wide / MARKS.across)}, 2.9, g);
  vQ = position.xy * 1.7;
  vec4 mv = modelViewMatrix * vec4(at, 1.0);
  mv.xy += position.xy * size * 1.7;
  gl_Position = projectionMatrix * mv;
}
`;

const GHOST_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uGhost;
uniform vec3 uTone;
varying vec2 vQ;
${SKY_NOISE}
${CELL}
float mine(vec2 q, float soft){
  q += 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
  vec2 uv = vec2((uWho.x + q.x) / CELLS.x, 1.0 - (uWho.y + 1.0 - q.y) / CELLS.y);
  return hole(uv, soft);
}
void main(){
  float solid = smoothstep(0.34, 0.66, mine(vQ, 0.0));
  float halo = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398;
    halo += mine(vQ + vec2(cos(a), sin(a)) * 0.055, 2.4) + 0.6 * mine(vQ + vec2(sin(a), cos(a)) * 0.13, 3.4);
  }
  halo /= 12.8;
  float smoke = ring(vec2(vQ.x * 5.0 + 30.0, vQ.y * 5.0 - uTime * 0.35 + 90.0), 512.0) * 0.6
              + ring(vec2(vQ.x * 14.0 + 10.0, vQ.y * 14.0 - uTime * 0.7 + 40.0), 512.0) * 0.4;
  float spark = smoothstep(0.80, 0.97, hash21(floor(vQ * 130.0) + floor(uTime * 3.0))) * solid;
  vec3 c = uTone * halo * (1.0 - solid * 0.8) * 0.42;
  c += mix(vec3(1.35, 0.72, 0.22), vec3(1.6, 1.25, 0.75), smoke) * solid * (0.13 + 0.30 * smoke);
  c += vec3(1.4, 1.1, 0.7) * spark * 0.3;
  gl_FragColor = vec4(c * smoothstep(0.02, 0.3, uGhost) * uReveal, 1.0);
}
`;
