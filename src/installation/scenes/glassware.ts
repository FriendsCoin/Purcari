import {
  AddEquation,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Side,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { type Cellar, STANDS } from './cellar';
import { type CellarUniforms, plan, TABLE } from './cellarWalls';
import { COMMON, SIZED, VOICE_FRAGMENT } from './cellarware';
import { clamp, damp } from './ChapterBase';

/**
 * The glasses before the gate, and the board they stand on.
 *
 * Wine in a glass is a lens, and behind these there is a lit gate with a house in
 * it. So nothing here is a picture of glass: every pixel of the wine sends its ray
 * through a ball of it, bent going in and bent coming out, and paints whatever that
 * ray then meets. The vineyard stands on its head in every one of them, as it would.
 *
 * All of it is measured against a glass one unit tall.
 */

/** As many as can ever stand there. */
export const CUPS = 8;
/** Where the bowl begins, and how wide it is where it is widest. */
const BOWL = 0.4;
const ROUND = 0.262;
/** How full the fullest may be, as a share of the bowl's height. */
const BRIM = 0.74;
/** Board: its length, its depth, and its thickness. */
const BOARD = { long: 4.5, deep: 0.9, thick: 0.05 };
/** What is drawn round one singing. */
const NOTES = 26;

/** Half the width of the bowl, `t` of the way up it. The shaders have the same line. */
const bowl = (t: number): number => ROUND * Math.sin(Math.PI * (0.035 + 0.8 * t ** 0.78)) ** 0.6;

/** What the bowl holds up to `t`, of what it holds up to the brim. */
const HELD = ((): number[] => {
  const sums = [0];
  for (let i = 1; i <= 200; i += 1) sums.push(sums[i - 1] + bowl(((i - 0.5) / 200) * BRIM) ** 2);
  return sums.map(sum => sum / sums[200]);
})();

/** How high `share` of a full glass stands: twice the wine is not twice the height. */
export function levelOf(share: number): number {
  const over = HELD.findIndex(held => held >= Math.min(1, share));
  return (Math.max(0, over) / 200) * BRIM;
}

/** What a wine keeps back of red, green and blue, from the palest to the darkest. */
const WINES: [number, number, number][] = [
  [0.04, 0.12, 0.72],
  [0.03, 0.26, 1.45],
  [0.07, 0.62, 2.1],
  [0.05, 0.9, 1.05],
  [0.08, 1.75, 1.35],
  [0.18, 2.9, 2.1],
  [0.34, 4.0, 3.0],
  [0.62, 5.2, 3.9],
];

/** `dark` is 0 for the palest there is and 1 for the darkest. */
export function wineOf(dark: number): Vector3 {
  const at = clamp(dark, 0, 1) * (WINES.length - 1);
  const i = Math.min(WINES.length - 2, Math.floor(at));
  return new Vector3(...WINES[i]).lerp(new Vector3(...WINES[i + 1]), at - i);
}

/** Where a glass is to stand, how tall it is, and what is in it. */
export interface Setting {
  x: number;
  z: number;
  high: number;
  /** 0..1 of the height of the bowl. */
  level: number;
  wine: Vector3;
}

interface Cup extends Setting {
  /** What it is on its way to, or null to be taken away. */
  goal: Setting | null;
  /** To be taken away first, and then brought back somewhere else. */
  stale: boolean;
  shown: number;
  /** How hard it sings, and how hard it is asked to. */
  sings: number;
  asked: number;
}

export class Glasses {
  readonly object = new Group();
  readonly cups: Cup[];
  private readonly mesh: InstancedMesh[] = [];
  private readonly stream: Mesh;
  private readonly state: InstancedBufferAttribute;
  private readonly wines: InstancedBufferAttribute;
  private readonly own;
  private readonly matrix = new Matrix4();
  private readonly probe = new Vector3();
  /** The middle of the board. */
  private readonly middle: number;

  constructor(cellar: Cellar, uniforms: CellarUniforms, halfHeight: { value: number }) {
    this.middle = cellar.stands[0].z;
    this.cups = Array.from({ length: CUPS }, () => ({
      x: 0,
      z: 0,
      high: 1,
      level: 0,
      wine: wineOf(0),
      goal: null,
      stale: true,
      shown: 0,
      sings: 0,
      asked: 0,
    }));
    this.own = {
      /** Of each: where it stands, how tall it is, and how much is in it. */
      uCups: { value: this.cups.map(() => new Vector4()) },
      uWines: { value: this.cups.map(() => new Vector3()) },
      uSings: { value: this.cups.map(() => 0) },
    };
    const head = `${plan(cellar)}${COMMON}${BEYOND}`;

    // -- the board ---------------------------------------------------------------
    const board = new Mesh(
      new BoxGeometry(BOARD.long, BOARD.thick, BOARD.deep),
      new ShaderMaterial({
        uniforms: { ...uniforms, ...this.own },
        vertexShader: BOARD_VERTEX,
        fragmentShader: `${head}${BOARD_FRAGMENT}`,
      })
    );
    board.position.set(0, TABLE - BOARD.thick / 2, this.middle);
    board.renderOrder = 1;
    board.frustumCulled = false;
    this.object.add(board);

    // -- the glasses: what is in them, the face of it, and the glass itself --------
    this.state = new InstancedBufferAttribute(new Float32Array(CUPS * 4), 4);
    this.wines = new InstancedBufferAttribute(new Float32Array(CUPS * 3), 3);
    this.state.setUsage(DynamicDrawUsage);
    this.wines.setUsage(DynamicDrawUsage);
    const layer = (
      geometry: BufferGeometry,
      vertex: string,
      fragment: string,
      side: Side,
      order: number
    ): void => {
      const clear = order > 1;
      const mesh = new InstancedMesh(
        geometry,
        new ShaderMaterial({
          uniforms,
          vertexShader: vertex,
          fragmentShader: `${head}${fragment}`,
          side,
          transparent: clear,
          depthWrite: !clear,
          ...(clear && {
            blending: CustomBlending,
            blendEquation: AddEquation,
            blendSrc: OneFactor,
            blendDst: OneMinusSrcAlphaFactor,
          }),
        }),
        CUPS
      );
      geometry.setAttribute('aCup', this.state);
      geometry.setAttribute('aWine', this.wines);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.mesh.push(mesh);
      this.object.add(mesh);
    };
    // The far side of the wine carries the picture, so that a bird can stand in it.
    layer(wineGeometry(), WINE_VERTEX, WINE_FRAGMENT, BackSide, 1);
    layer(faceGeometry(), FACE_VERTEX, FACE_FRAGMENT, DoubleSide, 2);
    layer(glassGeometry(), GLASS_VERTEX, GLASS_FRAGMENT, BackSide, 3);
    layer(glassGeometry(), GLASS_VERTEX, GLASS_FRAGMENT, FrontSide, 5);

    // -- what is poured ------------------------------------------------------------
    this.stream = new Mesh(
      new CylinderGeometry(0.013, 0.008, 1, 9, 14).translate(0, -0.5, 0),
      new ShaderMaterial({
        uniforms: { ...uniforms, uWine: { value: new Vector3() } },
        vertexShader: STREAM_VERTEX,
        fragmentShader: `${head}${STREAM_FRAGMENT}`,
      })
    );
    this.stream.frustumCulled = false;
    this.stream.renderOrder = 1;
    this.stream.visible = false;
    this.object.add(this.stream);

    // -- and what one hears ----------------------------------------------------------
    const notes = new BufferGeometry();
    const spot = new Float32Array(CUPS * NOTES * 3);
    for (let i = 0; i < CUPS * NOTES; i += 1)
      spot.set([Math.floor(i / NOTES), (i * 0.618034) % 1, (i * 0.754878) % 1], i * 3);
    notes.setAttribute('position', new BufferAttribute(spot, 3));
    const points = new Points(
      notes,
      new ShaderMaterial({
        uniforms: {
          ...this.own,
          uTime: uniforms.uTime,
          uReveal: uniforms.uReveal,
          uHalfHeight: halfHeight,
        },
        vertexShader: NOTE_VERTEX,
        fragmentShader: VOICE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    points.frustumCulled = false;
    points.renderOrder = 6;
    this.object.add(points);
  }

  /** Lays the board anew. Whatever is not in the list is taken away. */
  lay(settings: Setting[]): void {
    this.cups.forEach((cup, i) => {
      const goal = settings[i] ?? null;
      cup.stale ||= goal !== null && (cup.goal === null || cup.goal.high !== goal.high);
      cup.goal = goal;
      cup.asked = 0;
    });
  }

  /** How full one is to be; `now` while it is being poured. */
  fill(index: number, level: number, now = false): void {
    const cup = this.cups[index];
    if (!cup.goal) return;
    cup.goal = { ...cup.goal, level };
    if (now) cup.level = level;
  }

  /** How hard one is to sing, 0..1. */
  ask(index: number, sings: number): void {
    this.cups[index].asked = sings;
  }

  /** Struck once, and left to ring. */
  strike(index: number): void {
    this.cups[index].sings = 1;
  }

  /** For coming in: nothing is carried about, it is all there. */
  cut(): void {
    for (const cup of this.cups) {
      if (cup.goal) Object.assign(cup, { ...cup.goal, wine: cup.goal.wine });
      cup.stale = false;
      cup.shown = cup.goal ? 1 : 0;
      cup.sings = 0;
    }
  }

  /** The middle of its rim. */
  rim(index: number, out: Vector3): Vector3 {
    const cup = this.cups[index];
    const { x, z, high } = cup.stale && cup.goal ? cup.goal : cup;
    return out.set(x, TABLE + high * 0.995, this.middle + z);
  }

  /** The bottom of its bowl, where one could stand. */
  well(index: number, out: Vector3): Vector3 {
    const cup = this.cups[index];
    const { x, z, high } = cup.stale && cup.goal ? cup.goal : cup;
    return out.set(x, TABLE + high * (BOWL + 0.05), this.middle + z);
  }

  /** The face of the wine in it. */
  face(index: number, out: Vector3): Vector3 {
    const { x, z, high, level } = this.cups[index];
    return out.set(x, TABLE + high * (BOWL + (1 - BOWL) * level), this.middle + z);
  }

  /** Which one a finger is on, or its bird: `over` is how tall that is. */
  hit(ndc: Vector2, camera: PerspectiveCamera, over: number): number | null {
    let best = 1.3;
    let found: number | null = null;
    this.cups.forEach((cup, i) => {
      if (!cup.goal || cup.stale) return;
      const foot = this.probe.set(cup.x, TABLE - 0.12, this.middle + cup.z).project(camera).y;
      if (ndc.y < foot) return;
      const top = this.rim(i, this.probe).setY(this.probe.y + over);
      if (ndc.y > top.project(camera).y) return;
      const side = this.rim(i, this.probe)
        .setX(cup.x + ROUND * cup.high)
        .project(camera).x;
      const mid = this.rim(i, this.probe).project(camera).x;
      const off = Math.abs(ndc.x - mid) / Math.max(1e-4, side - mid);
      if (off < best) {
        best = off;
        found = i;
      }
    });
    return found;
  }

  /** From the mouth of a bottle into the first glass, or null for nothing. */
  pour(from: Vector3 | null, wine?: Vector3): void {
    this.stream.visible = from !== null;
    if (!from || !wine) return;
    const to = this.face(0, this.probe);
    this.stream.position.copy(from);
    this.stream.scale.set(1, Math.max(0.01, from.y - to.y + 0.02), 1);
    (this.stream.material as ShaderMaterial).uniforms.uWine.value.copy(wine);
  }

  update(delta: number): void {
    this.cups.forEach((cup, i) => {
      const { goal } = cup;
      const leaving = cup.stale || !goal;
      cup.shown = clamp(cup.shown + (leaving ? -3.4 : 2.2) * delta, 0, 1);
      if (cup.stale && goal && cup.shown === 0) {
        Object.assign(cup, goal);
        cup.level = 0;
        cup.stale = false;
      }
      if (goal && !cup.stale) {
        cup.x = damp(cup.x, goal.x, 4, delta);
        cup.z = damp(cup.z, goal.z, 4, delta);
        cup.wine.lerp(goal.wine, 1 - Math.exp(-4 * delta));
      }
      // It is filled once it stands.
      const full = goal && !cup.stale && cup.shown > 0.7 ? goal.level : 0;
      cup.level = damp(cup.level, full, full > cup.level ? 2.1 : 3.4, delta);
      cup.sings = damp(cup.sings, cup.asked, cup.asked > cup.sings ? 7 : 2.2, delta);

      const at = this.matrix.makeScale(cup.high, cup.high, cup.high);
      at.setPosition(cup.x, TABLE, this.middle + cup.z);
      for (const mesh of this.mesh) mesh.setMatrixAt(i, at);
      this.state.setXYZW(i, cup.level, cup.sings, cup.shown, (i * 0.618) % 1);
      this.wines.setXYZ(i, cup.wine.x, cup.wine.y, cup.wine.z);
      this.own.uCups.value[i].set(cup.x, this.middle + cup.z, cup.high * cup.shown, cup.level);
      this.own.uWines.value[i].copy(cup.wine);
      this.own.uSings.value[i] = cup.sings;
    });
    for (const mesh of this.mesh) mesh.instanceMatrix.needsUpdate = true;
    this.state.needsUpdate = true;
    this.wines.needsUpdate = true;
  }
}

// --------------------------------------------------------------- the geometry --

/** The whole of a glass in one line, from under its foot to its rim. */
function glassGeometry(): BufferGeometry {
  const outline = [
    [0.0001, 0.006],
    [0.2, 0.002],
    [0.214, 0.006],
    [0.212, 0.012],
    [0.15, 0.02],
    [0.07, 0.036],
    [0.03, 0.062],
    [0.0165, 0.11],
    [0.0135, 0.2],
    [0.0145, 0.3],
    [0.022, 0.365],
    [0.042, 0.388],
  ];
  for (let i = 0; i <= 34; i += 1) outline.push([bowl(i / 34), BOWL + (1 - BOWL) * (i / 34)]);
  return new LatheGeometry(
    outline.map(([r, y]) => new Vector2(r, y)),
    64
  );
}

/** Round, and up from the bottom of the bowl to the face: the shader gives it a shape. */
function wineGeometry(): BufferGeometry {
  return grid(56, 22);
}

/** Round, and out from the middle of the face to its edge. */
function faceGeometry(): BufferGeometry {
  return grid(56, 10);
}

function grid(round: number, rows: number): BufferGeometry {
  const spots: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j += 1)
    for (let i = 0; i <= round; i += 1) spots.push((i / round) * Math.PI * 2, j / rows, 0);
  for (let j = 0; j < rows; j += 1)
    for (let i = 0; i < round; i += 1) {
      const a = j * (round + 1) + i;
      const b = a + round + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  geometry.setIndex(index);
  return geometry;
}

// ----------------------------------------------------------------- the shaders --

const ROUNDNESS = /* glsl */ `
const float BOWL = ${BOWL.toFixed(3)};
/** Half the width of the bowl, t of the way up it. */
float bowl(float t){
  return ${ROUND.toFixed(3)} * pow(sin(3.14159265 * (0.035 + 0.80 * pow(max(t, 1e-4), 0.78))), 0.6);
}
`;

const PASSED = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vBent;
varying vec4 vOwn;
varying float vGlow;
varying vec2 vScreen;
`;

const CUP_VERTEX = /* glsl */ `
attribute vec4 aCup;
attribute vec3 aWine;
${PASSED}
varying vec3 vWine;
varying vec3 vMiddle;
varying float vHigh;
${ROUNDNESS}
void stand(vec3 p, vec3 n){
  vLocal = p;
  vBent = n;
  vNormal = n;
  vOwn = aCup;
  vGlow = aCup.y;
  vWine = aWine;
  vHigh = instanceMatrix[1][1];
  vMiddle = (instanceMatrix * vec4(0.0, BOWL + 0.285, 0.0, 1.0)).xyz;
  vec4 world = instanceMatrix * vec4(p, 1.0);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  vScreen = gl_Position.xy / gl_Position.w;
  if (aCup.z < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const GLASS_VERTEX = `${CUP_VERTEX}
void main(){ stand(position, normal); }
`;

const WINE_VERTEX = /* glsl */ `
${CUP_VERTEX}
void main(){
  float t = position.y * aCup.x;
  float r = bowl(t) * 0.966 * min(1.0, position.y * 18.0);
  float lean = (bowl(t + 0.01) - bowl(max(0.0, t - 0.01))) / 0.02 / (1.0 - BOWL);
  vec2 round_ = vec2(sin(position.x), cos(position.x));
  stand(vec3(round_.x * r, BOWL + 0.006 + (1.0 - BOWL) * t, round_.y * r),
        normalize(vec3(round_.x, -lean, round_.y)));
  if (aCup.x < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FACE_VERTEX = /* glsl */ `
${CUP_VERTEX}
varying float vOut;
void main(){
  vOut = position.y;
  float r = bowl(aCup.x) * 0.966 * position.y;
  // It climbs the glass a little where it touches it.
  float climb = 0.008 * smoothstep(0.86, 1.0, position.y);
  stand(vec3(sin(position.x) * r, BOWL + 0.006 + (1.0 - BOWL) * aCup.x + climb, cos(position.x) * r),
        vec3(0.0, 1.0, 0.0));
  if (aCup.x < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

/** What a ray meets once it has left the glass: the gate, or the stone round it. */
const BEYOND = /* glsl */ `
uniform sampler2D tOut;
uniform sampler2D tOutNext;
uniform float uTurned;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uSight;
vec3 beyond(vec3 p, vec3 d){
  vec3 stone = vec3(0.085, 0.050, 0.040) + uOutTone * 0.10;
  // Toward the room there are only the candles of the twenty-nine, a long way off.
  if (d.z > -0.03) return stone * 0.55;
  vec3 g = p + d * ((GZ - p.z) / d.z);
  float x = abs(g.x);
  float top = GSPRING + sqrt(max(0.0, GATE * GATE - x * x));
  float open = smoothstep(0.07, -0.07, x - GATE) * smoothstep(0.07, -0.07, g.y - top) * smoothstep(0.0, 0.10, g.y);
  vec2 at = (p + d * ((GZ - 11.0 - p.z) / d.z)).xy;
  vec2 uv = clamp(vec2(at.x / 13.2 + 0.5, (at.y - 3.0) / 9.9 + 0.5), 0.004, 0.996);
  vec3 land = mix(texture2D(tOut, uv).rgb, texture2D(tOutNext, uv).rgb, uTurned) * 1.35;
  land /= 1.0 + 0.22 * max(land.r, max(land.g, land.b));
  // The wet floor has the gate in it too.
  stone += uOutTone * 0.30 * smoothstep(0.2, -1.2, g.y) * smoothstep(3.0, 1.2, x);
  return mix(stone, land, open);
}
/** Two tall lights in the room behind the visitor, as everything round and polished has. */
float panes(vec3 r){
  vec3 v = vec3(dot(r, uRight), dot(r, uUp), dot(r, uSight));
  float tall = smoothstep(-0.52, -0.30, v.y) * smoothstep(0.64, 0.50, v.y);
  float low = smoothstep(-0.30, -0.10, v.y) * smoothstep(0.50, 0.34, v.y);
  return smoothstep(0.31, 0.35, v.x) * smoothstep(0.56, 0.49, v.x) * tall
       + smoothstep(-0.62, -0.57, v.x) * smoothstep(-0.47, -0.53, v.x) * low * 0.55;
}
`;

const CUP = /* glsl */ `
varying vec3 vWine;
varying vec3 vMiddle;
varying float vHigh;
`;

const WINE_FRAGMENT = /* glsl */ `
${CUP}
void main(){
  float level = vOwn.x, sings = vOwn.y;
  vec3 d = normalize(vAt - uAt);
  vec3 size = vec3(0.262, 0.300, 0.262) * vHigh;
  // Into a ball of wine and out of it again, bent both times.
  vec3 o = (uAt - vMiddle) / size, e = d / size;
  float a = dot(e, e), b = dot(o, e);
  float t = (-b - sqrt(max(0.0, b * b - a * (dot(o, o) - 1.0)))) / a;
  vec3 in_ = uAt + d * t;
  vec3 n = normalize((in_ - vMiddle) / (size * size));
  // A glass that sings shakes what is in it, in rings from the wall inward.
  float ring = sin(length(vLocal.xz) * 130.0 + uTime * 21.0) * sings;
  n = normalize(n + vec3(0.0, ring * 0.05, 0.0) + uRight * ring * 0.03);
  vec3 r = refract(d, n, 1.0 / 1.34);
  vec3 f = (in_ - vMiddle) / size, g = r / size;
  float through = max(0.0, -2.0 * dot(f, g) / dot(g, g));
  vec3 out_ = in_ + r * through;
  vec3 m = -normalize((out_ - vMiddle) / (size * size));
  vec3 away = refract(r, m, 1.34);
  if (dot(away, away) < 0.1) away = reflect(r, m);
  vec3 seen_ = beyond(out_, away);

  float deep = through / (0.524 * vHigh);
  vec3 c = seen_ * exp(-vWine * (0.22 + 1.05 * deep)) * 2.0;
  // What light goes round by the wall of it gathers low on the near side.
  vec2 q = vec2(dot(vAt - vMiddle, uRight), dot(vAt - vMiddle, uUp)) / (0.262 * vHigh);
  float pool = smoothstep(0.85, 0.0, length((q - vec2(-0.30, -0.62)) * vec2(0.9, 1.25)));
  c += exp(-vWine * 0.55) * (uOutTone * 0.55 + vec3(0.22, 0.13, 0.07)) * pool * pool;
  // It is thin at its upper edge, and pale there.
  float y = (vLocal.y - BOWL_) / (1.0 - BOWL_);
  c += exp(-vWine * 0.25) * vec3(0.26, 0.17, 0.11) * smoothstep(level - 0.05, level - 0.006, y);
  // Singing, it is lit from inside.
  float near = length(q - vec2(0.0, 0.5));
  c += exp(-vWine * 0.32) * vec3(1.0, 0.62, 0.30) * sings * (0.10 + 0.42 * pow(0.5 + 0.5 * sin(near * 19.0 - uTime * 7.5), 3.0) * smoothstep(1.6, 0.1, near));
  // The wall of the bowl takes the last of it.
  c *= mix(0.42, 1.0, smoothstep(0.0, 0.42, deep));
  gl_FragColor = finish(c);
}
`.replace(/BOWL_/g, BOWL.toFixed(3));

const FACE_FRAGMENT = /* glsl */ `
${CUP}
varying float vOut;
void main(){
  float sings = vOwn.y;
  vec3 d = normalize(vAt - uAt);
  float wave = vOut * 34.0 + uTime * 21.0;
  float shakes = sings * smoothstep(0.15, 0.95, vOut);
  vec2 from = normalize(vLocal.xz + 1e-5);
  vec3 n = normalize(vec3(-from.x * cos(wave) * 0.16 * shakes, 1.0, -from.y * cos(wave) * 0.16 * shakes));
  vec3 r = reflect(d, n);
  r.y = abs(r.y);
  float graze = pow(1.0 - clamp(abs(dot(d, n)), 0.0, 1.0), 3.0);
  vec3 c = beyond(vAt, r) * (0.10 + 0.62 * graze);
  c += exp(-vWine * 0.55) * (uOutTone * 0.34 + vec3(0.10, 0.06, 0.04));
  c += exp(-vWine * 0.22) * vec3(0.85, 0.60, 0.42) * smoothstep(0.90, 1.0, vOut) * 0.34;
  c += exp(-vWine * 0.30) * vec3(1.0, 0.72, 0.42) * shakes * max(0.0, sin(wave)) * 0.75;
  float a = 0.86 * vOwn.z;
  gl_FragColor = vec4(finish(c).rgb * a, a);
}
`;

const GLASS_FRAGMENT = /* glsl */ `
${CUP}
void main(){
  float sings = vOwn.y;
  float y = vLocal.y;
  vec3 d = normalize(vAt - uAt);
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float facing = clamp(-dot(n, d), 0.0, 1.0);
  float edge = pow(1.0 - facing, 3.0);
  vec3 r = reflect(d, n);
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);

  // Thin glass: nothing where one looks straight through, all of it at the edge.
  vec3 round_ = beyond(vAt, normalize(d + n * -0.75));
  vec3 c = round_ * edge * 0.85 + (uOutTone * 0.10 + vec3(0.085, 0.060, 0.045)) * edge;
  c += vec3(1.0, 0.82, 0.64) * panes(r) * (gl_FrontFacing ? 0.34 : 0.08);
  c += light * seen(n, flame, 120.0) * 1.6;
  float a = edge * 0.52;

  // The foot and the stem are solid, and bend what is behind them.
  float low = 1.0 - smoothstep(0.385, 0.41, y);
  vec3 bent = beyond(vAt, normalize(d - n * 0.42 + vec3(0.0, 0.10, 0.0)));
  vec3 solid = bent * (0.34 + 0.40 * edge) + c * 0.6 + exp(-vWine * 0.8) * uOutTone * 0.12 * vOwn.x;
  c = mix(c, solid, low);
  a = mix(a, 0.50 + 0.38 * edge, low);

  // A finger wet with wine goes round the rim of it.
  float rim = smoothstep(0.984, 0.994, y);
  float finger = pow(0.5 + 0.5 * cos(atan(vLocal.x, vLocal.z) - uTime * 5.2), 10.0);
  c += vec3(1.0, 0.80, 0.56) * rim * (0.20 + sings * (0.38 + 1.5 * finger));
  a = max(a, rim * 0.55);
  c += vec3(1.0, 0.64, 0.30) * sings * smoothstep(0.80, 1.0, y) * (0.05 + 0.10 * edge);
  if (!gl_FrontFacing) { c *= 0.5; a *= 0.45; }
  // Its outline is a pixel of nothing, or it would be a staircase.
  float soft_ = smoothstep(0.0, fwidth(facing) * 1.4, facing);
  float k = vOwn.z * mix(soft_, 1.0, rim);
  gl_FragColor = vec4(finish(c).rgb * k, a * k);
}
`;

const BOARD_VERTEX = /* glsl */ `
${PASSED}
void main(){
  vLocal = position;
  vBent = normal;
  vNormal = normal;
  vOwn = vec4(0.0);
  vGlow = 0.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  vScreen = gl_Position.xy / gl_Position.w;
}
`;

const BOARD_FRAGMENT = /* glsl */ `
uniform vec4 uCups[${CUPS}];
uniform vec3 uWines[${CUPS}];
uniform float uSings[${CUPS}];
void main(){
  vec3 n = vNormal;
  bool up = n.y > 0.5;
  vec2 p = up ? vLocal.xz : vec2(vLocal.x + vLocal.z, vLocal.y + 2.0);
  // Three staves of an old cask, planed and waxed.
  float plank = floor(vLocal.z / 0.31 + 0.5);
  float along = p.x + plank * 3.7;
  float ring = soft(vec2(along * 1.1, p.y * 13.0 + plank * 5.0)) * 2.4;
  float grain = soft(vec2(along * 2.6, p.y * 58.0 + ring * 2.0)) * 0.55 + soft(vec2(along * 11.0, p.y * 170.0)) * 0.45;
  vec3 c = mix(vec3(0.30, 0.150, 0.068), vec3(0.58, 0.335, 0.165), grain) * (0.86 + 0.24 * hash21(vec2(plank, 7.0)));
  float seam = abs(fract(vLocal.z / 0.31) - 0.5) * 0.31;
  if (up) c *= mix(0.35, 1.0, smoothstep(0.001, 0.005 + fwidth(vLocal.z), 0.155 - abs(0.155 - seam)));
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);
  if (!up) light = light * 0.8 + vec3(0.05, 0.032, 0.020);

  vec3 d = normalize(vAt - uAt);
  vec3 lying = vec3(0.0);
  float shade = 1.0;
  for (int i = 0; i < ${CUPS}; i++) {
    float high = uCups[i].z;
    if (high < 0.01) continue;
    vec2 q = (vAt.xz - uCups[i].xy) / high;
    shade *= 1.0 - 0.50 * smoothstep(0.30, 0.12, length(q));
    // The evening comes through the wine and lies in front of it, in its colour.
    vec2 e = (q - vec2(q.y * 0.10, 0.40)) / vec2(0.19, 0.26);
    float lies = exp(-dot(e, e) * 1.5);
    float net = pow(0.5 + 0.5 * sin(e.x * 5.0 + sin(e.y * 4.0 + uTime * 0.7) * 1.6), 3.0);
    lying += exp(-uWines[i] * 0.75) * lies * (0.55 + 0.9 * net) * smoothstep(0.02, 0.25, uCups[i].w) * (uOutTone * 1.5 + vec3(0.9, 0.5, 0.2) * uSings[i]);
  }
  c *= light * shade;
  c += lying * (up ? 0.50 : 0.16);
  if (up) {
    // Waxed: the gate lies in it, drawn out along the grain.
    vec3 m = normalize(vec3((grain - 0.5) * 0.06, 1.0, (ring - 1.2) * 0.020));
    vec3 r = reflect(d, m);
    c += beyond(vAt, r) * (0.05 + 0.55 * pow(1.0 - clamp(-d.y, 0.0, 1.0), 4.0)) * (0.7 + 0.5 * grain) * shade;
  }
  gl_FragColor = finish(c);
}
`;

const STREAM_VERTEX = /* glsl */ `
uniform float uTime;
${PASSED}
void main(){
  vLocal = position;
  vBent = normal;
  vNormal = normal;
  vOwn = vec4(0.0);
  vGlow = 0.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  float down = -position.y;
  float thin = 1.0 + 0.30 * sin(down * 17.0 - uTime * 26.0) * down;
  world.x += position.x * (thin - 1.0) + sin(down * 7.0 - uTime * 13.0) * 0.004 * down;
  world.z += position.z * (thin - 1.0);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  vScreen = gl_Position.xy / gl_Position.w;
}
`;

const STREAM_FRAGMENT = /* glsl */ `
uniform vec3 uWine;
void main(){
  vec3 d = normalize(vAt - uAt);
  vec3 n = normalize(vNormal);
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);
  vec3 c = beyond(vAt, normalize(d - n * 0.6)) * exp(-uWine * 0.45) * 1.6;
  c += light * (seen(n, flame, 60.0) * 1.4 + 0.10 * exp(-uWine * 0.5));
  c += vec3(1.0, 0.8, 0.6) * panes(reflect(d, n)) * 0.3;
  gl_FragColor = finish(c);
}
`;

/** Up from the rim in a slow screw, past the bird, and out. */
const NOTE_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec4 uCups[${CUPS}];
uniform float uSings[${CUPS}];
varying float vWeight;
${SIZED}
void main(){
  int i = int(position.x + 0.5);
  vec4 cup = uCups[i];
  float t = fract(uTime * (0.22 + 0.10 * position.z) + position.y);
  float turn = t * 7.5 + position.z * 6.2831853;
  float out_ = (0.20 + 0.42 * t) * cup.z * 0.9;
  vec3 p = vec3(cup.x + sin(turn) * out_, ${TABLE.toFixed(4)} + cup.z + t * 1.35, cup.y + cos(turn) * out_ * 0.6);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(pointSizeFor(0.05 + 0.07 * position.z * (1.0 - t), mv.z), 2.0);
  vWeight = uSings[i] * smoothstep(0.0, 0.08, t) * (1.0 - t) * (0.5 + 0.8 * position.y);
  if (vWeight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

/** Where they stand when the eight of them are played: two in front, two behind. */
export function row(high: number, apart: number, deep: number): { x: number; z: number }[] {
  return Array.from({ length: CUPS }, (_, i) => ({
    x: (i - (CUPS - 1) / 2) * apart,
    z: i % 2 ? deep : -deep,
  })).map(({ x, z }) => ({ x, z: z + 0.04 * high }));
}

/** Under each of three, a cask. */
export const THREE = [0, -1, 1].map(i => ({ x: i * STANDS.apart, z: 0 }));
