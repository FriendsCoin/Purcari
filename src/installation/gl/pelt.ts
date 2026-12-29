/**
 * Coats as they are seen at night: against the light of the house or of the glass, by a
 * lantern held out to them, and by whatever the sky still gives. The hair is the same as on
 * the pages of the species, in fewer skins; it is lit here without a single lamp of three's,
 * so that the rest of the scenes need not be built anew for it.
 */

import { Color, ShaderMaterial, Vector3, type IUniform } from 'three';
import type { Dress } from '../study/rig';

/** The light one troop stands in. */
export interface Night {
  /** From above, and from the ground. */
  uAbove: IUniform<Color>;
  uBelow: IUniform<Color>;
  /** The great light behind them: where it is, and its colour. */
  uBehind: IUniform<Vector3>;
  uFire: IUniform<Color>;
  /** What is in the visitor's hand. */
  uLamp: IUniform<Vector3>;
  uFlame: IUniform<Color>;
  /** One over the distance at which it is of little use, squared. */
  uFall: IUniform<number>;
  uTime: IUniform<number>;
  /** They come out of the dark. */
  uShow: IUniform<number>;
}
export const makeNight = (fall: number): Night => ({
  uAbove: { value: new Color() },
  uBelow: { value: new Color() },
  uBehind: { value: new Vector3(0, 0.2, -1).normalize() },
  uFire: { value: new Color() },
  uLamp: { value: new Vector3(0, -99, 0) },
  uFlame: { value: new Color() },
  uFall: { value: fall },
  uTime: { value: 0 },
  uShow: { value: 0 },
});

/** Light falling on a place, and the light that comes round its edge. Needs `cameraPosition`. */
export const NIGHT = /* glsl */ `
  uniform vec3 uAbove, uBelow, uBehind, uFire, uLamp, uFlame;
  uniform float uFall, uShow;
  vec3 nightOn(vec3 w, vec3 n, vec3 v, vec3 tint, float tip){
    vec3 to = uLamp - w;
    float d2 = dot(to, to);
    vec3 way = to / max(sqrt(d2), 1e-3);
    float near = exp(-d2 * uFall);
    float brink = 1.0 - clamp(dot(n, v), 0.0, 1.0);
    vec3 sky = mix(uBelow, uAbove, 0.5 + 0.5 * n.y);
    float back = clamp(dot(n, uBehind) * 0.62 + 0.3, 0.0, 1.0);
    float side = clamp(dot(n, way) * 0.7 + 0.3, 0.0, 1.0);
    vec3 c = tint * (sky + uFire * back * back * 0.5 + uFlame * near * side * side);
    // Behind a coat a light sets the ends of the hairs on fire, whatever their colour.
    float against = clamp(0.35 - 0.75 * dot(uBehind, v), 0.0, 1.0);
    vec3 kept = 0.16 + 0.84 * tint;
    c += uFire * kept * brink * brink * against * clamp(dot(n, uBehind) * 0.6 + 0.62, 0.0, 1.0) * (0.35 + 1.15 * tip);
    c += uFlame * near * kept * brink * brink * 0.3 * (0.3 + tip);
    return c;
  }
`;

const HAIR = /* glsl */ `
  vec3 hash3(vec3 p){
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }`;

/** `cover`: the picture is taken with several samples to a pixel. */
export function nightDress(night: Night, cover: boolean): Dress {
  const skin: Dress['skin'] = (wear, shells) =>
    new ShaderMaterial({
      defines: shells > 0 ? { SHELLS: 1, ...(cover ? { COVER: 1 } : {}) } : {},
      alphaToCoverage: cover && shells > 0,
      uniforms: {
        ...night,
        uShells: { value: Math.max(1, shells) },
        uDense: { value: wear.dense },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <skinning_pars_vertex>
        attribute vec3 aTint;
        attribute vec4 aCoat;
        uniform float uShells, uTime;
        varying vec3 vTint, vRest, vOut, vLie, vW, vN;
        varying float vShell, vHair;
        void main(){
          vec3 transformed = position;
          vec3 objectNormal = normal;
          vTint = aTint;
          vRest = position;
          vOut = normal;
          vLie = aCoat.xyz;
          vHair = aCoat.w;
          vShell = 0.0;
          #ifdef SHELLS
            vShell = (float(gl_InstanceID) + 1.0) / uShells;
            float rise = aCoat.w * vShell;
            vec3 stir = 0.12 * vec3(sin(uTime * 1.7 + position.x * 21.0), 0.0, sin(uTime * 1.3 + position.y * 17.0));
            transformed += normal * rise * (1.0 - 0.42 * vShell) + (aCoat.xyz * 1.05 + stir) * rise * vShell;
          #endif
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <skinning_vertex>
          vec4 w = modelMatrix * vec4(transformed, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * objectNormal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDense;
        ${NIGHT}
        ${HAIR}
        varying vec3 vTint, vRest, vOut, vLie, vW, vN;
        varying float vShell, vHair;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          vec3 tint = vTint;
          float a = 1.0;
          #ifdef SHELLS
            if (vHair < 1e-5) discard;
            vec3 lay = normalize(vLie + 1e-4), axis = normalize(vOut);
            const mat3 ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
            // Hairs stand in tufts, and from a few steps off it is the tufts one sees.
            vec3 g = ASKEW * vRest * uDense;
            float fine = max(length(dFdx(g)), length(dFdy(g)));
            float coarse = exp2(floor(clamp(log2(max(fine * 2.2, 1.0)), 0.0, 5.0)));
            g /= coarse;
            axis = ASKEW * axis;
            lay = ASKEW * lay;
            vec3 dice = hash3(floor(g) + 0.5);
            vec3 off = fract(g) - 0.3 - 0.4 * dice;
            off -= axis * dot(off, axis);
            off -= lay * dot(off, lay) * 0.5;
            float left = 1.0 - vShell / (0.45 + 0.55 * dice.z);
            if (left <= 0.0) discard;
            float soft = min(fine / coarse, 1.0);
            float thick = 0.68 * left;
            float share = smoothstep(thick + soft * 0.4, thick - soft * 0.4 - 0.02, length(off));
            float face = abs(dot(n, v));
            share *= smoothstep(0.0, 0.36, face + 0.55 * (1.0 - vShell));
            #ifdef COVER
              if (share < 0.06) discard;
              a = share;
            #else
              if (share < 0.5) discard;
            #endif
            tint *= (0.4 + 0.78 * vShell) * (0.78 + 0.44 * dice.y);
          #else
            tint *= vHair > 1e-4 ? 0.55 : 1.0;
          #endif
          // Under the belly and between the legs there is less of everything.
          tint *= 0.55 + 0.45 * smoothstep(-0.9, 0.3, vOut.y);
          gl_FragColor = vec4(nightOn(vW, n, v, tint, vShell) * uShow, a);
        }`,
    });

  /** A thing of one colour, or painted: a nose, a tusk, an antler. */
  const hard = (colour: string, painted: boolean) =>
    new ShaderMaterial({
      defines: painted ? { PAINTED: 1 } : {},
      uniforms: { ...night, uTint: { value: new Color(colour) } },
      vertexShader: /* glsl */ `
        #ifdef PAINTED
          attribute vec3 color;
        #endif
        varying vec3 vW, vN, vTint;
        void main(){
          #ifdef PAINTED
            vTint = color;
          #else
            vTint = vec3(1.0);
          #endif
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint;
        ${NIGHT}
        varying vec3 vW, vN, vTint;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          gl_FragColor = vec4(nightOn(vW, n, v, uTint * vTint, 0.2) * uShow, 1.0);
        }`,
    });

  return {
    skin,
    horn: () => hard('#ffffff', true),
    bead: b => {
      if (!b.looks) return hard(b.colour, false);
      return new ShaderMaterial({
        uniforms: {
          ...night,
          uLooks: { value: new Vector3(...b.looks).normalize() },
          uShine: { value: new Color('#ffb45a') },
        },
        vertexShader: /* glsl */ `
          uniform vec3 uLooks;
          varying vec3 vW, vN, vAt;
          void main(){
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            vAt = normalize(mat3(modelMatrix) * uLooks);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uShine;
          ${NIGHT}
          varying vec3 vW, vN, vAt;
          void main(){
            vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
            // The back of an eye gives light back the way it came: it shines at whoever it
            // looks at, and the more so with a lantern near.
            vec3 to = uLamp - vW;
            float met = smoothstep(0.15, 0.8, dot(normalize(vAt), v));
            float lit = 0.4 + 2.2 * exp(-dot(to, to) * uFall);
            vec3 c = nightOn(vW, n, v, vec3(0.03, 0.02, 0.015), 0.4);
            c += uShine * met * lit * smoothstep(0.1, 0.8, dot(n, v));
            gl_FragColor = vec4(c * uShow, 1.0);
          }`,
      });
    },
  };
}
