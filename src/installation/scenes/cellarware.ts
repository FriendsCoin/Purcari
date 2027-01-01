import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CustomBlending,
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
  ZeroFactor,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { POINT_SIZE } from '../engine/glsl';
import { UNDER_TYPE } from './callSky';
import { type Cellar, LONG, STANDS, VAULT, WIDE } from './cellar';
import { boardCandles, type Candle, type CellarUniforms, FLAME, LIGHT, plan } from './cellarWalls';

/**
 * What stands in the cellar: casks, bottles and candles.
 *
 * One cask is turned on a lathe, and one bottle, and one candle; there are as many
 * of each as the count of the survey says, and every one of them reads its light
 * from the same small map the walls do.
 */

/** From the bung to a head, and how far the head is let into the staves. */
const HALF = LONG / 2;
const RECESS = 0.07;
/** Across a head, half of it. */
const HEAD = 0.56;
/** A bottle, thirty centimetres of it. */
export const TALL = 0.6;

const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** How wide a cask is this far from its bung. */
const belly = (x: number): number => HEAD + 0.02 + (WIDE / 2 - HEAD - 0.02) * (1 - (x / HALF) ** 2);

export class Ware {
  readonly object = new Group();
  readonly candles: Candle[];
  /** Every bottle, and first of all the one that is carried to the stand. */
  private readonly bottles: InstancedMesh;
  private readonly cork: InstancedMesh;
  private readonly flames: InstancedMesh;
  private readonly lit: InstancedBufferAttribute;
  private readonly wax: InstancedMesh;
  private readonly shades: InstancedMesh;
  private readonly glow: InstancedBufferAttribute;
  private readonly home = new Map<number, Matrix4>();
  private readonly first = new Map<number, number>();
  private readonly matrix = new Matrix4();
  private readonly spin = new Quaternion();
  private readonly lean = new Quaternion();
  private readonly size = new Vector3();
  private readonly tips: number[] = [];

  constructor(
    private readonly cellar: Cellar,
    uniforms: CellarUniforms,
    halfHeight: { value: number }
  ) {
    const { places, stands } = cellar;
    const lit = (fragment: string, more: Record<string, { value: unknown }> = {}): ShaderMaterial =>
      new ShaderMaterial({
        uniforms: { ...uniforms, ...more },
        vertexShader: WARE_VERTEX,
        fragmentShader: `${plan(cellar)}${COMMON}${fragment}`,
      });

    // -- casks: one to a kind, and three on end for tables -----------------------
    const full = places.filter(place => place.kind === 'cask');
    const casks = new InstancedMesh(
      caskGeometry(),
      lit(CASK_FRAGMENT, { uBrands: { value: paintBrands(full.map(place => place.count)) } }),
      full.length + stands.length
    );
    const brand = new Float32Array(casks.count * 4);
    full.forEach((place, i) => {
      casks.setMatrixAt(
        i,
        this.put(
          new Vector3(place.at.x, place.at.y + (place.scale * WIDE) / 2, place.at.z),
          this.spin.setFromAxisAngle(Y, place.turn),
          place.scale
        )
      );
      brand.set([i, place.index * 0.618, place.at.y, place.scale], i * 4);
      this.first.set(place.index, i);
    });
    const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
    stands.forEach((at, i) => {
      casks.setMatrixAt(
        full.length + i,
        this.put(
          new Vector3(at.x, (LONG * STANDS.scale) / 2, at.z),
          new Quaternion().setFromAxisAngle(Y, 0.4 + i * 2.1).multiply(upright),
          STANDS.scale
        )
      );
      brand.set([-1, 40 + i * 3.7, 0, STANDS.scale], (full.length + i) * 4);
    });
    casks.geometry.setAttribute('aOwn', new InstancedBufferAttribute(brand, 4));
    this.glow = new InstancedBufferAttribute(new Float32Array(casks.count), 1);
    this.glow.setUsage(DynamicDrawUsage);
    casks.geometry.setAttribute('aGlow', this.glow);

    // -- bottles ----------------------------------------------------------------
    const total = places.reduce((sum, place) => sum + place.bottles.length, 0);
    this.bottles = new InstancedMesh(bottleGeometry(), lit(BOTTLE_FRAGMENT), total + 1);
    const label = new Float32Array((total + 1) * 4);
    label.set([1, 0.3, 0, 1], 0);
    let n = 1;
    for (const place of places) {
      place.bottles.forEach((at, i) => {
        const turn =
          place.kind === 'single'
            ? place.turn + Math.sin(place.index * 7.1) * 0.25
            : -Math.sign(at.x) * 0.55 + Math.sin(place.index * 3.3 + i * 5.7) * 0.5;
        const stands = this.put(at, this.spin.setFromAxisAngle(Y, turn), 1).clone();
        this.bottles.setMatrixAt(n, stands);
        if (place.kind === 'single') this.home.set(n, stands);
        if (i === 0) this.first.set(place.index, n);
        label.set(
          [place.kind === 'single' ? 1 : 0, (n * 0.618) % 1, 0, place.scientific ? 1 : 0],
          n * 4
        );
        n += 1;
      });
    }
    this.bottles.geometry.setAttribute('aOwn', new InstancedBufferAttribute(label, 4));
    this.bottles.geometry.setAttribute(
      'aGlow',
      new InstancedBufferAttribute(new Float32Array(total + 1), 1)
    );
    this.bottles.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cork = new InstancedMesh(new CylinderGeometry(0.026, 0.024, 0.085, 9), lit(CORK), 1);
    for (const name of ['aOwn', 'aGlow'])
      this.cork.geometry.setAttribute(
        name,
        new InstancedBufferAttribute(new Float32Array(4), name === 'aOwn' ? 4 : 1)
      );
    this.cork.instanceMatrix.setUsage(DynamicDrawUsage);

    // -- candles: one for whoever there is, and three on the board --------------
    this.candles = [
      ...places.map(place => ({ at: place.candle.clone(), lit: 0 })),
      ...boardCandles(cellar).map(at => ({ at, lit: 0 })),
    ];
    this.wax = new InstancedMesh(waxGeometry(), lit(WAX), this.candles.length);
    const own = new Float32Array(this.candles.length * 4);
    const seeds = new Float32Array(this.candles.length);
    this.flames = new InstancedMesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { ...uniforms, uHalfHeight: halfHeight },
        vertexShader: FLAME_VERTEX,
        fragmentShader: FLAME_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      }),
      this.candles.length
    );
    this.candles.forEach(({ at }, i) => {
      const seed = (i * 0.618034) % 1;
      seeds[i] = seed;
      const high = FLAME - 0.06 - seed * 0.12;
      own.set([high, seed, 0, 0], i * 4);
      this.tips.push(high);
      this.stand(i, at, 1);
    });
    this.wax.geometry.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
    this.lit = new InstancedBufferAttribute(new Float32Array(this.candles.length), 1);
    this.lit.setUsage(DynamicDrawUsage);
    this.wax.geometry.setAttribute('aGlow', this.lit);
    this.flames.geometry.setAttribute('aLit', this.lit);
    this.flames.geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));

    // -- and the shadow under each of them, and under whoever sits there --------
    const under: [at: Vector3, long: number, wide: number, turn: number][] = [];
    for (const place of places) {
      if (place.kind === 'cask')
        under.push([place.at, place.scale * LONG * 0.62, place.scale * WIDE * 0.62, place.turn]);
      for (const at of place.bottles) under.push([at, 0.17, 0.17, 0]);
      if (place.stand.y < VAULT.step + 0.05)
        under.push([place.stand, place.size * 0.55, place.size * 0.34, 0.2]);
    }
    this.shades = new InstancedMesh(
      new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        uniforms,
        vertexShader: SHADE_VERTEX,
        fragmentShader: SHADE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: ZeroFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
      under.length
    );
    under.forEach(([at, long, wide, turn], i) =>
      this.shades.setMatrixAt(
        i,
        this.matrix.compose(
          new Vector3(at.x, VAULT.step + 0.004, at.z),
          this.spin.setFromAxisAngle(Y, turn),
          this.size.set(long, 1, wide)
        )
      )
    );

    [this.shades, casks, this.bottles, this.cork, this.wax, this.flames].forEach((mesh, i) => {
      mesh.frustumCulled = false;
      mesh.renderOrder = i === 0 ? 0 : mesh === this.flames ? 4 : 1;
      this.object.add(mesh);
    });
    this.carry(null, new Vector3(), 0);
  }

  private put(at: Vector3, turn: Quaternion, scale: number): Matrix4 {
    return this.matrix.compose(at, turn, this.size.setScalar(scale));
  }

  /** Puts a candle somewhere else: `up` is how much of it there is, 0..1, and `tall`
   *  its height, of what it was poured as. */
  stand(index: number, at: Vector3, up: number, tall = 1): void {
    const high = this.tips[index] * tall;
    this.candles[index].at.copy(at);
    this.wax.setMatrixAt(
      index,
      this.matrix.compose(at, this.spin.identity(), this.size.set(up, high * up, up))
    );
    this.flames.setMatrixAt(index, this.matrix.makeTranslation(at.x, at.y + high * up, at.z));
    this.wax.instanceMatrix.needsUpdate = true;
    this.flames.instanceMatrix.needsUpdate = true;
  }

  /** How the number on a cask stands out: 1 for one asked for, -1 to have it gone. */
  flare(index: number, value: number): void {
    const place = this.cellar.places[index];
    if (place.kind === 'cask') this.glow.setX(this.first.get(index) ?? 0, value);
  }

  /**
   * The bottle of somebody heard a single time, on its way to the board or on it:
   * `at` is where its foot is and `tilt` how far it leans to the left, in radians;
   * `open` is how long ago the cork went, in seconds, if it has, and it went at `from`.
   */
  carry(index: number | null, at: Vector3, open: number, tilt = 0, from = at): void {
    const gone = index === null ? undefined : this.first.get(index);
    for (const [n, stands] of this.home)
      this.bottles.setMatrixAt(n, n === gone ? this.put(at, this.spin.identity(), 0) : stands);
    this.bottles.setMatrixAt(
      0,
      this.put(
        at,
        this.spin.setFromAxisAngle(Z, tilt).multiply(this.lean.setFromAxisAngle(Y, -0.25)),
        index === null ? 0 : 1
      )
    );
    this.bottles.instanceMatrix.needsUpdate = true;
    const t = Math.max(0, open);
    const flying = index !== null && open > 0 && t < 1.4;
    this.cork.setMatrixAt(
      0,
      this.matrix.compose(
        new Vector3(from.x + t * 0.75, from.y + TALL + 0.03 + t * 3.6 - t * t * 4.4, from.z + t * 0.5),
        this.spin.setFromEuler(new Euler(t * 14, 0, t * 9)),
        this.size.setScalar(flying || (index !== null && open <= 0) ? 1 : 0)
      )
    );
    this.cork.instanceMatrix.needsUpdate = true;
  }

  update(): void {
    this.candles.forEach((candle, i) => this.lit.setX(i, candle.lit));
    this.lit.needsUpdate = true;
    this.glow.needsUpdate = true;
  }
}

/** Turned about its own length, the bung up and the head to +x. */
function caskGeometry(): BufferGeometry {
  const outline: Vector2[] = [
    new Vector2(0.0001, HALF - RECESS),
    new Vector2(HEAD - 0.035, HALF - RECESS),
  ];
  outline.push(new Vector2(HEAD - 0.03, HALF - RECESS), new Vector2(HEAD - 0.02, HALF - 0.004));
  outline.push(new Vector2(HEAD - 0.015, HALF), new Vector2(HEAD + 0.015, HALF));
  for (let i = 0; i <= 12; i += 1) {
    const x = HALF - (i / 12) * LONG;
    outline.push(new Vector2(belly(x) + (i === 0 || i === 12 ? 0.001 : 0), x * 0.999));
  }
  outline.push(new Vector2(0.0001, -HALF));
  // The lathe wants it from the bottom up, or it turns the cask inside out.
  outline.reverse();
  // The lathe turns about y and starts at +z: lay it down, and start it at the bung.
  return new LatheGeometry(outline, 40).applyMatrix4(
    new Matrix4().makeRotationAxis(new Vector3(0, 0, 1), -Math.PI / 2)
  );
}

function bottleGeometry(): BufferGeometry {
  const outline = [
    [0.0001, 0.004],
    [0.066, 0],
    [0.075, 0.012],
    [0.076, 0.2],
    [0.075, 0.375],
    [0.071, 0.402],
    [0.057, 0.432],
    [0.038, 0.456],
    [0.03, 0.482],
    [0.029, 0.56],
    [0.034, 0.566],
    [0.034, 0.588],
    [0.027, 0.594],
    [0.0001, 0.594],
  ].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(outline, 18);
}

/** One unit tall, with what has run down it. */
function waxGeometry(): BufferGeometry {
  const outline = [
    [0.085, 0],
    [0.088, 0.03],
    [0.06, 0.07],
    [0.049, 0.14],
    [0.046, 0.5],
    [0.047, 0.94],
    [0.041, 1],
    [0.024, 0.965],
    [0.0001, 0.96],
  ].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(outline, 12);
}

const CELL = 160;
const ACROSS = 8;

/** The number of voices in it, chalked on the head of every cask, and the year. */
function paintBrands(counts: number[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * ACROSS;
  canvas.height = CELL * ACROSS;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = '#fff';
    pen.strokeStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    counts.forEach((count, i) => {
      const x = ((i % ACROSS) + 0.5) * CELL;
      const y = (Math.floor(i / ACROSS) + 0.5) * CELL;
      pen.font = "700 74px Didot, 'Bodoni MT', 'Playfair Display', Georgia, serif";
      pen.fillText(String(count), x, y - 2);
      pen.font = "600 21px Didot, 'Bodoni MT', 'Playfair Display', Georgia, serif";
      pen.fillText('2025', x, y + 46);
      pen.fillRect(x - 24, y - 50, 48, 3);
      pen.beginPath();
      pen.arc(x, y - 58, 4, 0, Math.PI * 2);
      pen.fill();
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

// ------------------------------------------------------------------ the light --

const WARE_VERTEX = /* glsl */ `
attribute vec4 aOwn;
attribute float aGlow;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vBent;
varying vec4 vOwn;
varying float vGlow;
varying vec2 vScreen;
void main(){
  vLocal = position;
  vBent = normal;
  vOwn = aOwn;
  vGlow = aGlow;
  vec4 world = instanceMatrix * vec4(position, 1.0);
  vAt = world.xyz;
  // The candles are stretched along y alone: their sides stay upright.
  vNormal = normalize(mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
  vScreen = gl_Position.xy / gl_Position.w;
}
`;

export const COMMON = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uLift;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vBent;
varying vec4 vOwn;
varying float vGlow;
varying vec2 vScreen;
${LIGHT}
${UNDER_TYPE}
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
/** The candle seen in it. */
float seen(vec3 n, vec3 flame, float tight){
  vec3 toEye = normalize(uAt - vAt);
  return pow(max(0.0, dot(n, normalize(normalize(flame - vAt) + toEye))), tight);
}
vec4 finish(vec3 c){
  float far = distance(uAt, vAt);
  c = mix(c, vec3(0.050, 0.024, 0.016), 1.0 - exp(-far * 0.011));
  return vec4(c * underType(vScreen - vec2(0.0, uLift), uNarrow) * uReveal, 1.0);
}
`;

const CASK_FRAGMENT = /* glsl */ `
uniform sampler2D uBrands;
void main(){
  vec3 n = normalize(vNormal);
  vec3 p = vLocal;
  float seed = vOwn.y;
  float r = length(p.yz);
  float turn = atan(p.z, p.y);
  bool head = p.x > ${(HALF - RECESS - 0.004).toFixed(3)} && vBent.x > 0.8 && r < ${(HEAD - 0.03).toFixed(3)};
  float blur = fwidth(p.x) + fwidth(p.y) + fwidth(p.z);
  vec3 c;
  float gloss = 0.10;
  float chalk = 0.0;
  if (head) {
    // Planks set side by side, and the number chalked on them.
    vec2 q = vec2(-p.z, p.y);
    float plank = q.x / 0.155 + 0.5 + hash21(vec2(seed, 1.0)) * 0.4;
    float id = floor(plank);
    float edge = min(fract(plank), 1.0 - fract(plank)) * 0.155;
    float grain = soft(vec2(q.x * 60.0, q.y * 5.0 + id * 9.0 + seed * 7.0)) * 0.6 + soft(vec2(q.x * 150.0, q.y * 9.0 + id)) * 0.4;
    c = vec3(0.66, 0.42, 0.22) * (0.72 + 0.36 * hash21(vec2(id, seed))) * mix(1.0, 0.66 + 0.6 * grain, smoothstep(0.05, 0.01, blur));
    c *= mix(0.35, 1.0, smoothstep(0.002, 0.006 + blur, edge));
    // The bar across the back of it is felt at the rim: dark there.
    c *= 0.45 + 0.55 * smoothstep(${(HEAD - 0.03).toFixed(3)}, ${(HEAD - 0.16).toFixed(3)}, r);
    if (vOwn.x > -0.5) {
      vec2 uv = q / 0.80 + 0.5;
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
        vec2 cell = vec2(mod(vOwn.x, ${ACROSS}.0), ${ACROSS - 1}.0 - floor(vOwn.x / ${ACROSS}.0));
        // Chalk, and the wood shows through it here and there.
        chalk = texture2D(uBrands, (cell + uv) / ${ACROSS}.0).r * (1.0 + min(0.0, vGlow));
        chalk *= 0.80 + 0.20 * smoothstep(0.30, 0.55, grain);
        // And none of it under the type: a number there would be read with the words.
        chalk *= smoothstep(0.55, 0.95, underType(vScreen - vec2(0.0, uLift), uNarrow));
        c = mix(c, vec3(0.95, 0.88, 0.74), chalk * 0.95);
      }
    }
  } else {
    float stave = (turn / 6.2831853 + 0.5) * 30.0 + hash21(vec2(seed, 3.0));
    float id = floor(stave);
    float edge = min(fract(stave), 1.0 - fract(stave)) * 6.2831853 * r / 30.0;
    float grain = soft(vec2(stave * 12.0, p.x * 4.0 + id * 5.0 + seed)) * 0.55 + soft(vec2(stave * 34.0, p.x * 9.0 + id)) * 0.45;
    c = vec3(0.43, 0.245, 0.115) * (0.70 + 0.50 * hash21(vec2(id, seed + 2.0))) * mix(1.0, 0.62 + 0.7 * grain, smoothstep(0.06, 0.01, blur));
    c *= mix(0.40, 1.0, smoothstep(0.001, 0.007 + blur, edge));
    n = normalize(n + mat3(1.0) * vec3(0.0, (hash21(vec2(id, 5.0)) - 0.5) * 0.12, 0.0));
    // Round the bung it has been wiped with red for two years.
    float x = abs(p.x);
    float band = 1.0 - smoothstep(0.20 + 0.012 * sin(turn * 9.0 + seed), 0.23 + blur * 0.5, x);
    c = mix(c, vec3(0.30, 0.022, 0.050) * (0.7 + 0.5 * grain), band * 0.88);
    // Hoops: the head hoop, the quarter hoop and the bilge hoop, either side.
    float hoop = 1.0 - smoothstep(0.040, 0.040 + blur * 0.6, abs(x - 0.875));
    hoop = max(hoop, 1.0 - smoothstep(0.034, 0.034 + blur * 0.6, abs(x - 0.70)));
    hoop = max(hoop, 1.0 - smoothstep(0.040, 0.040 + blur * 0.6, abs(x - 0.36)));
    vec3 iron = vec3(0.115, 0.105, 0.110) * (0.7 + 0.6 * soft(vec2(turn * 20.0, x * 60.0)));
    iron = mix(iron, vec3(0.20, 0.085, 0.040), 0.45 * smoothstep(0.55, 0.8, soft(vec2(turn * 5.0 + seed, x * 11.0))));
    c = mix(c, iron, hoop);
    gloss = mix(gloss, 0.75, hoop);
    c = mix(c, vec3(0.50, 0.33, 0.17), smoothstep(${(HALF - 0.012).toFixed(3)}, ${HALF.toFixed(3)}, x) * 0.8);
    // The bung.
    float bung = length(vec2(p.x, turn * r));
    c = mix(c, vec3(0.62, 0.42, 0.24), 1.0 - smoothstep(0.042, 0.046 + blur * 0.5, bung));
    c *= 1.0 - 0.6 * smoothstep(0.062, 0.050, bung) * smoothstep(0.040, 0.046, bung);
  }
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);
  // Between the cask and what it lies on there is no light at all.
  float under = smoothstep(vOwn.z - 0.02, vOwn.z + 0.42 * vOwn.w, vAt.y);
  light *= mix(0.18, 1.0, head ? sqrt(under) : under);
  c = c * light + light * seen(n, flame, head ? 14.0 : 34.0) * gloss * 0.55;
  // It can be read where there is hardly any light, and asked for it warms.
  c += vec3(0.30, 0.215, 0.125) * chalk * (1.0 + 0.9 * max(0.0, vGlow));
  gl_FragColor = finish(c);
}
`;

const BOTTLE_FRAGMENT = /* glsl */ `
void main(){
  vec3 n = normalize(vNormal);
  vec3 toEye = normalize(uAt - vAt);
  float facing = clamp(dot(n, toEye), 0.0, 1.0);
  float turn = atan(vLocal.x, vLocal.z);
  float y = vLocal.y;
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);
  // Bottle glass, black until there is a flame behind it: then its edge is green
  // and what is in it is red.
  float behind = clamp(dot(normalize(flame - vAt), -toEye) * 0.5 + 0.5, 0.0, 1.0);
  float edge = pow(1.0 - facing, 2.2);
  vec3 c = vec3(0.020, 0.030, 0.016) * light;
  vec3 through = mix(vec3(0.34, 0.012, 0.030), vec3(0.12, 0.26, 0.050), max(edge, smoothstep(0.375, 0.40, y)));
  c += through * light * (0.16 + 0.75 * behind) * (0.35 + 0.65 * edge);
  c += light * (seen(n, flame, 90.0) * 2.2 + seen(n, flame, 12.0) * 0.05);
  c += uOutTone * edge * 0.25;
  // Paper.
  float blur = fwidth(y) + fwidth(turn) * 0.075;
  float paper = smoothstep(1.16, 1.16 - blur * 14.0, abs(turn)) * smoothstep(0.075, 0.075 + blur, y) * smoothstep(0.285, 0.285 - blur, y) * vOwn.w;
  if (paper > 0.0) {
    vec3 sheet = mix(vec3(0.70, 0.61, 0.45), vec3(0.76, 0.70, 0.57), vOwn.x);
    vec2 q = vec2(turn * 0.075, y);
    float ink = smoothstep(0.004, 0.002, abs(q.y - 0.118)) * step(abs(q.x), 0.048);
    ink = max(ink, smoothstep(0.004, 0.002, abs(q.y - 0.102)) * step(abs(q.x), 0.032));
    // A bird, no larger than a thumbnail.
    vec2 b = q - vec2(0.002, 0.205);
    float bird = smoothstep(0.004, 0.0, length(b * vec2(0.72, 1.25)) - 0.022);
    bird = max(bird, smoothstep(0.004, 0.0, length(b - vec2(0.024, 0.021)) - 0.0115));
    bird = max(bird, smoothstep(0.004, 0.0, abs(b.y + 0.28 * b.x + 0.016) - 0.006) * step(-0.060, b.x) * step(b.x, -0.012));
    bird = max(bird, smoothstep(0.003, 0.0, abs(b.y - 0.020) - 0.0022) * step(0.032, b.x) * step(b.x, 0.046));
    ink = max(ink, bird) * smoothstep(0.030, 0.008, blur);
    vec3 pigment = mix(vec3(0.16, 0.030, 0.045), vec3(0.42, 0.24, 0.05), vOwn.x);
    sheet = mix(sheet, pigment, ink) * (0.86 + 0.2 * soft(vec2(turn * 9.0, y * 60.0)));
    c = mix(c, sheet * light, paper);
  }
  // And the capsule: red, or gold on the only one there is.
  float cap = smoothstep(0.470, 0.474, y);
  vec3 foil = mix(vec3(0.26, 0.020, 0.040), vec3(0.72, 0.45, 0.13), vOwn.x);
  c = mix(c, foil * light * 1.1 + light * seen(n, flame, 26.0) * mix(0.4, 1.0, vOwn.x), cap);
  c *= mix(0.45, 1.0, smoothstep(0.0, 0.07, y));
  gl_FragColor = finish(c);
}
`;

const CORK = /* glsl */ `
void main(){
  vec3 flame;
  vec3 light = lightAt(vAt, normalize(vNormal), flame);
  gl_FragColor = finish(vec3(0.62, 0.42, 0.24) * (0.7 + 0.5 * soft(vLocal.xy * 90.0)) * (light + 0.12));
}
`;

const WAX = /* glsl */ `
void main(){
  vec3 n = normalize(vNormal);
  vec3 flame;
  vec3 light = lightAt(vAt, n, flame);
  // The top of it is lit from inside.
  float down = (1.0 - vLocal.y) * vOwn.x;
  float runs = soft(vec2(atan(vLocal.x, vLocal.z) * 3.0 + vOwn.y * 40.0, vLocal.y * 3.0));
  vec3 wax = vec3(0.72, 0.62, 0.46) * (0.75 + 0.4 * runs);
  vec3 c = wax * light * 0.55;
  c += vec3(1.0, 0.46, 0.13) * vGlow * (exp(-down * 13.0) * 0.85 + 0.07) * (0.8 + 0.4 * runs);
  gl_FragColor = finish(c);
}
`;

const FLAME_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uHalfHeight;
attribute float aLit;
attribute float aSeed;
varying vec2 vQ;
varying float vLit;
varying float vSeed;
varying float vWide;
varying vec2 vScreen;
void main(){
  vec4 mv = viewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float pixel = -mv.z / (projectionMatrix[1][1] * uHalfHeight);
  // A flame at the far end is still a flame: never thinner than a pixel or so.
  vWide = max(1.0, pixel * 1.3 / 0.030);
  vQ = position.xy * vec2(0.62, 0.62) * max(1.0, vWide * 0.55) + vec2(0.0, 0.07);
  mv.xy += vQ;
  // It stands in front of its own wax.
  mv.z += 0.06;
  gl_Position = projectionMatrix * mv;
  vScreen = gl_Position.xy / gl_Position.w;
  vLit = aLit * (0.93 + 0.07 * sin(uTime * (7.0 + aSeed * 5.0) + aSeed * 60.0) * sin(uTime * 3.1 + aSeed * 20.0));
  vSeed = aSeed;
  // A hundred of them in one line would be one light: the far ones are held back.
  vLit *= mix(1.0, 0.30, smoothstep(9.0, 42.0, -mv.z));
  if (aLit < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FLAME_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uLift;
varying vec2 vQ;
varying float vLit;
varying float vSeed;
varying float vWide;
varying vec2 vScreen;
${UNDER_TYPE}
void main(){
  float up = min(1.0, vLit);
  float t = vQ.y / (0.19 * (0.55 + 0.45 * up) * mix(1.0, vWide, 0.5));
  float x = vQ.x - (sin(uTime * (2.3 + vSeed) + vSeed * 40.0) * 0.012 + sin(uTime * 9.0 + vSeed * 70.0) * 0.004) * t * t;
  float w = 0.030 * vWide * 2.6 * sqrt(max(t, 0.0)) * (1.0 - t);
  float body = t > 0.0 && t < 1.0 ? smoothstep(w, w * 0.45, abs(x)) : 0.0;
  vec3 c = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.80, 0.42), body) * body * 1.5;
  c = mix(c, vec3(0.10, 0.16, 0.55), body * smoothstep(0.16, 0.0, t) * 0.8);
  float d = length(vec2(vQ.x, vQ.y - 0.08)) / max(1.0, vWide * 0.55);
  c += vec3(1.0, 0.42, 0.12) * (exp(-d * 13.0) * 0.30 + exp(-d * 5.0) * 0.045) * smoothstep(0.60, 0.36, d);
  gl_FragColor = vec4(c * vLit * uReveal * underType(vScreen - vec2(0.0, uLift), uNarrow), 1.0);
}
`;

const SHADE_VERTEX = /* glsl */ `
varying vec2 vQ;
void main(){
  vQ = position.xz;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const SHADE_FRAGMENT = /* glsl */ `
varying vec2 vQ;
void main(){
  float a = 0.80 * smoothstep(1.0, 0.35, length(vQ));
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`;

// ----------------------------------------------------------------- the voices --

/** A mark as large as it would be from here. */
export const SIZED = /* glsl */ `
uniform float uHalfHeight;
${POINT_SIZE}
`;

const MOST = 320;
/** Marks along the inner edge, two to the hour, to read the rest against. */
const TICKS = 49;
/** Three abreast to the hour. */
const ABREAST = 3;

/**
 * The voices of one of them, let out of the cask: a spark for each. They rise from
 * the bung and settle in a half round over the animal, which is a day, midnight at
 * either end of it and noon at the top; every spark stands at its own hour, so the
 * thickest part is when it is heard most.
 */
export class Voices {
  readonly object: Points;
  private readonly slots = new Float32Array(MOST * 4);
  private readonly slot = new BufferAttribute(this.slots, 4);
  private readonly uniforms;

  constructor(shared: CellarUniforms, halfHeight: { value: number }) {
    this.uniforms = {
      uTime: shared.uTime,
      uReveal: shared.uReveal,
      uHalfHeight: halfHeight,
      uFrom: { value: new Vector3() },
      uOver: { value: new Vector3() },
      uAcross: { value: new Vector3(1, 0, 0) },
      /** Seconds since they were let out, and since they were let go. */
      uSince: { value: 0 },
      uGone: { value: 0 },
    };
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3));
    geometry.setAttribute('aSlot', this.slot);
    geometry.setDrawRange(0, 0);
    this.object = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VOICE_VERTEX,
        fragmentShader: VOICE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 5;
    this.object.visible = false;
  }

  /** `radius` is the inner edge of the half round, in scene units. */
  rise(from: Vector3, over: Vector3, across: Vector3, radius: number, hourly: number[]): number {
    const u = this.uniforms;
    u.uFrom.value.copy(from);
    u.uOver.value.copy(over);
    u.uAcross.value.copy(across);
    u.uSince.value = 0;
    u.uGone.value = 0;
    let n = 0;
    let outer = radius;
    const wide = (Math.PI * radius) / 24;
    const step = Math.min(0.062, wide / ABREAST);
    hourly.forEach((count, hour) => {
      for (let i = 0; i < count && n < MOST - TICKS; i += 1) {
        const row = Math.floor(i / ABREAST);
        const inRow = Math.min(ABREAST, count - row * ABREAST);
        const column = (i % ABREAST) - (inRow - 1) / 2;
        const r = radius + row * step * 1.06;
        const turn = Math.PI * (1 - (hour + 0.5) / 24) - (column * step) / radius;
        this.slots.set([turn, r, ((n * 0.618034) % 1) * 1.3 + 0.1, (n * 0.7548) % 1], n * 4);
        outer = Math.max(outer, r);
        n += 1;
      }
    });
    for (let i = 0; i < TICKS; i += 1, n += 1)
      this.slots.set(
        [Math.PI * (1 - i / (TICKS - 1)), radius - 0.075, 0.2 + i * 0.012, i % 12 ? -0.3 : -0.8],
        n * 4
      );
    this.slot.needsUpdate = true;
    this.object.geometry.setDrawRange(0, n);
    this.object.visible = n > 0;
    return outer;
  }

  release(): void {
    if (this.uniforms.uGone.value === 0) this.uniforms.uGone.value = 1e-4;
  }

  update(delta: number): void {
    const u = this.uniforms;
    u.uSince.value += delta;
    if (u.uGone.value > 0) u.uGone.value += delta;
    if (u.uGone.value > 1.6) this.object.visible = false;
  }
}

const VOICE_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uFrom;
uniform vec3 uOver;
uniform vec3 uAcross;
uniform float uSince;
uniform float uGone;
attribute vec4 aSlot;
varying float vWeight;
${SIZED}
void main(){
  // A mark on the dial and not a voice: smaller, and it only comes up where it is.
  float tick = step(aSlot.w, 0.0);
  float seed = abs(aSlot.w);
  float t = clamp((uSince - aSlot.z) / 1.7, 0.0, 1.0);
  float home = 1.0 - pow(1.0 - t, 3.0);
  vec3 slot = uOver + (uAcross * cos(aSlot.x) + vec3(0.0, 1.0, 0.0) * sin(aSlot.x)) * aSlot.y;
  // Straight up out of the bung, turning, and over into its place.
  vec3 up = uFrom + vec3(0.0, 1.2 + seed * 0.9, 0.0) * smoothstep(0.0, 0.5, t);
  float swirl = seed * 6.28318 + t * 5.0;
  up += vec3(cos(swirl), 0.0, sin(swirl)) * 0.30 * t;
  vec3 p = mix(up, slot, max(tick, smoothstep(0.15, 1.0, home)));
  p += vec3(sin(uTime * 0.9 + seed * 50.0), cos(uTime * 0.7 + seed * 90.0), 0.0) * 0.006 * home;
  float gone = clamp(uGone / 1.3 - seed * 0.2, 0.0, 1.0);
  p.y += gone * gone * 1.6;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(pointSizeFor(mix(0.085, 0.030 + 0.030 * step(0.5, seed), tick), mv.z), 2.0);
  float twinkle = 0.78 + 0.22 * sin(uTime * (1.5 + seed * 3.0) + seed * 80.0);
  vWeight = smoothstep(0.0, 0.06, t) * (1.0 - gone) * mix(1.6, twinkle, home) * mix(1.0, 0.55, tick);
  if (vWeight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const VOICE_FRAGMENT = /* glsl */ `
uniform float uReveal;
varying float vWeight;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(0.46, 0.24, d) * 0.62 + exp(-d * 5.0) * 0.10 * smoothstep(1.0, 0.6, d);
  gl_FragColor = vec4(mix(vec3(1.0, 0.50, 0.14), vec3(1.0, 0.86, 0.55), smoothstep(0.5, 0.0, d)) * a * vWeight * uReveal, 1.0);
}
`;

const TRAIL = 90;

/** And the one voice of one heard once: out of the bottle, out by the gate, a star. */
export class Star {
  readonly object: Points;
  private readonly uniforms;

  constructor(shared: CellarUniforms, halfHeight: { value: number }) {
    this.uniforms = {
      uTime: shared.uTime,
      uReveal: shared.uReveal,
      uHalfHeight: halfHeight,
      uFrom: { value: new Vector3() },
      uVia: { value: new Vector3() },
      uTo: { value: new Vector3() },
      uSince: { value: 0 },
      uLit: { value: 0 },
    };
    const geometry = new BufferGeometry();
    const spot = new Float32Array(TRAIL * 3);
    for (let i = 0; i < TRAIL; i += 1)
      spot.set([i / TRAIL, (i * 0.618) % 1, (i * 0.755) % 1], i * 3);
    geometry.setAttribute('position', new BufferAttribute(spot, 3));
    this.object = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: STAR_VERTEX,
        fragmentShader: VOICE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 5;
    this.object.visible = false;
  }

  fly(from: Vector3, to: Vector3): void {
    const u = this.uniforms;
    u.uFrom.value.copy(from);
    u.uVia.value.set(from.x * 0.6, from.y + 2.1, from.z + 0.2);
    u.uTo.value.copy(to);
    u.uSince.value = 0;
    u.uLit.value = 1;
    this.object.visible = true;
  }

  /** `shown` is false once nobody asks for it any more. */
  update(delta: number, shown: boolean): void {
    if (!this.object.visible) return;
    const u = this.uniforms;
    u.uSince.value += delta;
    u.uLit.value = Math.max(0, Math.min(1, u.uLit.value + (shown ? delta : -delta * 1.4)));
    if (u.uLit.value <= 0) this.object.visible = false;
  }
}

const STAR_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uFrom;
uniform vec3 uVia;
uniform vec3 uTo;
uniform float uSince;
uniform float uLit;
varying float vWeight;
${SIZED}
void main(){
  float lag = position.x;
  float t = clamp((uSince - lag * 0.75) / 3.0, 0.0, 1.0);
  float s = t * t * (3.0 - 2.0 * t);
  vec3 p = mix(mix(uFrom, uVia, s), mix(uVia, uTo, s), s);
  float spread = (1.0 - lag) * 0.0 + lag * 0.10;
  p += (vec3(position.y, position.z, fract(position.y * 7.0)) - 0.5) * spread;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  bool first = lag < 0.001;
  float still = first ? 1.0 : 1.0 - smoothstep(0.86, 1.0, t);
  gl_PointSize = max(pointSizeFor(first ? 0.42 : 0.16 * (1.0 - lag * 0.6), mv.z), first ? 15.0 : 2.5);
  vWeight = step(1e-4, t) * uLit * still * (first ? 1.5 + 0.35 * sin(uTime * 2.3) : 0.55 * (1.0 - lag));
  if (vWeight < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const MOTES = 260;

/** What hangs in the air of a cellar, wherever a candle is near enough to show it. */
export function createMotes(
  uniforms: CellarUniforms,
  cellar: Cellar,
  halfHeight: { value: number }
): Points {
  const geometry = new BufferGeometry();
  const spot = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i += 1)
    spot.set([(i * 0.754878) % 1, (i * 0.56984) % 1, (i * 0.618034) % 1], i * 3);
  geometry.setAttribute('position', new BufferAttribute(spot, 3));
  const motes = new Points(
    geometry,
    new ShaderMaterial({
      uniforms: { ...uniforms, uHalfHeight: halfHeight },
      vertexShader: `${plan(cellar)}${MOTE_VERTEX}`,
      fragmentShader: VOICE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  motes.frustumCulled = false;
  motes.renderOrder = 3;
  return motes;
}

const MOTE_VERTEX = /* glsl */ `
uniform float uTime;
varying float vWeight;
${LIGHT}
${SIZED}
void main(){
  float seed = fract(position.x * 7.3 + position.z * 3.1);
  vec3 p = position;
  p.x += sin(uTime * 0.13 + seed * 40.0) * 0.05;
  p.y += uTime * (0.006 + 0.010 * seed);
  p = vec3((fract(p.x) - 0.5) * 6.4, fract(p.y) * 4.2 + 0.2, -fract(p.z + uAt.z / 14.0) * 14.0 + uAt.z - 0.6);
  vec3 flame;
  vec3 light = lightAt(p, vec3(0.0, 0.0, 1.0), flame);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(pointSizeFor(0.018 + 0.016 * seed, mv.z), 1.5);
  vWeight = min(light.r, 1.4) * 0.34 * smoothstep(0.02, 0.12, fract(position.y + uTime * (0.006 + 0.010 * seed))) * (0.6 + 0.4 * sin(uTime * 0.8 + seed * 60.0));
}
`;
