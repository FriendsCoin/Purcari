import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three';
import { points } from '../data/atlas';
import { ADDITIVE } from '../engine/blending';
import { HASH } from '../engine/glsl';
import { type Boat, placeOf, RECORDERS, when } from './ark';
import type { River } from './river';

/**
 * The lights of the river. Every voice is a small flame let go on the water at
 * the minute it was heard, and floats between the boats at that place for good;
 * and every boat has five lanterns over its side, one to a recorder.
 */

/** Units of river from one boat to the next. */
export const APART = 13;

export function createVoices(boats: Boat[], river: River, halfHeight: { value: number }) {
  const uniforms = {
    uTime: { value: 0 },
    uHalfHeight: halfHeight,
    tStrip: { value: river.strip },
    uReel: { value: river.reel },
    uTravel: { value: 0 },
    uReveal: { value: 0 },
    uNight: { value: 1 },
    uNarrow: { value: 0 },
    uFoot: { value: -0.24 },
    /** The kind that is asked for, or -1. */
    uKin: { value: -1 },
    /** 0..1 for each recorder: how much of what it heard is here. */
    uHears: { value: new Array<number>(RECORDERS).fill(1) },
  };
  const spot = new Float32Array(points.count * 3);
  const who = new Float32Array(points.count * 4);
  for (let i = 0; i < points.count; i += 1) {
    const roll = Math.sin(i * 12.9898) * 43758.5453;
    const seed = roll - Math.floor(roll);
    const side = Math.sin(i * 78.233) * 12543.123;
    const aside = (side - Math.floor(side)) * 2 - 1;
    const hour = when(i);
    spot[i * 3] = placeOf(boats, hour) * APART + (seed - 0.5) * 0.5;
    spot[i * 3 + 1] = Math.sign(aside) * (0.6 + 5.6 * Math.abs(aside) ** 0.8);
    spot[i * 3 + 2] = seed;
    who[i * 4] = points.species[i];
    who[i * 4 + 1] = points.station[i];
    who[i * 4 + 2] = hour % 24;
    who[i * 4 + 3] = 0;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(spot, 3));
  geometry.setAttribute('aWho', new BufferAttribute(who, 4));
  const object = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: VOICE_VERTEX,
      fragmentShader: VOICE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  object.frustumCulled = false;
  object.renderOrder = 2;
  return { object, uniforms };
}

/** As many as can be in sight, with some to spare. */
const MOST = 40;

export class Lanterns {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  readonly uniforms;
  private readonly spot = attribute(3);
  private readonly state = attribute(3);
  private used = 0;

  constructor(halfHeight: { value: number }) {
    this.uniforms = {
      uTime: { value: 0 },
      uHalfHeight: halfHeight,
      /** What light there is for the paper of one that is out. */
      uAir: { value: new Color(1, 1, 1) },
      uNight: { value: 1 },
    };
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.spot);
    geometry.setAttribute('aState', this.state);
    this.object = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: LANTERN_VERTEX,
        fragmentShader: LANTERN_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
  }

  begin(): void {
    this.used = 0;
  }

  /** `flame` is 0 for one that is out; `shown` is how much of it there is. */
  add(place: Vector3, radius: number, flame: number, shown: number): void {
    if (this.used >= MOST) return;
    this.spot.setXYZ(this.used, place.x, place.y, place.z);
    this.state.setXYZ(this.used, radius, flame, shown);
    this.used += 1;
  }

  end(): void {
    this.object.geometry.setDrawRange(0, this.used);
    this.spot.needsUpdate = true;
    this.state.needsUpdate = true;
  }
}

function attribute(size: number): BufferAttribute {
  const made = new BufferAttribute(new Float32Array(MOST * size), size);
  made.setUsage(DynamicDrawUsage);
  return made;
}

const VOICE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uHalfHeight;
uniform sampler2D tStrip;
uniform vec2 uReel;
uniform float uTravel;
uniform float uReveal;
uniform float uNight;
uniform float uNarrow;
uniform float uFoot;
uniform float uKin;
uniform float uHears[${RECORDERS}];
attribute vec4 aWho;
varying vec4 vTone;
varying float vSeed;
${HASH}
float clear(vec2 screen){
  float wall = max(smoothstep(0.46, 0.63, screen.x) * 0.94,
                   smoothstep(-0.22, -0.36, screen.x) * smoothstep(0.55, 0.05, screen.y));
  return 1.0 - mix(wall, smoothstep(uFoot, uFoot - 0.32, screen.y), uNarrow);
}
void main(){
  vTone = vec4(0.0);
  vSeed = position.z;
  gl_PointSize = 1.0;
  float u = position.x - uTravel;
  if (u < -30.0 || u > 96.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 way = texture2D(tStrip, vec2((u - uReel.x) * uReel.y, 0.5));
  // Left to itself a light wanders a little about its place.
  float t = uTime * 0.23 + position.z * 40.0;
  float aside = position.y + sin(t) * 0.22;
  vec3 world = vec3(way.x - way.w * aside, 0.07 + 0.02 * sin(t * 5.0), way.y + way.z * aside);
  world.xz += way.zw * cos(t * 0.8) * 0.25;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;

  float hears = 1.0;
  int by = int(aWho.y + 0.5);
  for (int i = 0; i < ${RECORDERS}; i++) if (i == by) hears = uHears[i];
  float kin = 1.0 - step(0.5, abs(aWho.x - uKin));
  float asked = step(-0.5, uKin);
  float flicker = 0.78 + 0.22 * sin(uTime * (3.0 + position.z * 4.0) + position.z * 50.0);

  // Let go by day it is a warm one, by night a cold one.
  float day = smoothstep(4.6, 6.4, aWho.z) * smoothstep(21.4, 19.8, aWho.z);
  vec3 tone = mix(vec3(0.42, 0.62, 1.0), vec3(1.0, 0.62, 0.24), day);
  tone = mix(tone, vec3(1.0, 0.86, 0.52), asked * kin);
  float level = mix(0.34, 0.5, uNight) * flicker * hears;
  level *= mix(1.0, mix(0.22, 1.9, kin), asked);
  float far = -mv.z;
  level *= smoothstep(96.0, 60.0, u) * smoothstep(-30.0, -20.0, u) * smoothstep(3.0, 7.0, far);
  level *= clear(gl_Position.xy / gl_Position.w) * uReveal;
  level /= 1.0 + max(0.0, far - 14.0) * 0.045;
  float size = 0.74 * (0.75 + 0.5 * position.z) * (1.0 + 0.7 * asked * kin);
  float pixels = size * projectionMatrix[1][1] * uHalfHeight / max(far, 0.05);
  gl_PointSize = max(pixels, 3.0);
  vTone = vec4(tone * level * min(1.0, pixels / 3.0 + 0.25), 1.0);
}
`;

const VOICE_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec4 vTone;
varying float vSeed;
void main(){
  // The flame above, and under it the streak it draws on the water.
  vec2 q = (gl_PointCoord - vec2(0.5, 0.36)) * 2.0;
  float d = length(q);
  float flame = exp(-dot(q, q) * 95.0) * 1.7 + exp(-d * 9.0) * 0.42;
  float down = max(0.0, q.y);
  float broken = 0.55 + 0.45 * sin(down * 34.0 - uTime * 3.0 + vSeed * 30.0);
  float streak = step(0.0, q.y) * exp(-q.x * q.x * (150.0 - 90.0 * down)) * exp(-down * 2.6) * broken * 0.42;
  float edge = smoothstep(0.5, 0.36, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vTone.rgb * (flame + streak) * edge, 1.0);
}
`;

const LANTERN_VERTEX = /* glsl */ `
uniform float uHalfHeight;
attribute vec3 aState;
varying float vFlame;
varying float vShown;
varying float vSeed;
void main(){
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vFlame = aState.y;
  vShown = aState.z;
  vSeed = fract(position.x * 7.3);
  gl_Position = projectionMatrix * mv;
  // Eight radii across: the paper, and the light in the air about it.
  gl_PointSize = min(aState.x * 8.0 * projectionMatrix[1][1] * uHalfHeight / max(-mv.z, 0.05), 900.0);
  if (aState.z < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const LANTERN_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uAir;
uniform float uNight;
varying float vFlame;
varying float vShown;
varying float vSeed;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 8.0;
  q.y = -q.y;
  float flicker = 0.92 + 0.08 * sin(uTime * 7.0 + vSeed * 40.0) * sin(uTime * 3.1 + vSeed * 9.0);
  float flame = vFlame * flicker;
  // A paper barrel between two turned lids.
  float belly = 0.86 * sqrt(max(0.0, 1.0 - pow(q.y / 1.5, 2.0)));
  float soft = 0.06;
  float paper = smoothstep(belly + soft, belly - soft, abs(q.x)) * smoothstep(1.06, 0.98, abs(q.y));
  float lid = smoothstep(0.50, 0.42, abs(q.x)) * smoothstep(0.17, 0.11, abs(abs(q.y) - 1.10));
  float round = sqrt(max(0.0, 1.0 - pow(q.x / max(belly, 0.05), 2.0)));
  float ribs = 0.80 + 0.20 * smoothstep(0.0, 0.35, abs(fract(q.y * 2.4 + 0.5) - 0.5) * 2.0);
  vec3 dark = vec3(0.20, 0.17, 0.15) * uAir * (0.35 + 0.65 * round) * ribs;
  float heart = exp(-dot(q * vec2(0.9, 0.62), q * vec2(0.9, 0.62)));
  vec3 lit = mix(vec3(0.95, 0.30, 0.07), vec3(1.30, 0.86, 0.38), heart) * ribs * (0.45 + 0.75 * round);
  vec3 c = mix(dark, lit * 0.95, clamp(flame * 1.25, 0.0, 1.0)) * paper;
  c = mix(c, vec3(0.06, 0.035, 0.025) * uAir + vec3(0.25, 0.09, 0.02) * flame, lid);
  float cover = max(paper, lid);
  float d = length(q);
  float air = exp(-d * 1.15) * smoothstep(4.0, 2.2, d) * flame;
  vec3 glow = vec3(1.0, 0.50, 0.17) * air * mix(0.14, 0.36, uNight) * (1.0 - cover * 0.6);
  gl_FragColor = vec4((c * cover + glow) * vShown, cover * vShown);
}
`;
