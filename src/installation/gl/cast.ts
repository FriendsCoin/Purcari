/**
 * The film as a projector's film: where a scene has the valley in it, the frame in the gate
 * is thrown on to the very place where it was taken. Threads of light carry the animal there
 * point by point, and there it stands, as high as the trees round it are, in the light of
 * its own recording.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  LineSegments,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Texture,
  Vector3,
  Vector4,
} from 'three';
import { PACK } from '../film/pack';
import { ANIMAL, SHOWN } from './animal';

/** Joints of a thread. */
const JOINTS = 18;
/** The pool of light it stands in: points across it. */
const POOL = 17;
/** How much more of the picture than the window has is thrown. */
const WIDE = 1.5;

const COMMON = /* glsl */ `
  uniform sampler2D uFilm;
  /** The window on the picture: its middle and half its size, from below; and the ground in it. */
  uniform vec4 uSeen;
  uniform float uFoot, uOn, uTime;
  /** Corners of the frame in the gate: lower left, lower right, upper left, upper right. */
  uniform vec3 uGate[4];
  /** Where its feet are in the scene, and a whole picture's width and height there. */
  uniform vec3 uPlace, uRight, uUp;
  ${ANIMAL}
  vec3 there(vec2 p){ return uPlace + uRight * (p.x - uSeen.x) + uUp * (p.y - uFoot); }
  vec3 look(vec2 p){
    vec2 whole = vec2(clamp(p.x, 0.003, 0.997), 1.0 - clamp(1.0 - p.y, 0.004, 0.996) * ${PACK.picture.toFixed(5)});
    return textureLod(uFilm, whole, 0.0).rgb;
  }`;

const threadVertex = /* glsl */ `
  precision highp float;
  attribute vec4 thread;
  varying vec4 vGlow;
  ${COMMON}
  void main(){
    float t = thread.x, seed = thread.w;
    vec2 c = thread.yz * 2.0 - 1.0;
    vec2 p = uSeen.xy + c * uSeen.zw;
    float own = body(uFilm, p);
    vec3 low = mix(uGate[0], uGate[1], thread.y), high = mix(uGate[2], uGate[3], thread.y);
    vec3 from = mix(low, high, thread.z), to = there(p);
    vec3 at = mix(from, to, t);
    // It hangs in the air a little, every one of them by itself.
    float far = length(to - from), bow = sin(t * 3.14159);
    at.y += bow * far * (0.035 + 0.03 * seed);
    at += normalize(cross(to - from, vec3(0.0, 1.0, 0.0))) * bow * far * 0.02 * sin(seed * 40.0 + uTime * 0.25);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    vec3 s = pow(look(p), vec3(1.6)) + 0.1;
    // What goes along it goes from the film to the land.
    float run = fract(t * 1.3 - uTime * (0.16 + 0.1 * seed) + seed * 7.0);
    float pulse = exp(-run * 7.0) + 0.16;
    float ends = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.93, 1.0, t) * 0.6);
    float come = smoothstep(t - 0.08, t + 0.02, uOn * 1.1);
    vGlow = vec4(s * vec3(1.15, 1.0, 0.82), own * pulse * ends * come);
    if (own < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const threadFragment = /* glsl */ `
  precision highp float;
  uniform float uThread;
  varying vec4 vGlow;
  void main(){ gl_FragColor = vec4(vGlow.rgb * vGlow.a * uThread, 1.0); }`;

const bodyVertex = /* glsl */ `
  varying vec2 vPage, vRim;
  ${COMMON}
  void main(){
    vRim = uv * 2.0 - 1.0;
    vPage = uSeen.xy + (uv - 0.5) * 2.0 * ${WIDE.toFixed(2)} * uSeen.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(there(vPage), 1.0);
  }`;
const bodyFragment = /* glsl */ `
  precision highp float;
  uniform float uGain, uSolid;
  varying vec2 vPage, vRim;
  ${COMMON}
  ${SHOWN}
  void main(){
    vec2 p = vPage;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
    float own = body(uFilm, p), halo = about(uFilm, p, 4.0);
    vec2 rim = smoothstep(vec2(0.0), vec2(0.06, 0.09), min(p, 1.0 - p));
    rim *= 1.0 - smoothstep(vec2(0.72), vec2(0.98), abs(vRim));
    // Who is cut off by the picture's lower edge rises out of the land itself.
    rim.y = mix(rim.y, smoothstep(0.0, 0.3, (p.y - uFoot) / (uSeen.w * 2.0)) * rim.y, 1.0 - smoothstep(0.0, 0.03, uFoot));
    // It comes up from the ground, and goes the same way.
    float up = (p.y - uFoot) / (uSeen.w * 2.0);
    float come = smoothstep(up - 0.1, up + 0.25, (uOn - 0.72) / 0.28 * 1.5 - 0.1);
    float a = own * rim.x * rim.y * come;
    vec3 s = shown(grade(look(p), 1.0, 1.0, 1.0, 0.5));
    float edge = own * (1.0 - smoothstep(0.55, 1.0, textureLod(uFilm, inBody(p), 2.0).r));
    vec3 c = s * mix(1.25, 0.9, smoothstep(0.9, 1.0, uSolid)) + vec3(1.0, 0.72, 0.4) * edge * mix(0.28, 0.1, smoothstep(0.9, 1.0, uSolid));
    vec3 air = vec3(1.0, 0.78, 0.5) * halo * (1.0 - own) * 0.07 * rim.x * rim.y * come;
    if (a < 0.004 && halo < 0.01) discard;
    // Part of it is light, and lets through what is behind.
    gl_FragColor = vec4((c * a + air) * uGain, a * uSolid);
  }`;

const poolVertex = /* glsl */ `
  varying vec2 vPage;
  void main(){ vPage = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const poolFragment = /* glsl */ `
  precision highp float;
  uniform float uOn, uGain;
  varying vec2 vPage;
  void main(){
    float r = length(vPage);
    float a = exp(-r * r * 5.0) * (1.0 - smoothstep(0.8, 1.0, r)) * smoothstep(0.7, 1.0, uOn);
    gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * a * 0.42 * uGain, 1.0);
  }`;

export type Cast = ReturnType<typeof buildCast>;

export function buildCast(threads: number) {
  const none = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  none.needsUpdate = true;
  const uniforms = {
    uFilm: { value: none as Texture },
    uSeen: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uFoot: { value: 0 },
    /** 0 nothing, 1 it stands there. */
    uOn: { value: 0 },
    uTime: { value: 0 },
    uGate: { value: [0, 1, 2, 3].map(() => new Vector3()) },
    uPlace: { value: new Vector3() },
    uRight: { value: new Vector3(1, 0, 0) },
    uUp: { value: new Vector3(0, 1, 0) },
    uGain: { value: 1 },
    uSolid: { value: 0.8 },
    uThread: { value: 0.3 },
  };
  const light = {
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  } as const;

  const lines = new BufferGeometry();
  const data = new Float32Array(threads * (JOINTS - 1) * 2 * 4);
  let n = 0;
  for (let i = 0; i < threads; i += 1) {
    // Spread evenly, in no order that the eye would find.
    const x = (i * 0.754877666 + 0.13) % 1;
    const y = (i * 0.569840291 + 0.37) % 1;
    const seed = (i * 0.61803398) % 1;
    for (let j = 0; j < JOINTS - 1; j += 1)
      for (const t of [j, j + 1]) {
        data.set([t / (JOINTS - 1), x, y, seed], n);
        n += 4;
      }
  }
  lines.setAttribute('thread', new BufferAttribute(data, 4));
  lines.setAttribute('position', new BufferAttribute(new Float32Array((data.length / 4) * 3), 3));
  const thread = new LineSegments(
    lines,
    new ShaderMaterial({
      uniforms,
      vertexShader: threadVertex,
      fragmentShader: threadFragment,
      ...light,
    })
  );

  const sheet = new BufferGeometry();
  sheet.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
  sheet.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  sheet.setIndex([0, 1, 2, 2, 1, 3]);
  const figure = new Mesh(
    sheet,
    new ShaderMaterial({
      uniforms,
      vertexShader: bodyVertex,
      fragmentShader: bodyFragment,
      ...light,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    })
  );

  const ground = new BufferGeometry();
  const at = new BufferAttribute(new Float32Array(POOL * POOL * 3), 3).setUsage(DynamicDrawUsage);
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j < POOL; j += 1)
    for (let i = 0; i < POOL; i += 1) {
      uv.push(i / (POOL - 1), j / (POOL - 1));
      const a = j * POOL + i;
      if (i < POOL - 1 && j < POOL - 1)
        index.push(a, a + 1, a + POOL, a + POOL, a + 1, a + POOL + 1);
    }
  ground.setAttribute('position', at);
  ground.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  ground.setIndex(index);
  const pool = new Mesh(
    ground,
    new ShaderMaterial({
      uniforms,
      vertexShader: poolVertex,
      fragmentShader: poolFragment,
      ...light,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    })
  );

  const group = new Group();
  group.visible = false;
  [pool, figure, thread].forEach((o, i) => {
    o.frustumCulled = false;
    // Over the scene, and under the film.
    o.renderOrder = 3 + i * 0.5;
    group.add(o);
  });
  return {
    group,
    uniforms,
    /** The pool lies on the ground round a place, `wide` across. */
    lie(x: number, z: number, wide: number, height: (x: number, z: number) => number) {
      const p = at.array as Float32Array;
      for (let j = 0; j < POOL; j += 1)
        for (let i = 0; i < POOL; i += 1) {
          const px = x + (i / (POOL - 1) - 0.5) * wide;
          const pz = z + (j / (POOL - 1) - 0.5) * wide;
          p.set([px, height(px, pz) + 0.05, pz], (j * POOL + i) * 3);
        }
      at.needsUpdate = true;
    },
    dispose() {
      for (const o of [pool, figure, thread]) {
        o.geometry.dispose();
        (o.material as ShaderMaterial).dispose();
      }
      none.dispose();
    },
  };
}
