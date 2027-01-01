import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  type Scene,
  ShaderMaterial,
  type Texture,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { SKY_NOISE } from './callSky';
import { MARKS } from './silhouettes';

/**
 * The Red Book itself, lying open in the vineyard: two blocks of pages in a red
 * cloth cover, the leaf that turns between them, thirteen silk bookmarks, and the
 * boards that stand up out of it.
 *
 * Its own zero is the top of the page at the fold, and everything that stands on
 * the page is measured from there. Nothing in it remembers anything: where a board
 * is, and how far a leaf has gone over, are functions of numbers it is given, so a
 * finger can hold any of them half way.
 */
export const BOOK = {
  /** One page, from the fold to its edge. */
  wide: 2.8,
  /** The page's far and near edges. */
  back: -1.75,
  front: 2.3,
  /** Of the block of pages. */
  thick: 0.5,
  /** Where the picture ends and the lettering begins. */
  margin: 1.42,
} as const;

/** Bookmarks: how wide, and how far apart their middles are. */
export const RIBBONS = { count: 13, wide: 0.32, apart: 0.425, out: 0.05 } as const;

/** The last spread's screen: where it stands, and how large its picture is. */
export const SCREEN = { z: -0.62, wide: 4.9, high: 2.75, foot: 0.3 } as const;

/** Only the light sees these: what throws a shadow is drawn a second time, for it. */
export const SHADE_LAYER = 1;

export const ribbonX = (i: number): number => (i - (RIBBONS.count - 1) / 2) * RIBBONS.apart;

/** Which way the lamp is: over the visitor's left shoulder. */
export const LAMP = new Vector3(-0.44, 0.72, 0.62).normalize();

const MAP = 1024;

const n = (value: number): string => value.toFixed(4);

/** Shadows, and the light they are taken out of. Needs `vWorld`. */
const LIT = /* glsl */ `
uniform sampler2D tShade;
uniform mat4 uShade;
uniform vec3 uLamp;
uniform vec3 uKey;
uniform vec3 uFill;
varying vec3 vWorld;

/** 1 in the lamp's light, 0 where something stands before it. */
float lit(vec3 at, float bias){
  vec3 p = (uShade * vec4(at, 1.0)).xyz;
  if (p.x < 0.002 || p.x > 0.998 || p.y < 0.002 || p.y > 0.998) return 1.0;
  float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 off = spin * vec2(cos(k * 2.4), sin(k * 2.4)) * sqrt((k + 0.5) / 6.0) * ${n(3.4 / MAP)};
    sum += step(p.z - bias, texture2D(tShade, p.xy + off).r);
  }
  return sum / 6.0;
}
`;

const PAPER = /* glsl */ `
${SKY_NOISE}
/** The tooth of the paper: fibres, and the odd fleck. */
float tooth(vec2 p){
  return ring(p * vec2(34.0, 61.0) + 300.0, 512.0) * 0.5 + ring(p * vec2(97.0, 43.0) + 90.0, 512.0) * 0.5;
}
`;

/** How far up a board is, from how far the whole picture is and its own place in it. */
export const RAISE = /* glsl */ `
float raise(float up, float down, float lag){
  float u = clamp((up - lag * 0.55) / 0.45, 0.0, 1.0);
  // It goes past the upright and comes back, as stiff paper does.
  float risen = 1.0 - pow(1.0 - u, 2.7) * cos(u * 7.0);
  float d = clamp((down - (1.0 - lag) * 0.35) / 0.65, 0.0, 1.0);
  return risen * (1.0 - d * d * (3.0 - 2.0 * d));
}
`;

/** The same, for what is not drawn by that shader: in radians, 0 upright. */
export function leaning(up: number, down: number, lag: number): number {
  const u = Math.min(1, Math.max(0, (up - lag * 0.55) / 0.45));
  const risen = 1 - (1 - u) ** 2.7 * Math.cos(u * 7);
  const d = Math.min(1, Math.max(0, (down - (1 - lag) * 0.35) / 0.65));
  return (1 - risen * (1 - d * d * (3 - 2 * d))) * (Math.PI / 2);
}

function createUniforms(ink: Texture, marks: Texture) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    /** The sky's own light, and the lamp's. */
    uFill: { value: new Color() },
    uKey: { value: new Color() },
    uLamp: { value: LAMP.clone() },
    /** 0 by day, 1 at night: what is cut out of a picture to be lit from behind, is. */
    uDark: { value: 0 },
    tShade: { value: null as Texture | null },
    uShade: { value: new Matrix4() },
    /** What is lettered on the pages, four spreads at a time. */
    tInk: { value: ink },
    /** Everybody's outline: see `Silhouettes`. */
    tMarks: { value: marks },
    /** Which row of the ink each page has: left, right, and both sides of the leaf. */
    uRows: { value: new Vector4(0, 0, 0, 0) },
    /** The ground each of them is printed with. */
    uWash: { value: Array.from({ length: 4 }, () => new Color()) },
    /** 0..1: the last spread, which is lit through. */
    uBurn: { value: 0 },
  };
}

export type BookUniforms = ReturnType<typeof createUniforms>;

export class Book {
  readonly object = new Group();
  readonly uniforms: BookUniforms;

  /** The two pictures there can be at a time: the one going, and the one coming. */
  readonly stages: Stage[];

  private readonly left = new Group();
  private readonly leaves: Mesh<BufferGeometry, ShaderMaterial>[];
  private readonly ribbons: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly rug: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly lens = new OrthographicCamera(-3.9, 3.9, 3.3, -3.3, 1, 18);
  private readonly shade: WebGLRenderTarget;
  private readonly was = new Color();

  constructor(ink: Texture, marks: Texture, title: Texture) {
    this.uniforms = createUniforms(ink, marks);
    const { uniforms } = this;

    const depth = new DepthTexture(MAP, MAP);
    this.shade = new WebGLRenderTarget(MAP, MAP, { depthTexture: depth });
    uniforms.tShade.value = depth;

    const cloth = new ShaderMaterial({
      uniforms: { ...uniforms, tTitle: { value: title }, uSide: { value: 1 } },
      vertexShader: BLOCK_VERTEX,
      fragmentShader: BLOCK_FRAGMENT,
      side: DoubleSide,
    });
    const other = cloth.clone();
    Object.assign(other.uniforms, uniforms, { tTitle: { value: title }, uSide: { value: -1 } });
    const block = blockGeometry();
    const right = new Mesh(block, cloth);
    const turned = new Mesh(block, other);
    this.left.add(turned);

    this.leaves = Array.from({ length: 4 }, () => {
      const mesh = new Mesh(
        leafGeometry(),
        new ShaderMaterial({
          uniforms: {
            ...uniforms,
            uTurn: { value: 0 },
            uCurl: { value: 0 },
            uPeel: { value: 0 },
            /** A leaf between two others has nothing on it anybody could read. */
            uPlain: { value: 0 },
          },
          vertexShader: LEAF_VERTEX,
          fragmentShader: LEAF_FRAGMENT,
          side: DoubleSide,
        })
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      return mesh;
    });

    this.ribbons = new Mesh(
      ribbonGeometry(),
      new ShaderMaterial({
        uniforms: {
          ...uniforms,
          uSilk: { value: Array.from({ length: RIBBONS.count }, () => new Color()) },
          /** 0..1 for each: how far it has been drawn out. */
          uDrawn: { value: new Array(RIBBONS.count).fill(0) },
          uOut: { value: 0 },
        },
        vertexShader: RIBBON_VERTEX,
        fragmentShader: RIBBON_FRAGMENT,
        side: DoubleSide,
      })
    );
    this.ribbons.frustumCulled = false;

    // What the book does to the grass it lies on: its shade, and its own light.
    this.rug = new Mesh(
      new PlaneGeometry(17, 13).rotateX(-Math.PI / 2).translate(0, -BOOK.thick - 0.1, 0.3),
      new ShaderMaterial({
        uniforms: { ...uniforms, uShut: { value: 0 } },
        vertexShader: RUG_VERTEX,
        fragmentShader: RUG_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      })
    );
    this.rug.renderOrder = -5;

    this.stages = [new Stage(uniforms), new Stage(uniforms)];
    this.object.add(
      this.rug,
      right,
      this.left,
      ...this.leaves,
      this.ribbons,
      ...this.stages.flatMap(stage => [stage.mesh, stage.caster])
    );
    this.lens.layers.set(SHADE_LAYER);
  }

  /** Puts it down in the scene, and the lamp over it. */
  place(at: Vector3): void {
    this.object.position.copy(at);
    const { lens, uniforms } = this;
    const middle = at.clone().add(new Vector3(0.3, 0.95, 0.1));
    lens.position.copy(middle).addScaledVector(LAMP, 9);
    lens.lookAt(middle);
    lens.updateMatrixWorld();
    lens.updateProjectionMatrix();
    uniforms.uShade.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(lens.projectionMatrix)
      .multiply(lens.matrixWorldInverse);
  }

  /** How many pixels of the shadow map a unit is, for what is drawn there as points. */
  static readonly grain = MAP / 6.6;

  /** Sees what the lamp sees. To be called while the frame is being drawn. */
  cast(renderer: WebGLRenderer, scene: Scene): void {
    const frame = renderer.getRenderTarget();
    const { autoClear } = renderer;
    renderer.getClearColor(this.was);
    renderer.setRenderTarget(this.shade);
    renderer.clear();
    renderer.render(scene, this.lens);
    renderer.setRenderTarget(frame);
    renderer.autoClear = autoClear;
  }

  /** 0 open, 1 shut. It opens from the left, like any other. */
  set shut(value: number) {
    this.left.rotation.z = -value * Math.PI;
    this.rug.material.uniforms.uShut.value = value;
  }

  /** 0 rolled up, 1 hanging: a bookmark has nothing to hang from till it lies open. */
  set hung(value: number) {
    this.ribbons.material.uniforms.uOut.value = value;
    this.ribbons.visible = value > 0.001;
  }

  /** What the bookmarks are made of. */
  set silk(tones: string[]) {
    const { value } = this.ribbons.material.uniforms.uSilk as { value: Color[] };
    tones.forEach((tone, i) => value[i].set(tone));
  }

  get drawn(): number[] {
    return this.ribbons.material.uniforms.uDrawn.value as number[];
  }

  /**
   * The leaf in the air, and a few more behind it if it is a long way to go:
   * `turn` is 0 on the right-hand side and 1 on the left. At rest the near
   * corner of the page lifts by `peel`, for a finger to take hold of.
   */
  turn(turn: number, more: number, peel: number): void {
    this.leaves.forEach((leaf, i) => {
      const { uTurn, uCurl, uPeel, uPlain } = leaf.material.uniforms;
      const spread = 0.11 * i;
      const t = Math.min(1, Math.max(0, turn * (1 + 0.11 * more) - spread));
      leaf.visible = i === 0 ? turn > 0.0005 || peel > 0.002 : i <= more && t > 0.001 && t < 0.999;
      uTurn.value = t;
      uCurl.value = Math.sin(t * Math.PI * 2);
      uPeel.value = i === 0 ? peel : 0;
      uPlain.value = i === 0 || i === more ? 0 : 1;
      if (turn > 0.9995) leaf.visible = false;
    });
  }

  dispose(): void {
    this.shade.dispose();
    this.shade.depthTexture?.dispose();
  }
}

/** One picture standing on the page. */
export class Stage {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** The same boards, for the lamp only. */
  readonly caster: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly own = { uUp: { value: 0 }, uDown: { value: 0 } };

  constructor(shared: BookUniforms) {
    const uniforms = { ...shared, ...this.own };
    this.mesh = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        uniforms,
        vertexShader: BOARD_VERTEX,
        fragmentShader: BOARD_FRAGMENT,
        side: DoubleSide,
      })
    );
    this.caster = new Mesh(
      this.mesh.geometry,
      new ShaderMaterial({
        uniforms,
        vertexShader: BOARD_VERTEX,
        fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }',
        side: DoubleSide,
      })
    );
    this.caster.layers.set(SHADE_LAYER);
    for (const mesh of [this.mesh, this.caster]) mesh.frustumCulled = false;
  }

  /** `null` for an empty page. The boards belong to whoever cut them. */
  show(geometry: BufferGeometry | null, up: number, down: number): void {
    const seen = geometry !== null && up > 0.001 && down < 0.999;
    this.mesh.visible = seen;
    this.caster.visible = seen;
    if (!geometry) return;
    this.mesh.geometry = geometry;
    this.caster.geometry = geometry;
    this.own.uUp.value = up;
    this.own.uDown.value = down;
  }
}

// ---------------------------------------------------------------- the solids --

/**
 * Half a book: pages, their edges, and the boards of the cover. Built for the
 * right-hand side; the left is the same with its x the other way.
 */
function blockGeometry(): BufferGeometry {
  const position: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const { wide, back, front, thick } = BOOK;
  /** A sheet of a grid between four corners, each (x, y, z). */
  const sheet = (at: (u: number, v: number) => number[], nu: number, nv: number, kind: number) => {
    const first = position.length / 3;
    for (let j = 0; j <= nv; j += 1)
      for (let i = 0; i <= nu; i += 1) {
        position.push(...at(i / nu, j / nv));
        part.push(kind);
      }
    for (let j = 0; j < nv; j += 1)
      for (let i = 0; i < nu; i += 1) {
        const a = first + j * (nu + 1) + i;
        index.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
      }
  };
  // 0: the page. 1 and 2: the edges of the pages, in front and at the side.
  sheet((u, v) => [u * wide, 0, back + v * (front - back)], 28, 4, 0);
  sheet((u, v) => [u * wide, -v * thick, front], 28, 1, 1);
  sheet((u, v) => [wide, -v * thick, back + u * (front - back)], 4, 1, 2);
  // 3: the cover, a little larger than what it covers.
  const over = 0.09;
  const [x1, z0, z1, y0, y1] = [wide + over, back - over, front + over, -thick, -thick - 0.09];
  sheet((u, v) => [u * x1, y0, z0 + v * (z1 - z0)], 1, 1, 3);
  sheet((u, v) => [u * x1, y0 + v * (y1 - y0), z1], 1, 1, 4);
  sheet((u, v) => [x1, y0 + v * (y1 - y0), z0 + u * (z1 - z0)], 1, 1, 4);
  sheet((u, v) => [u * x1, y1, z0 + v * (z1 - z0)], 8, 8, 5);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1));
  geometry.setIndex(index);
  return geometry;
}

/** A leaf: x is how far from the fold, 0..1, and z where it is on the page. */
function leafGeometry(): BufferGeometry {
  const { back, front } = BOOK;
  return new PlaneGeometry(1, front - back, 30, 14)
    .translate(0.5, 0, 0)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, (front + back) / 2);
}

function ribbonGeometry(): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const rows = 12;
  for (let i = 0; i < RIBBONS.count; i += 1) {
    const first = position.length / 3;
    for (let j = 0; j <= rows; j += 1) for (const side of [-1, 1]) position.push(side, j / rows, i);
    for (let j = 0; j < rows; j += 1) {
      const a = first + j * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  return geometry;
}

// --------------------------------------------------------------- the shaders --

/** The lie of an open page: down into the fold, and a little off at the edge. */
const SAG = /* glsl */ `
const float WIDE = ${n(BOOK.wide)};
const float BACK = ${n(BOOK.back)};
const float FRONT = ${n(BOOK.front)};
const float THICK = ${n(BOOK.thick)};
const float MARGIN = ${n(BOOK.margin)};
float sag(float x){
  float u = abs(x) / WIDE;
  return -0.15 * exp(-x * x / 0.06) - 0.035 * u * u * u;
}
`;

const BLOCK_VERTEX = /* glsl */ `
attribute float aPart;
uniform float uSide;
varying vec3 vWorld;
varying vec3 vAt;
varying float vPart;
varying vec3 vTurned;
${SAG}
void main(){
  vec3 p = position;
  float top = sag(p.x);
  p.y += aPart < 0.5 ? top : aPart < 2.5 ? top * (1.0 + p.y / THICK) : 0.0;
  p.x *= uSide;
  vAt = p;
  vPart = aPart;
  vec3 up = aPart < 0.5 || aPart > 4.5 || abs(aPart - 3.0) < 0.5 ? vec3(0.0, aPart > 4.5 ? -1.0 : 1.0, 0.0)
          : abs(aPart - 1.0) < 0.5 || (aPart > 3.5 && abs(p.x) < WIDE + 0.08) ? vec3(0.0, 0.0, 1.0) : vec3(uSide, 0.0, 0.0);
  vTurned = normalize(mat3(modelMatrix) * up);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** A page: printed ground, lettering in the margin, and the paper they are on. */
const PAGE = /* glsl */ `
uniform sampler2D tInk;
uniform sampler2D tMarks;
uniform vec3 uWash[4];
uniform vec4 uRows;
uniform float uBurn;
vec3 page(vec2 at, int which, float plain){
  float grain = tooth(at);
  vec3 c = vec3(0.80, 0.69, 0.50) * (0.86 + 0.24 * grain);
  // Foxed at the edges, where hands and damp have been.
  float edge = min(min(WIDE - abs(at.x), FRONT - at.y), at.y - BACK);
  c *= mix(vec3(0.80, 0.68, 0.52), vec3(1.0), smoothstep(0.0, 0.30 + 0.12 * ring(at * 3.0 + 70.0, 512.0), edge));
  if (plain > 0.5) return c;
  float row = which == 0 ? uRows.x : which == 1 ? uRows.y : which == 2 ? uRows.z : uRows.w;
  vec3 wash = uWash[which];
  // The ground of the picture, laid in with a wide wet brush.
  float brush = ring(vec2(at.x * 1.4 + 40.0, at.y * 9.0 + 200.0), 512.0) * 0.6 + ring(vec2(at.x * 5.0 + 20.0, at.y * 27.0 + 80.0), 512.0) * 0.4;
  float ragged = (brush - 0.5) * 0.30;
  float inside = smoothstep(0.0, 0.05, 0.14 + ragged + MARGIN - 0.20 - at.y) * smoothstep(0.0, 0.05, WIDE - 0.16 + ragged * 0.6 - abs(at.x))
               * smoothstep(0.0, 0.05, at.y - BACK - 0.06 + ragged * 0.4);
  c = mix(c, wash * (0.66 + 0.62 * brush) * (0.9 + 0.2 * grain), inside * 0.92);
  vec2 uv = vec2(at.x / WIDE * 0.5 + 0.5, (row + 1.0 - (at.y - MARGIN) / (FRONT - MARGIN)) / 4.0);
  if (at.y > MARGIN + 0.01 && at.y < FRONT - 0.01) {
    vec4 ink = texture2D(tInk, uv);
    c = mix(c, ink.rgb / max(ink.a, 0.001), ink.a * (0.80 + 0.20 * grain));
  }
  return c;
}
`;

const BLOCK_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uSide;
uniform float uTime;
uniform sampler2D tTitle;
varying vec3 vAt;
varying float vPart;
varying vec3 vTurned;
${LIT}
${PAPER}
${SAG}
${PAGE}
void main(){
  vec3 c;
  float gloss = 0.0;
  float glow = 0.0;
  if (vPart < 0.5) {
    c = page(vAt.xz, uSide < 0.0 ? 0 : 1, 0.0);
    // It is darker down in the fold, and a little way out of it.
    c *= 1.0 - 0.62 * exp(-abs(vAt.x) * 5.5) - 0.18 * exp(-abs(vAt.x) * 1.5);
    if (uBurn > 0.001) {
      // Everything that is missing, thrown on the page in light.
      vec3 to = vec3(vAt.x, 0.0, vAt.z);
      vec3 from = vec3(vAt.x * 0.45, 3.9, -4.2);
      float k = (${n(SCREEN.z)} - to.z) / (from.z - to.z);
      vec3 at = mix(to, from, k);
      vec2 uv = vec2(at.x / ${n(SCREEN.wide)} + 0.5, (at.y - ${n(SCREEN.foot)}) / ${n(SCREEN.high)});
      float through = 0.0;
      if (k > 0.0 && k < 1.0 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0)
        through = texture2D(tMarks, vec2(uv.x, uv.y * ${n(MARKS.absent / MARKS.up)}), 1.5).r;
      glow = through * uBurn * exp(-(to.z + 0.6) * 0.34);
    }
  } else if (vPart < 2.5) {
    float leaf = vPart < 1.5 ? vAt.x : vAt.z;
    float sheets = ring(vec2(leaf * 1.3 + 50.0, vAt.y * 90.0 + 100.0), 512.0) * 0.6 + ring(vec2(leaf * 4.0 + 10.0, vAt.y * 210.0 + 40.0), 512.0) * 0.4;
    c = vec3(0.70, 0.56, 0.36) * (0.42 + 0.9 * sheets);
    c *= 0.62 + 0.38 * smoothstep(-THICK, -0.1, vAt.y);
  } else {
    // Red cloth: a weave, worn pale at the corners.
    vec2 on = vPart > 4.5 || vPart < 3.5 ? vAt.xz : vec2(vAt.x + vAt.z, vAt.y * 3.0);
    float weave = 0.5 + 0.25 * sin(on.x * 210.0) + 0.25 * sin(on.y * 210.0);
    weave = mix(weave, 0.5, smoothstep(0.02, 0.10, fwidth(on.x) + fwidth(on.y)));
    float worn = ring(on * 2.2 + 30.0, 512.0);
    c = vec3(0.37, 0.018, 0.030) * (0.55 + 0.45 * weave + 0.45 * worn);
    if (vPart > 4.5 && uSide < 0.0) {
      vec2 uv = vec2(1.0 + vAt.x / (WIDE + 0.09), (vAt.z - BACK + 0.09) / (FRONT - BACK + 0.18));
      vec4 gilt = texture2D(tTitle, vec2(1.0 - uv.x, 1.0 - uv.y));
      c = mix(c, vec3(0.62, 0.38, 0.09) * (0.7 + 0.5 * worn), gilt.a);
      gloss = gilt.a;
    }
  }
  float shade = lit(vWorld, 0.004);
  float lamp = max(0.0, dot(vTurned, uLamp)) * shade;
  vec3 light = uFill * (0.66 + 0.34 * vTurned.y) + uKey * lamp;
  vec3 to = normalize(cameraPosition - vWorld);
  c = c * light + gloss * uKey * vec3(1.0, 0.72, 0.28) * pow(max(0.0, dot(reflect(-to, vTurned), uLamp)), 5.0) * 0.9;
  c += glow * vec3(1.25, 0.62, 0.16);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

/** A strip that goes over from one side to the other, and bends as it is pulled. */
const LEAF_VERTEX = /* glsl */ `
uniform float uTurn;
uniform float uCurl;
uniform float uPeel;
varying vec3 vWorld;
varying vec2 vAt;
varying vec3 vTurned;
${SAG}
void main(){
  float s = position.x;
  float z = position.z;
  // The hand is on the near corner: that end is always a little ahead.
  float near = (z - BACK) / (FRONT - BACK);
  float a = uTurn * 3.14159265;
  float ahead = uCurl * mix(0.5, 1.15, near) * (uTurn < 0.5 ? 1.0 : 0.8);
  float b = abs(ahead) < 1e-3 ? 1e-3 : ahead;
  float lie = sin(a);
  vec2 p = vec2(sin(a + b * s) - sin(a), cos(a) - cos(a + b * s)) / b * WIDE;
  float angle = a + b * s;
  p.y += sag(s * WIDE) * (1.0 - lie * 0.8) + 0.012;
  // At rest: the corner, asking to be taken.
  float corner = max(0.0, s * WIDE - WIDE + 1.15 + (z - FRONT) * 0.85);
  p.y += corner * corner * uPeel * 0.62;
  p.x -= corner * corner * uPeel * 0.30;
  vec3 up = normalize(vec3(-sin(angle) - corner * uPeel * 1.1, cos(angle), -corner * uPeel * 0.9));
  vAt = vec2(s * WIDE, z);
  vTurned = up;
  vec4 world = modelMatrix * vec4(p.x, p.y, z, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const LEAF_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uPlain;
varying vec2 vAt;
varying vec3 vTurned;
${LIT}
${PAPER}
${SAG}
${PAGE}
void main(){
  vec3 to = normalize(cameraPosition - vWorld);
  vec3 up = normalize(vTurned);
  bool front = dot(up, to) > 0.0;
  vec3 c = front ? page(vAt, 2, uPlain) : page(vec2(-vAt.x, vAt.y), 3, uPlain);
  if (!front) up = -up;
  c *= 1.0 - 0.55 * exp(-vAt.x * 5.5);
  float shade = lit(vWorld + up * 0.02, 0.006);
  float lamp = max(0.0, dot(up, uLamp)) * shade;
  // Held against the light, paper lets some of it through.
  float through = max(0.0, -dot(up, uLamp)) * 0.42;
  vec3 light = uFill * (0.72 + 0.28 * up.y) + uKey * (lamp + through * vec3(1.0, 0.72, 0.42));
  gl_FragColor = vec4(c * light * uReveal, 1.0);
}
`;

const BOARD_VERTEX = /* glsl */ `
attribute vec4 aTone;
attribute vec4 aHinge;
uniform float uTime;
uniform float uUp;
uniform float uDown;
varying vec3 vWorld;
varying vec2 vAt;
varying vec4 vTone;
varying vec3 vTurned;
varying float vUp;
${RAISE}
void main(){
  float up = raise(uUp, uDown, aHinge.y);
  float a = (1.0 - up) * 1.5707963;
  float c = cos(a), s = sin(a);
  vec3 p = position;
  float beat = uTime * 0.55 + aHinge.x * 4.0;
  p.x += sin(beat) * aHinge.z * clamp(up, 0.0, 1.0);
  p.y += sin(beat * 1.7 + 1.0) * aHinge.w * clamp(up, 0.0, 1.0);
  vAt = position.xy;
  vTone = aTone;
  vUp = clamp(up, 0.0, 1.0);
  // It falls toward the reader and lies face down, with the next page on it.
  p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c);
  p.z += aHinge.x;
  vec3 q = normal;
  q.yz = vec2(q.y * c - q.z * s, q.y * s + q.z * c);
  vTurned = q;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
  // Flat, it is between two pages.
  if (up < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const BOARD_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uDark;
varying vec2 vAt;
varying vec4 vTone;
varying vec3 vTurned;
varying float vUp;
${LIT}
${PAPER}
void main(){
  vec3 up = normalize(vTurned);
  vec3 to = normalize(cameraPosition - vWorld);
  float grain = tooth(vAt);
  float cut = step(vTone.a, -0.5);
  float back = step(dot(up, to), 0.0) * (1.0 - cut);
  vec3 c = vTone.rgb;
  float burn = 0.0;
  float kind = floor(vTone.a + 0.5);
  float far = fwidth(vAt.x) + fwidth(vAt.y);
  if (cut > 0.5) {
    // Where the scissors went there is only card.
    c = mix(vec3(0.50, 0.42, 0.32), c, 0.55);
  } else if (back > 0.5) {
    c = vec3(0.50, 0.40, 0.27) * (0.85 + 0.25 * grain);
    up = -up;
  } else if (kind < 0.5) {
    float wash = ring(vAt * vec2(2.2, 9.0) + 20.0, 512.0) * 0.6 + ring(vAt * vec2(7.0, 23.0) + 70.0, 512.0) * 0.4;
    c *= 0.74 + 0.52 * wash;
  } else if (kind < 1.5) {
    float bark = ring(vAt * vec2(19.0, 2.6) + 30.0, 512.0) * 0.55 + ring(vAt * vec2(47.0, 6.0) + 9.0, 512.0) * 0.45;
    c *= 0.52 + 0.96 * bark;
    c *= 1.0 - 0.45 * smoothstep(0.60, 0.72, ring(vAt * vec2(27.0, 3.0) + 130.0, 512.0));
  } else if (kind < 2.5) {
    // Leaves: three sizes of dab, the light ones over the dark.
    vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * vAt;
    float mass = ring(q * 4.0 + 50.0, 512.0);
    float dab = ring(q * vec2(13.0, 22.0) + 10.0, 512.0);
    float tip = ring(q * vec2(30.0, 52.0) + 200.0, 512.0);
    c *= 0.50 + 0.52 * mass + 0.50 * smoothstep(0.35, 0.75, dab);
    c += c * vec3(1.1, 1.0, 0.5) * smoothstep(0.62, 0.80, tip) * 0.75 * mass;
  } else if (kind < 3.5) {
    c *= 0.86 + 0.28 * ring(vAt * 9.0 + 60.0, 512.0);
    burn = 1.0;
  } else if (kind < 4.5) {
    float wave = sin(vAt.y * 46.0 + sin(vAt.x * 5.0 + uTime * 0.7) * 1.6 + ring(vAt * vec2(3.0, 8.0) + 15.0, 512.0) * 4.0);
    c *= 0.84 + 0.20 * ring(vAt * vec2(3.0, 16.0) + 30.0, 512.0) + 0.16 * smoothstep(0.35, 0.95, wave) * smoothstep(0.10, 0.03, far);
    c += vec3(0.10, 0.13, 0.12) * smoothstep(0.86, 1.0, wave);
  } else {
    float rock = ring(vAt * vec2(5.0, 7.0) + 11.0, 512.0) * 0.5 + ring(vAt * vec2(16.0, 21.0) + 140.0, 512.0) * 0.5;
    c *= 0.56 + 0.86 * rock;
    c *= 1.0 - 0.42 * smoothstep(0.055, 0.0, abs(ring(vAt * vec2(3.0, 4.6) + 61.0, 512.0) - 0.5));
  }
  c *= 0.93 + 0.14 * grain;
  // Along the cut the paint has come off the card.
  float bare = smoothstep(0.985, 0.75, length(vTurned) > 0.0 ? normalize(vTurned).z : 1.0) * (1.0 - cut) * (1.0 - back) * vUp;
  c = mix(c, c * 0.7 + vec3(0.17, 0.145, 0.105), bare * 0.8);

  float shade = lit(vWorld + up * 0.015, 0.005);
  float lamp = max(0.0, dot(up, uLamp)) * shade;
  // Down between the boards little of the sky gets in.
  float open = mix(0.52, 1.0, smoothstep(0.0, 0.85, vAt.y)) * (0.6 + 0.4 * vUp);
  vec3 light = uFill * open + uKey * lamp * 1.1;
  vec3 lights = c * light;
  // A lantern behind the card: windows, the moon, the stars.
  lights = mix(lights, c * 0.95, burn * mix(0.15, 0.85, uDark) * vUp);
  // White card in full light is still card.
  lights *= 1.0 / (1.0 + 0.85 * max(0.0, dot(lights, vec3(0.3, 0.59, 0.11)) - 0.12));
  gl_FragColor = vec4(lights * uReveal, 1.0);
}
`;

const RIBBON_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uDrawn[${RIBBONS.count}];
uniform float uOut;
uniform vec3 uSilk[${RIBBONS.count}];
varying vec3 vWorld;
varying vec2 vAt;
varying vec3 vSilk;
varying vec3 vTurned;
varying float vDrawn;
varying float vWhich;
${SAG}
void main(){
  int i = int(position.z + 0.5);
  float drawn = uDrawn[i];
  float middle = (position.z - ${n((RIBBONS.count - 1) / 2)}) * ${n(RIBBONS.apart)};
  float long_ = (0.80 + 0.24 * drawn) * uOut;
  float d = position.y * long_;
  // Out from between the pages, over the edge, and down to the grass.
  float bend = 0.07;
  float drop = THICK * 0.86;
  vec3 p = vec3(middle + position.x * ${n(RIBBONS.wide / 2)} * (1.0 + 0.10 * drawn), 0.0, FRONT);
  vec3 up;
  float top = -0.05 + sag(middle);
  if (d < bend) {
    p.z += ${n(RIBBONS.out)} * d / bend;
    p.y = top;
    up = normalize(vec3(0.0, 1.0, 0.5));
  } else if (d < bend + drop) {
    float k = (d - bend) / drop;
    p.y = top - (d - bend);
    p.z += ${n(RIBBONS.out)} + 0.10 * k * k + sin(uTime * 1.1 + position.z * 1.7 + k * 3.0) * 0.012 * k + 0.03 * drawn * sin(k * 3.14);
    up = normalize(vec3(0.0, 0.10, 1.0));
  } else {
    float k = d - bend - drop;
    p.y = max(top - drop - k * 0.55, -THICK - 0.07);
    p.z += ${n(RIBBONS.out)} + 0.10 + k * 0.9;
    p.x += sin(position.z * 5.1) * k * 0.2;
    up = normalize(vec3(0.0, 0.8, 0.6));
  }
  vAt = vec2(position.x, position.y * (0.80 + 0.24 * drawn));
  vSilk = uSilk[i];
  vDrawn = drawn;
  vWhich = position.z;
  vTurned = up;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const RIBBON_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform sampler2D tMarks;
varying vec2 vAt;
varying vec3 vSilk;
varying vec3 vTurned;
varying float vDrawn;
varying float vWhich;
${LIT}
void main(){
  float long_ = 0.80 + 0.24 * vDrawn;
  // Cut to a swallowtail.
  if (vAt.y > long_ - 0.11 * (1.0 - abs(vAt.x))) discard;
  float weave = 0.5 + 0.5 * sin(vAt.y * 260.0) * smoothstep(0.016, 0.004, fwidth(vAt.y));
  float sheen = 0.72 + 0.34 * exp(-pow((vAt.x + 0.34) / 0.42, 2.0)) + 0.10 * weave;
  vec3 c = vSilk * sheen;
  c *= 1.0 - 0.45 * smoothstep(0.86, 0.94, abs(vAt.x));
  // Whoever it marks, sewn on in pale thread.
  vec2 q = vec2(vAt.x / 0.86, (vAt.y - 0.305) / 0.145);
  if (abs(q.x) < 1.0 && abs(q.y) < 1.0) {
    float which = floor(vWhich + 0.5);
    vec2 cell = vec2(mod(which, ${n(MARKS.across)}), floor(which / ${n(MARKS.across)}));
    vec2 uv = (cell + vec2(q.x * 0.5 + 0.5, 0.5 + q.y * 0.5)) / vec2(${n(MARKS.across)}, ${n(MARKS.up)});
    // The top two rows of the sheet are theirs.
    float there = texture2D(tMarks, vec2(uv.x, 1.0 - uv.y)).r;
    c = mix(c, vec3(0.92, 0.82, 0.62) * (0.86 + 0.14 * weave), smoothstep(0.35, 0.62, there));
  }
  vec3 up = normalize(vTurned);
  float lamp = max(0.0, dot(up, uLamp)) * lit(vWorld + up * 0.02, 0.006);
  vec3 light = uFill * 0.9 + uKey * lamp;
  c = c * light * (0.80 + 0.28 * vDrawn) + vSilk * 0.05 * vDrawn;
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

const RUG_VERTEX = /* glsl */ `
varying vec3 vAt;
void main(){
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUG_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uShut;
uniform float uDark;
uniform float uBurn;
uniform vec3 uKey;
varying vec3 vAt;
void main(){
  // Distance to the book's own foot on the ground, which is half as wide when shut.
  float left = mix(${n(-BOOK.wide - 0.09)}, 0.0, uShut);
  vec2 middle = vec2((${n(BOOK.wide + 0.09)} + left) * 0.5, ${n((BOOK.front + BOOK.back) / 2)});
  vec2 half_ = vec2((${n(BOOK.wide + 0.09)} - left) * 0.5, ${n((BOOK.front - BOOK.back) / 2 + 0.09)});
  vec2 q = vAt.xz - middle - vec2(0.10, 0.0);
  float d = length(max(abs(q) - half_, 0.0));
  float shade = 0.80 * exp(-d * 4.2) + 0.28 * exp(-d * 1.3);
  float ends = smoothstep(8.4, 5.0, abs(vAt.x)) * smoothstep(6.2, 3.6, abs(vAt.z - 0.3));
  vec3 glow = (uKey * vec3(0.20, 0.13, 0.05) * mix(0.15, 1.0, uDark) + vec3(0.55, 0.26, 0.05) * uBurn) * exp(-d * 0.75) * 0.20;
  gl_FragColor = vec4(glow * ends, shade * ends) * uReveal;
}
`;
