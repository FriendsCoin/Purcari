/**
 * Eyes on the far shore: a pair for every frame the cameras took in the dark. They are shut
 * until a moon is taken in the hand; then the pairs of the nights it stood like that open,
 * as many as the scene counts in words.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { mulberry32 } from '../layouts';
import { LAKE_PHASE, SAME, nightFrames } from '../moon';
import { rise, shoreAt } from './shore';

/** The stretch of the shore the scene of the summer looks at, as bearings from the lake's middle. */
const ARC: [number, number] = [-2.86, -0.46];
/** What a lamp finds in them: green in those that hunt, pale in deer, amber in the rest. */
const TINT: Array<[RegExp, [number, number, number], number]> = [
  [/лис|шакал|кот|кошк|куниц|собак/i, [0.55, 1, 0.42], 0.9],
  [/косул|олен/i, [0.74, 0.9, 1], 1.9],
  [/кабан/i, [1, 0.5, 0.22], 1.2],
  [/заяц|барсук/i, [1, 0.62, 0.3], 0.6],
];

export function buildEyes(archive: Archive) {
  const frames = nightFrames(archive);
  const rnd = mulberry32(187);
  const at = new Float32Array(frames.length * 6);
  const eye = new Float32Array(frames.length * 8);
  const tint = new Float32Array(frames.length * 6);
  frames.forEach(({ record, phase }, k) => {
    const name = archive.species[archive.sp[record]].ru;
    const [, colour, tall] = TINT.find(t => t[0].test(name)) ?? [null, [1, 0.8, 0.6], 1];
    const a = ARC[0] + rnd() * (ARC[1] - ARC[0]);
    // On the bank, before the first trees.
    const out = 0.2 + rnd() * 1.1;
    const r = shoreAt(a) + out;
    const y = Math.max(0.25, rise(a, out)) + tall * (0.7 + rnd() * 0.5);
    const beat = rnd();
    // The pair is set across the line of sight from the lake's middle.
    const half = 0.5 + tall * 0.12;
    for (const side of [-1, 1]) {
      const j = k * 2 + (side + 1) / 2;
      const b = a + (side * half) / r;
      at.set([Math.cos(b) * r, y, Math.sin(b) * r], j * 3);
      eye.set([phase, beat, 0.5 + tall * 0.16, rnd()], j * 4);
      tint.set(colour, j * 3);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('aEye', new BufferAttribute(eye, 4));
  geometry.setAttribute('aTint', new BufferAttribute(tint, 3));
  const uniforms = {
    /** The moon in the hand: its phase, how firmly it is held, how wide it is the same moon, how lit. */
    uMoon: { value: new Vector4(LAKE_PHASE, 0, SAME, 1) },
    uTime: { value: 0 },
    uLevel: { value: 0 },
    uPixel: { value: 0.002 },
    uDense: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aEye; // the moon it was under, its own beat, its size, a grain of chance
      attribute vec3 aTint;
      uniform vec4 uMoon;
      uniform float uTime, uLevel, uPixel, uDense;
      varying vec4 vGlow;
      void main(){
        float off = abs(fract(aEye.x - uMoon.x + 0.5) - 0.5);
        float open = (1.0 - step(uMoon.z, off)) * uMoon.y * uLevel;
        // Now and then it blinks, and it turns its head: the shine comes and goes.
        float beat = fract(uTime * 0.09 + aEye.y);
        open *= 1.0 - smoothstep(0.9, 0.915, beat) * (1.0 - smoothstep(0.955, 0.97, beat));
        open *= 0.62 + 0.38 * sin(uTime * (0.5 + aEye.y) + aEye.y * 41.0);
        // Under a dark moon they are all there is to see on the shore.
        vGlow = vec4(aTint, open * mix(1.0, 0.5, uMoon.w));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = open > 0.001 ? uDense * max(2.2, 2.6 * aEye.z / (uPixel * max(-mv.z, 1.0))) : 0.0;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 vGlow;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = 1.0 - smoothstep(0.25, 1.0, d);
        gl_FragColor = vec4(vGlow.rgb * vGlow.rgb * (core * core * 1.7 * vGlow.a), 1.0);
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 9;
  return { points, uniforms, pairs: frames.length };
}
