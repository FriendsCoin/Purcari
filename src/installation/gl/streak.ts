/**
 * What a shutter does to a moving camera. Every point is looked up where it was in the
 * frame before, and the picture is smeared along the way it came for half of that way,
 * as film would have it. It is what makes a flight across the valley read as one motion
 * and not as a row of stills. At rest it costs nothing.
 */

import {
  Matrix4,
  ShaderMaterial,
  Vector3,
  type Camera,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { World } from '../world';

/** Share of the frame the shutter is open, and the longest smear, in heights of the frame. */
const SHUTTER = 0.55;
const LONGEST = 0.05;

/** Keeps the scene's depth at hand after the targets have changed places. */
export class Depth extends Pass {
  texture: Texture | null = null;
  constructor() {
    super();
    this.needsSwap = false;
  }
  override render(_: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget) {
    this.texture = read.depthTexture;
  }
}

export class Streak extends Pass {
  private readonly now = new Matrix4();
  private readonly before = new Matrix4();
  private readonly unview = new Matrix4();
  private readonly mark = new Vector3();
  private readonly quad: FullScreenQuad;
  private stage = '';

  constructor(
    private readonly camera: Camera,
    private readonly world: World,
    private readonly depth: Depth
  ) {
    super();
    this.enabled = false;
    this.quad = new FullScreenQuad(
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: null },
          tDepth: { value: null },
          uUnview: { value: this.unview },
          uBefore: { value: this.before.clone() },
          uAspect: { value: 1.6 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse, tDepth;
          uniform mat4 uUnview, uBefore;
          uniform float uAspect;
          varying vec2 vUv;
          void main(){
            float depth = texture2D(tDepth, vUv).r;
            vec4 p = uUnview * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 q = uBefore * vec4(p.xyz / p.w, 1.0);
            vec2 way = q.w > 0.0 ? (vUv - (q.xy / q.w * 0.5 + 0.5)) * ${SHUTTER} : vec2(0.0);
            float path = length(way * vec2(uAspect, 1.0));
            // Stars drawn out as far as the ground would look like rain.
            way *= min(1.0, ${LONGEST} * (depth > 0.99999 ? 0.16 : 1.0) / max(path, 1e-5));
            vec4 c = texture2D(tDiffuse, vUv);
            if (path > 0.0008) {
              float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
              // Birds leave the picture's alpha empty. They fly along with the eye, so they
              // smear far less than the ground, and must not be smeared over it either.
              float still = clamp(c.a, 0.0, 1.0);
              way *= mix(0.25, 1.0, still);
              vec3 sum = vec3(0.0);
              float n = 1e-4;
              for (int i = 0; i < 9; i++) {
                vec4 s = texture2D(tDiffuse, vUv + way * ((float(i) + dither) / 9.0 - 0.5));
                float w = 1.0 - 0.9 * abs(clamp(s.a, 0.0, 1.0) - still);
                sum += min(s.rgb, vec3(24.0)) * w;
                n += w;
              }
              c.rgb = sum / n;
            }
            gl_FragColor = vec4(c.rgb, 1.0);
          }`,
      })
    );
  }

  /** Looks at how far the camera has come since the last frame. */
  step(aspect: number) {
    const cam = this.camera as PerspectiveCamera;
    const u = (this.quad.material as ShaderMaterial).uniforms;
    u.uAspect.value = aspect;
    u.uBefore.value.copy(this.now);
    this.before.copy(this.now);
    this.now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.unview.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    // Something in the middle distance, then and now.
    this.mark.set(0, 0, -40).applyMatrix4(cam.matrixWorld);
    const { x, y } = this.mark.clone().applyMatrix4(this.now);
    this.mark.applyMatrix4(this.before);
    const far = Math.hypot((this.mark.x - x) * aspect, this.mark.y - y) / 2;
    // From one stage to another it is somewhere else altogether, not moving fast.
    const cut = this.stage !== this.world.stage || far > 0.3 || !Number.isFinite(far);
    this.stage = this.world.stage;
    this.enabled = !cut && far > 0.0012;
  }

  override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const u = (this.quad.material as ShaderMaterial).uniforms;
    u.tDiffuse.value = read.texture;
    u.tDepth.value = this.depth.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose() {
    (this.quad.material as ShaderMaterial).dispose();
    this.quad.dispose();
  }
}
