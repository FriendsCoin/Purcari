/**
 * The points that open, and what they open into: a flower of thin beams round the place
 * itself, one for each hour, day or species of its story. Closed it is a dot that calls
 * now and then with a ring; both keep their size on the screen however far off they are.
 */

import {
  BufferAttribute,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Beam } from '../stories';

const MANY = 40;
const BEAMS = 96;
/** Shares of a flower's size: where its beams begin, and how steeply they stand, radians. */
export const FLOWER = { root: 0.3, shut: 1.4, open: 0.4, least: 0.07 };
/** From the middle to the tip of the longest beam. */
export const REACH = FLOWER.root + Math.cos(FLOWER.open);

const quad = () => {
  const g = new InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 1;
  return g;
};

/** Light over the picture that can also hide what is behind it. */
const over = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** Nothing of this belongs in the water: the mirror looks from under it. */
const NOT_MIRRORED =
  'if (cameraPosition.y < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }';

export function buildPips() {
  const geometry = quad();
  const at = new InstancedBufferAttribute(new Float32Array(MANY * 3), 3);
  // How much of it is there, the hand on it, opened before, its own beat.
  const state = new InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
  // Whether its name is written by it. One without is a dot, or the page would be all rings.
  const named = new InstancedBufferAttribute(new Float32Array(MANY), 1);
  geometry.setAttribute('aAt', at);
  geometry.setAttribute('aState', state);
  geometry.setAttribute('aNamed', named);
  geometry.instanceCount = 0;
  const uniforms = { uPixel: { value: 1 }, uTime: { value: 0 } };
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      ...over,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aAt;
        attribute vec4 aState;
        attribute float aNamed;
        uniform float uPixel;
        varying vec2 vP;
        varying vec4 vState;
        varying float vNamed;
        void main(){
          vP = position.xy * 34.0;
          vState = aState;
          vNamed = max(aNamed, aState.y);
          ${NOT_MIRRORED}
          vec4 c = viewMatrix * vec4(aAt, 1.0);
          c.xy += vP * uPixel * max(-c.z, 0.0);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vP;
        varying vec4 vState;
        varying float vNamed;
        void main(){
          float r = length(vP), hand = vState.y;
          float shown = vState.x;
          float core = 1.0 - smoothstep(2.0 + hand, 3.3 + hand, r);
          float ring = 1.0 - smoothstep(0.2, 1.2, abs(r - mix(4.0, 9.0, vNamed) - 4.5 * hand));
          float beat = fract(uTime * 0.22 + vState.w);
          float call = (1.0 - smoothstep(0.4, 1.7, abs(r - 9.0 - 13.0 * beat))) * (1.0 - beat) * (1.0 - beat);
          call *= (1.0 - vState.z) * (1.0 - hand) * vNamed;
          float light = core + ring * mix(0.72, 1.0, hand) * mix(1.0, 0.6, vState.z) * vNamed + call * 0.7;
          vec3 tone = mix(vec3(1.0, 0.9, 0.72), vec3(1.0, 0.68, 0.3), hand);
          // A breath of dusk behind it, or it would be lost on a morning sky.
          float dusk = 0.5 * exp(-r * r / mix(60.0, 190.0, vNamed)) * (1.0 - smoothstep(24.0, 33.0, r));
          float solid = clamp(max(light, dusk), 0.0, 1.0);
          gl_FragColor = vec4(tone * light * 1.4, solid) * shown;
        }`,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 60;
  return { mesh, uniforms, at, state, named, most: MANY };
}

export function buildFlower() {
  const uniforms = {
    uAt: { value: new Vector3() },
    /** Across and up its face, and out of it. */
    uEast: { value: new Vector3(1, 0, 0) },
    uNorth: { value: new Vector3(0, 1, 0) },
    uAxis: { value: new Vector3(0, 0, 1) },
    uSize: { value: 1 },
    /** World units to a pixel at its distance. */
    uGrain: { value: 0.01 },
    uOpen: { value: 0 },
    uHush: { value: 0 },
    uTime: { value: 0 },
    uThin: { value: 1 },
    uLit: { value: -1 },
    uHand: { value: -1 },
  };

  // The whole scene holds its breath and goes dark, least of all round the flower.
  const hush = new Mesh(
    quad(),
    new ShaderMaterial({
      ...over,
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uAt;
        varying vec2 vTo;
        varying float vAspect;
        void main(){
          ${NOT_MIRRORED}
          vec4 c = projectionMatrix * viewMatrix * vec4(uAt, 1.0);
          vAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
          vTo = (position.xy - c.xy / max(c.w, 1e-3)) * vec2(vAspect, 1.0);
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uHush;
        varying vec2 vTo;
        varying float vAspect;
        void main(){
          float a = uHush * mix(0.34, 0.62, smoothstep(0.1, 1.5, length(vTo)));
          gl_FragColor = vec4(vec3(0.012, 0.014, 0.035) * a, a);
        }`,
    })
  );

  // Dusk behind it, the ring its beams stand on, and its heart.
  const disc = new Mesh(
    quad(),
    new ShaderMaterial({
      ...over,
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uAt, uEast, uNorth;
        uniform float uSize;
        varying vec2 vP;
        void main(){
          vP = position.xy * 2.6;
          ${NOT_MIRRORED}
          gl_Position = projectionMatrix * viewMatrix * vec4(uAt + (uEast * vP.x + uNorth * vP.y) * uSize, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uSize, uGrain, uOpen, uTime;
        varying vec2 vP;
        void main(){
          float r = length(vP), hair = uGrain / uSize;
          float root = ${FLOWER.root.toFixed(2)} * smoothstep(0.0, 0.5, uOpen);
          float ring = 1.0 - smoothstep(0.6 * hair, 1.9 * hair, abs(r - root));
          float rim = (1.0 - smoothstep(0.4 * hair, 1.6 * hair, abs(r - ${REACH.toFixed(3)} * smoothstep(0.2, 1.0, uOpen)))) * 0.2;
          float heart = 1.0 - smoothstep(2.4 * hair, 4.2 * hair, r);
          float glow = exp(-r * r * 46.0) * (0.3 + 0.06 * sin(uTime * 2.0));
          float light = (ring * 0.75 + rim + heart * 1.2 + glow) * smoothstep(0.0, 0.25, uOpen);
          float dusk = 0.66 * exp(-r * r * 0.62) * (1.0 - smoothstep(1.7, 2.6, r)) * smoothstep(0.0, 0.7, uOpen);
          float solid = clamp(max(min(light, 1.0), dusk), 0.0, 1.0);
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * light * 1.9, solid);
        }`,
    })
  );

  const geometry = quad();
  // Its turn round the face, its length, its place in the opening, its number.
  const beam = new InstancedBufferAttribute(new Float32Array(BEAMS * 4), 4);
  const tone = new InstancedBufferAttribute(new Float32Array(BEAMS * 3), 3);
  geometry.setAttribute('aBeam', beam);
  geometry.setAttribute('aTone', tone);
  geometry.instanceCount = 0;
  const beams = new Mesh(
    geometry,
    new ShaderMaterial({
      ...over,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aBeam;
        attribute vec3 aTone;
        uniform vec3 uAt, uEast, uNorth, uAxis;
        uniform float uSize, uGrain, uOpen, uTime, uThin, uLit, uHand;
        varying vec3 vTone;
        varying vec2 vP;
        varying float vShare, vNear;
        void main(){
          ${NOT_MIRRORED}
          float t = clamp(uOpen * 1.55 - aBeam.z * 0.55, 0.0, 1.0);
          // Out quickly, a little too far, and back.
          float u = 1.0 - t;
          float e = 1.0 - u * u * u * (1.0 - 1.9 * t);
          float lit = 1.0 - step(0.5, abs(uLit - aBeam.w));
          float hand = 1.0 - step(0.5, abs(uHand - aBeam.w));
          vec3 flat_ = uEast * sin(aBeam.x) + uNorth * cos(aBeam.x);
          float lift = mix(${FLOWER.shut.toFixed(2)}, ${FLOWER.open.toFixed(2)}, e) + 0.03 * sin(uTime * 1.3 + aBeam.x * 3.0);
          vec3 dir = flat_ * cos(lift) + uAxis * sin(lift);
          float len = (${FLOWER.least.toFixed(2)} + ${(1 - FLOWER.least).toFixed(2)} * aBeam.y) * smoothstep(0.0, 0.7, t);
          float along = position.y * 0.5 + 0.5;
          float wide = (uThin * (1.0 + 0.7 * max(lit, hand)) + 5.0) * uGrain;
          vec3 p = uAt + (flat_ * ${FLOWER.root.toFixed(2)} * e + dir * len * along) * uSize;
          vec3 side = cross(dir, cameraPosition - p) + vec3(1e-5, 0.0, 0.0);
          p += normalize(side) * position.x * wide;
          vP = vec2(position.x * wide / uGrain, along);
          vShare = uThin * (1.0 + 0.7 * max(lit, hand));
          vTone = aTone * mix(1.0, 1.7, max(lit, hand));
          vNear = 0.82 + 0.18 * dot(flat_, normalize(cameraPosition - uAt));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTone;
        varying vec2 vP;
        varying float vShare, vNear;
        void main(){
          float x = abs(vP.x);
          float core = 1.0 - smoothstep(vShare * 0.5, vShare * 0.5 + 1.1, x);
          float glow = exp(-x * x * 0.16) * 0.22;
          float tip = smoothstep(0.55, 1.0, vP.y);
          float light = (core * (0.7 + 0.75 * tip) + glow) * vNear;
          gl_FragColor = vec4(vTone * light * 1.55 + vec3(1.0, 0.9, 0.75) * core * tip * 0.18, core * 0.9);
        }`,
    })
  );
  const group = new Group();
  hush.renderOrder = 59;
  disc.renderOrder = 61;
  beams.renderOrder = 62;
  hush.frustumCulled = false;
  disc.frustumCulled = false;
  beams.frustumCulled = false;
  group.add(hush, disc, beams);
  group.visible = false;

  return {
    group,
    uniforms,
    /** Puts another story's beams on it. */
    plant(list: Beam[], lit = -1) {
      const n = Math.min(BEAMS, list.length);
      list.slice(0, n).forEach((b, i) => {
        beam.setXYZW(i, (i / n) * Math.PI * 2, b.size, i / n, i);
        tone.setXYZ(i, ...b.tone);
      });
      beam.needsUpdate = true;
      tone.needsUpdate = true;
      geometry.instanceCount = n;
      uniforms.uLit.value = lit;
      uniforms.uHand.value = -1;
      uniforms.uThin.value = n > 40 ? 1.1 : n > 12 ? 2.4 : 3.2;
    },
  };
}
