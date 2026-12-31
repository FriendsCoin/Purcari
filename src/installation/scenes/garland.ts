import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  type Vector3,
  Vector4,
} from 'three';
import { HASH } from '../engine/glsl';

/**
 * What the dancers of Chapter V hold each other by: a length of vine from one to
 * the next, with leaves, a few grapes, and small lamps that are lit after dark.
 * There is one wherever the survey found two kinds keeping the same hours, and
 * never anywhere else; the closer they keep them, the thicker it is.
 */

/** As many as are ever held at once: seven hands, ten hands, and some to spare. */
export const LINKS = 26;
/** Marks to a length of it. */
const MARKS = 46;

export function createGarland(halfHeight: { value: number }) {
  const uniforms = {
    uTime: { value: 0 },
    uHalfHeight: halfHeight,
    uReveal: { value: 0 },
    /** Either end, and with the first how thick it is, 0..1. */
    uFrom: { value: Array.from({ length: LINKS }, () => new Vector4()) },
    /** With the second, 0 for one hung in the night, 1 in the day. */
    uTo: { value: Array.from({ length: LINKS }, () => new Vector4()) },
    /** Whether its lamps are lit. */
    uLit: { value: new Float32Array(LINKS) },
    /** The light of either side. */
    uAirs: { value: [new Color(), new Color()] },
  };
  const spot = new Float32Array(LINKS * MARKS * 3);
  for (let link = 0; link < LINKS; link += 1)
    for (let i = 0; i < MARKS; i += 1) {
      const o = (link * MARKS + i) * 3;
      spot[o] = link;
      spot[o + 1] = (i + 0.5) / MARKS;
      const roll = Math.sin((link * MARKS + i) * 12.9898) * 43758.5453;
      spot[o + 2] = roll - Math.floor(roll);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(spot, 3));
  const object = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    })
  );
  object.frustumCulled = false;
  object.renderOrder = 3;

  let used = 0;
  return {
    object,
    uniforms,
    begin(): void {
      used = 0;
    },
    /** How thick it is, whose light it hangs in, whether its lamps are lit: all 0..1. */
    hang(from: Vector3, to: Vector3, strong: number, day: number, lit: number): void {
      if (used >= LINKS || strong < 0.004) return;
      uniforms.uFrom.value[used].set(from.x, from.y, from.z, strong);
      uniforms.uTo.value[used].set(to.x, to.y, to.z, day);
      uniforms.uLit.value[used] = lit;
      used += 1;
    },
    end(): void {
      geometry.setDrawRange(0, used * MARKS);
    },
  };
}

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uHalfHeight;
uniform float uReveal;
uniform vec4 uFrom[${LINKS}];
uniform vec4 uTo[${LINKS}];
uniform float uLit[${LINKS}];
uniform vec3 uAirs[2];
varying vec3 vTone;
varying vec4 vShape;
${HASH}
void main(){
  int link = int(position.x + 0.5);
  vec4 a = uFrom[link];
  vec4 b = uTo[link];
  float t = position.y;
  float seed = position.z;
  float seed2 = hash11(seed * 71.3 + 0.17);
  float strong = a.w;

  float reach = distance(a.xyz, b.xyz);
  vec3 p = mix(a.xyz, b.xyz, t);
  float hang = 4.0 * t * (1.0 - t);
  p.y -= hang * min(0.42, reach * 0.17);
  p.y += hang * 0.03 * sin(uTime * 2.1 + position.x * 1.7 + t * 5.0);
  // Leaves stand off the stem, more of them the thicker it is.
  float kind = fract(seed * 7.0 + 0.13);
  float lamp = step(0.5, fract(t * 6.0 - 0.02)) * step(fract(t * 6.0 - 0.02), 0.5 + 6.0 / ${MARKS}.0);
  float bushy = 0.022 + 0.048 * strong;
  vec3 off = vec3(sin(seed * 60.0), cos(seed * 37.0) - 0.35, sin(seed2 * 50.0)) * bushy * (1.0 - lamp);
  p += off;
  p.y -= lamp * 0.05;

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float far = max(-mv.z, 0.05);
  float size = mix(0.085 + 0.075 * strong + 0.035 * seed2, 0.52, lamp);
  // A thin one is a stem with a leaf here and there.
  float here = max(lamp, step(seed2, 0.38 + 0.75 * strong));
  gl_PointSize = max(2.0, size * projectionMatrix[1][1] * uHalfHeight / far);

  vec3 air = mix(uAirs[0], uAirs[1], b.w);
  vec3 leaf = mix(vec3(0.050, 0.120, 0.020), vec3(0.210, 0.270, 0.045), seed2);
  leaf = mix(leaf, vec3(0.36, 0.13, 0.035), step(0.84, kind));
  leaf = mix(leaf, vec3(0.115, 0.022, 0.115), step(0.68, kind) * step(kind, 0.84));
  float lit = uLit[link];
  float glow = lit * (1.0 - b.w * 0.8) * (0.86 + 0.14 * sin(uTime * (4.0 + seed * 5.0) + seed * 60.0));
  // Nobody holding it, it is only leaves in the dark.
  leaf *= mix(0.4, 1.0, max(lit, b.w));
  vTone = mix(leaf * (air * 1.5 + vec3(0.42, 0.24, 0.08) * (1.0 - b.w) * lit), vec3(1.0, 0.60, 0.22) * glow, lamp);
  float tilt = seed * 6.28318 + sin(uTime * 1.3 + seed * 40.0) * 0.3;
  vShape = vec4(cos(tilt), sin(tilt), lamp, uReveal * smoothstep(0.0, 0.12, strong));
  if (here < 0.5 || uReveal < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vTone;
varying vec4 vShape;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float d = length(q);
  if (vShape.z > 0.5) {
    // A lamp: a small round flame in glass, and its light in the air about it.
    float glass = smoothstep(0.20, 0.14, d);
    vec3 c = vTone * (exp(-d * d * 60.0) * 1.5 + exp(-d * 4.6) * 0.34 * smoothstep(1.0, 0.55, d));
    gl_FragColor = vec4((c + glass * vec3(0.20, 0.12, 0.05)) * vShape.w, glass * 0.55 * vShape.w);
    return;
  }
  // A leaf: pointed, with a lighter rib down the middle.
  vec2 p = vec2(dot(q, vShape.xy), dot(q, vec2(-vShape.y, vShape.x)));
  float half_ = 0.52 * (1.0 - p.x * p.x) * (1.0 + 0.35 * p.x);
  float leaf = smoothstep(half_ + 0.10, half_ - 0.05, abs(p.y));
  if (leaf < 0.02) discard;
  vec3 c = vTone * (0.82 + 0.5 * smoothstep(0.10, 0.0, abs(p.y)) + 0.22 * p.y);
  gl_FragColor = vec4(c, 1.0) * leaf * vShape.w;
}
`;
