/**
 * Every voice as a bird with wings, wherever the act lets birds fly. They share the
 * grains' uniforms and the numbers that say where a grain is, so a bird is always in the
 * place of the point of light it takes over from.
 */

import {
  BufferAttribute,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  RGBAFormat,
  ShaderMaterial,
  type BufferGeometry,
  type IUniform,
} from 'three';
import type { Species } from '../data';
import { ROWS, plumage } from '../plumage';
import type { World } from '../world';
import { BIRD_FRAGMENT, BIRD_VERTEX } from './particleShader';

/** Where the wing is cut across, from the body out. */
const CUTS = [0.02, 0.2, 0.42, 0.58, 0.74, 0.88, 1];
const RINGS = 7;
const SIDES = 4;

/** Parts of a bird and places on them; the shader knows how big they are. */
function model() {
  const at: number[] = [];
  const index: number[] = [];
  const add = (...p: number[]) => at.push(...p) / 3 - 1;
  /** Two rows of vertices joined into a strip, seen from above unless `under`. */
  const join = (p: number[], q: number[], under: boolean) => {
    for (let i = 0; i < p.length - 1; i += 1) {
      const [a, b, c, d] = under
        ? [p[i + 1], p[i], q[i + 1], q[i]]
        : [p[i], p[i + 1], q[i], q[i + 1]];
      index.push(a, b, c, b, d, c);
    }
  };
  for (const side of [-1, 1]) {
    const lead = CUTS.map(x => add(side * x, 0, 0));
    const trail = CUTS.map(x => add(side * x, 1, 0));
    join(lead, trail, side < 0);
  }
  const rings = Array.from({ length: RINGS }, (_, r) =>
    Array.from({ length: SIDES + 1 }, (_s, k) => add(r, k / SIDES, 1))
  );
  for (let r = 0; r < RINGS - 1; r += 1) join(rings[r], rings[r + 1], false);
  const feathers = [-1, -0.5, 0, 0.5, 1];
  join(
    feathers.map(x => add(x, 0, 2)),
    feathers.map(x => add(x, 1, 2)),
    false
  );
  join([add(-1, 0, 3), add(1, 0, 3)], [add(-1, 1, 3), add(1, 1, 3)], false);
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
  species: Species[],
  world: Pick<World, 'sun' | 'sky'>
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
  const table = new DataTexture(plumage(species), species.length, ROWS, RGBAFormat, FloatType);
  table.needsUpdate = true;
  const material = new ShaderMaterial({
    vertexShader: BIRD_VERTEX,
    fragmentShader: BIRD_FRAGMENT,
    side: DoubleSide,
    defines: { STATIONS: (uniforms.uWine.value as unknown[]).length },
    uniforms: Object.assign(uniforms, {
      uPlumage: { value: table },
      uSun: { value: world.sun },
      uGlow: { value: world.sky.glow },
      uMid: { value: world.sky.mid },
      uHorizon: { value: world.sky.horizon },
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
      table.dispose();
    },
  };
}
