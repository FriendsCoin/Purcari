import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  LinearFilter,
  Mesh,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { IUniform } from 'three';
import { ADDITIVE } from '../engine/blending';
import { SKY_NOISE } from './callSky';

/**
 * One glade, seen by two instruments at once.
 *
 * A line of light stands in the picture. Left of it is the world as a microphone
 * has it: dark, until somebody sings, and then lit by the sound itself as it goes
 * out over the ground. Right of it is the world as a camera trap has it: silver,
 * and lit by a flash. Whoever an instrument knows has its colours on that side;
 * whoever it does not know is a hole in the light.
 *
 * Everything in the chapter asks the same few functions which side it is on, so
 * that a fox standing across the line is half a fox and half a shadow.
 *
 * Places on the screen are in halves of its height, both ways: a ring stays round.
 */

/** Sounds that can be on their way at once. */
export const WAVES = 6;

export function createSenses() {
  return {
    /** Where the line crosses the middle, how it leans, how sharp it is; and the aspect. */
    uLine: { value: new Vector4(0, 0.05, 0.004, 1) },
    /** Where each sound came from, how far it has got, and how much is left of it. */
    uWaves: { value: Array.from({ length: WAVES }, () => new Vector4(0, 0, 0, 0)) },
    uFlash: { value: 0 },
    /** Where the flash is. */
    uLens: { value: new Vector3(0, 0, 0) },
    uTick: { value: 0 },
  };
}

export type Senses = ReturnType<typeof createSenses>;

/** The line, at a height on the screen. The shader's `seamAt` is the same. */
export function seamAt(senses: Senses, y: number): number {
  const { x, y: lean } = senses.uLine.value;
  const t = senses.uTick.value;
  return x + lean * y + 0.009 * Math.sin(y * 7 + t * 1.3) + 0.005 * Math.sin(y * 17 - t * 2.1);
}

export const SENSES = /* glsl */ `
uniform vec4 uLine;
uniform vec4 uWaves[${WAVES}];
uniform float uFlash;
uniform vec3 uLens;
uniform float uTick;
float seamAt(float y){
  return uLine.x + uLine.y * y + 0.009 * sin(y * 7.0 + uTick * 1.3) + 0.005 * sin(y * 17.0 - uTick * 2.1);
}
/** 0 where the microphone has it, 1 where the camera does. */
float eyeSide(vec2 s){
  return smoothstep(-uLine.z, uLine.z, s.x - seamAt(s.y));
}
/** What the sounds going by have lit here. */
float sounding(vec2 s){
  float sum = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    vec4 w = uWaves[i];
    if (w.w < 0.003) continue;
    float behind = w.z - length(s - w.xy);
    if (behind < -0.05) continue;
    float front = exp(-behind * behind * 520.0);
    float after = smoothstep(-0.01, 0.03, behind) * exp(-behind * 3.4);
    sum += w.w * (front * 0.9 + after * (0.42 + 0.34 * cos(behind * 62.0)));
  }
  return sum;
}
/** What the flash has. */
float flashed(vec2 s){
  float d = length(s - uLens.xy);
  return uFlash * (0.30 + 0.95 * exp(-d * d * 0.75));
}
`;

/**
 * Takes the painted land and shows it through the two instruments. It is painted
 * on a canvas of its own first, at `scale`, and hung in the frame from there.
 */
export function throughBoth(
  land: Mesh<BufferGeometry, ShaderMaterial>,
  senses: Senses,
  uniforms: Record<string, IUniform>,
  scale: number
): Mesh<BufferGeometry, ShaderMaterial> {
  const canvas = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  const studio = new Scene();
  studio.add(land);
  const hung = screen(
    new ShaderMaterial({
      uniforms: { tLand: { value: canvas.texture }, ...uniforms, ...senses },
      vertexShader: VERTEX,
      fragmentShader: HUNG,
      depthTest: false,
      depthWrite: false,
    })
  );
  hung.renderOrder = -10;
  const size = new Vector2();
  hung.onBeforeRender = (renderer, _scene, camera) => {
    const frame = renderer.getRenderTarget();
    if (frame) size.set(frame.width, frame.height);
    else renderer.getDrawingBufferSize(size);
    canvas.setSize(
      Math.max(1, Math.round(size.x * scale)),
      Math.max(1, Math.round(size.y * scale))
    );
    renderer.setRenderTarget(canvas);
    renderer.render(studio, camera);
    renderer.setRenderTarget(frame);
  };
  hung.material.addEventListener('dispose', () => {
    canvas.dispose();
    land.geometry.dispose();
    land.material.dispose();
  });
  return hung;
}

export interface Beam {
  object: Mesh<BufferGeometry, ShaderMaterial>;
  uniforms: {
    /** Of the grip: how high up the line it is, and its radius. */
    uGrip: { value: Vector2 };
    uShown: { value: number };
    /** 0..1: a hand is on it. */
    uHeld: { value: number };
    /** What it leaves alone, below this height: the type of a phone. */
    uFoot: { value: number };
  };
}

/** The line itself, and the grip on it: an ear on one side, an eye on the other. */
export function createBeam(senses: Senses): Beam {
  const uniforms = {
    uGrip: { value: new Vector2(-0.3, 0.07) },
    uShown: { value: 0 },
    uHeld: { value: 0 },
    uFoot: { value: -2 },
  };
  const object = screen(
    new ShaderMaterial({
      uniforms: { ...uniforms, ...senses },
      vertexShader: VERTEX,
      fragmentShader: BEAM,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  object.renderOrder = 8;
  return { object, uniforms };
}

function screen(material: ShaderMaterial): Mesh<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

const VERTEX = /* glsl */ `
varying vec2 vScreen;
void main(){
  vScreen = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const HUNG = /* glsl */ `
uniform sampler2D tLand;
varying vec2 vScreen;
${SENSES}
${SKY_NOISE}
void main(){
  vec3 c = texture2D(tLand, vScreen * 0.5 + 0.5).rgb;
  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  vec2 s = vec2(vScreen.x * uLine.w, vScreen.y);
  float eye = eyeSide(s);
  vec3 out_ = vec3(0.0);
  if (eye < 0.999) {
    // Violet and nearly nothing, until a sound goes over it.
    float w = sounding(s);
    vec3 still = mix(vec3(lum), c, 0.74) * vec3(0.62, 0.36, 0.66) * 0.66 + vec3(0.006, 0.002, 0.012);
    // It is heard in grains, as a spectrogram has it.
    float grain = 0.72 + 0.56 * ring(gl_FragCoord.xy * 0.31, 4096.0);
    vec3 lit = (c * vec3(3.4, 2.3, 1.2) + lum * vec3(3.2, 1.8, 0.5) + vec3(0.085, 0.043, 0.012)) * grain;
    out_ = still + lit * w;
  }
  if (eye > 0.001) {
    // Silver. The lens has no colour at night, and falls off to its corners.
    float f = flashed(s);
    float line = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.7);
    float v = pow(lum, 0.82);
    vec3 plate = v * vec3(0.66, 0.88, 1.0) * (0.92 + 1.7 * f) * line + vec3(0.010, 0.016, 0.021) * f;
    plate += (hash21(floor(gl_FragCoord.xy * 0.5) + floor(uTick * 9.0)) - 0.5) * 0.010 * (0.4 + f);
    out_ = mix(out_, max(plate, 0.0), eye);
  }
  gl_FragColor = vec4(out_, 1.0);
}
`;

const BEAM = /* glsl */ `
uniform vec2 uGrip;
uniform float uShown;
uniform float uHeld;
uniform float uFoot;
varying vec2 vScreen;
${SENSES}
${SKY_NOISE}
float arc(vec2 p, float r, float wide, float open){
  float a = abs(atan(p.y, p.x));
  return smoothstep(wide, wide * 0.35, abs(length(p) - r)) * smoothstep(open + 0.12, open, a);
}
void main(){
  vec2 s = vec2(vScreen.x * uLine.w, vScreen.y);
  float off = s.x - seamAt(s.y);
  float shows = uShown * smoothstep(uFoot - 0.05, uFoot + 0.10, s.y);
  if (abs(off) > 0.2 || shows < 0.004) discard;
  vec2 g = vec2(s.x - seamAt(uGrip.x), s.y - uGrip.x) / uGrip.y;
  float hole = smoothstep(0.86, 1.04, length(g));

  // Warm where it touches the sound, cold where it touches the picture.
  vec3 warm = vec3(1.0, 0.66, 0.26), cold = vec3(0.60, 0.84, 1.0);
  vec3 tone = mix(warm, cold, smoothstep(-0.05, 0.05, off));
  float beat = 0.86 + 0.14 * sin(uTick * 2.1 + s.y * 5.0);
  vec3 c = vec3(1.0, 0.95, 0.86) * exp(-abs(off) * 520.0) * 1.0 * beat;
  c += tone * (exp(-abs(off) * 60.0) * 0.15 + exp(-abs(off) * 17.0) * 0.04) * (1.0 + 0.9 * uHeld);
  // Dust, going up it.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 q = vec2(off * 34.0 + k * 7.0, s.y * 26.0 - uTick * (1.5 + k));
    vec2 cell = floor(q);
    vec2 in_ = fract(q) - 0.5 - (vec2(hash21(cell + 2.0), hash21(cell + 9.0)) - 0.5) * 0.6;
    float mote = step(0.72, hash21(cell + 31.0 * k)) * smoothstep(0.17, 0.03, length(in_));
    c += tone * mote * exp(-abs(off) * 24.0) * 0.8;
  }
  c *= hole;

  // The grip.
  float r = length(g);
  if (r < 1.8) {
    float rim = smoothstep(0.075, 0.02, abs(r - 1.0));
    c += mix(warm, cold, smoothstep(-0.2, 0.2, g.x)) * (rim * 1.1 + exp(-max(0.0, r - 1.0) * 5.0) * step(1.0, r) * 0.20 * (1.0 + 2.0 * uHeld));
    float ear = arc(-(g + vec2(0.10, 0.0)), 0.18, 0.055, 0.95) + arc(-(g + vec2(0.10, 0.0)), 0.40, 0.055, 0.85) * 0.85
              + arc(-(g + vec2(0.10, 0.0)), 0.62, 0.055, 0.72) * 0.65;
    vec2 e = g - vec2(0.42, 0.0);
    float lid = length(vec2(e.x, abs(e.y) + 0.30)) - 0.46;
    float eye = smoothstep(0.05, 0.015, abs(lid)) + smoothstep(0.125, 0.085, length(e));
    c += warm * ear * 0.95 + cold * eye * 0.95;
  }
  gl_FragColor = vec4(c * shows, 1.0);
}
`;
