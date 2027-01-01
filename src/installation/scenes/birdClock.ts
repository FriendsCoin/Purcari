import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { atlas, maxHourly, points } from '../data/atlas';
import { ADDITIVE } from '../engine/blending';
import { POINT_SIZE, SPRITE } from '../engine/glsl';
import { color, PALETTE } from '../engine/palette';
import { clamp } from './ChapterBase';
import { hash } from './callSky';
import { LAND, type LandUniforms } from './chorusLand';

/**
 * The clock of birds: twenty-four vineyard posts in a ring, one to an hour, with
 * trellis wire strung between them and the whole survey sitting on the wire.
 *
 * Everything here is placed by an hour and by nothing else. The vertex shaders
 * turn that hour into a place on the ring from one number, `uNow`, so turning
 * the day costs the same whether it is a bird, a wire or a post that turns.
 */

/** Radius of the ring. */
export const RING = 7;

/** The lowest wire: just clear of the leaves. */
const LOW_WIRE = LAND.vine + 0.14;

/** Wire to wire. */
const WIRE = 0.125;

/** Width of a small bird on a wire. */
const SMALL = 0.17;

/** Height of a post, by how many voices its hour has. */
export function postOf(hour: number): number {
  return 1.72 + 1.75 * (atlas.hourly[hour] / maxHourly);
}

/** Height of the top wire at any moment: from post to post, in straight runs. */
export function wireAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const a = Math.floor(h);
  return postOf(a) + (postOf((a + 1) % 24) - postOf(a)) * (h - a);
}

/** How much more of the ring the hour in front is given than the ones behind. */
const SWELL = 0.2;

/** Where on the ring an hour stands while `now` faces the visitor. */
export function ringPoint(hour: number, now: number, out: Vector3): Vector3 {
  const off = ((((hour - now + 12) % 24) + 24) % 24) - 12;
  const turn = ((off * (1 + SWELL * Math.exp((-off * off) / 6))) / 24) * Math.PI * 2;
  return out.set(Math.sin(turn) * RING, 0, (Math.cos(turn) - 1) * RING);
}

export function createClockUniforms(land: LandUniforms, sunrise: number, sunset: number) {
  return {
    uTime: { value: 0 },
    uReveal: land.uReveal,
    uNarrow: land.uNarrow,
    uNight: land.uNight,
    uSunLight: land.uSunLight,
    /** Which way the visitor's near sky is lit from, and its colour. */
    uAir: { value: new Color(1, 1, 1) },
    uMist: { value: new Color() },
    /** The hour facing the visitor. */
    uNow: { value: 0 },
    /** Middle of the flock that is up, and how far it spreads. */
    uFlock: { value: new Vector3() },
    uSpread: { value: new Vector3(2.4, 0.9, 1.5) },
    uVoice: { value: 0 },
    /** On an upright frame: how far up the type comes, from the middle. */
    uFoot: { value: -0.24 },
    uGold: { value: color(PALETTE.gold) },
    uSunrise: { value: sunrise },
    uSunset: { value: sunset },
    uHalfHeight: { value: 540 },
  };
}

export type ClockUniforms = ReturnType<typeof createClockUniforms>;

// ---------------------------------------------------------------- the flock --

export interface Flock {
  object: Points;
  /** Gilds, within one hour, the detections of one species. */
  gild(hour: number, species: number): void;
}

/** The recorders woke on the hour and listened for this many minutes. */
const LISTENED = 10;

/**
 * Every detection as a small bird on the wire. A stretch of wire is the hour as
 * the recorders had it: they listened for the first ten minutes of each, so the
 * ten minutes are what is strung out round the post, and each bird sits at its
 * own. The wires fill evenly up to the top one, whose height is the hour's own
 * count: the ring is a histogram, and it is made of nothing but the record.
 */
export function createFlock(uniforms: ClockUniforms): Flock {
  const count = points.voices;
  const seat = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  const gilt = new Float32Array(count);

  const along = Float32Array.from({ length: count }, (_, i) => {
    const minute = points.minute[i];
    const into = Math.min(1, ((minute % 60) + hash(i * 3.7)) / LISTENED);
    return Math.floor(minute / 60) + (into - 0.5) * 0.92;
  });
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => along[a] - along[b]);
  const last: number[] = [];
  for (const i of order) {
    const rows = Math.max(1, Math.floor((wireAt(along[i]) - LOW_WIRE - 0.04) / WIRE));
    // The wire that has been empty longest, or nearly: nobody sits on anybody.
    let row = 0;
    let least = Infinity;
    for (let r = 0; r < rows; r += 1) {
      const wait = (last[r] ?? -1) + hash(i * 7.3 + r) * 0.05;
      if (wait < least) {
        least = wait;
        row = r;
      }
    }
    last[row] = along[i];
    seat.set([along[i], LOW_WIRE + row * WIRE, Math.floor(points.minute[i] / 60)], i * 3);
    seed.set([hash(i * 1.93), hash(i * 5.31), hash(i * 9.77)], i * 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeat', new BufferAttribute(seat, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 3));
  const gold = new BufferAttribute(gilt, 1);
  geometry.setAttribute('aGilt', gold);

  const object = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: FLOCK_VERTEX,
      fragmentShader: FLOCK_FRAGMENT,
      transparent: true,
      depthWrite: false,
    })
  );
  object.frustumCulled = false;
  object.renderOrder = 3;

  return {
    object,
    gild(hour, species) {
      for (let i = 0; i < count; i += 1)
        if (Math.floor(points.minute[i] / 60) === hour)
          gilt[i] = points.species[i] === species ? 1 : 0;
      gold.needsUpdate = true;
    },
  };
}

// ----------------------------------------------------------- posts and wire --

/** The posts, each as tall as its hour is loud. */
export function createPosts(uniforms: ClockUniforms): Mesh {
  const wood = new CylinderGeometry(0.062, 0.078, 1, 10, 6);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(wood.getIndex());
  for (const name of ['position', 'normal']) geometry.setAttribute(name, wood.getAttribute(name));
  geometry.instanceCount = 24;
  geometry.setAttribute('aPost', postAttribute());
  const posts = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: POST_VERTEX,
      fragmentShader: POST_FRAGMENT,
      transparent: true,
    })
  );
  posts.frustumCulled = false;
  posts.renderOrder = 0;
  return posts;
}

function postAttribute(): InstancedBufferAttribute {
  const post = new Float32Array(48);
  for (let h = 0; h < 24; h += 1) post.set([h, postOf(h)], h * 2);
  return new InstancedBufferAttribute(post, 2);
}

/**
 * The hour, on an enamel plate nailed to its post: the ends of the rows in a
 * vineyard carry their numbers the same way.
 */
export function createPlates(uniforms: ClockUniforms): Mesh {
  const quad = new PlaneGeometry(0.42, 0.28);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.getIndex());
  for (const name of ['position', 'uv']) geometry.setAttribute(name, quad.getAttribute(name));
  geometry.instanceCount = 24;
  geometry.setAttribute('aPost', postAttribute());
  const plates = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: { ...uniforms, uPlates: { value: paintPlates() } },
      vertexShader: PLATE_VERTEX,
      fragmentShader: PLATE_FRAGMENT,
      transparent: true,
    })
  );
  plates.frustumCulled = false;
  plates.renderOrder = 1;
  return plates;
}

const CELL = { width: 192, height: 128 };

function paintPlates(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL.width * 6;
  canvas.height = CELL.height * 4;
  const pen = canvas.getContext('2d');
  if (pen) {
    for (let h = 0; h < 24; h += 1) {
      const x = (h % 6) * CELL.width;
      const y = Math.floor(h / 6) * CELL.height;
      pen.fillStyle = '#ece3cd';
      pen.beginPath();
      pen.roundRect(x + 6, y + 6, CELL.width - 12, CELL.height - 12, 16);
      pen.fill();
      pen.lineWidth = 5;
      pen.strokeStyle = '#3c1522';
      pen.beginPath();
      pen.roundRect(x + 15, y + 15, CELL.width - 30, CELL.height - 30, 9);
      pen.stroke();
      pen.fillStyle = '#3c1522';
      pen.font = "700 84px Didot, 'Bodoni MT', 'Playfair Display', Georgia, serif";
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(String(h).padStart(2, '0'), x + CELL.width / 2, y + CELL.height / 2 + 5);
      // Two nails, and a little of the rust that runs from them.
      for (const side of [27, CELL.width - 27]) {
        pen.fillStyle = 'rgba(120, 62, 30, 0.35)';
        pen.fillRect(x + side - 2, y + CELL.height / 2, 4, 24);
        pen.fillStyle = '#4a4038';
        pen.beginPath();
        pen.arc(x + side, y + CELL.height / 2, 5, 0, Math.PI * 2);
        pen.fill();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The trellis: a net of wire from post to post, gold by day and violet by night. */
export function createWires(uniforms: ClockUniforms): Mesh {
  const steps = 24 * 6;
  const strand = new Float32Array((steps + 1) * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const hour = (i / steps) * 24;
    const top = wireAt(hour);
    strand.set([hour, LOW_WIRE - 0.03, top], i * 6);
    strand.set([hour, top + 0.03, top], i * 6 + 3);
    if (i < steps) index.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(strand, 3));
  geometry.setIndex(index);
  const wires = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: WIRE_VERTEX,
      fragmentShader: WIRE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  wires.frustumCulled = false;
  wires.renderOrder = 2;
  return wires;
}

/** Two lamps on the top wire: where the sun comes up, and where it goes down. */
export function createLamps(uniforms: ClockUniforms, hours: [number, number]): Points {
  const geometry = new BufferGeometry();
  const place = hours.flatMap((hour, i) => [hour, wireAt(hour), i]);
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(place), 3));
  const lamps = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: LAMP_VERTEX,
      fragmentShader: LAMP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  lamps.frustumCulled = false;
  lamps.renderOrder = 4;
  return lamps;
}

/** How much of a thing shows at a place on the screen that may be under type. */
export function besideType(x: number, y: number, narrow: number, foot: number): number {
  const ramp = (v: number, a: number, b: number): number => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const wall = Math.max(ramp(x, 0.46, 0.63) * 0.94, ramp(x, -0.22, -0.36) * ramp(y, 0.55, 0.05));
  return 1 - wall - (ramp(y, foot, foot - 0.32) - wall) * narrow;
}

// ------------------------------------------------------------------ shaders --

const ON_RING = /* glsl */ `
uniform float uNow;
/** Hours from now, -12 to 12. */
float away(float hour){ return mod(hour - uNow + 12.0, 24.0) - 12.0; }
vec3 onRing(float off, float y){
  float turn = off * (1.0 + ${SWELL.toFixed(2)} * exp(-off * off / 6.0)) * ${(Math.PI / 12).toFixed(6)};
  return vec3(sin(turn) * ${RING.toFixed(1)}, y, (cos(turn) - 1.0) * ${RING.toFixed(1)});
}
/** The far side of the ring stands in the haze of the day. */
float haze(float depth){ return 0.62 * (1.0 - exp(-max(0.0, depth - 7.0) * 0.085)); }
`;

/**
 * How much of a thing shows where it may be under type: nothing at all under the
 * text, a trace under the chapter list. `besideType` is the same rule for what
 * is placed from this side.
 */
const CLEAR = /* glsl */ `
uniform float uFoot;
float clear(vec2 screen, float narrow){
  float wall = max(smoothstep(0.46, 0.63, screen.x) * 0.94,
                   smoothstep(-0.22, -0.36, screen.x) * smoothstep(0.55, 0.05, screen.y));
  return 1.0 - mix(wall, smoothstep(uFoot, uFoot - 0.32, screen.y), narrow);
}
`;

const FLOCK_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uNight;
uniform float uHalfHeight;
uniform float uVoice;
uniform vec3 uFlock;
uniform vec3 uSpread;
uniform vec3 uAir;
uniform vec3 uMist;
uniform vec3 uGold;
attribute vec3 aSeat;
attribute vec3 aSeed;
attribute float aGilt;
varying vec3 vCoat;
varying vec4 vPose;
varying float vShow;
varying float vPixel;

${ON_RING}
${POINT_SIZE}
${CLEAR}

void main(){
  float off = away(aSeat.x);
  vec3 seat = onRing(off, aSeat.y + ${(SMALL * 0.24).toFixed(4)});

  // An hour goes up as it comes round and settles as it passes, not all at once.
  float turn = 1.0 - smoothstep(0.10, 0.62, abs(away(aSeat.z)));
  float up = smoothstep(aSeed.x * 0.55, aSeed.x * 0.55 + 0.45, turn);

  // One great wheel of birds, each on a loop of its own inside it.
  float pace = 0.42 + 0.30 * aSeed.y;
  float a = uTime * pace + aSeed.z * 6.2832 + aSeed.y * 2.0;
  float far = mix(0.35, 1.0, sqrt(aSeed.x));
  far = mix(far, 0.42 + 0.36 * aSeed.x, aGilt);
  float swell = 0.5 + 0.5 * sin(uTime * 0.31 + a * 2.0);
  vec3 fly = uFlock + vec3(cos(a) * far, 0.0, sin(a) * far) * uSpread;
  fly.y += uSpread.y * ((aSeed.y - 0.5) * 1.3 + 0.42 * sin(a * 2.0 + uTime * 0.37)) * mix(1.0, 0.55, aGilt)
         + 0.10 * sin(uTime * 2.1 + aSeed.x * 40.0) + 0.18 * swell;
  vec3 world = mix(seat, fly, up);
  float air = up * (1.0 - up) * 4.0;
  world.y += air * 0.35;
  world.x += air * 0.4 * sin(aSeed.z * 30.0);

  // The wing: a run of beats, then a glide.
  float beat = sin(uTime * (11.0 + 5.0 * aSeed.y) + aSeed.z * 40.0);
  float glide = smoothstep(-0.2, 0.5, sin(uTime * (0.7 + aSeed.x) + aSeed.y * 30.0));
  float flap = mix(0.22, beat * 0.8, max(glide, air));
  // Seen side on at the ends of the loop and head on in the middle of it.
  float side = -sin(a);
  vPose = vec4(flap, up, side * 0.45 * up, step(0.5, aSeed.z) * 2.0 - 1.0);

  vec3 brown = mix(vec3(0.30, 0.22, 0.15), vec3(0.62, 0.52, 0.38), aSeed.y);
  vec3 slate = mix(vec3(0.20, 0.23, 0.30), vec3(0.66, 0.66, 0.64), aSeed.y);
  vec3 coat = mix(brown, slate, step(0.62, aSeed.x)) * uAir * 0.82;
  coat *= 0.82 + 0.34 * flap * up;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  coat = mix(coat, uMist, haze(-mv.z));
  // The bird that stands on the post, wherever it was heard in this hour.
  vec3 gold = mix(uGold, vec3(1.0, 0.80, 0.42), 0.4) * (0.50 + 0.12 * up + 0.8 * uVoice * up);
  vCoat = mix(coat, gold, aGilt);

  float size = ${SMALL.toFixed(3)} * (0.86 + 0.3 * aSeed.y) * mix(1.0, 1.42, up) * (1.0 + 0.22 * aGilt * up);
  gl_PointSize = max(pointSizeFor(size, mv.z), 2.0);
  vPixel = 2.4 / gl_PointSize;
  gl_Position = projectionMatrix * mv;
  vec2 screen = gl_Position.xy / gl_Position.w;
  vShow = uReveal * clear(screen, uNarrow) * smoothstep(-0.8, -2.4, mv.z);
}
`;

const FLOCK_FRAGMENT = /* glsl */ `
varying vec3 vCoat;
varying vec4 vPose;
varying float vShow;
varying float vPixel;

float blob(vec2 p, vec2 r){ return (length(p / r) - 1.0) * min(r.x, r.y); }

void main(){
  vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  // On the wire: breast, head, tail.
  vec2 s = q * vec2(vPose.w, 1.0);
  float sat = blob(s - vec2(0.0, -0.06), vec2(0.36, 0.27));
  sat = min(sat, blob(s - vec2(0.27, 0.20), vec2(0.18, 0.17)));
  sat = min(sat, blob(s - vec2(-0.46, -0.20), vec2(0.30, 0.09)));
  // On the wing: two arms from one body, thin at the ends.
  float c = cos(vPose.z), n = sin(vPose.z);
  vec2 w = mat2(c, n, -n, c) * q;
  float x = abs(w.x);
  float arm = vPose.x * (x * 1.15 - x * x * 0.62);
  float blade = 0.115 * (1.0 - smoothstep(0.35, 0.98, x)) + 0.018;
  float flown = max(abs(w.y - arm) - blade, x - 0.96);
  flown = min(flown, blob(w - vec2(0.0, -0.01), vec2(0.13, 0.19)));
  float d = mix(sat, flown, smoothstep(0.25, 0.55, vPose.y));
  float a = smoothstep(vPixel, -vPixel * 0.4, d) * vShow;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCoat * (0.86 + 0.28 * q.y), a);
}
`;

const POST_VERTEX = /* glsl */ `
attribute vec2 aPost;
varying vec3 vNormal_;
varying vec3 vPlace;
varying float vHaze;
varying float vSeed;
varying float vShow;
uniform float uNarrow;
${ON_RING}
${CLEAR}
void main(){
  float foot = 0.5;
  vec3 at = onRing(away(aPost.x), 0.0);
  vec3 p = position;
  float y = mix(foot, aPost.y, p.y + 0.5);
  // Split oak, not a pipe.
  float knot = sin(y * 9.0 + aPost.x * 7.0) * 0.05 + sin(atan(p.z, p.x) * 3.0 + aPost.x * 3.0) * 0.08;
  vec3 world = at + vec3(p.x * (1.0 + knot), y, p.z * (1.0 + knot));
  vNormal_ = normal;
  vPlace = vec3(atan(p.z, p.x), y, aPost.y);
  vSeed = aPost.x;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vHaze = haze(-mv.z);
  gl_Position = projectionMatrix * mv;
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow);
}
`;

const POST_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform vec3 uAir;
uniform vec3 uMist;
uniform vec3 uSunLight;
varying vec3 vNormal_;
varying vec3 vPlace;
varying float vHaze;
varying float vSeed;
varying float vShow;
void main(){
  float grain = 0.5 + 0.5 * sin(vPlace.x * 13.0 + sin(vPlace.y * 3.0 + vSeed) * 1.6);
  grain = mix(grain, 0.5 + 0.5 * sin(vPlace.x * 31.0 + vPlace.y * 1.7 + vSeed * 5.0), 0.4);
  vec3 wood = mix(vec3(0.085, 0.062, 0.048), vec3(0.30, 0.235, 0.175), grain * grain);
  float lamp = max(0.0, dot(vNormal_, normalize(vec3(-0.52, 0.55, 0.62))));
  vec3 c = wood * (0.35 + 1.15 * lamp) * uAir;
  // The sun is behind the ring: it finds the edges.
  c += uSunLight * pow(1.0 - abs(vNormal_.z), 3.0) * 0.26 * wood * 3.0;
  c = mix(c, vec3(0.42, 0.35, 0.27) * uAir, smoothstep(0.018, 0.0, vPlace.z - vPlace.y) * 0.6);
  c = mix(c, uMist, vHaze);
  // Down into the leaves, not down to a cut edge.
  float a = smoothstep(${(LAND.vine - 0.34).toFixed(2)}, ${(LAND.vine + 0.02).toFixed(2)}, vPlace.y) * uReveal * vShow;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
}
`;

const PLATE_VERTEX = /* glsl */ `
attribute vec2 aPost;
varying vec2 vUv_;
varying float vHaze;
varying float vHere;
varying float vShow;
uniform float uNarrow;
${ON_RING}
${CLEAR}
void main(){
  float off = away(aPost.x);
  vec3 world = onRing(off, aPost.y - 0.26) + vec3(position.xy, 0.085);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float h = floor(aPost.x);
  vUv_ = (vec2(mod(h, 6.0), 3.0 - floor(h / 6.0)) + uv) / vec2(6.0, 4.0);
  vHaze = haze(-mv.z);
  vHere = 1.0 - smoothstep(0.2, 0.7, abs(off));
  gl_Position = projectionMatrix * mv;
  vShow = clear(gl_Position.xy / gl_Position.w, uNarrow);
}
`;

const PLATE_FRAGMENT = /* glsl */ `
uniform sampler2D uPlates;
uniform float uReveal;
uniform vec3 uAir;
uniform vec3 uMist;
varying vec2 vUv_;
varying float vHaze;
varying float vHere;
varying float vShow;
void main(){
  vec4 t = texture2D(uPlates, vUv_);
  if (t.a < 0.05) discard;
  vec3 c = t.rgb * mix(uAir * 0.40, mix(uAir, vec3(1.0), 0.5) * 0.56, vHere);
  gl_FragColor = vec4(mix(c, uMist, vHaze), t.a * uReveal * vShow);
}
`;

const WIRE_VERTEX = /* glsl */ `
varying vec3 vStrand;
varying float vHaze;
varying float vNear;
varying vec2 vScreen;
${ON_RING}
void main(){
  vStrand = position;
  vec4 mv = viewMatrix * vec4(onRing(away(position.x), position.y), 1.0);
  vHaze = haze(-mv.z);
  gl_Position = projectionMatrix * mv;
  vScreen = gl_Position.xy;
  vNear = gl_Position.w;
}
`;

const WIRE_FRAGMENT = /* glsl */ `
uniform float uReveal;
uniform float uNarrow;
uniform float uSunrise;
uniform float uSunset;
uniform vec3 uAir;
uniform vec3 uMist;
uniform vec3 uGold;
varying vec3 vStrand;
varying float vHaze;
varying float vNear;
varying vec2 vScreen;
${CLEAR}
/** Coverage of a wire this thick, however few pixels it has. */
float wire(float d, float thick, float px){
  return clamp((thick - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, thick * 2.0 / px + 0.25);
}
void main(){
  float px = fwidth(vStrand.y) + 1e-5;
  float row = (vStrand.y - ${LOW_WIRE.toFixed(4)}) / ${WIRE.toFixed(4)};
  float d = (fract(row + 0.5) - 0.5) * ${WIRE.toFixed(4)};
  float under = step(vStrand.y, vStrand.z - 0.06);
  float line = wire(d, 0.0035, px) * under * 0.42;
  float top = wire(vStrand.y - vStrand.z, 0.010, px);
  float hour = mod(vStrand.x, 24.0);
  // The day itself, on the wire: gold from sunrise to sunset, violet outside it.
  float day = smoothstep(uSunrise - 0.05, uSunrise + 0.05, hour) * smoothstep(uSunset + 0.05, uSunset - 0.05, hour);
  vec3 rope = mix(vec3(0.42, 0.40, 0.95), uGold * 1.12, day) * 0.86;
  vec3 steel = vec3(0.50, 0.47, 0.44) * uAir;
  vec3 c = mix(steel, rope, top);
  c = mix(c, uMist, vHaze * (1.0 - 0.6 * top));
  float a = max(line, top) * uReveal * clear(vScreen / vNear, uNarrow);
  if (a < 0.006) discard;
  gl_FragColor = vec4(c, a);
}
`;

const LAMP_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uHalfHeight;
varying float vKind;
varying float vShow;
${ON_RING}
${POINT_SIZE}
${CLEAR}
void main(){
  vec4 mv = viewMatrix * vec4(onRing(away(position.x), position.y), 1.0);
  vKind = position.z;
  gl_PointSize = pointSizeFor(0.42 * (1.0 + 0.05 * sin(uTime * 2.0 + position.x)), mv.z);
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= 0.002 * gl_Position.w;
  vShow = uReveal * clear(gl_Position.xy / gl_Position.w, uNarrow);
}
`;

const LAMP_FRAGMENT = /* glsl */ `
varying float vKind;
varying float vShow;
${SPRITE}
void main(){
  vec3 tone = mix(vec3(1.0, 0.72, 0.30), vec3(0.95, 0.40, 0.42), vKind);
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(0.26, 0.20, d) * 0.75 + spriteAlpha(gl_PointCoord, 0.1) * 0.30;
  gl_FragColor = vec4(tone * a * vShow, a * vShow);
}
`;
