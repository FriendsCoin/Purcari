/**
 * What the air looks like at the horizon in a given direction. The sky, the far
 * edge of the valley and every tree fade to this one function, which is why the
 * ground has no visible end.
 */

import { Vector4, type Material } from 'three';
import type { World } from '../world';

export const HAZE = /* glsl */ `
  uniform vec3 uHorizon, uGlow, uSun;
  uniform float uAir;
  vec3 haze(vec3 dir){
    float az = dot(normalize(dir.xz + vec2(1e-5)), normalize(uSun.xz + vec2(1e-5))) * 0.5 + 0.5;
    return mix(uHorizon, uGlow, pow(az, 5.0) * 0.8);
  }
`;

/**
 * Below the horizon the same air lies in banks: a floor of mist the model stands
 * in. It is found by following the ray down to that floor, so the sky behind the
 * edge and the edge itself land on the same cloud and there is still no seam.
 * Needs HAZE before it.
 */
export const MIST = /* glsl */ `
  uniform float uDrift;
  uniform vec4 uStand;
  uniform float uBound;
  float mistHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float mistNoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mistHash(i), mistHash(i + vec2(1, 0)), f.x), mix(mistHash(i + vec2(0, 1)), mistHash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 mist(vec3 dir){
    vec3 d = normalize(dir);
    vec3 air = haze(d);
    float fall = max(-d.y, 0.0);
    vec3 eye = (cameraPosition - uStand.xyz) / uStand.w;
    float t = (eye.y + 5.0) / max(fall, 0.004);
    vec2 p = (eye.xz + d.xz * t) * 0.028;
    p += vec2(uDrift * 0.012, uDrift * 0.005);
    p += (vec2(mistNoise(p * 0.8 + 3.0), mistNoise(p * 0.8 + 17.0)) - 0.5) * 1.6;
    float n = mistNoise(p) * 0.5 + mistNoise(p * 2.1 + 5.0) * 0.28 + mistNoise(p * 4.7 + 9.0) * 0.15 + mistNoise(p * 9.6) * 0.07;
    // Which side of a bank the sun is on.
    vec2 s = normalize(uSun.xz + vec2(1e-5)) * 0.35;
    float lee = mistNoise(p + s) - mistNoise(p - s);
    float show = smoothstep(0.012, 0.09, fall) * exp(-t * 0.0022);
    float body = smoothstep(0.25, 0.72, n);
    return air * (1.0 + show * ((body - 0.55) * 0.42 - lee * 0.22)) + uGlow * show * body * 0.05;
  }
`;

/** Shared clock for the mist; the sky moves it. */
export const drift = { value: 0 };
/** Offset and scale of the valley, so its mist keeps its shape at any size. */
export const stand = { value: new Vector4(0, 0, 0, 1) };
/** Distances are multiplied by this before they turn to haze. */
export const air = { value: 1 };
/** How far the valley's edges have gone into the mist; the model has a cut edge instead. */
export const bound = { value: 1 };

export const hazeUniforms = (world: World) => ({
  uHorizon: { value: world.sky.horizon },
  uGlow: { value: world.sky.glow },
  uSun: { value: world.sun },
  uDrift: drift,
  uStand: stand,
  uAir: air,
  uBound: bound,
});

/** Puts distance between the eye and a stock lit material, as the ground has it. */
export function hazed<M extends Material>(
  material: M,
  world: World,
  more?: { vertex?: string; body?: string; fragment?: string; glow?: string; uniforms?: object }
): M {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, hazeUniforms(world), more?.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vHazed;\n${more?.vertex ?? ''}`
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vec4 hazedAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hazedAt = instanceMatrix * hazedAt;
        #endif
        vHazed = (modelMatrix * hazedAt).xyz;
        ${more?.body ?? ''}`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vHazed;\n${HAZE}\n${more?.fragment ?? ''}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${more?.glow ?? ''}`
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        vec3 look = vHazed - cameraPosition;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, haze(look), smoothstep(70.0, 190.0, length(look) * uAir) * 0.72);`
      );
  };
  return material;
}
