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
  /** Colours as they are in the file. \`by\`: 0 as it was taken, 1 with the animal in the light. */
  vec3 grade(vec3 c, float own, float near_, float by){
    float g = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 back = mix(vec3(g), c, 0.6) * mix(0.5, 0.86, smoothstep(0.0, 0.55, near_));
    vec3 front = c * vec3(1.16, 1.12, 1.06);
    front = mix(front, 0.72 + 0.28 * (1.0 - exp(-max(front - 0.72, 0.0) / 0.28)), step(0.72, front));
    return mix(c, mix(back, front, own), by);
  }`;
