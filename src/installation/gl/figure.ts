/**
 * The animal that steps out of its frame. In the gate it is not held by the picture: what is
 * of the animal itself stands a little before the film and over its edge, holes and all, and
 * throws a shadow on it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  Texture,
  Vector3,
  Vector4,
} from 'three';
import { PACK } from '../film/pack';
import { ANIMAL, SHOWN } from './animal';

/** Points along and across; and how far it may reach past the picture, in pictures. */
const ALONG = 15;
const ACROSS = 11;
const PAST = 1.5;

const vertexShader = /* glsl */ `
  varying vec2 vPage;
  void main(){
    vPage = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uFilm;
  /** The window on the picture: its middle and half its size, from below. */
  uniform vec4 uSeen;
  uniform float uStep, uGain;
  varying vec2 vPage;
  ${ANIMAL}
  ${SHOWN}
  void main(){
    // The page of it is larger than the picture on the film.
    vec2 c = (vPage - 0.5) * 2.0 * ${PAST.toFixed(3)};
    vec2 p = uSeen.xy + c * uSeen.zw;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
    float own = body(uFilm, p);
    if (own < 0.01) discard;
    // Where the camera itself cut it off it comes to an end softly.
    vec2 rim = smoothstep(vec2(0.0), vec2(0.07, 0.1), min(p, 1.0 - p));
    vec2 past = smoothstep(vec2(0.985), vec2(1.015), abs(c));
    float out_ = max(past.x, past.y);
    float soft = mix(1.0, rim.x * rim.y, out_);
    vec2 whole = vec2(clamp(p.x, 0.003, 0.997), 1.0 - clamp(1.0 - p.y, 0.004, 0.996) * ${PACK.picture.toFixed(5)});
    vec3 s = grade(texture2D(uFilm, whole).rgb, 1.0, 1.0, 1.0, 0.5);
    // The cut is never quite on the line: what is left of the ground there is taken down.
    float edge = textureLod(uFilm, inBody(p), 2.0).r;
    s *= mix(0.72, 1.0, smoothstep(0.35, 0.95, edge));
    gl_FragColor = vec4(shown(s) * uGain, own * soft * uStep);
  }`;

export type Figure = ReturnType<typeof buildFigure>;

export function buildFigure() {
  const geometry = new BufferGeometry();
  const at = new BufferAttribute(new Float32Array(ALONG * ACROSS * 3), 3).setUsage(
    DynamicDrawUsage
  );
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j < ACROSS; j += 1)
    for (let i = 0; i < ALONG; i += 1) {
      uv.push(i / (ALONG - 1), j / (ACROSS - 1));
      if (i < ALONG - 1 && j < ACROSS - 1) {
        const a = j * ALONG + i;
        index.push(a, a + 1, a + ALONG, a + ALONG, a + 1, a + ALONG + 1);
      }
    }
  geometry.setAttribute('position', at);
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  const none = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  none.needsUpdate = true;
  const uniforms = {
    uFilm: { value: none as Texture },
    uSeen: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uStep: { value: 0 },
    uGain: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.visible = false;
  return {
    mesh,
    uniforms,
    /** Lays it over the film: `to` says where a point of that is, in pictures from its middle. */
    lay(to: (x: number, y: number, out: Vector3) => void) {
      const p = at.array as Float32Array;
      const v = new Vector3();
      for (let j = 0; j < ACROSS; j += 1)
        for (let i = 0; i < ALONG; i += 1) {
          to((i / (ALONG - 1) - 0.5) * PAST, (j / (ACROSS - 1) - 0.5) * PAST, v);
          v.toArray(p, (j * ALONG + i) * 3);
        }
      at.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      none.dispose();
    },
  };
}
