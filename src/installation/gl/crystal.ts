/**
 * What glass standing on the lake has to show: the sky, a black line of trees, the water
 * giving both back, and the moon drawn out into a drop. Told by direction alone, so a
 * bent ray can ask for it.
 */

import { HAZE } from './haze';

export const OUTSIDE = /* glsl */ `
  uniform vec3 uZenith, uMid, uMoon;
  ${HAZE}
  float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
  float hill(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }

  /** The world outside: sky, a black line of trees, and the lake giving it back. */
  vec3 scene(vec3 d){
    bool under = d.y < 0.0;
    d.y = abs(d.y);
    float h = d.y;
    vec3 near = haze(d);
    vec3 c = mix(near, uMid, smoothstep(0.0, 0.24, h));
    c = mix(c, uZenith, smoothstep(0.14, 0.75, h));
    float az = atan(d.x, d.z);
    float top = 0.05 + 0.05 * hill(az * 9.0) + 0.012 * hill(az * 37.0);
    c = mix(c, near * 0.3, 0.66 * smoothstep(top + 0.014, top - 0.014, h));
    // Mist at the foot of the woods.
    c = mix(c, near * 1.5 + vec3(0.02, 0.028, 0.045), 0.8 * smoothstep(0.055, 0.0, h));
    return under ? c * (0.82 - 0.4 * h) : c;
  }
  /** Curved glass draws the moon out into a soft drop, with its glow around it. */
  vec3 moonIn(vec3 d){
    float near = max(dot(d, uMoon), 0.0);
    return vec3(1.0, 0.95, 0.85) * (0.95 * pow(near, 1700.0) + 0.24 * pow(near, 160.0));
  }
  // Glass is asked for its surroundings many times a pixel, so only the scene that sees
  // the sun come up pays for the sun.
  #ifdef SUNLIT
  /** How far the sun is over the edge of the world: 0 before daybreak, 1 once it is up. */
  float daybreak(){ return smoothstep(-0.03, 0.02, uSun.y); }
  /** The sun itself, once it is up: a point too bright to look at, in a wide warm air. */
  vec3 sunIn(vec3 d){
    float sunward = max(dot(d, uSun), 0.0);
    vec3 fire = uGlow / max(max(uGlow.r, uGlow.g), 0.001);
    return fire * daybreak() * (6.0 * pow(sunward, 1100.0) + 1.0 * pow(sunward, 90.0) + 0.2 * pow(sunward, 10.0));
  }
  /** All of it but the sun. */
  vec3 nightSide(vec3 d){ return scene(d) + moonIn(d) * (1.0 - daybreak()); }
  vec3 around(vec3 d){ return nightSide(d) + sunIn(d); }
  #else
  vec3 around(vec3 d){ return scene(d) + moonIn(d); }
  #endif
  /** What the glass itself catches: the moon behind us and the paling east. */
  vec3 shine(vec3 d){
    vec3 c = around(d);
    float az = atan(d.x, d.z);
    c += vec3(0.75, 0.86, 1.0) * 1.5 * smoothstep(0.16, 0.1, abs(az + 0.95)) * smoothstep(0.08, 0.2, d.y) * smoothstep(0.86, 0.7, d.y);
    c += vec3(1.0, 0.82, 0.66) * 0.8 * smoothstep(0.1, 0.05, abs(az - 1.2)) * smoothstep(0.1, 0.2, d.y) * smoothstep(0.75, 0.6, d.y);
    return c;
  }
`;
