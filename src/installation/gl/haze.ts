/**
 * What the air looks like at the horizon in a given direction. The sky, the far
 * edge of the valley and every tree fade to this one function, which is why the
 * ground has no visible end.
 */

import { DataTexture, Vector2, Vector4, type Material, type Texture } from 'three';
import type { World } from '../world';

export const HAZE = /* glsl */ `
  uniform vec3 uHorizon, uGlow, uSun;
  uniform float uAir;
  vec3 haze(vec3 dir){
    // Straight away from the sun rounding takes this below nothing, and a power of that is
    // no number at all: the glow would spread it over the whole picture.
    float az = max(dot(normalize(dir.xz + vec2(1e-5)), normalize(uSun.xz + vec2(1e-5))) * 0.5 + 0.5, 0.0);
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

/**
 * How much air there is in front of a point of the valley. Distance thins it out
 * evenly; the night's mist lies in the low ground, so hills stand out of it and the
 * river runs under it. Both places in valley units, `far` as the haze counts it.
 * Needs MIST before it.
 */
export const AERIAL = /* glsl */ `
  uniform float uPool, uFar, uDusk;
  uniform sampler2D uLanes;
  uniform vec4 uLanesBox;
  /** Once the sun is down the eye loses colour before it loses light: grass goes grey-blue
      wherever no lamp is near, and only what is lit stays green. */
  vec3 dusky(vec3 c){
    const vec3 seen = vec3(0.22, 0.62, 0.16);
    float l = dot(c, seen);
    vec3 tint = uHorizon / max(dot(uHorizon, seen), 1e-3);
    return mix(c, l * 0.9 * tint, uDusk * (1.0 - smoothstep(0.035, 0.22, l)));
  }
  float aerial(vec3 at, vec3 eye, float far){
    float thin = 1.0 - exp(-pow(far / 330.0, 1.9));
    const float H = 1.35;
    float rise = eye.y - at.y;
    float between = H * (exp(-max(at.y, 0.0) / H) - exp(-max(eye.y, 0.0) / H)) / (abs(rise) < 0.01 ? 0.01 : rise);
    vec2 p = at.xz * 0.055 + vec2(uDrift * 0.012, uDrift * 0.005);
    float bank = mistNoise(p) * 0.55 + mistNoise(p * 2.3 + 5.0) * 0.3 + mistNoise(p * 5.1 + 9.0) * 0.15;
    // Banks with clear lanes between them, and no deeper for being further off.
    // Moving water keeps a lane of clear air over it.
    float lane = 1.0 - 0.95 * smoothstep(0.1, 0.55, textureLod(uLanes, (at.xz - uLanesBox.xy) * uLanesBox.zw, 1.0).r);
    float pool = lane * uPool * far / (1.0 + far * 0.006) * between * 1.15 * smoothstep(0.38, 0.8, bank);
    return 1.0 - (1.0 - thin) * exp(-pool);
  }
  /** Its colour: the haze of that quarter, burning where the sun is behind it. */
  vec3 litAir(vec3 look){
    float s = max(dot(normalize(look), uSun), 0.0);
    return haze(look) * 1.04 + uGlow * (pow(s, 7.0) * 0.3 + pow(s, 60.0) * 0.35) * smoothstep(-0.03, 0.03, uSun.y);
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

/** How far colour has gone from whatever no lamp shines on, 0–1. */
export const dusk = { value: 0 };
/** Mist lying in the low ground, 0–1. */
export const pool = { value: 0 };
/** Where the water is, for the mist to keep off it, and the ground the picture covers: see
 *  Horizon's box. All dry until the country beyond has come. */
export const lanes = {
  map: { value: new DataTexture(new Uint8Array(4), 1, 1) as Texture },
  box: { value: new Vector4(0, 0, 0, 0) },
  /** The same for the surveyed valley alone, drawn finer, and half its width and depth. */
  bed: { value: new DataTexture(new Uint8Array(4), 1, 1) as Texture },
  half: { value: new Vector2(1, 1) },
};
/** 1 while the country beyond the valley is there; without it the edge is mist. */
export const beyond = { value: 0 };

export const hazeUniforms = (world: World) => ({
  uHorizon: { value: world.sky.horizon },
  uGlow: { value: world.sky.glow },
  uSun: { value: world.sun },
  uDrift: drift,
  uStand: stand,
  uAir: air,
  uBound: bound,
  uPool: pool,
  uDusk: dusk,
  uFar: beyond,
  uLanes: lanes.map,
  uLanesBox: lanes.box,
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
        `#include <common>\nvarying vec3 vHazed;\n${HAZE}\n${MIST}\n${AERIAL}\n${more?.fragment ?? ''}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${more?.glow ?? ''}`
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        vec3 look = vHazed - cameraPosition;
        gl_FragColor.rgb = mix(dusky(gl_FragColor.rgb), litAir(look), aerial(
          (vHazed - uStand.xyz) / uStand.w, (cameraPosition - uStand.xyz) / uStand.w, length(look) * uAir));`
      );
  };
  return material;
}
