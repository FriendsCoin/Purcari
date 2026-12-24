/**
 * What the air looks like at the horizon in a given direction. The sky, the far
 * edge of the valley and every tree fade to this one function, which is why the
 * ground has no visible end.
 */

import type { World } from '../world';

export const HAZE = /* glsl */ `
  uniform vec3 uHorizon, uGlow, uSun;
  vec3 haze(vec3 dir){
    float az = dot(normalize(dir.xz + vec2(1e-5)), normalize(uSun.xz + vec2(1e-5))) * 0.5 + 0.5;
    return mix(uHorizon, uGlow, pow(az, 5.0) * 0.8);
  }
`;

export const hazeUniforms = (world: World) => ({
  uHorizon: { value: world.sky.horizon },
  uGlow: { value: world.sky.glow },
  uSun: { value: world.sun },
});
