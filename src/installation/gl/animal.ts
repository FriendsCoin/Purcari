/**
 * The animal in a clip, for whoever draws one: where it is in the picture, and how the
 * picture is graded round it. What is behind it is quieter and darker, it is as it was taken.
 */

import { PACK } from '../film/pack';

const f = (v: number) => v.toFixed(6);

/** `p` is a point of the picture in shares of it, from below. */
export const ANIMAL = /* glsl */ `
  const vec4 BODY = vec4(${PACK.mask.map(f).join(', ')});
  vec2 inBody(vec2 p){
    return vec2(BODY.x + clamp(p.x, 0.004, 0.996) * BODY.z, 1.0 - BODY.y - clamp(1.0 - p.y, 0.006, 0.994) * BODY.w);
  }
  /** Whether a point is of the animal, and how much of it there is about. */
  float body(sampler2D film, vec2 p){ return smoothstep(0.3, 0.7, textureLod(film, inBody(p), 0.0).r); }
  float about(sampler2D film, vec2 p, float lod){ return textureLod(film, inBody(p), lod).r; }
  /**
   * Colours as they are in the file. \`by\`: 0 as it was taken, 1 with the animal in the light;
   * \`ground\`: what is left of the light behind it.
   */
  vec3 grade(vec3 c, float own, float near_, float by, float ground){
    float g = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 back = mix(vec3(g), c, 0.6) * min(1.0, ground * mix(1.0, 1.3, smoothstep(0.0, 0.55, near_)));
    vec3 front = max(mix(vec3(g), c, 1.3), 0.0) * vec3(1.09, 1.06, 1.02);
    // What the lamp of the camera burnt out at night keeps some of its fur.
    front = mix(front, 0.58 + 0.3 * (1.0 - exp(-max(front - 0.58, 0.0) / 0.3)), step(0.58, front));
    return mix(c, mix(back, front, own), by);
  }`;

/**
 * Light that comes out of the scene's tone curve in the very colours of the file: that curve
 * taken backwards. What a camera saw is not to be made any paler on the way to the page.
 */
export const SHOWN = /* glsl */ `
  vec3 shown(vec3 c){
    const mat3 BEFORE_OUT = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118);
    const mat3 BEFORE_IN = mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773);
    vec3 l = clamp(BEFORE_OUT * min(pow(max(c, 0.0), vec3(2.2)), 0.9), 0.0, 0.94);
    vec3 a = 1.0 - 0.983729 * l, b = 0.0245786 - 0.432951 * l, k = 0.000090537 + 0.238081 * l;
    vec3 v = (sqrt(b * b + 4.0 * a * k) - b) / (2.0 * a);
    return max(BEFORE_IN * v, 0.0) * 0.4;
  }`;
