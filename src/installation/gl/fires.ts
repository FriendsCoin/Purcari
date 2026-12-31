/**
 * Lights on the night water, one for every pair the Red Book has counted. They never move:
 * from species to species the same places light up, go out or were never lit at all.
 */

import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneFactor,
  Points,
  ShaderMaterial,
  Vector2,
  type Camera,
  type WebGLRenderer,
} from 'three';
import { SLOTS, burning, slotAt, type Fires } from '../rareModel';

export function buildFires() {
  const at = new Float32Array(SLOTS * 3);
  const far = new Float32Array(SLOTS);
  for (let i = 0; i < SLOTS; i += 1) {
    const [x, z] = slotAt(i);
    at.set([x, 0.34, z], i * 3);
    far[i] = Math.hypot(x, z);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  const was = new BufferAttribute(new Float32Array(SLOTS), 1);
  const now = new BufferAttribute(new Float32Array(SLOTS), 1);
  g.setAttribute('aWas', was);
  g.setAttribute('aNow', now);
  g.setAttribute('aFar', new BufferAttribute(far, 1));
  const uniforms = {
    uTime: { value: 0 },
    /** How far the change to the new species has gone, 0–1. */
    uTurn: { value: 1 },
    uLevel: { value: 0 },
    uView: { value: new Vector2(1600, 900) },
    /** The words stand to the left of this on the screen, −1…1. */
    uWords: { value: -0.38 },
    /** 1 for the eye, −1 for the mirror, which sees left and right changed over. */
    uFace: { value: 1 },
  };
  const points = new Points(
    g,
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute float aWas, aNow, aFar;
        uniform float uTime, uTurn, uLevel;
        uniform vec2 uView;
        uniform float uWords, uFace;
        varying vec3 vLit;
        varying float vDice;
        void main(){
          float dice = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453);
          vDice = dice;
          // The word goes out over the water from the animal.
          float late = clamp(aFar / 75.0, 0.0, 1.0) * 0.6 + dice * 0.18;
          float k = smoothstep(late, late + 0.2, uTurn);
          float lit = mix(step(1.5, aWas), step(1.5, aNow), k) * uLevel;
          float dead = mix(aWas == 1.0 ? 1.0 : 0.0, aNow == 1.0 ? 1.0 : 0.0, k) * uLevel;
          // Catching, it flares up.
          float flare = step(1.5, aNow) * (1.0 - step(1.5, aWas)) * k * (1.0 - k) * 4.0;
          float t = uTime + dice * 40.0;
          float flicker = 0.86 + 0.1 * sin(t * 7.3) * sin(t * 3.1) + 0.05 * sin(t * 19.0);
          vLit = vec3(lit * flicker + flare * 1.4, dead, sin(t * 2.3) * 0.12);
          vec4 cam = viewMatrix * modelMatrix * vec4(position + vec3(0.0, 0.05 * sin(t * 0.9), 0.0), 1.0);
          gl_Position = projectionMatrix * cam;
          // None burns behind the words, nor does its reflection.
          float clear = smoothstep(uWords - 0.08, uWords + 0.14, uFace * gl_Position.x / gl_Position.w);
          vLit.xy *= clear * clear;
          // Its light is not cut off by the water it stands on.
          vec4 nearer = projectionMatrix * (cam + vec4(0.0, 0.0, 3.0, 0.0));
          gl_Position.z = nearer.z / nearer.w * gl_Position.w;
          float unit = projectionMatrix[1][1] * uView.y * 0.5 / max(-cam.z, 0.1);
          gl_PointSize = lit + dead + flare < 0.01 ? 0.0 : clamp(unit * 2.3, 5.0, 160.0);
          if (gl_PointSize < 1.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLit;
        varying float vDice;
        void main(){
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          q.y = -q.y;
          // A flame leans a little and comes to a point; its light goes further than it does.
          vec2 f = vec2(q.x - vLit.z * max(q.y, 0.0), q.y);
          float wide = mix(0.085, 0.02, smoothstep(-0.12, 0.42, f.y));
          float flame = smoothstep(wide + 0.05, wide - 0.02, abs(f.x)) * smoothstep(-0.2, -0.08, f.y) * smoothstep(0.42, 0.1, f.y);
          float r = dot(q, q);
          float halo = exp(-r * 9.0) * 0.5 + exp(-r * 3.2) * 0.13;
          halo *= smoothstep(1.0, 0.6, r);
          vec3 c = (vec3(1.0, 0.86, 0.58) * flame * 3.4 + vec3(1.0, 0.46, 0.13) * halo * 1.25) * vLit.x;
          // What is left of one that is out: a cold speck, and the ring it makes on the water.
          float speck = exp(-dot(f - vec2(0.0, -0.1), f - vec2(0.0, -0.1)) * 420.0);
          float round = (length(q * vec2(1.0, 2.6) + vec2(0.0, 0.26)) - 0.2) * 22.0;
          float ring = exp(-round * round);
          c += (vec3(0.42, 0.52, 0.78) * speck * 0.85 + vec3(0.2, 0.27, 0.45) * ring * 0.3) * vLit.y;
          gl_FragColor = vec4(c, 0.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    })
  );
  points.frustumCulled = false;
  let eye: Camera | null = null;
  points.onBeforeRender = (gl: WebGLRenderer, _scene, camera) => {
    const target = gl.getRenderTarget();
    if (target) uniforms.uView.value.set(target.width, target.height);
    else gl.getDrawingBufferSize(uniforms.uView.value);
    uniforms.uFace.value = !eye || camera === eye ? 1 : -1;
    points.material.uniformsNeedUpdate = true;
  };
  return {
    points,
    uniforms,
    /** Whose words they keep clear of. */
    seenBy(camera: Camera) {
      eye = camera;
    },
    /** Asks for another number of them. */
    show(fires: Fires | null) {
      // Whoever leafs on in a hurry finds them as far as they have come.
      const from = now.array as Float32Array;
      (was.array as Float32Array).set(from);
      (now.array as Float32Array).set(fires ? burning(fires) : new Float32Array(SLOTS));
      was.needsUpdate = now.needsUpdate = true;
      uniforms.uTurn.value = 0;
    },
    dispose() {
      g.dispose();
      points.material.dispose();
    },
  };
}
