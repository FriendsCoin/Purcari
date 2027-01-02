/**
 * The end of the film, while the film is not in the scene: it hangs in from the right side of
 * the page with the first few frames on it, and by it the rest is pulled in. Like the table
 * it lies on the page, and is drawn after everything else.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  MathUtils,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Texture,
  type WebGLRenderer,
} from 'three';
import { PITCH } from '../film/paths';
import type { TheEnd } from '../film/state';
import { FILM } from './strip';

const ALONG = 44;
const POINTS = ALONG * 2;
const PAST = 0.53;
/** Frames there can be on it before they come round again. */
const FRAMES = 8;
/** How long it takes to come, to be pulled in, or to be gone, seconds. */
const COMES = 1.1;
const GOES = 0.55;

const vertex = /* glsl */ `
  attribute vec2 film;
  attribute float light;
  varying vec2 vFilm;
  varying float vLight;
  void main(){ vFilm = film; vLight = light; gl_Position = projectionMatrix * vec4(position, 1.0); }`;

const fragment = /* glsl */ `
  precision highp float;
  uniform float uOn[${FRAMES}];
  uniform float uFade;
  varying vec2 vFilm;
  varying float vLight;
  vec3 lampOf(vec3 s){ return pow(max(s, 0.0), vec3(2.2)); }
  vec3 blankFrame(float n, vec2 p, float in_){ return vec3(0.03, 0.012, 0.006); }
  ${FILM}
  void main(){
    float v = vFilm.y, at = vFilm.x;
    float u = fract(at) - 0.5;
    vec2 dx = dFdx(vFilm), dy = dFdy(vFilm);
    float aa = max(0.0008, 0.75 * max(length(vec2(dx.x * PITCH, dx.y)), length(vec2(dy.x * PITCH, dy.y))));
    vec2 px = vec2(length(vec2(dx.x, dy.x)) * PITCH / (2.0 * HALF.x), length(vec2(dx.y, dy.y)) / (2.0 * HALF.y)) * uTile;
    float n = 0.0, k = mod(floor(at), ${FRAMES.toFixed(1)});
    for (int i = 0; i < ${FRAMES}; i += 1) if (abs(float(i) - k) < 0.5) n = uOn[i];
    vec4 got = piece(n, u, u * PITCH, v, aa, clamp(log2(max(px.x, px.y)) - 0.35, 0.0, 3.0));
    float alpha = got.a * (1.0 - smoothstep(0.5 - aa, 0.5 + aa * 0.5, abs(v))) * smoothstep(0.0, 2.0 * aa, at * PITCH) * uFade;
    if (alpha < 0.004) discard;
    vec3 c = got.rgb * vLight * 1.16;
    // Where it bends towards the one who stands before it, it shines.
    c += vec3(0.62, 0.5, 0.4) * 0.1 * pow(clamp(1.3 - vLight, 0.0, 1.0), 3.0);
    c += vec3(0.95, 0.68, 0.42) * 0.07 * smoothstep(0.5 - 0.02 - aa * 2.0, 0.5 - aa, abs(v));
    gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), alpha);
  }`;

export type Tail = ReturnType<typeof buildTail>;

export function buildTail(shared: Record<string, { value: unknown }>, sheet: Texture) {
  const geometry = new BufferGeometry();
  const at = new BufferAttribute(new Float32Array(POINTS * 3), 3).setUsage(DynamicDrawUsage);
  const film = new BufferAttribute(new Float32Array(POINTS * 2), 2).setUsage(DynamicDrawUsage);
  const light = new BufferAttribute(new Float32Array(POINTS), 1).setUsage(DynamicDrawUsage);
  const index: number[] = [];
  for (let i = 0; i < ALONG - 1; i += 1) {
    const k = i * 2;
    index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  geometry.setAttribute('position', at);
  geometry.setAttribute('film', film);
  geometry.setAttribute('light', light);
  geometry.setIndex(index);
  const uniforms = {
    ...shared,
    uSheet: { value: sheet },
    uOn: { value: new Array<number>(FRAMES).fill(0) },
    uFade: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    side: 2,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera(0, 1, 0, 1, -1, 1);

  const s = { here: 0, gone: 0, out: 0, speed: 0, time: 0 };

  return {
    uniforms,
    /** One step of it. False while there is nothing of it to be seen. */
    run(
      delta: number,
      end: TheEnd,
      size: { width: number; height: number },
      frames: number[],
      calm: boolean
    ): boolean {
      // Pulled in, it goes on the way the hand went; otherwise back to where it came from.
      if (end.on) s.gone = 0;
      const to = end.on ? 1 : 0;
      if (end.on) s.here = Math.min(1, s.here + delta / (calm ? 0.3 : COMES));
      else if (end.taken) s.gone = Math.min(1, s.gone + delta / (calm ? 0.3 : GOES));
      else s.here = Math.max(0, s.here - delta / (calm ? 0.3 : GOES));
      if (s.gone >= 1) s.here = 0;
      if (s.here <= 0) {
        s.out = 0;
        s.speed = 0;
        return false;
      }
      s.time += calm ? 0 : delta;
      const pitch = end.wide * PITCH;
      const rest = (end.held ? end.pull : 0) + (end.near && !end.held ? end.wide * 0.34 : 0);
      // On a spring, and it swings a little when it is let go.
      if (calm || end.held) s.out += (rest - s.out) * (1 - Math.exp(-delta * 22));
      else {
        for (let left = Math.min(0.1, delta); left > 0; left -= 1 / 120) {
          const h = Math.min(left, 1 / 120);
          s.speed += ((rest - s.out) * 90 - s.speed * 11) * h;
          s.out += s.speed * h;
        }
      }
      const come = 1 - (1 - s.here) ** 3;
      const go = s.gone * s.gone;
      const long =
        end.long * (to || end.taken ? come : s.here * s.here) + s.out + go * size.width * 0.5;
      uniforms.uFade.value = (1 - MathUtils.smoothstep(s.gone, 0.35, 1)) * Math.min(1, s.here * 4);
      for (let i = 0; i < FRAMES; i += 1)
        uniforms.uOn.value[i] = frames.length ? frames[i % frames.length] : 0;

      const p = at.array as Float32Array;
      const q = film.array as Float32Array;
      const l = light.array as Float32Array;
      const whole = Math.max(1, long + 24);
      let x = size.width + 24;
      let { y } = end;
      let z = 0;
      for (let i = 0; i < ALONG; i += 1) {
        const from = (i / (ALONG - 1)) * whole;
        const left = whole - from;
        // Held at the side it sags, and the cut end of it curls, as film does.
        const sway = Math.sin(s.time * 0.9) * 0.05 + Math.sin(s.time * 1.7 + 1) * 0.02;
        const tip = Math.min(1.4, from / end.long);
        const slope = tip * tip * (0.085 + sway + s.speed * 0.00006);
        const curl =
          (1.02 + 0.1 * Math.sin(s.time * 1.2 + 2)) * Math.exp(-left / (pitch * 0.5)) -
          0.3 * Math.sin((left / pitch) * 1.5 - s.time * 0.5) * Math.min(1, left / pitch) * 0.6;
        if (i) {
          const step = whole / (ALONG - 1);
          x -= step * Math.cos(curl) * Math.cos(slope);
          y += step * Math.sin(slope);
          z += step * Math.sin(curl);
        }
        const wide = end.wide * (1 + z / (end.wide * 9));
        for (let j = 0; j < 2; j += 1) {
          const v = j ? -PAST : PAST;
          const k = i * 2 + j;
          p[k * 3] = x - v * wide * Math.sin(slope);
          p[k * 3 + 1] = y - v * wide * Math.cos(slope);
          p[k * 3 + 2] = 0;
          q[k * 2] = left / pitch;
          q[k * 2 + 1] = v;
          l[k] = 0.42 + 0.58 * Math.cos(curl);
        }
      }
      at.needsUpdate = true;
      film.needsUpdate = true;
      light.needsUpdate = true;
      camera.right = size.width;
      camera.bottom = size.height;
      camera.updateProjectionMatrix();
      return true;
    },
    draw(gl: WebGLRenderer) {
      const clear = gl.autoClear;
      gl.autoClear = false;
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      gl.autoClear = clear;
    },
    compile: (gl: WebGLRenderer) => void gl.compile(scene, camera),
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
