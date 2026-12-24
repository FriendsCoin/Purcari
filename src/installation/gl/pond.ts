/** The pond: a real mirror pass, broken up by wind the way still water is. */

import { Color, HalfFloatType, PlaneGeometry } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RIPPLES, makeRipples } from './ripples';

const WATER = {
  name: 'PondShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new Color('#070d0c') },
    uLantern: { value: new Color(0, 0, 0) },
    uRipples: { value: makeRipples() },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv4;
    varying vec3 vW;
    void main(){
      vUv4 = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uDeep, uLantern;
    uniform float uTime;
    uniform vec4 uRipples[${RIPPLES}];
    varying vec4 vUv4;
    varying vec3 vW;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    // Value noise with its gradient: xy slope, z height.
    vec3 noised(vec2 p){
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
      float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
      float k = a - b - c + d;
      return vec3(du * (vec2(b - a, c - a) + k * u.yx), a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y);
    }
    void main(){
      vec2 p = vW.xz;
      vec3 toEye = cameraPosition - vW;
      float dist = length(toEye);
      vec3 v = toEye / dist;
      // Breath of wind: patches of the pond stay glass while others shiver.
      float gust = smoothstep(0.38, 0.72, noised(p * vec2(0.045, 0.1) + vec2(uTime * 0.035, uTime * 0.012)).z);
      vec2 n = noised(p * vec2(0.55, 1.1) + vec2(uTime * 0.16, -uTime * 0.1)).xy * 0.55;
      n += noised(p * vec2(1.7, 3.2) + vec2(-uTime * 0.3, uTime * 0.26)).xy * 0.5;
      n += noised(p * vec2(5.0, 8.5) + vec2(uTime * 0.7, uTime * 0.5)).xy * 0.42 * gust * (1.0 - smoothstep(18.0, 60.0, dist));
      n *= 0.006 + 0.017 * gust;
      for (int i = 0; i < ${RIPPLES}; i++){
        vec4 r = uRipples[i];
        float age = uTime - r.z;
        if (age < 0.0 || age > 5.0) continue;
        vec2 away = p - r.xy;
        float d = length(away);
        float front = d - age * 3.2;
        n += normalize(away + 1e-4) * sin(front * 3.4) * exp(-front * front * 0.35) * exp(-age * 0.9) * r.w * 0.05;
      }
      vec4 uv = vUv4;
      uv.xy += n * uv.w * vec2(0.45, 1.0);
      // A ruffled surface smears what it mirrors downward, never sideways.
      float smear = (0.0022 + 0.012 * gust) * uv.w;
      vec3 mirror = vec3(0.0);
      for (int k = -2; k <= 2; k++){
        float w = 0.3 - 0.075 * abs(float(k));
        mirror += texture2DProj(tDiffuse, uv + vec4(0.0, float(k) * smear, 0.0, 0.0)).rgb * w;
      }
      mirror /= 1.05;
      vec3 up = normalize(vec3(-n.x * 6.0, 1.0, -n.y * 6.0));
      float f = 0.3 + 0.7 * pow(1.0 - max(dot(up, v), 0.0), 3.0);
      vec3 c = uDeep + mirror * mix(0.1, 0.96, f);
      c += uLantern * (0.35 + 0.65 * gust) * 0.02;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function buildPond(mirror: number): Reflector {
  const pond = new Reflector(new PlaneGeometry(460, 170), {
    shader: WATER,
    textureWidth: Math.max(mirror, 64),
    textureHeight: Math.max(Math.round(mirror * 0.6), 64),
    multisample: mirror >= 1024 ? 4 : 0,
    clipBias: 0.002,
  });
  pond.getRenderTarget().texture.type = HalfFloatType;
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(0, 0, 127);
  return pond;
}
