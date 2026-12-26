/**
 * What a body wears. Hair is drawn as many thin skins one over another, each a little
 * further out, with only the tips of the hairs left on it, and longer hairs drawn one by
 * one stand out of them, for the outline. Feathers are the skins alone, short and laid
 * flat, over one that is scaled like roof tiles.
 */

import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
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
  /** Height of the picture, pixels: no hair is drawn finer than one of them. */
  tall: IUniform<number>;
}
export const makeGlow = (cover = true): Glow => ({
  cover,
  from: { value: new Vector3(-0.5, 0.6, -0.6).normalize() },
  tone: { value: new Color('#ffd9a0') },
  time: { value: 0 },
  tall: { value: 900 },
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

/** `shells` 0 is the skin itself, under the hair; `strands` are the hairs drawn one by one. */
export function coatMaterial(
  wear: Wear,
  glow: Glow,
  shells: number,
  strands = false
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
  // With several samples to a pixel a hair can cover a part of one.
  const cover = (shells > 0 || strands) && glow.cover;
  m.alphaToCoverage = cover;
  const feathers = Boolean(wear.feathers);
  m.customProgramCacheKey = () =>
    `coat${strands ? 2 : shells > 0 ? 1 : 0}${feathers ? 'f' : 'h'}${cover ? 'c' : ''}`;
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uFrom: glow.from,
      uTone: glow.tone,
      uTime: glow.time,
      uTall: glow.tall,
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
        uniform float uShells, uTime, uTall;
        #ifdef STRANDS
          attribute vec2 aAlong;
        #endif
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
        #ifdef STRANDS
          vShell = aAlong.x;
          float rise = aCoat.w * vShell;
          vec3 lies = aCoat.xyz * 1.05 + 0.12 * vec3(sin(uTime * 1.7 + position.x * 21.0), 0.0, sin(uTime * 1.3 + position.y * 17.0));
          transformed += normal * rise * (1.0 - 0.42 * vShell) + lies * rise * vShell;
          vec3 way = normal * (1.0 - 0.84 * vShell) + lies * 2.0 * vShell;
        #elif defined(SHELLS)
          vShell = (float(gl_InstanceID) + 1.0) / uShells;
          float rise = aCoat.w * vShell;
          // It starts straight and lies down towards the tip, and stirs a little in the air.
          vec3 stir = 0.1 * vec3(sin(uTime * 1.7 + position.x * 21.0), 0.0, sin(uTime * 1.3 + position.y * 17.0));
          transformed += normal * rise * (1.0 - 0.42 * vShell) + (aCoat.xyz * 1.05 + stir) * rise * vShell;
        #else
          transformed -= normal * aCoat.w * 0.04;
        #endif`
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        #ifdef STRANDS
          #ifdef USE_SKINNING
            way = (skinMatrix * vec4(way, 0.0)).xyz;
          #endif
          // A ribbon always seen flat, never narrower than a pixel: past that it fades instead.
          vec3 seen = normalize((modelViewMatrix * vec4(way, 0.0)).xyz);
          vec3 broad = cross(seen, normalize(mvPosition.xyz));
          broad /= max(length(broad), 1e-3);
          float pixel = 2.0 * max(-mvPosition.z, 0.0) / (projectionMatrix[1][1] * uTall);
          float thick = aCoat.w * 0.011 * (1.0 - 0.8 * vShell);
          vHair = clamp(thick / (0.6 * pixel), 0.18, 1.0);
          mvPosition.xyz += broad * aAlong.y * max(thick, 0.6 * pixel);
          gl_Position = projectionMatrix * mvPosition;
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
        #ifdef STRANDS
          tip = vShell;
          diffuseColor.a = vHair;
          diffuseColor.rgb *= 0.5 + 0.42 * vShell;
        #elif defined(SHELLS)
          vec3 lay = normalize(vLie + 1e-4), axis = normalize(vOut);
          #ifdef FEATHERS
            // Barbs lie along the body, not on end.
            vec3 g = (vRest - lay * dot(vRest, lay) * 0.72) * uDense;
          #else
            // Turned off the axes, or the hairs would stand in rows down a flank.
            const mat3 ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
            vec3 g = ASKEW * vRest * uDense;
            axis = ASKEW * axis;
            lay = ASKEW * lay;
          #endif
          vec3 cell = floor(g);
          vec3 dice = hash3(cell + 0.5);
          vec3 off = fract(g) - 0.3 - 0.4 * dice;
          off -= axis * dot(off, axis);
          #ifndef FEATHERS
            // A hair that lies is seen as a stroke, not as a dot.
            off -= lay * dot(off, lay) * 0.42;
          #endif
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
            // At the brink one looks between the skins: the outer ones go, and the hairs drawn
            // one by one are left to make the edge.
            #ifndef FEATHERS
              float face = abs(dot(normalize(vNormal), normalize(vViewPosition)));
              share *= smoothstep(0.0, 0.42, face + 0.5 * (1.0 - vShell));
            #endif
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
          vec3 kept2 = 0.12 + 0.88 * vTint;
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
    ...(strands ? { STRANDS: 1 } : shells > 0 ? { SHELLS: 1 } : {}),
    ...(cover ? { COVER: 1 } : {}),
    ...(feathers ? { FEATHERS: 1 } : {}),
  };
  return m;
}

/** Rungs of a drawn hair, root to tip. */
const RUNGS = [0, 0.35, 0.7];

/**
 * The longer hairs of a coat, scattered over its skin where the hair is long: each a
 * narrow ribbon that goes with the bones its root goes with.
 */
export function strandsOver(skin: BufferGeometry, many: number): InstancedBufferGeometry {
  let seed = 7;
  const dice = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const of = (name: string) => skin.getAttribute(name).array as Float32Array;
  const [at, out, tint, coat] = ['position', 'normal', 'aTint', 'aCoat'].map(of);
  const [bone, share] = ['skinIndex', 'skinWeight'].map(of);
  const index = skin.index!.array;
  let longest = 1e-6;
  for (let i = 3; i < coat.length; i += 4) longest = Math.max(longest, coat[i]);

  // As many to a patch as its breadth and the length of its hair ask for.
  const sum = new Float32Array(index.length / 3);
  const [u, v] = [new Vector3(), new Vector3()];
  let whole = 0;
  for (let t = 0; t < sum.length; t += 1) {
    const [a, b, c] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    u.set(at[b * 3] - at[a * 3], at[b * 3 + 1] - at[a * 3 + 1], at[b * 3 + 2] - at[a * 3 + 2]);
    v.set(at[c * 3] - at[a * 3], at[c * 3 + 1] - at[a * 3 + 1], at[c * 3 + 2] - at[a * 3 + 2]);
    const long = (coat[a * 4 + 3] + coat[b * 4 + 3] + coat[c * 4 + 3]) / 3 / longest;
    whole += long < 0.06 ? 0 : u.cross(v).length() * (0.15 + long);
    sum[t] = whole;
  }

  const [root, normal, tone] = [0, 1, 2].map(() => new Float32Array(many * 3));
  const lies = new Float32Array(many * 4);
  const joints = new Uint8Array(many * 4);
  const shares = new Float32Array(many * 4);
  for (let n = 0; n < many; n += 1) {
    const goal = dice() * whole;
    let [low, high] = [0, sum.length - 1];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (sum[mid] < goal) low = mid + 1;
      else high = mid;
    }
    const three = [index[low * 3], index[low * 3 + 1], index[low * 3 + 2]];
    let [p, q] = [dice(), dice()];
    if (p + q > 1) [p, q] = [1 - p, 1 - q];
    const part = [1 - p - q, p, q];
    const mix = (from: Float32Array, size: number, k: number) =>
      from[three[0] * size + k] * part[0] +
      from[three[1] * size + k] * part[1] +
      from[three[2] * size + k] * part[2];
    const shade = 0.76 + 0.38 * dice();
    for (let k = 0; k < 3; k += 1) {
      root[n * 3 + k] = mix(at, 3, k);
      normal[n * 3 + k] = mix(out, 3, k);
      tone[n * 3 + k] = mix(tint, 3, k) * shade;
      lies[n * 4 + k] = mix(coat, 4, k) + (dice() - 0.5) * 0.5;
    }
    lies[n * 4 + 3] = mix(coat, 4, 3) * (0.9 + 0.5 * dice() ** 2);
    // Bones are taken from the nearest corner: a mix of their numbers would mean nothing.
    const near = three[part.indexOf(Math.max(...part))];
    for (let k = 0; k < 4; k += 1) {
      joints[n * 4 + k] = bone[near * 4 + k];
      shares[n * 4 + k] = share[near * 4 + k];
    }
  }

  const g = new InstancedBufferGeometry();
  const along = new Float32Array([...RUNGS.flatMap(t => [t, -1, t, 1]), 1, 0]);
  g.setAttribute('aAlong', new BufferAttribute(along, 2));
  g.setIndex(
    RUNGS.flatMap((_, i) =>
      i ? [i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2] : []
    ).concat([4, 5, 6])
  );
  g.setAttribute('position', new InstancedBufferAttribute(root, 3));
  g.setAttribute('normal', new InstancedBufferAttribute(normal, 3));
  g.setAttribute('aTint', new InstancedBufferAttribute(tone, 3));
  g.setAttribute('aCoat', new InstancedBufferAttribute(lies, 4));
  g.setAttribute('skinIndex', new InstancedBufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new InstancedBufferAttribute(shares, 4));
  g.instanceCount = many;
  return g;
}
