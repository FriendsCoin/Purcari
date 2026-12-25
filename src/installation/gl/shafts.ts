/**
 * Beams through the morning mist. The sun comes in under broken cloud, and what the
 * gaps let through is seen against the air: each ray of sight is walked from the eye to
 * whatever it meets, and counts how much lit mist it crossed. At half size, and laid
 * back over the picture without crossing the edges of things.
 */

import {
  DepthTexture,
  HalfFloatType,
  Matrix4,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { World } from '../world';
import { drift } from './haze';
import type { Depth } from './streak';

/** How far the mist is followed, valley units. */
const REACH = 230;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** A target the walk can start from: it has to keep how far away everything is. */
export const withDepth = (samples: number) =>
  new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    samples,
    depthTexture: new DepthTexture(4, 4),
  });

export class Shafts extends Pass {
  /** 0 when there is nothing to see: no sun, or no valley. */
  strength = 0;
  private readonly half = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  private readonly unview = new Matrix4();
  private readonly walk: FullScreenQuad;
  private readonly join: FullScreenQuad;

  constructor(
    private readonly camera: Camera,
    private readonly world: World,
    private readonly depth: Depth,
    steps: number
  ) {
    super();
    this.walk = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        defines: { STEPS: steps },
        uniforms: {
          tDepth: { value: null },
          uUnview: { value: this.unview },
          uEye: { value: new Vector3() },
          uSun: { value: world.sun },
          uDrift: drift,
        },
        vertexShader: VERTEX,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDepth;
          uniform mat4 uUnview;
          uniform vec3 uEye, uSun;
          uniform float uDrift;
          varying vec2 vUv;
          float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          void main(){
            vec4 p = uUnview * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
            vec3 to = p.xyz / p.w - uEye;
            float whole = length(to);
            vec3 d = to / whole;
            float far = min(whole, ${REACH.toFixed(1)});
            // The gaps in the cloud, as the sun sees them: a pattern carried along its light.
            vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
            vec3 up = cross(side, uSun);
            float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float lit = 0.0;
            for (int i = 0; i < STEPS; i++) {
              // Closer steps near the eye, where a beam is wide.
              float s = (float(i) + dither) / float(STEPS);
              float t = far * s * (0.35 + 0.65 * s);
              vec3 q = uEye + d * t;
              vec2 g = vec2(dot(q, side), dot(q, up));
              float n = noise(g * vec2(0.19, 0.4) + vec2(uDrift * 0.02, 3.0)) * 0.62
                      + noise(g * vec2(0.5, 0.95) + vec2(uDrift * 0.045, 11.0)) * 0.38;
              float high = max(q.y, 0.0);
              float body = 0.3 * exp(-high / 34.0) + 0.9 * exp(-high / 5.0);
              lit += (smoothstep(0.42, 0.62, n) - 0.44) * body * (0.35 + 1.3 * s) * exp(-t * 0.007);
            }
            lit *= far / float(STEPS) * 0.045;
            // Mist throws light forward: the nearer the sun, the brighter.
            float ahead = max(dot(d, uSun), 0.0);
            gl_FragColor = vec4(lit * (0.16 + 0.55 * pow(ahead, 3.0) + 0.5 * pow(ahead, 14.0)), whole, 0.0, 1.0);
          }`,
      })
    );
    this.join = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: null },
          tDepth: { value: null },
          tLight: { value: this.half.texture },
          uUnview: { value: this.unview },
          uEye: { value: new Vector3() },
          uTexel: { value: new Vector2() },
          uGlow: { value: world.sky.glow },
          uStrength: { value: 0 },
        },
        vertexShader: VERTEX,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse, tDepth, tLight;
          uniform mat4 uUnview;
          uniform vec3 uEye, uGlow;
          uniform vec2 uTexel;
          uniform float uStrength;
          varying vec2 vUv;
          void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            vec4 p = uUnview * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
            float here = distance(p.xyz / p.w, uEye);
            float lit = 0.0, n = 1e-4;
            for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
              vec2 s = texture2D(tLight, vUv + vec2(x, y) * uTexel).rg;
              float w = exp(-abs(s.g - here) / (0.6 + here * 0.05)) * exp(-float(x * x + y * y) * 0.22) + 1e-4;
              lit += s.r * w;
              n += w;
            }
            lit *= uStrength / n;
            // A beam adds the sun's colour; the shade between two takes a little of the air away.
            // Far ground is never dark through this much air: what is, is a bird before it.
            float dark = (1.0 - smoothstep(0.03, 0.45, dot(c.rgb, vec3(0.3, 0.6, 0.1)))) * smoothstep(45.0, 90.0, here);
            c.rgb = c.rgb * (1.0 - 0.95 * clamp(-lit, 0.0, 0.55)) + uGlow * max(lit, 0.0) * (1.0 - 0.85 * dark);
            gl_FragColor = c;
          }`,
      })
    );
  }

  override setSize(width: number, height: number) {
    const [w, h] = [Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2))];
    this.half.setSize(w, h);
    (this.join.material as ShaderMaterial).uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const { camera } = this;
    this.unview.multiplyMatrices(
      camera.matrixWorld,
      (camera as PerspectiveCamera).projectionMatrixInverse
    );
    const walk = (this.walk.material as ShaderMaterial).uniforms;
    const join = (this.join.material as ShaderMaterial).uniforms;
    walk.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    join.uEye.value.copy(walk.uEye.value);
    walk.tDepth.value = this.depth.texture;
    join.tDepth.value = this.depth.texture;
    join.tDiffuse.value = read.texture;
    join.uStrength.value = this.strength;
    renderer.setRenderTarget(this.half);
    this.walk.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.join.render(renderer);
  }

  /** Low sun over the valley, and nothing in the way of seeing it. */
  step() {
    const { sun, stage } = this.world;
    const rise = Math.min(1, Math.max(0, sun.y / 0.05));
    const noon = Math.min(1, Math.max(0, (sun.y - 0.18) / 0.3));
    this.strength = stage === 'valley' ? rise * (1 - noon) : 0;
    this.enabled = this.strength > 0.01;
  }

  override dispose() {
    this.half.dispose();
    for (const quad of [this.walk, this.join]) {
      (quad.material as ShaderMaterial).dispose();
      quad.dispose();
    }
  }
}
