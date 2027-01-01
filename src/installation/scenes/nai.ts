import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Color,
  type IUniform,
  Vector3,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { type Note, pitchAt, type Song } from '../engine/songs';
import { hash, SKY_NOISE } from './callSky';
import { clamp } from './ChapterBase';

/**
 * The nai: the pan flute of Moldova, hung between two posts of the trellis.
 *
 * Twenty canes, long and low on the left, short and high on the right, bound
 * with two straps of needlework. A bird perches on it and sings, and each note
 * leaves as light through the cane that stands at its pitch. A hand on the canes
 * plays them too.
 *
 * Everything here is measured in the radius of the bird that perches on it, and
 * hangs from the line the mouths of the canes make, which is its zero.
 */
export const PIPES = 20;

/** Half the width of it, from the middle of the first cane to that of the last. */
const HALF = 1.1;
/** How far its two ends come forward of its middle. */
const CURVE = 0.24;
const CANE = (HALF / (PIPES - 1)) * 0.985;
const SHORTEST = 0.3;

/** Notes in the air at once: a whole song, and whatever a hand adds to it. */
const NOTES = 320;
const CUTS = 12;
/** Seconds the light of a note is in the air. */
const AIRBORNE = 1.9;

/** The lowest and highest anything here sings, in octaves of one hertz. */
const LOW = Math.log2(130);
const HIGH = Math.log2(9200);

const n = (value: number): string => value.toFixed(4);

export function createNaiUniforms(shared: {
  uReveal: IUniform<number>;
  uNarrow: IUniform<number>;
  uNight: IUniform<number>;
  uSunLight: IUniform<Color>;
  uAir: IUniform<Color>;
  uMist: IUniform<Color>;
  uTime: IUniform<number>;
  uAccent: IUniform<Color>;
  uSides: IUniform<number[]>;
}) {
  return {
    ...shared,
    /** Length of the longest cane. */
    uLong: { value: 1 },
    /** The song's own clock, in seconds. */
    uClock: { value: 0 },
    /** How hard each cane is sounding. */
    uGlow: { value: new Array<number>(PIPES).fill(0) },
    /** 0 where a phone is turned about: there is no post to hang it from. */
    uHung: { value: 1 },
    /** How far out the posts stand, and how far down they are to be seen. */
    uPosts: { value: [1.42, -1.6] },
  };
}

export type NaiUniforms = ReturnType<typeof createNaiUniforms>;

/** Where along the row a cane stands. A cane and a half stands between two. */
function across(cane: number): number {
  return ((cane / (PIPES - 1)) * 2 - 1) * HALF;
}

export class Nai {
  readonly object = new Group();
  /** The height of the lantern's own flame, for whatever else it lights. */
  readonly lamp = new Vector3();

  private readonly uniforms: NaiUniforms;
  private readonly when: InstancedBufferAttribute;
  private readonly kind: InstancedBufferAttribute;
  private next = 0;
  /** Every note still to come or still sounding, for the glow in the canes. */
  private readonly sounding: { slot: number; from: number; until: number; cane: number }[] = [];

  constructor(uniforms: NaiUniforms) {
    this.uniforms = uniforms;
    const wood = this.painted(POST_VERTEX, POST_FRAGMENT, true);
    const posts = new Mesh(postGeometry(), wood);
    const wires = new Mesh(cordGeometry(), this.painted(CORD_VERTEX, CORD_FRAGMENT, true));
    const canes = new Mesh(caneGeometry(), this.painted(CANE_VERTEX, CANE_FRAGMENT));
    const straps = new Mesh(strapGeometry(), this.painted(STRAP_VERTEX, STRAP_FRAGMENT));
    const leaves = new Mesh(leafGeometry(), this.painted(LEAF_VERTEX, LEAF_FRAGMENT, true));
    const lantern = new Mesh(
      new PlaneGeometry(1, 1),
      this.painted(LANTERN_VERTEX, LANTERN_FRAGMENT, true)
    );
    const halo = new Mesh(new PlaneGeometry(1, 1), this.glowing(LANTERN_VERTEX, HALO_FRAGMENT));
    halo.material.defines = { HALO: '' };

    const notes = ribbonGeometry();
    this.when = notes.getAttribute('aWhen') as InstancedBufferAttribute;
    this.kind = notes.getAttribute('aKind') as InstancedBufferAttribute;
    const ribbons = new Mesh(notes, this.glowing(RIBBON_VERTEX, RIBBON_FRAGMENT));

    [wires, posts, leaves, lantern, straps, canes, halo, ribbons].forEach((part, i) => {
      part.frustumCulled = false;
      part.renderOrder = i < 4 ? 1 : 2;
      this.object.add(part);
    });
    ribbons.renderOrder = 6;
    // Its mouths lean a little toward whoever is looking.
    this.object.rotation.x = 0.15;
  }

  private painted(vertexShader: string, fragmentShader: string, clear = false): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      transparent: clear,
    });
  }

  private glowing(vertexShader: string, fragmentShader: string): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    });
  }

  /** The cane at a place on it, in its own measure, or null if it is beside it. */
  caneAt(x: number, y: number): number | null {
    if (Math.abs(x) > HALF + 0.1 || y > 0.09) return null;
    const cane = Math.round(clamp((x / HALF + 1) / 2, 0, 1) * (PIPES - 1));
    return y < -this.long(cane) - 0.16 ? null : cane;
  }

  private long(cane: number): number {
    return SHORTEST + (this.uniforms.uLong.value - SHORTEST) * (1 - cane / (PIPES - 1)) ** 1.3;
  }

  /** Puts a whole song on the canes, from a moment of the song clock on. */
  write(song: Song, from: number): void {
    const pitches = song.notes.flatMap(note => note.hz).map(Math.log2);
    const low = Math.min(...pitches);
    const high = Math.max(...pitches);
    // Every song has its own stretch of the canes, by how high it is; and it is
    // given room there, or a dove's whole phrase would be one cane.
    const each = clamp(11 / Math.max(0.1, high - low), 3, 13);
    const half = ((high - low) / 2) * each;
    const middle = clamp(
      (((low + high) / 2 - LOW) / (HIGH - LOW)) * (PIPES - 1),
      half,
      PIPES - 1 - half
    );
    const cane = (note: Note, t: number): number =>
      Math.round(
        clamp(middle + (Math.log2(pitchAt(note, t)) - (low + high) / 2) * each, 0, PIPES - 1)
      );
    for (const note of song.notes) {
      // A voice that slides runs along the canes, and each gives its own piece.
      const steps = Math.min(8, 1 + Math.floor(note.for / 0.03));
      const beat = note.beat * note.for > 1.5 ? note.beat : 0;
      let begun = 0;
      for (let k = 1; k <= steps; k += 1) {
        const at = cane(note, (begun + 0.5) / steps);
        if (k < steps && cane(note, (k + 0.5) / steps) === at) continue;
        const piece = note.for / steps;
        this.send(
          at,
          from + note.at + begun * piece,
          (k - begun) * piece,
          note.level,
          beat,
          note.air,
          0
        );
        begun = k;
      }
    }
  }

  /** One cane, blown by a hand from a moment on: see `hold` and `release`. */
  blow(cane: number, from: number): number {
    return this.send(cane, from, 0.05, 1, 0, 0.3, 1);
  }

  /** Keeps a note that `blow` began going until now. */
  hold(slot: number, now: number): void {
    const held = this.sounding.find(one => one.slot === slot);
    if (!held) return;
    held.until = now;
    this.when.setY(slot, Math.max(0.05, now - held.from));
    this.when.needsUpdate = true;
  }

  private send(
    cane: number,
    from: number,
    seconds: number,
    level: number,
    beat: number,
    air: number,
    hand: number
  ): number {
    const slot = this.next;
    this.next = (slot + 1) % NOTES;
    const old = this.sounding.findIndex(one => one.slot === slot);
    if (old >= 0) this.sounding.splice(old, 1);
    this.when.setXYZW(slot, from, seconds, level, beat);
    this.kind.setXYZ(slot, air, hand, across(cane));
    this.sounding.push({ slot, from, until: from + seconds, cane });
    this.when.needsUpdate = true;
    this.kind.needsUpdate = true;
    return slot;
  }

  /** Everything not yet sung is not going to be. */
  hush(now: number): void {
    for (let i = this.sounding.length - 1; i >= 0; i -= 1) {
      const { slot, from } = this.sounding[i];
      if (from <= now) continue;
      this.when.setX(slot, 1e6);
      this.sounding.splice(i, 1);
    }
    this.when.needsUpdate = true;
  }

  update(now: number, delta: number): void {
    const glow = this.uniforms.uGlow.value;
    for (let i = 0; i < PIPES; i += 1) glow[i] *= Math.exp(-4.5 * delta);
    for (let i = this.sounding.length - 1; i >= 0; i -= 1) {
      const { slot, from, until, cane } = this.sounding[i];
      if (now < from) continue;
      glow[cane] = Math.max(glow[cane], this.when.getZ(slot));
      if (now > until + 0.02) this.sounding.splice(i, 1);
    }
    this.uniforms.uClock.value = now;
    this.lamp.set(this.uniforms.uPosts.value[0], LANTERN.y, LANTERN.z);
  }
}

// ---------------------------------------------------------------- geometry --

function copies(shape: BufferGeometry, count: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(shape.getIndex());
  for (const name of Object.keys(shape.attributes))
    geometry.setAttribute(name, shape.getAttribute(name));
  geometry.instanceCount = count;
  return geometry;
}

function caneGeometry(): InstancedBufferGeometry {
  const shape = new CylinderGeometry(1, 1, 1, 14, 24);
  shape.translate(0, -0.5, 0);
  const geometry = copies(shape, PIPES);
  geometry.setAttribute(
    'aCane',
    new InstancedBufferAttribute(
      Float32Array.from({ length: PIPES }, (_, i) => i),
      1
    )
  );
  return geometry;
}

/** The two straps, each a band across all the canes: x is along, y is up it. */
function strapGeometry(): InstancedBufferGeometry {
  const geometry = copies(new PlaneGeometry(1, 1, PIPES * 6, 3), 2);
  geometry.setAttribute('aStrap', new InstancedBufferAttribute(Float32Array.from([0, 1]), 1));
  return geometry;
}

function postGeometry(): InstancedBufferGeometry {
  const geometry = copies(new CylinderGeometry(1, 1.16, 1, 12, 14), 2);
  geometry.setAttribute('aSide', new InstancedBufferAttribute(Float32Array.from([-1, 1]), 1));
  return geometry;
}

/** Trellis wire, and the two cords it hangs by. */
const CORDS = 5;
function cordGeometry(): InstancedBufferGeometry {
  const geometry = copies(new PlaneGeometry(1, 1, 40, 1), CORDS);
  geometry.setAttribute(
    'aCord',
    new InstancedBufferAttribute(
      Float32Array.from({ length: CORDS }, (_, i) => i),
      1
    )
  );
  return geometry;
}

/** The vine that has been trained up the two posts and along the wire. */
const LEAVES = 92;
function leafGeometry(): InstancedBufferGeometry {
  const geometry = copies(new PlaneGeometry(1, 1, 4, 4), LEAVES);
  const hung = new Float32Array(LEAVES * 4);
  const own = new Float32Array(LEAVES * 4);
  for (let i = 0; i < LEAVES; i += 1) {
    const side = i % 2 ? 1 : -1;
    // Two leaves in three on the post, the others out along the wire from it.
    const out = i % 3 === 0;
    const t = hash(i * 3.17);
    hung.set([side, out ? 1 : 0, t, hash(i * 7.7)], i * 4);
    own.set([hash(i * 1.3), hash(i * 2.9), hash(i * 5.3), hash(i * 8.1)], i * 4);
  }
  geometry.setAttribute('aHung', new InstancedBufferAttribute(hung, 4));
  geometry.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
  return geometry;
}

function ribbonGeometry(): InstancedBufferGeometry {
  const strip = new BufferGeometry();
  const place: number[] = [];
  const index: number[] = [];
  for (let c = 0; c <= CUTS; c += 1) {
    place.push(c / CUTS, -1, 0, c / CUTS, 1, 0);
    if (c < CUTS) index.push(c * 2, c * 2 + 1, c * 2 + 2, c * 2 + 2, c * 2 + 1, c * 2 + 3);
  }
  strip.setAttribute('position', new BufferAttribute(Float32Array.from(place), 3));
  strip.setIndex(index);
  const geometry = copies(strip, NOTES);
  for (const [name, size] of [
    ['aWhen', 4],
    ['aKind', 3],
  ] as const) {
    const values = new InstancedBufferAttribute(new Float32Array(NOTES * size), size);
    values.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, values);
  }
  const when = geometry.getAttribute('aWhen') as InstancedBufferAttribute;
  for (let i = 0; i < NOTES; i += 1) when.setX(i, 1e6);
  return geometry;
}

// ----------------------------------------------------------------- shaders --

/** Where the lantern hangs, out from the middle by as much as the right post. */
const LANTERN = { y: -0.3, z: 0.34, tall: 0.5 };

const SHAPE = /* glsl */ `
uniform float uTime;
uniform float uLong;
uniform float uHung;
uniform float uNarrow;
uniform float uPosts[2];
/** Width, lowest point seen, and how far the whole thing swings. */
float bow(float x){ float t = x / ${n(HALF)}; return ${n(CURVE)} * t * t; }
float longOf(float cane){
  return ${n(SHORTEST)} + (uLong - ${n(SHORTEST)}) * pow(max(0.0, 1.0 - cane / ${n(PIPES - 1)}), 1.3);
}
float caneOf(float x){ return (x / ${n(HALF)} + 1.0) * 0.5 * ${n(PIPES - 1)}; }
/** It hangs by two cords, and there is always a little air. */
vec3 swing(vec3 p){
  float a = sin(uTime * 0.53) * 0.012 * uHung;
  float y = p.y - 0.62;
  return vec3(p.x - y * a, p.y + p.x * a, p.z + y * sin(uTime * 0.71 + 1.0) * 0.016 * uHung);
}
`;

/** What the hour and the lantern throw on a thing that stands here. */
const LIT = /* glsl */ `
uniform float uReveal;
uniform float uNight;
uniform vec3 uAir;
uniform vec3 uMist;
uniform vec3 uSunLight;
const vec3 KEY = normalize(vec3(-0.50, 0.62, 0.60));
vec3 lit(vec3 tone, vec3 nrm, vec3 at, float posts){
  float key = max(0.0, dot(nrm, KEY));
  float sky = 0.5 + 0.5 * nrm.y;
  vec3 c = tone * uAir * (0.13 + 0.11 * sky + 0.64 * key) * (1.0 - 0.45 * uNight);
  // The low sun is behind all of it, and finds the edges.
  c += tone * uSunLight * pow(1.0 - abs(nrm.z), 2.5) * 0.6;
  // At night somebody has hung a lantern on the post.
  vec3 to = vec3(posts - 0.10, ${n(LANTERN.y)}, 0.75) - at;
  float far = length(to);
  c += tone * vec3(1.18, 0.64, 0.27) * uNight * (0.18 + 0.82 * max(0.0, dot(nrm, to / far))) / (1.0 + 0.42 * far * far);
  return c;
}
`;

/** Nothing of it under the words, which on a wall stand to the left of it. */
const CLEAR = /* glsl */ `
uniform float uSides[2];
float clear(vec2 screen, float narrow){
  float left = smoothstep(uSides[0] + 0.05, uSides[0] - 0.08, screen.x) * smoothstep(0.72, 0.35, screen.y);
  return 1.0 - max(left, smoothstep(uSides[1] - 0.06, uSides[1] + 0.08, screen.x)) * (1.0 - narrow);
}
`;

const CANE_VERTEX = /* glsl */ `
attribute float aCane;
uniform float uGlow[${PIPES}];
varying vec3 vNormal_;
varying vec3 vAt;
varying vec3 vCane;
varying vec3 vPlace;
varying float vGlow;
${SHAPE}
void main(){
  float long_ = longOf(aCane);
  float x = (aCane / ${n(PIPES - 1)} * 2.0 - 1.0) * ${n(HALF)};
  float down = -position.y * long_;
  // Where a leaf grew the cane is a little thicker.
  float joint = abs(fract(down / 0.235 + aCane * 0.37) - 0.5) * 0.235;
  float thick = ${n(CANE)} * (1.0 + 0.07 * smoothstep(0.022, 0.0, joint) - 0.05 * smoothstep(0.05, 0.0, down));
  vec3 p = vec3(x + position.x * thick, position.y * long_, bow(x) + position.z * thick);
  vNormal_ = normalize(normal);
  vAt = position;
  vCane = vec3(aCane, down, long_);
  vGlow = uGlow[int(aCane + 0.5)];
  vPlace = p;
  vec3 hung = swing(p);
  vNormal_ = normalize(mat3(modelMatrix) * vNormal_);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(hung, 1.0);
}
`;

const CANE_FRAGMENT = /* glsl */ `
uniform float uPosts[2];
varying vec3 vNormal_;
varying vec3 vAt;
varying vec3 vCane;
varying vec3 vPlace;
varying float vGlow;
${SKY_NOISE}
${LIT}
void main(){
  float own = hash21(vec2(vCane.x, 3.0));
  float turn = atan(vAt.x, vAt.z);
  float fibre = ring(vec2(turn * 9.0 + vCane.x * 7.0 + 40.0, vCane.y * 2.2), 512.0) * 0.6
              + ring(vec2(turn * 22.0 + vCane.x * 3.0 + 90.0, vCane.y * 7.0), 512.0) * 0.4;
  vec3 honey = mix(vec3(0.43, 0.245, 0.085), vec3(0.72, 0.505, 0.215), 0.25 + 0.55 * own);
  vec3 tone = honey * (0.66 + 0.62 * fibre);
  float joint = abs(fract(vCane.y / 0.235 + vCane.x * 0.37) - 0.5) * 0.235;
  tone = mix(tone, vec3(0.16, 0.075, 0.028), smoothstep(0.012, 0.003, joint) * 0.85);
  tone = mix(tone, tone * 1.35, smoothstep(0.026, 0.016, joint) * smoothstep(0.010, 0.016, joint));
  // Smoked over a fire when it was cut, and worn pale at the lip.
  float smoke = ring(vec2(vCane.x * 1.7 + 11.0, vCane.y * 5.0 + own * 30.0), 512.0);
  tone *= mix(1.0, 0.52, smoothstep(0.58, 0.82, smoke) * 0.75);
  tone = mix(tone, vec3(0.80, 0.62, 0.36), smoothstep(0.055, 0.0, vCane.y) * 0.55);
  // Closed with wax at its foot.
  tone = mix(tone, vec3(0.20, 0.085, 0.03), smoothstep(0.035, 0.0, vCane.z - vCane.y));

  vec3 nrm = normalize(vNormal_);
  vec3 c = lit(tone, nrm, vPlace, uPosts[0]);
  // Oiled: one clean light down the length of every cane.
  float gloss = pow(max(0.0, dot(nrm, normalize(KEY + vec3(0.0, 0.0, 1.0)))), 34.0);
  c += (uAir * vec3(0.26, 0.23, 0.18) * (1.0 - 0.7 * uNight) + vec3(0.16, 0.10, 0.05) * uNight) * gloss * (0.6 + 0.6 * fibre);
  // It stands close against its neighbours.
  c *= 0.50 + 0.50 * smoothstep(0.0, 0.62, vAt.z + 0.25);

  vec3 breath = vec3(0.95, 0.50, 0.17);
  if (vAt.y > -0.0005 && length(vAt.xz) < 0.999 && abs(nrm.y) > 0.6) {
    // Looking into the mouth of it.
    float r = length(vAt.xz);
    vec3 cut = lit(vec3(0.74, 0.55, 0.30), vec3(0.0, 0.8, 0.6), vPlace, uPosts[0]);
    vec3 dark = vec3(0.022, 0.011, 0.007) + breath * vGlow * (1.5 - 0.7 * r);
    c = mix(dark, cut, smoothstep(0.70, 0.78, r));
  }
  c += breath * vGlow * (exp(-vCane.y * 9.0) * 0.40 + 0.07) * (0.5 + 0.7 * fibre);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

const STRAP_VERTEX = /* glsl */ `
attribute float aStrap;
varying vec2 vOn;
varying vec3 vPlace;
varying vec3 vNormal_;
varying float vStrap;
${SHAPE}
void main(){
  float x = position.x * 2.0 * ${n(HALF + CANE * 1.5)};
  float cane = clamp(caneOf(x), 0.0, ${n(PIPES - 1)});
  // It gives a little between the canes: they are round, and it is cloth.
  float over = cos(caneOf(x) * 6.2831853);
  float tall = mix(0.150, 0.085, aStrap);
  // One straight across near the top, and one that follows the feet.
  float y = mix(-0.205, -longOf(cane) * 0.80, aStrap);
  y -= 0.02 * aStrap;
  float z = bow(x) + ${n(CANE)} * (1.10 + 0.10 * over) + 0.004;
  vec3 p = vec3(x, y + position.y * tall, z);
  vOn = vec2(x, position.y);
  vStrap = aStrap;
  vPlace = p;
  float lean = 2.0 * ${n(CURVE)} * x / ${n(HALF * HALF)};
  vNormal_ = normalize(vec3(-lean - sin(caneOf(x) * 6.2831853) * 0.34, 0.05, 1.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(swing(p), 1.0);
}
`;

const STRAP_FRAGMENT = /* glsl */ `
uniform float uPosts[2];
varying vec2 vOn;
varying vec3 vPlace;
varying vec3 vNormal_;
varying float vStrap;
${SKY_NOISE}
${LIT}
void main(){
  // Counted thread, as on a blouse from the valley: every edge runs in steps.
  float tall = mix(0.150, 0.085, vStrap);
  float unit = tall / mix(19.0, 11.0, vStrap);
  vec2 st = floor(vec2(vOn.x, vOn.y * tall) / unit + 0.5);
  vec2 in_ = fract(vec2(vOn.x, vOn.y * tall) / unit + 0.5) - 0.5;
  float up = abs(st.y);
  vec3 linen = vec3(0.78, 0.71, 0.58);
  vec3 red = vec3(0.50, 0.030, 0.050);
  vec3 black = vec3(0.045, 0.030, 0.034);
  vec3 gold = vec3(0.72, 0.42, 0.10);
  vec3 tone = linen;
  if (vStrap < 0.5) {
    float cell = mod(st.x + 8.0, 16.0) - 8.0;
    float d = abs(cell) + up;
    if (d < 7.5) tone = red;
    if (d < 5.5) tone = linen;
    if (d < 4.5) tone = black;
    if (d < 2.5) tone = gold;
    if (d < 0.5) tone = red;
    float corner = 8.0 - abs(cell) + (7.0 - up);
    if (corner < 3.5) tone = black;
    if (corner < 1.5) tone = gold;
    if (up > 7.5) tone = mod(st.x, 4.0) < 1.5 ? red : black;
  } else {
    float cell = mod(st.x + 4.0, 8.0) - 4.0;
    float d = abs(cell) + up;
    if (d < 3.5) tone = black;
    if (d < 1.5) tone = gold;
    if (up > 3.5) tone = red;
  }
  // Each stitch is a small cross, and stands up from the cloth.
  float stitch = 1.0 - smoothstep(0.05, 0.42, min(abs(in_.x - in_.y), abs(in_.x + in_.y)));
  float fine = smoothstep(0.55, 0.20, fwidth(vOn.x) / unit);
  tone *= mix(0.92, 0.66 + 0.50 * stitch, fine);
  tone *= 0.84 + 0.30 * ring(vOn * vec2(7.0, 3.0) + 50.0, 512.0);
  vec3 c = lit(tone, normalize(vNormal_), vPlace, uPosts[0]);
  c *= 1.0 - 0.35 * smoothstep(0.42, 0.5, abs(vOn.y));
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;

const POST_VERTEX = /* glsl */ `
attribute float aSide;
varying vec3 vNormal_;
varying vec3 vPlace;
varying vec2 vOn;
varying float vSide;
varying float vShow;
${SHAPE}
${CLEAR}
void main(){
  float head = aSide < 0.0 ? 0.66 : 0.76;
  float y = mix(-5.2, head, position.y + 0.5);
  float a = atan(position.z, position.x);
  // Split oak, not a pipe.
  float knot = sin(y * 5.0 + aSide * 3.0) * 0.05 + sin(a * 3.0 + aSide * 2.0 + y * 0.8) * 0.07;
  float thick = 0.092 * (1.0 + knot) * (1.0 + 0.03 * max(0.0, -y));
  vec3 p = vec3(aSide * uPosts[0] + position.x * thick + 0.012 * sin(y * 2.0 + aSide), y, -0.16 + position.z * thick);
  vNormal_ = normalize(normal);
  vPlace = p;
  vOn = vec2(a, head - y);
  vSide = aSide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  // Down into the leaves, not down to a cut edge.
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow) * uHung * smoothstep(uPosts[1], uPosts[1] + 0.55, y);
}
`;

const POST_FRAGMENT = /* glsl */ `
uniform float uPosts[2];
varying vec3 vNormal_;
varying vec3 vPlace;
varying vec2 vOn;
varying float vSide;
varying float vShow;
${SKY_NOISE}
${LIT}
void main(){
  float grain = ring(vec2(vOn.x * 6.0 + vSide * 9.0 + 60.0, vOn.y * 2.4 + 10.0), 512.0) * 0.55
              + ring(vec2(vOn.x * 17.0 + 30.0, vOn.y * 5.0 + 80.0), 512.0) * 0.45;
  float split = smoothstep(0.42, 0.30, ring(vec2(vOn.x * 4.0 + vSide * 5.0 + 20.0, vOn.y * 0.8 + 40.0), 512.0));
  vec3 tone = mix(vec3(0.085, 0.058, 0.042), vec3(0.37, 0.285, 0.20), grain * grain * 1.3);
  tone *= 1.0 - 0.65 * split * smoothstep(0.35, 0.65, grain);
  vec3 nrm = normalize(vNormal_ + vec3(0.0, 0.0, (grain - 0.5) * 0.5));
  vec3 c = lit(tone, nrm, vPlace, uPosts[0]);
  c = mix(c, lit(vec3(0.46, 0.37, 0.26), vec3(0.0, 0.8, 0.6), vPlace, uPosts[0]), step(0.9, vNormal_.y));
  float a = vShow * uReveal;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}
`;

const CORD_VERTEX = /* glsl */ `
attribute float aCord;
varying vec2 vOn;
varying vec3 vPlace;
varying float vKind;
varying float vShow;
${SHAPE}
${CLEAR}
/** 0 to 2 are the wires of the trellis; 3 and 4 are what it hangs by. */
vec3 cord(float t){
  float x = (t - 0.5) * 2.0;
  if (aCord < 2.5) {
    float y = aCord < 0.5 ? 0.56 : aCord < 1.5 ? -0.46 : -1.34;
    float over = abs(x * 9.0) / uPosts[0];
    float sag = over < 1.0 ? -0.045 * (1.0 - over * over) : -0.03 * sin((over - 1.0) * 1.6);
    return vec3(x * 9.0, y + sag, -0.16);
  }
  float side = aCord < 3.5 ? -1.0 : 1.0;
  vec3 from = vec3(side * ${n(HALF * 0.9)}, 0.53, -0.16);
  vec3 to = swing(vec3(side * ${n(HALF * 0.9)}, -0.16, bow(${n(HALF * 0.9)}) + ${n(CANE)}));
  return mix(from, to, t) + vec3(side * 0.02, 0.0, 0.03) * sin(t * 3.14159);
}
void main(){
  float t = uv.x;
  vec3 p = cord(t);
  vec3 q = cord(t + 0.004) - p;
  vec2 across = normalize(vec2(-q.y, q.x));
  float thick = aCord < 2.5 ? 0.0085 : 0.016;
  p.xy += across * position.y * 2.0 * thick;
  vOn = vec2(t, position.y * 2.0);
  vKind = step(2.5, aCord);
  vPlace = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow) * uHung;
  if (aCord > 1.5 && aCord < 2.5) vShow *= 1.0 - uNarrow;
}
`;

const CORD_FRAGMENT = /* glsl */ `
uniform float uPosts[2];
varying vec2 vOn;
varying vec3 vPlace;
varying float vKind;
varying float vShow;
${LIT}
void main(){
  float twist = 0.5 + 0.5 * sin(vOn.x * 210.0 + vOn.y * 3.0);
  vec3 tone = mix(vec3(0.44, 0.42, 0.40), vec3(0.50, 0.38, 0.23) * (0.6 + 0.6 * twist), vKind);
  vec3 nrm = normalize(vec3(-0.15, vOn.y * 0.9, sqrt(max(0.0, 1.0 - vOn.y * vOn.y * 0.8))));
  vec3 c = lit(tone, nrm, vPlace, uPosts[0]);
  float a = smoothstep(1.0, 0.55, abs(vOn.y)) * vShow * uReveal;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}
`;

const LEAF_VERTEX = /* glsl */ `
attribute vec4 aHung;
attribute vec4 aOwn;
varying vec2 vLeaf;
varying vec3 vNormal_;
varying vec3 vPlace;
varying vec4 vOwn;
varying float vShow;
${SHAPE}
${CLEAR}
void main(){
  float side = aHung.x;
  // Up the post and thickest at its head; or out along the wire, thinning.
  float up = mix(0.72, -1.05, pow(aHung.z, 1.5));
  vec3 at = vec3(side * uPosts[0], up, -0.05);
  vec3 out_ = vec3(side * (0.35 + aOwn.x * 0.5) * (aOwn.y > 0.42 ? 1.0 : -0.8), 0.25, 0.85);
  if (aHung.y > 0.5) {
    float run = aHung.z * aHung.z * (aHung.w > 0.45 ? (side > 0.0 ? -0.34 : -0.62) : 0.70);
    at = vec3(side * (uPosts[0] + run), 0.56, -0.10);
    out_ = vec3(side * run, 0.1, 1.0);
  }
  out_ = normalize(out_);
  at += vec3((aOwn.x - 0.5) * 0.20, (aOwn.y - 0.5) * 0.14, 0.02 + aOwn.z * 0.13);

  float gust = 0.5 + 0.5 * sin(uTime * 0.7 + at.x * 2.0);
  float shiver = sin(uTime * (2.0 + aOwn.y * 2.2) + aOwn.z * 40.0) * (0.04 + 0.11 * gust);
  vec3 nrm = normalize(out_ + vec3(0.0, 0.42, 0.25) + (aOwn.xyz - 0.5) * 1.25 + shiver);
  vec3 hang = normalize(vec3(side * (aOwn.w - 0.4) * 0.9, -1.0, 0.1));
  hang = normalize(hang - nrm * dot(hang, nrm));
  vec3 wide = cross(hang, nrm);
  float size = 0.115 + 0.085 * aOwn.w;
  vec2 q = position.xy * 2.0;
  // Cupped along the midrib.
  vec3 p = at + (wide * q.x - hang * (q.y - 0.75) + nrm * (q.x * q.x * 0.26 - 0.08)) * size;
  vLeaf = q;
  vNormal_ = normalize(nrm - wide * q.x * 0.45);
  vOwn = aOwn;
  vPlace = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow) * uHung * smoothstep(uPosts[1], uPosts[1] + 0.4, at.y);
}
`;

const LEAF_FRAGMENT = /* glsl */ `
uniform float uPosts[2];
varying vec2 vLeaf;
varying vec3 vNormal_;
varying vec3 vPlace;
varying vec4 vOwn;
varying float vShow;
${SKY_NOISE}
${LIT}
void main(){
  // A vine leaf: five lobes about the stalk, toothed, with a notch where it joins.
  vec2 p = vLeaf - vec2(0.0, 0.30);
  float a = atan(p.x, -p.y);
  float r = length(p);
  float turn = abs(a) / 3.14159;
  float lobes = 0.60 + 0.24 * pow(abs(cos(a * 2.5)), 0.7) + 0.12 * (1.0 - turn) - 0.62 * smoothstep(0.86, 1.0, turn);
  float edge = lobes - abs(fract(a * 5.4 + 0.5) - 0.5) * 0.13 - r;
  if (edge < 0.0 || vShow < 0.01) discard;
  float rib = abs(sin(a * 2.5)) * r;
  float vein = smoothstep(0.045, 0.012, rib) * smoothstep(0.92, 0.2, r);
  float blot = ring(p * 3.1 + vOwn.xy * 60.0 + 20.0, 512.0);
  vec3 green = mix(vec3(0.040, 0.130, 0.040), vec3(0.180, 0.330, 0.060), vOwn.w * 0.6 + blot * 0.4);
  float old = smoothstep(0.74, 0.95, vOwn.y) * smoothstep(0.34, 0.02, edge + (blot - 0.5) * 0.3);
  green = mix(green, vec3(0.56, 0.25, 0.05), old * 0.85);
  green = mix(green, green * 1.5 + vec3(0.04, 0.06, 0.015), vein);
  vec3 nrm = normalize(vNormal_) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 c = lit(green, nrm, vPlace, uPosts[0]);
  // The low sun is on the far side of the vine and comes through.
  c += uSunLight * green * vec3(1.5, 1.5, 0.5) * 0.20 * (1.0 - 0.5 * vein);
  gl_FragColor = vec4(c, vShow * uReveal);
}
`;

const LANTERN_VERTEX = /* glsl */ `
varying vec2 vOn;
varying float vShow;
${SHAPE}
${CLEAR}
void main(){
  vOn = position.xy * 2.0;
  float a = sin(uTime * 0.62 + 2.0) * 0.045;
#ifdef HALO
  vec2 size = vec2(2.3);
#else
  vec2 size = vec2(${n(LANTERN.tall * 0.62)}, ${n(LANTERN.tall)});
#endif
  vec2 q = position.xy * size + vec2(0.0, ${n(-LANTERN.tall * 0.5)});
  q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
#ifdef HALO
  q = position.xy * size + vec2(0.0, ${n(-LANTERN.tall * 0.58)});
#endif
  vec3 p = vec3(uPosts[0] - 0.02, ${n(LANTERN.y + LANTERN.tall * 0.5)}, ${n(LANTERN.z)}) + vec3(q, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow) * uHung;
}
`;

const LANTERN_FRAGMENT = /* glsl */ `
varying vec2 vOn;
varying float vShow;
${SKY_NOISE}
${LIT}
uniform float uTime;
float slab(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return max(d.x, d.y); }
void main(){
  vec2 p = vOn * vec2(0.62, 1.0);
  float soft = fwidth(p.y) * 1.2;
  // Ring, cowl, cage and foot; and the glass inside the cage.
  float iron = abs(length(p - vec2(0.0, 0.84)) - 0.115) - 0.022;
  iron = min(iron, max(abs(p.x) - (0.075 + (0.70 - p.y) * 0.95), abs(p.y - 0.575) - 0.125));
  iron = min(iron, slab(p, vec2(0.0, 0.435), vec2(0.36, 0.030)));
  iron = min(iron, slab(p, vec2(0.0, -0.66), vec2(0.37, 0.055)));
  iron = min(iron, slab(p, vec2(0.0, -0.76), vec2(0.28, 0.055)));
  float bulge = 0.265 + 0.055 * cos(p.y * 2.3 + 0.3);
  iron = min(iron, max(abs(abs(p.x) - bulge - 0.02) - 0.016, abs(p.y + 0.11) - 0.55));
  iron = min(iron, slab(p, vec2(0.0, -0.11), vec2(bulge + 0.03, 0.014)));
  float glass = max(abs(p.x) - bulge, abs(p.y + 0.11) - 0.53);
  float solid = smoothstep(soft, -soft, iron);
  float pane = smoothstep(soft, -soft, glass);
  float on = uNight;
  float shake = 0.9 + 0.1 * sin(uTime * 9.0) * sin(uTime * 5.3);
  vec2 f = (p - vec2(0.008 * sin(uTime * 7.0), -0.30)) / vec2(0.085, 0.23);
  f.x *= 1.0 + max(0.0, f.y) * 1.1;
  float flame = smoothstep(1.0, 0.35, length(f)) * on * shake;
  vec3 c = uAir * vec3(0.10, 0.12, 0.13) * (0.5 + 0.8 * smoothstep(0.1, -0.2, abs(p.x + 0.13)));
  c += vec3(0.85, 0.36, 0.10) * on * exp(-length(p - vec2(0.0, -0.22)) * 3.4) * shake;
  c = mix(c, vec3(1.5, 1.0, 0.46), flame);
  float rust = ring(p * 9.0 + 20.0, 512.0);
  vec3 metal = mix(vec3(0.060, 0.055, 0.058), vec3(0.17, 0.085, 0.045), rust * rust) * (uAir * 1.2 + vec3(1.2, 0.6, 0.25) * on * 0.5);
  metal += uAir * 0.10 * smoothstep(-0.05, -0.30, p.x);
  c = mix(c, metal, solid);
  float a = max(solid, pane * (0.42 + 0.58 * on)) * vShow * uReveal;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}
`;

const HALO_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uNight;
uniform float uTime;
varying vec2 vOn;
varying float vShow;
void main(){
  float d = length(vOn);
  float a = (exp(-d * 7.0) * 0.26 + exp(-d * 2.6) * 0.09) * smoothstep(1.0, 0.5, d);
  a *= 0.93 + 0.07 * sin(uTime * 9.0) * sin(uTime * 5.3);
  gl_FragColor = vec4(vec3(1.0, 0.50, 0.17) * a * uNight * vShow * uReveal, 1.0);
}
`;

const RIBBON_VERTEX = /* glsl */ `
attribute vec4 aWhen;
attribute vec3 aKind;
uniform float uClock;
varying float vSide;
varying float vAge;
varying vec2 vAlong;
varying vec4 vNote;
${SHAPE}
/** Where the breath that left at \`u\` along the note has got to by now. */
vec4 breath(float u, float long_){
  float age = max(0.0, uClock - (aWhen.x + u * long_));
  float x = aKind.z;
  // It fans out as it goes up, round whoever is singing, and the air takes it.
  float out_ = x * (1.0 + 0.22 * age) + sign(x) * 0.16 * smoothstep(0.1, 1.0, age);
  float sway = (sin(age * 2.3 - uTime * 0.9 + x * 4.0) + 0.5 * sin(age * 4.1 + x * 9.0)) * 0.030 * age;
  return vec4(out_ + sway, 0.012 + age * 0.98, bow(x) - 0.10 - 0.16 * age, age);
}
void main(){
  // The shortest chirp is still a spark one can see.
  float long_ = max(aWhen.y, 0.075);
  float u = position.x;
  vec4 here = breath(u, long_);
  vec2 along = breath(u - 0.02, long_).xy - breath(u + 0.02, long_).xy;
  vec2 across_ = length(along) < 1e-5 ? vec2(1.0, 0.0) : normalize(vec2(along.y, -along.x));
  // A note opens and closes, and a breath spreads.
  float body = 0.35 + 0.65 * sin(3.14159 * clamp(u * 1.2 + 0.08, 0.0, 1.0));
  float thick = (0.022 + 0.014 * aWhen.z + 0.016 * aKind.x) * body * (1.0 + 0.7 * here.w);
  vec3 p = swing(vec3(here.xy + across_ * position.y * thick, here.z));
  vSide = position.y;
  vAge = here.w;
  vAlong = vec2(u, u * aWhen.y);
  vNote = vec4(aWhen.z, aWhen.w, aKind.x, aKind.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  if (uClock < aWhen.x || uClock > aWhen.x + long_ + ${n(AIRBORNE)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const RIBBON_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform vec3 uAccent;
varying float vSide;
varying float vAge;
varying vec2 vAlong;
varying vec4 vNote;
void main(){
  float edge = exp(-vSide * vSide * 3.4) - 0.033;
  float pulse = vNote.y > 0.0 ? 0.40 + 0.60 * smoothstep(0.2, 0.7, 0.5 + 0.5 * cos(vAlong.y * min(vNote.y, 13.0) * 6.2831853)) : 1.0;
  float young = exp(-vAge * 2.6);
  vec3 hot = vec3(1.0, 0.72, 0.36);
  vec3 c = mix(mix(uAccent, hot, 0.25), hot, young);
  c = mix(c, mix(vec3(0.72, 0.84, 1.0), hot, 0.35 * young), vNote.w * 0.75);
  float shine = (0.34 + 0.62 * young) * smoothstep(${n(AIRBORNE)}, 0.55, vAge) * (0.5 + 0.5 * vNote.x) * (1.0 - 0.35 * vNote.z);
  gl_FragColor = vec4(c * shine * edge * pulse * uReveal, 1.0);
}
`;
