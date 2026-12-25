/**
 * The rank of species strung as a harp: a string for each, as tall as its records are
 * many, hung from the curve they all make together. A string that sings also shakes.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Archive } from '../data';
import { stringHeight, tailAt } from '../layouts';
import { INK } from '../theme';
import { Choice } from './choice';

/** Voices that can be sounding at the same time. */
export const CHANTS = 12;

/** How far a string of the species has swung sideways at a height, and how wide it blurs. */
export const PLUCK = /* glsl */ `
  uniform vec2 uChant[${CHANTS}];
  vec2 pluck(float species, float y, float tall, float now){
    float at = clamp(y / tall, 0.0, 1.0);
    float reach = min(0.4, 0.05 + tall * 0.022);
    vec2 sum = vec2(sin(now * 0.9 + species * 0.7) * 0.03 * sin(3.14159 * at), 0.0);
    for (int i = 0; i < ${CHANTS}; i++) {
      if (abs(species - uChant[i].x) > 0.5) continue;
      float age = max(now - uChant[i].y, 0.0);
      float dies = exp(-age * 1.35) * smoothstep(0.0, 0.05, age) * reach;
      float first = sin(3.14159 * at), second = sin(6.28318 * at);
      sum.x += dies * (first * cos(age * 27.0) + 0.4 * second * cos(age * 51.0) * exp(-age));
      sum.y += dies * (first + 0.3 * abs(second));
    }
    return sum;
  }
`;

export function buildHarp(archive: Archive, chant: Vector2[]) {
  const group = new Group();
  const uniforms = {
    uLevel: { value: 0 },
    uTime: { value: 0 },
    uChant: { value: chant },
    /** The one species being looked at, or −1. */
    uOnly: { value: new Choice() },
    /** World units a pixel covers at a distance of one. */
    uPixel: { value: 0.001 },
    uMirror: { value: 0 },
  };
  /** The camera the visitor looks through; the water has another. */
  const seen: { by: Camera | null } = { by: null };

  const n = archive.species.length;
  const foot = new Float32Array(n * 4);
  const who = new Float32Array(n * 2);
  archive.species.forEach((s, i) => {
    const [x, z] = tailAt(archive, s.id);
    foot.set([x, z, stringHeight(s), s.id], i * 4);
    who.set([s.doubtful ? 1 : 0, (i * 0.618) % 1], i * 2);
  });
  const g = new InstancedBufferGeometry();
  const STEPS = 24;
  const at: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= STEPS; k += 1) {
    at.push(-1, k / STEPS, 0, 1, k / STEPS, 0);
    if (k < STEPS) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aFoot', new InstancedBufferAttribute(foot, 4));
  g.setAttribute('aWho', new InstancedBufferAttribute(who, 2));
  g.setIndex(index);
  g.instanceCount = n;
  const strings = new Mesh(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { ...uniforms, uDoubt: { value: new Color(INK.doubt) } },
      vertexShader: /* glsl */ `
        attribute vec4 aFoot; // x, z, height, species
        attribute vec2 aWho; // doubtful, seed
        uniform vec2 uOnly;
        uniform float uTime, uPixel, uMirror;
        ${PLUCK}
        varying vec4 vS; // across, along, blur, voice
        varying vec2 vWho;
        varying float vShow;
        void main(){
          float y = position.y * aFoot.z;
          vec2 swing = pluck(aFoot.w, y, aFoot.z, uTime);
          vec3 w = (modelMatrix * vec4(aFoot.x, y, aFoot.y, 1.0)).xyz;
          float d = distance(w, cameraPosition);
          // A shaking string is seen as the whole room it shakes in.
          float half1 = max(0.035, uPixel * d * 0.8);
          float wide = half1 + swing.y;
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          w += right * (position.x * wide + swing.x * 0.35);
          float voice = 0.0;
          for (int i = 0; i < ${CHANTS}; i++)
            if (abs(aFoot.w - uChant[i].x) < 0.5) voice = max(voice, exp(-max(uTime - uChant[i].y, 0.0) * 1.1));
          vS = vec4(position.x, position.y, half1 / wide, voice);
          vWho = aWho;
          // A doubtful species has a string only in the water.
          vShow = mix(1.0, uMirror, aWho.x) * mix(1.0, mix(0.12, 1.6, step(abs(aFoot.w - uOnly.x), 0.5)), uOnly.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uDoubt;
        uniform float uLevel, uTime;
        varying vec4 vS;
        varying vec2 vWho;
        varying float vShow;
        void main(){
          float across = abs(vS.x);
          float core = 1.0 - smoothstep(0.0, 1.0, across / max(vS.z, 0.001));
          // The blur is brightest where the string turns back, at its edges.
          float blur = (1.0 - vS.z) * smoothstep(1.0, 0.86, across) * (0.35 + 0.65 * across * across) * vS.z * 4.5;
          vec3 c = mix(vec3(1.0, 0.86, 0.62), uDoubt * 1.9, vWho.x);
          // A gleam goes up each string in its own time.
          float up = fract(uTime * 0.09 + vWho.y);
          float gleam = exp(-(vS.y - up * 1.4 + 0.2) * (vS.y - up * 1.4 + 0.2) * 49.0);
          float lit = core * (0.035 + 0.4 * gleam + 0.6 * vS.w) + blur * 0.5 * vS.w;
          gl_FragColor = vec4(c * lit * vShow * uLevel, 1.0);
        }`,
    })
  );
  strings.frustumCulled = false;
  strings.renderOrder = 8;
  strings.onBeforeRender = (_r, _s, camera) => {
    strings.material.uniforms.uMirror.value = camera === seen.by ? 0 : 1;
    strings.material.uniformsNeedUpdate = true;
  };
  group.add(strings);

  // The curve they hang from is the finding itself: a few common species, then a long tail.
  const sure = archive.species.filter(s => !s.doubtful);
  const FINE = 8;
  const bend = new CatmullRomCurve3(
    sure.map(s => {
      const [x, z] = tailAt(archive, s.id);
      return new Vector3(x, stringHeight(s), z);
    }),
    false,
    'centripetal'
  );
  const neck = bend.getPoints((sure.length - 1) * FINE);
  const np: number[] = [];
  const nd: number[] = [];
  const ns: number[] = [];
  const ni: number[] = [];
  neck.forEach((p, i) => {
    const [a, b] = [neck[Math.max(0, i - 1)], neck[Math.min(neck.length - 1, i + 1)]];
    for (const side of [-1, 1]) {
      np.push(p.x, p.y, p.z);
      nd.push(b.x - a.x, b.y - a.y, b.z - a.z);
      ns.push(side, i / (neck.length - 1));
    }
    if (i < neck.length - 1) ni.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  });
  const ng = new BufferGeometry();
  ng.setAttribute('position', new BufferAttribute(new Float32Array(np), 3));
  ng.setAttribute('aAlong', new BufferAttribute(new Float32Array(nd), 3));
  ng.setAttribute('aSide', new BufferAttribute(new Float32Array(ns), 2));
  ng.setIndex(ni);
  const beam = new Mesh(
    ng,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aAlong;
        attribute vec2 aSide;
        uniform float uPixel;
        varying vec2 vSide;
        varying float vCore;
        void main(){
          vSide = aSide;
          vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
          vec3 look = w - cameraPosition;
          float half1 = max(0.045, uPixel * length(look) * 0.8);
          float wide = half1 * 6.0;
          vCore = half1 / wide;
          w += normalize(cross(aAlong, look)) * aSide.x * wide;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOnly;
        uniform float uLevel, uTime;
        varying vec2 vSide;
        varying float vCore;
        void main(){
          float across = abs(vSide.x);
          float core = 1.0 - smoothstep(vCore * 0.5, vCore, across);
          float halo = pow(max(1.0 - across, 0.0), 3.0) * 0.1;
          float run = fract(uTime * 0.07);
          float gleam = exp(-(vSide.y - run * 1.3 + 0.1) * (vSide.y - run * 1.3 + 0.1) * 169.0);
          // It is drawn from the tall end on arrival.
          float drawn = smoothstep(0.0, 0.08, uLevel * 1.1 - vSide.y);
          vec3 c = vec3(1.0, 0.8, 0.52);
          gl_FragColor = vec4(c * (core * (0.34 + 1.1 * gleam) + halo * (1.0 + 2.0 * gleam)) * drawn * uLevel * mix(1.0, 0.35, uOnly.y), 1.0);
        }`,
    })
  );
  beam.frustumCulled = false;
  beam.renderOrder = 8;
  group.add(beam);
  return { group, uniforms, seen };
}
