/**
 * Still water: a real mirror pass, broken up by wind the way a pond is. The same
 * surface serves the château's pond and the lake the charts stand in.
 */

import {
  CircleGeometry,
  Color,
  HalfFloatType,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  type ShaderMaterial,
} from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { LAKE_MOON, type World } from '../world';
import { HAZE, MIST, hazeUniforms } from './haze';
import { RIPPLES, makeRipples } from './ripples';
import { SOUND } from './sound';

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
    /** Less than one while the lake is still coming in. */
    uVeil: { value: 1 },
    uMoonlight: { value: 0 },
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
    uniform float uTime, uVeil;
    uniform vec4 uRipples[${RIPPLES}];
    varying vec4 vUv4;
    varying vec3 vW;
    #ifdef LAKE
      uniform vec3 uMoon;
      uniform float uMoonlight;
      ${HAZE}
      ${MIST}
      // Seen from further off, so its rings are drawn broader and last longer.
      const float RING = 2.1, SPEED = 4.2, LIFE = 7.0, FADE = 0.55, LIFT = 0.075;
    #else
      const float RING = 3.4, SPEED = 3.2, LIFE = 5.0, FADE = 0.9, LIFT = 0.05;
    #endif
    ${SOUND}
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
      #ifdef LAKE
        gust *= 0.55;
      #endif
      vec2 n = noised(p * vec2(0.55, 1.1) + vec2(uTime * 0.16, -uTime * 0.1)).xy * 0.55;
      n += noised(p * vec2(1.7, 3.2) + vec2(-uTime * 0.3, uTime * 0.26)).xy * 0.5;
      n += noised(p * vec2(5.0, 8.5) + vec2(uTime * 0.7, uTime * 0.5)).xy * 0.42 * gust * (1.0 - smoothstep(18.0, 60.0, dist)) * smoothstep(9.0, 30.0, dist);
      n *= 0.006 + 0.017 * gust;
      float ring = 0.0;
      for (int i = 0; i < ${RIPPLES}; i++){
        vec4 r = uRipples[i];
        float age = uTime - r.z;
        if (age < 0.0 || age > LIFE) continue;
        vec2 away = p - r.xy;
        float d = length(away);
        float front = d - age * SPEED;
        float wave = exp(-front * front * 0.35) * exp(-age * FADE) * r.w;
        n += normalize(away + 1e-4) * sin(front * RING) * wave * LIFT;
        ring += wave * (0.5 + 0.5 * cos(front * RING));
      }
      vec4 uv = vUv4;
      uv.xy += n * uv.w * vec2(0.45, 1.0);
      // A ruffled surface smears what it mirrors downward, never sideways: long, narrow
      // samples laid end to end, so a bird becomes a streak and not five birds.
      float smear = 0.0022 + 0.012 * gust;
      vec2 seen = uv.xy / uv.w;
      vec2 wide = vec2(max(length(vec2(dFdx(vUv4.x / vUv4.w), dFdy(vUv4.x / vUv4.w))), 0.0008), 0.0);
      vec3 mirror = vec3(0.0);
      for (int k = -2; k <= 2; k++){
        float w = 0.3 - 0.075 * abs(float(k));
        mirror += sound(textureGrad(tDiffuse, seen + vec2(0.0, float(k) * smear), wide, vec2(0.0, smear * 1.2)).rgb) * w;
      }
      mirror /= 1.05;
      vec3 up = normalize(vec3(-n.x * 6.0, 1.0, -n.y * 6.0));
      float f = 0.3 + 0.7 * pow(1.0 - clamp(dot(up, v), 0.0, 1.0), 3.0);
      vec3 c = uDeep + mirror * mix(0.1, 0.96, f);
      c += uLantern * (0.35 + 0.65 * gust) * 0.02;
      #ifdef LAKE
        c += uHorizon * ring * 0.55;
        // The moon's own road: every facet that happens to face it, and between them none.
        float finest = 1.0 - smoothstep(30.0, 110.0, dist);
        vec2 facet = noised(p * vec2(0.9, 2.1) + vec2(uTime * 0.22, -uTime * 0.17)).xy * 0.05;
        facet += noised(p * vec2(2.6, 5.4) + vec2(-uTime * 0.5, uTime * 0.41)).xy * 0.06 * (0.35 + 0.65 * finest);
        facet += n * 5.0;
        vec3 away = reflect(-v, normalize(vec3(-facet.x, 1.0, -facet.y)));
        float road = pow(max(dot(away, uMoon), 0.0), mix(260.0, 420.0, finest));
        c += vec3(0.8, 0.84, 0.92) * road * uMoonlight * mix(0.24, 0.6, finest);
        // Mist lies on it toward the woods, so the waterline is never an edge.
        float outer = length(p);
        float lying = noised(p * 0.045 + uTime * 0.02).z * 0.6 + noised(p * vec2(0.13, 0.11) - uTime * 0.03).z * 0.4;
        vec3 breath = haze(-toEye) * 1.35 + vec3(0.016, 0.022, 0.036);
        c = mix(c, breath, smoothstep(58.0, 150.0, outer) * smoothstep(0.15, 0.95, lying + smoothstep(96.0, 150.0, outer) * 0.9) * 0.78);
        // The far water goes into the same air as the far shore.
        c = mix(c, mist(-toEye), smoothstep(150.0, 330.0, dist));
      #endif
      gl_FragColor = vec4(c, uVeil);
    }`,
};

function water(geometry: PlaneGeometry | CircleGeometry, mirror: number) {
  const surface = new Reflector(geometry, {
    shader: WATER,
    textureWidth: Math.max(mirror, 64),
    textureHeight: Math.max(Math.round(mirror * 0.6), 64),
    multisample: mirror >= 1024 ? 4 : 0,
    clipBias: 0.002,
  });
  const { texture } = surface.getRenderTarget();
  texture.type = HalfFloatType;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  surface.rotation.x = -Math.PI / 2;
  // The mirror's own camera sees left and right changed over, so a lens shifted to one side
  // has to be shifted to the other in it. Otherwise the mirror ends short of the frame, and
  // from there on the water repeats the last column of it.
  const reflect = surface.onBeforeRender;
  surface.onBeforeRender = (gl, scene, camera, ...rest) => {
    const lens = camera.projectionMatrix.elements;
    lens[8] = -lens[8];
    reflect.call(surface, gl, scene, camera, ...rest);
    lens[8] = -lens[8];
  };
  return surface;
}

export function buildPond(mirror: number): Reflector {
  const pond = water(new PlaneGeometry(460, 170), mirror);
  pond.position.set(0, 0, 127);
  return pond;
}

export function buildLake(mirror: number, world: World): Reflector {
  const lake = water(new CircleGeometry(620, 96), mirror);
  const material = lake.material as ShaderMaterial;
  // The mirror copies the uniforms it is given; the air has to stay the shared one.
  Object.assign(material.uniforms, hazeUniforms(world));
  material.uniforms.uDeep.value.set('#03060c');
  material.uniforms.uMoon = { value: LAKE_MOON };
  material.defines = { LAKE: '' };
  return lake;
}
