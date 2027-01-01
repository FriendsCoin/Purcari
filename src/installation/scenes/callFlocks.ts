import {
  BufferAttribute,
  BufferGeometry,
  type IUniform,
  Matrix3,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { atlas, points } from '../data/atlas';
import { ADDITIVE } from '../engine/blending';
import { POINT_SIZE } from '../engine/glsl';
import { guildColorArray, guildIndex } from '../engine/palette';
import { hash, toward } from './callSky';
import { clamp } from './ChapterBase';

/**
 * The sky of Chapter X: one flock to a species, one bird in it to every time the
 * recorders heard one, each flock at the hour its species is heard most.
 *
 * It hangs there twice. Seen from the vineyard, the sky goes round overhead: the
 * flocks come up out of the vines in the east, which is on the left, and go down
 * into them again in the west. With a phone to look through, there is a sky all
 * the way round, and it stands still. `uTall` is which of the two it is.
 */

/** How far out the flocks fly, and how near the one that is called comes. */
export const SHELL = 40;
export const STAGE = 10;

/** Flocks that can be on their way at once: one coming, and two going home. */
export const CALLED = 3;

/** Birds that come and wheel close about the singer; the rest stay above. */
const NEAR = 54;

/** Where a flock is, from the vineyard and through a phone. */
export interface Home {
  yaw: number;
  low: number;
  tallYaw: number;
  tall: number;
}

export function createFlockUniforms(shared: {
  uTime: IUniform<number>;
  uReveal: IUniform<number>;
  uNarrow: IUniform<number>;
  uNight: IUniform<number>;
  uHalfHeight: IUniform<number>;
}) {
  return {
    ...shared,
    /** How far the day has turned, in radians. */
    uTurn: { value: 0 },
    uTall: { value: 0 },
    /** From the vineyard: how far to the side a flock stands at its height, and is down. */
    uArc: { value: [0.45, 1.05] },
    /** From the land to the eye. */
    uLook: { value: new Matrix3() },
    /** What the sky lends a small bird in it. */
    uSky: { value: new Vector3(1, 1, 1) },
    uCalled: { value: new Array<number>(CALLED).fill(-1) },
    uGather: { value: new Array<number>(CALLED).fill(0) },
    /** 0..1: how far the others have stepped back. */
    uHush: { value: 0 },
    /** Radius of the singer, and how wide its company may wheel, in the same. */
    uRadius: { value: 2 },
    uWheel: { value: 1.7 },
    /** Left and right of these there are words. */
    uSides: { value: [-0.36, 0.72] },
    uGuilds: { value: guildColorArray() },
  };
}

export type FlockUniforms = ReturnType<typeof createFlockUniforms>;

/** How wide a flock flies, in radians. */
export function spreadOf(count: number): number {
  return 0.03 + Math.min(0.05, Math.log(count + 1) * 0.0084);
}

/** The same rule as `station` in the shaders, for a hand that reaches for one. */
export function stationOf(home: Home, u: FlockUniforms, out: Vector3): Vector3 {
  const turn = u.uTurn.value;
  let across = (turn - home.yaw) % (Math.PI * 2);
  if (across > Math.PI) across -= Math.PI * 2;
  if (across < -Math.PI) across += Math.PI * 2;
  const [up, down] = u.uArc.value;
  const t = clamp((down - Math.abs(across)) / (down - up), 0, 1);
  const risen = t * t * (3 - 2 * t);
  toward(across, home.low * risen - 0.1 * (1 - risen), out);
  const through = toward(turn - home.tallYaw, home.tall);
  return out.lerp(through, u.uTall.value).normalize().applyMatrix3(u.uLook.value);
}

export interface Flocks {
  birds: Points;
  rings: Points;
  /** Marks a flock as having come once. */
  meet(flock: number): void;
}

export function createFlocks(
  species: number[],
  homes: Home[],
  hourYaw: (hour: number) => number,
  uniforms: FlockUniforms
): Flocks {
  const count = points.voices;
  const flockOf = new Map(species.map((index, i) => [index, i]));
  const home = new Float32Array(count * 4);
  const own = new Float32Array(count * 4);
  const who = new Float32Array(count * 4);
  const taken = species.map(() => 0);

  for (let i = 0; i < count; i += 1) {
    const kind = points.species[i];
    const guild = guildIndex(atlas.species[kind].guild);
    const flock = flockOf.get(kind);
    own.set([hash(i * 1.37), hash(i * 5.77), hash(i * 9.1), hash(i * 3.11)], i * 4);
    if (flock === undefined) {
      // The fifty-six that have no song here pass far off, each at its own hour.
      const yaw = hourYaw(points.minute[i] / 60) + (hash(i * 2.3) - 0.5) * 0.1;
      home.set([yaw, 0.05 + hash(i * 5.1) * 0.5, yaw, 0.05 + hash(i * 5.1) * 1.05], i * 4);
      who.set([-1, guild, 0, 0.011], i * 4);
      continue;
    }
    const { yaw, low, tallYaw, tall } = homes[flock];
    home.set([yaw, low, tallYaw, tall], i * 4);
    const all = atlas.species[kind].heard;
    who.set([flock, guild, taken[flock], spreadOf(all)], i * 4);
    taken[flock] += 1;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aHome', new BufferAttribute(home, 4));
  geometry.setAttribute('aOwn', new BufferAttribute(own, 4));
  geometry.setAttribute('aWho', new BufferAttribute(who, 4));
  const birds = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: BIRD_VERTEX,
      fragmentShader: BIRD_FRAGMENT,
      transparent: true,
      depthWrite: false,
    })
  );
  birds.renderOrder = 3;

  const ring = new BufferGeometry();
  const met = new BufferAttribute(new Float32Array(homes.length), 1);
  ring.setAttribute('position', new BufferAttribute(new Float32Array(homes.length * 3), 3));
  ring.setAttribute(
    'aHome',
    new BufferAttribute(Float32Array.from(homes.flatMap(h => [h.yaw, h.low, h.tallYaw, h.tall])), 4)
  );
  ring.setAttribute(
    'aWho',
    new BufferAttribute(
      Float32Array.from(
        species.flatMap((index, i) => [
          i,
          guildIndex(atlas.species[index].guild),
          0,
          spreadOf(atlas.species[index].heard),
        ])
      ),
      4
    )
  );
  ring.setAttribute('aMet', met);
  const rings = new Points(
    ring,
    new ShaderMaterial({
      uniforms,
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  rings.renderOrder = 2;
  for (const part of [birds, rings]) part.frustumCulled = false;

  return {
    birds,
    rings,
    meet(flock) {
      met.setX(flock, 1);
      met.needsUpdate = true;
    },
  };
}

// ----------------------------------------------------------------- shaders --

const SKY = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uNight;
uniform float uHalfHeight;
uniform float uTurn;
uniform float uTall;
uniform float uArc[2];
uniform mat3 uLook;
uniform vec3 uSky;
uniform float uCalled[${CALLED}];
uniform float uGather[${CALLED}];
uniform float uHush;
uniform float uSides[2];
uniform vec3 uGuilds[6];
const float SHELL = ${SHELL.toFixed(1)};
const float STAGE = ${STAGE.toFixed(1)};
${POINT_SIZE}
vec3 toward_(float yaw, float pitch){
  return vec3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
}
/** xyz: which way the flock is from the eye; w: how far it has risen. */
vec4 station(vec4 home){
  float across = mod(uTurn - home.x + 3.14159265, 6.2831853) - 3.14159265;
  float risen = smoothstep(uArc[1], uArc[0], abs(across));
  vec3 low = toward_(across, home.y * risen - 0.1 * (1.0 - risen));
  vec3 dir = normalize(mix(low, toward_(uTurn - home.z, home.w), uTall));
  return vec4(uLook * dir, mix(smoothstep(0.05, 0.45, risen), 1.0, uTall));
}
/** How much of a thing shows where there may be words over it. */
float clear(vec2 s){
  float left = smoothstep(uSides[0] + 0.05, uSides[0] - 0.08, s.x) * smoothstep(0.62, 0.20, s.y);
  float wall = max(left, smoothstep(uSides[1] - 0.06, uSides[1] + 0.08, s.x));
  return 1.0 - mix(wall, smoothstep(-0.16, -0.36, s.y), uNarrow);
}
float calledBy(float flock){
  float g = 0.0;
  for (int i = 0; i < ${CALLED}; i++) if (abs(uCalled[i] - flock) < 0.5) g = max(g, uGather[i]);
  return flock < -0.5 ? 0.0 : g;
}
`;

const BIRD_VERTEX = /* glsl */ `
attribute vec4 aHome;
attribute vec4 aOwn;
attribute vec4 aWho;
uniform float uRadius;
uniform float uWheel;
varying vec3 vCoat;
varying vec4 vPose;
varying float vShow;
${SKY}
void main(){
  vec4 at = station(aHome);
  float stray = step(aWho.x, -0.5);

  // At home: everyone on a loop of their own, and the whole of it folding over.
  float pace = 0.34 + 0.34 * aOwn.y;
  float way = mod(aWho.x, 2.0) < 0.5 ? 1.0 : -1.0;
  float a = (uTime * pace + aOwn.w * 6.2832) * way;
  float wide = aWho.w * sqrt(0.06 + 0.94 * aOwn.x) * (0.78 + 0.22 * sin(uTime * 0.5 + aOwn.z * 6.28));
  float fold = uTime * 0.21 + aWho.x * 1.7;
  vec2 loop = vec2(cos(a), sin(a) * (0.62 + 0.20 * sin(fold)) + (aOwn.z - 0.5) * 0.5);
  loop = mat2(cos(fold * 0.4), sin(fold * 0.4), -sin(fold * 0.4), cos(fold * 0.4)) * loop * wide;
  loop += aWho.w * 0.22 * vec2(sin(uTime * 0.37 + aWho.x * 2.0), cos(uTime * 0.29 + aWho.x));
  loop += stray * 0.03 * vec2(sin(uTime * 0.05 * pace + aOwn.z * 20.0), sin(uTime * 0.11 + aOwn.w * 20.0));
  vec3 home = (at.xyz + vec3(loop, 0.0)) * SHELL;

  // Called: down in one long turn, and round the singer. Not all will fit there,
  // and the others wheel on overhead.
  float called = calledBy(aWho.x);
  float g = smoothstep(aOwn.z * 0.42, aOwn.z * 0.42 + 0.58, called);
  float crowd = step(${NEAR.toFixed(1)} - 0.5, aWho.z);
  float b = (uTime * mix(0.52 + 0.30 * aOwn.y, 0.16 + 0.12 * aOwn.y, crowd) + aOwn.w * 6.2832) * way;
  float band = aOwn.x - 0.5;
  vec3 close = vec3(cos(b) * uWheel * (0.80 + 0.36 * aOwn.z),
                    0.20 + band * 1.35 + 0.30 * sin(b) + 0.10 * sin(b * 3.0 + aOwn.z * 9.0),
                    sin(b) * 1.55);
  vec3 above = vec3(cos(b) * uWheel * (0.9 + 1.2 * aOwn.z), 1.55 + band * 1.0 + 0.5 * sin(b + 1.0), -4.5 + sin(b) * 2.0);
  vec3 there = vec3(0.0, 0.0, -STAGE) + mix(close, above, crowd) * uRadius;
  float air = g * (1.0 - g) * 4.0;
  float spin = g * 5.0 + aOwn.w * 6.28;
  vec3 pos = mix(home, there, g * g * (3.0 - 2.0 * g));
  pos += vec3(cos(spin), 0.5 * sin(spin) + 0.4, sin(spin)) * air * uRadius * (0.5 + 0.9 * aOwn.y);

  // The wing: a run of beats, then a glide.
  float beat = sin(uTime * (11.0 + 5.0 * aOwn.y) + aOwn.z * 40.0);
  float glide = smoothstep(-0.2, 0.5, sin(uTime * (0.7 + aOwn.x) + aOwn.y * 30.0));
  float flap = mix(0.24, beat * 0.82, max(glide, air));
  float side = mix(-sin(a) * way, -sin(b) * way, g);
  vPose = vec4(flap, side * 0.5, 0.0, 0.0);

  vec3 tint = uGuilds[int(aWho.y + 0.5)];
  vec3 pale = mix(tint, vec3(1.0, 0.95, 0.86), 0.22 + 0.25 * aOwn.y);
  // Lit by the sky it is in, and in the dark by nothing but its own colour.
  vCoat = pale * (uSky * 0.92 + 0.30 * uNight) * (0.80 + 0.30 * flap);
  vCoat = mix(vCoat, pale * 0.80, g * 0.6);

  float thick = smoothstep(14.0, 200.0, exp((aWho.w - 0.03) / 0.0084));
  float far = mix(mix(0.0255, 0.0120, thick), 0.0085, stray) * (0.82 + 0.36 * aOwn.y) * SHELL;
  float size = mix(far, mix(0.155, 0.125, crowd) * (0.85 + 0.4 * aOwn.y) * uRadius, g);
  gl_PointSize = max(pointSizeFor(size, pos.z), 2.5);
  vPose.z = 2.2 / gl_PointSize;
  gl_Position = projectionMatrix * vec4(pos, 1.0);
  float others = mix(1.0, 0.30, uHush * (1.0 - g));
  vShow = uReveal * mix(at.w * others, 1.0, g) * mix(1.0, 0.55, stray) * clear(gl_Position.xy / gl_Position.w);
  if (pos.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const BIRD_FRAGMENT = /* glsl */ `
varying vec3 vCoat;
varying vec4 vPose;
varying float vShow;
float blob(vec2 p, vec2 r){ return (length(p / r) - 1.0) * min(r.x, r.y); }
void main(){
  vec2 q = (gl_PointCoord - 0.5) * vec2(2.2, -2.2);
  float c = cos(vPose.y), n = sin(vPose.y);
  vec2 w = mat2(c, n, -n, c) * q;
  float x = abs(w.x);
  float arm = vPose.x * (x * 1.15 - x * x * 0.62);
  float d = max(abs(w.y - arm) - 0.125 * (1.0 - smoothstep(0.30, 0.98, x)) - 0.022, x - 0.96);
  d = min(d, blob(w - vec2(0.0, -0.01), vec2(0.13, 0.21)));
  // A breath of shade round it: gold on a gold sky is still a bird.
  float ink = smoothstep(0.17, 0.0, d) * 0.42;
  float body = smoothstep(vPose.z, -vPose.z * 0.5, d);
  float a = max(ink, body) * vShow;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCoat * body * (0.84 + 0.34 * q.y), a);
}
`;

const RING_VERTEX = /* glsl */ `
attribute vec4 aHome;
attribute vec4 aWho;
attribute float aMet;
varying vec3 vTone;
varying vec2 vMark;
${SKY}
void main(){
  vec4 at = station(aHome);
  float called = calledBy(aWho.x);
  vec3 gold = vec3(0.96, 0.72, 0.30);
  vec3 tint = uGuilds[int(aWho.y + 0.5)];
  float near = pow(max(0.0, dot(at.xyz, vec3(0.0, 0.0, -1.0))), 24.0);
  vec4 clip = projectionMatrix * vec4(at.xyz * SHELL, 1.0);
  vTone = mix(tint, gold, 0.35 + 0.5 * aMet) * uReveal * at.w * clear(clip.xy / clip.w);
  vTone *= (0.55 + 0.45 * near) * (1.0 - smoothstep(0.0, 0.3, called)) * (1.0 - 0.80 * uHush);
  float breathe = 1.0 + 0.045 * sin(uTime * 1.5 + aWho.x * 2.4);
  gl_PointSize = pointSizeFor((aWho.w + 0.020) * 2.6 * SHELL * breathe, at.z * SHELL);
  vMark = vec2(2.0 / gl_PointSize, aMet);
  gl_Position = clip;
  if (at.z > -0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const RING_FRAGMENT = /* glsl */ `
varying vec3 vTone;
varying vec2 vMark;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float d = length(q);
  float line = smoothstep(vMark.x * 1.3, 0.0, abs(d - 0.80) - vMark.x * 0.35);
  float glow = exp(-pow((d - 0.80) / 0.10, 2.0)) * 0.10 + pow(max(0.0, 1.0 - d), 2.0) * 0.10;
  // One that has come before keeps a bead on its ring.
  float bead = smoothstep(0.075 + vMark.x, 0.075, length(q - vec2(0.0, 0.80))) * vMark.y;
  float a = line * mix(0.50, 0.85, vMark.y) + glow + bead;
  gl_FragColor = vec4(vTone * a * (1.0 - smoothstep(0.94, 1.0, d)), 1.0);
}
`;
