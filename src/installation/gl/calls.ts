/**
 * What the stations do to the land at dusk: each stream of lanterns lights the vines
 * it rises from, and a voice picked up there goes out over the rows as a ring of light.
 * The ground and every plant on it read the same few numbers.
 */

import { Vector4 } from 'three';
import type { Archive } from '../data';

/** Stations that hold a record at all, and rings under way at once. */
export const POOLS = 8;
export const CALLS = 8;
const LIFE = 5;
/** A station does not start a second ring on the heels of the first, seconds. */
const APART = 1.7;

const uniforms = {
  /** x, z, reach, brightness. */
  uPools: { value: Array.from({ length: POOLS }, () => new Vector4()) },
  /** x, z, when, how loud. */
  uCalls: { value: Array.from({ length: CALLS }, () => new Vector4(0, 0, -99, 0)) },
  /** How much of it there is: this belongs to one act. */
  uCalled: { value: 0 },
  /** How much of the lantern light over the stations. */
  uPooled: { value: 0 },
  uCallTime: { value: 0 },
};
export const callUniforms = uniforms;

/** Light falling on a point of the valley, in valley units. */
export const CALLED = /* glsl */ `
  uniform vec4 uPools[${POOLS}], uCalls[${CALLS}];
  uniform float uCalled, uPooled, uCallTime;
  vec3 called(vec2 at){
    if (uCalled < 0.002) return vec3(0.0);
    float pool = 0.0, ring = 0.0;
    for (int i = 0; i < ${POOLS}; i++) {
      vec2 to = at - uPools[i].xy;
      pool += uPools[i].w / (1.0 + dot(to, to) / (uPools[i].z * uPools[i].z));
    }
    for (int i = 0; i < ${CALLS}; i++) {
      float age = uCallTime - uCalls[i].z;
      if (age < 0.0 || age > ${LIFE.toFixed(1)}) continue;
      float front = distance(at, uCalls[i].xy) - 0.6 - age * 5.4;
      // A crest, and what it leaves glowing behind it.
      float crest = exp(-front * front * 3.4) * 1.7 + 0.16 * exp(min(front, 0.0) * 0.6) * step(front, 0.0);
      ring += crest * uCalls[i].w * exp(-age * 0.45) * (1.0 - age / ${LIFE.toFixed(1)});
    }
    return (vec3(1.0, 0.56, 0.24) * pool * uPooled + vec3(1.35, 0.86, 0.42) * ring) * uCalled;
  }
  /** Where the lantern light comes from. The shorter, the more it comes from all round. */
  vec3 calledFrom(vec2 at){
    if (uCalled < 0.002) return vec3(0.0, 0.5, 0.0);
    vec3 way = vec3(0.0);
    float all = 1e-4;
    for (int i = 0; i < ${POOLS}; i++) {
      vec2 to = uPools[i].xy - at;
      float w = uPools[i].w / (1.0 + dot(to, to) / (uPools[i].z * uPools[i].z));
      // A stream is a tall lamp: its middle, not its foot, is what shines.
      way += normalize(vec3(to.x, 0.6 + uPools[i].z * 0.7, to.y)) * w;
      all += w;
    }
    return way / all;
  }
`;

/** The same light on walls and roofs, for `hazed` materials. */
export const LANTERN_LIT = /* glsl */ `
  {
    vec2 at = (vHazed.xz - uStand.xz) / uStand.w;
    float toward = max(dot(inverseTransformDirection(normal, viewMatrix), calledFrom(at)) * 0.5 + 0.5, 0.0);
    totalEmissiveRadiance += diffuseColor.rgb * called(at) * (toward * toward * toward * 1.7 + 0.1);
  }
`;

/** A light for every station that recorded anything; the fuller ones reach further. */
export function lightPools(archive: Archive) {
  const top = Math.max(...archive.stations.map(s => s.total));
  uniforms.uPools.value.forEach(p => p.set(0, 0, 1, 0));
  archive.stations
    .filter(s => s.total > 0)
    .slice(0, POOLS)
    .forEach((s, i) => {
      const [x, z] = archive.projection.project(s.lat, s.lng);
      const share = Math.sqrt(s.total / top);
      const lit = s.status === 'lost' ? 0.3 : 1;
      uniforms.uPools.value[i].set(x, z, 1 + 2.7 * share, (0.7 + 1.7 * share) * lit);
    });
}

/** Starts a ring at a station, unless its last one has only just left. */
export function call(x: number, z: number, time: number, loud: number): boolean {
  const rings = uniforms.uCalls.value;
  let oldest = rings[0];
  for (const r of rings) {
    if (r.x === x && r.y === z && time - r.z < APART && time >= r.z) return false;
    if (r.z < oldest.z) oldest = r;
  }
  oldest.set(x, z, time, loud);
  return true;
}
