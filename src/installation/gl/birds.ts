/**
 * Every voice as a bird with wings, wherever the act lets birds fly. They share the
 * grains' uniforms and the numbers that say where a grain is, so a bird is always in the
 * place of the point of light it takes over from.
 */

import {
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type BufferGeometry,
  type IUniform,
} from 'three';
import type { World } from '../world';
import { BIRD_FRAGMENT, BIRD_VERTEX } from './particleShader';

/** Half a wing: how far out, leading edge, trailing edge. */
const WING: Array<[out: number, lead: number, trail: number]> = [
  [0.04, 0.17, -0.17],
  [0.45, 0.24, -0.12],
  [0.76, 0.12, -0.13],
  [1, -0.14, -0.17],
];

function model() {
  const at: number[] = [];
  const index: number[] = [];
  const add = (...p: number[]) => at.push(...p) / 3 - 1;
  for (const side of [-1, 1]) {
    const rows = WING.map(([x, lead, trail]) => [add(side * x, 0, lead), add(side * x, 0, trail)]);
    for (let i = 0; i < rows.length - 1; i += 1) {
      const [a, b] = rows[i];
      const [c, d] = rows[i + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  // The body is on the axis, so the beat of the wings leaves it alone.
  const nose = add(0, 0.01, 0.42);
  const rump = add(0, 0.01, -0.34);
  const round = [
    [0.075, 0],
    [0, 0.07],
    [-0.075, 0],
    [0, -0.075],
  ].map(([x, y]) => add(x, y, 0.12));
  round.forEach((p, i) => {
    const q = round[(i + 1) % round.length];
    index.push(nose, p, q, rump, q, p);
  });
  index.push(add(0, 0.01, -0.26), add(0.13, 0.01, -0.6), add(-0.13, 0.01, -0.6));
  return { at: new Float32Array(at), index };
}

const SHARED = [
  'position',
  'aTo',
  'aColorFrom',
  'aColorTo',
  'aSizeFrom',
  'aSizeTo',
  'aScatter',
  'aWhen',
  'aWho',
  'aTag',
  'aAxis',
];

export function buildBirds(
  grains: BufferGeometry,
  uniforms: Record<string, IUniform>,
  world: World
) {
  const { at, index } = model();
  const g = new InstancedBufferGeometry();
  g.setIndex(index);
  g.setAttribute('aWing', new BufferAttribute(at, 3));
  // The same arrays under another divisor.
  for (const name of SHARED) {
    const { array, itemSize } = grains.getAttribute(name) as BufferAttribute;
    g.setAttribute(name, new InstancedBufferAttribute(array as Float32Array, itemSize));
  }
  const count = grains.getAttribute('position').count;
  const go = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  go.setUsage(DynamicDrawUsage);
  g.setAttribute('aGo', go);
  g.instanceCount = count;
  const material = new ShaderMaterial({
    vertexShader: BIRD_VERTEX,
    fragmentShader: BIRD_FRAGMENT,
    side: DoubleSide,
    uniforms: Object.assign(uniforms, {
      uSun: { value: world.sun },
      uGlow: { value: world.sky.glow },
      uMid: { value: world.sky.mid },
    }),
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return {
    mesh,
    go,
    /** The grains have written into these of the shared arrays. */
    changed(names: string[]) {
      for (const name of names) g.getAttribute(name).needsUpdate = true;
    },
    dispose() {
      g.dispose();
      material.dispose();
    },
  };
}
