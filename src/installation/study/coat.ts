/**
 * What a body wears. Hair is drawn as many thin skins one over another, each a little
 * further out, with only the tips of the hairs left on it; feathers are the same, short
 * and laid flat, over a skin that is scaled like roof tiles.
 */

import {
  Color,
  type InstancedBufferGeometry,
  MeshStandardMaterial,
  Vector3,
  type IUniform,
} from 'three';

/** Light as the coat needs it beyond what three does: where it comes from, and its colour. */
export interface Glow {
  /** The picture is taken with several samples to a pixel. */
  cover: boolean;
  from: IUniform<Vector3>;
  tone: IUniform<Color>;
  time: IUniform<number>;
}
export const makeGlow = (cover = true): Glow => ({
  cover,
  from: { value: new Vector3(-0.5, 0.6, -0.6).normalize() },
  tone: { value: new Color('#ffd9a0') },
  time: { value: 0 },
});

export interface Wear {
  /** Hairs to a metre. */
  dense: number;
  feathers?: boolean;
  /** Feathers to a metre, along the body. */
  scales?: number;
}

const HASH = /* glsl */ `
  vec3 hash3(vec3 p){
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }`;

/** `shells` 0 is the skin itself, under the hair. */
export function coatMaterial(wear: Wear, glow: Glow, shells: number): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
  // With several samples to a pixel a hair can cover a part of one.
  const cover = shells > 0 && glow.cover;
  m.alphaToCoverage = cover;
  const feathers = Boolean(wear.feathers);
  m.customProgramCacheKey = () =>
    `coat${shells > 0 ? 1 : 0}${feathers ? 'f' : 'h'}${cover ? 'c' : ''}`;
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uFrom: glow.from,
      uTone: glow.tone,
      uTime: glow.time,
      uShells: { value: Math.max(1, shells) },
      uDense: { value: wear.dense },
      uScales: { value: wear.scales ?? 60 },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec3 aTint;
        attribute vec4 aCoat;
        uniform float uShells, uTime;
        varying vec3 vTint, vRest, vOut, vLie;
        varying float vShell, vHair;`
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec3 transformed = position;
        vTint = aTint;
        vRest = position;
        vOut = normal;
        vLie = aCoat.xyz;
        vHair = aCoat.w;
        vShell = 0.0;
        #ifdef SHELLS
          vShell = (float(gl_InstanceID) + 1.0) / uShells;
          float rise = aCoat.w * vShell;
          // It starts straight and lies down towards the tip, and stirs a little in the air.
          vec3 stir = 0.1 * vec3(sin(uTime * 1.7 + position.x * 21.0), 0.0, sin(uTime * 1.3 + position.y * 17.0));
          transformed += normal * rise * (1.0 - 0.42 * vShell) + (aCoat.xyz * 1.05 + stir) * rise * vShell;
        #else
          transformed -= normal * aCoat.w * 0.04;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uFrom, uTone;
        uniform float uDense, uScales;
        varying vec3 vTint, vRest, vOut, vLie;
        varying float vShell, vHair;
        ${HASH}`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        diffuseColor.rgb = vTint;
        float tip = 0.0;
        #ifdef SHELLS
          #ifdef FEATHERS
            // Barbs lie along the body, not on end.
            vec3 lay = normalize(vLie + 1e-4);
            vec3 g = (vRest - lay * dot(vRest, lay) * 0.72) * uDense;
          #else
            vec3 g = vRest * uDense;
          #endif
          vec3 cell = floor(g);
          vec3 dice = hash3(cell + 0.5);
          vec3 off = fract(g) - 0.3 - 0.4 * dice;
          vec3 axis = normalize(vOut);
          off -= axis * dot(off, axis);
          float tall = 0.45 + 0.55 * dice.z;
          float left = 1.0 - vShell / tall;
          float thick = 0.62 * left;
          // Far away the hairs are finer than the picture: there a share of the dots is kept.
          float fine = max(length(dFdx(g)), length(dFdy(g)));
          float sieve = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + vShell * 7.13);
          float far = smoothstep(0.35, 1.1, fine);
          if (left <= 0.0 || vHair < 1e-5) discard;
          #ifdef COVER
            float share = mix(smoothstep(thick + fine * 0.35, thick - fine * 0.35, length(off)), 1.15 * left * left + 0.16 * (sieve - 0.5), far);
            // At the brink one looks along the hairs, and they thin out.
            if (share < 0.08) discard;
            diffuseColor.a = clamp(share, 0.0, 1.0);
          #else
            if (mix(step(length(off), thick), step(sieve, 1.25 * left * left), far) < 0.5) discard;
          #endif
          tip = vShell;
          diffuseColor.rgb *= (0.42 + 0.72 * vShell) * (0.8 + 0.4 * dice.y);
        #else
          diffuseColor.rgb *= vHair > 1e-4 ? 0.62 : 1.0;
        #endif
        #ifdef FEATHERS
          // Rows of rounded edges down the body, each lying over the next.
          vec3 along = normalize(vLie + 1e-4);
          vec3 side = normalize(cross(vOut, along) + 1e-4);
          vec2 q = vec2(dot(vRest, side), dot(vRest, along)) * uScales;
          float fineQ = max(length(dFdx(q)), length(dFdy(q)));
          q.x *= 0.8;
          float row = floor(q.y);
          q.x += 0.5 * mod(row, 2.0);
          vec2 f = vec2(fract(q.x) - 0.5, fract(q.y));
          vec3 own = hash3(vec3(floor(q.x), row, 3.7));
          f += (own.xy - 0.5) * vec2(0.26, 0.3);
          float edge = f.y - 0.72 + f.x * f.x * 1.7;
          float shade = 1.0 + 0.1 * smoothstep(-0.6, 0.0, edge) - 0.16 * smoothstep(-0.02, 0.1, edge) + 0.14 * (own.z - 0.5);
          // Fine barbs across each of them.
          shade *= 1.0 + 0.05 * sin((q.x + f.y * sign(f.x) * 0.5) * 46.0) * (1.0 - smoothstep(0.02, 0.07, fineQ));
          diffuseColor.rgb *= mix(shade, 1.0, smoothstep(0.35, 0.9, fineQ));
        #endif`
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        // Light coming from behind catches in the ends of the hairs.
        vec3 toward = normalize((viewMatrix * vec4(uFrom, 0.0)).xyz);
        vec3 eye = normalize(vViewPosition);
        float brink = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
        float against = clamp(0.5 - 0.6 * dot(toward, eye), 0.0, 1.0);
        float side2 = clamp(dot(normal, toward) * 0.5 + 0.62, 0.0, 1.0);
        #ifdef FEATHERS
          // Dark plumage stays dark: it does not take on the haze that dull skin does.
          outgoingLight -= totalSpecular * 0.6;
          vec3 kept2 = 0.07 + 0.93 * vTint;
        #else
          vec3 kept2 = 0.22 + 0.78 * vTint;
        #endif
        outgoingLight += uTone * kept2 * brink * brink * brink * against * side2 * (0.35 + 0.6 * tip);
        #ifdef FEATHERS
          // Even a black feather shines where it turns away.
          outgoingLight += vec3(0.05, 0.056, 0.074) * (0.03 + 0.8 * brink * brink) * (0.4 + 0.6 * clamp(normal.y, 0.0, 1.0));
        #endif
        #include <opaque_fragment>`
      );
  };
  const own = m as MeshStandardMaterial & { defines: Record<string, unknown> };
  own.defines = {
    ...own.defines,
    ...(shells > 0 ? { SHELLS: 1 } : {}),
    ...(cover ? { COVER: 1 } : {}),
    ...(feathers ? { FEATHERS: 1 } : {}),
  };
  return m;
}

export type Shells = InstancedBufferGeometry;
