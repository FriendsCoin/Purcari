/**
 * Vegetation as leaves of light: opaque round points, shaded by the crown they
 * belong to. It keeps the planting in the same material as the archive itself,
 * and thousands of trees in one draw call.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { World } from '../world';
import { HAZE, hazeUniforms } from './haze';

/** Sizes sprites in world units on whatever target is being drawn, mirror included. */
export function sizeToTarget(points: Points, uniform: { value: number }) {
  points.onBeforeRender = (renderer: WebGLRenderer, _s, camera) => {
    const target = renderer.getRenderTarget();
    const h = target ? target.height : renderer.domElement.height;
    uniform.value = h * 0.5 * (camera as PerspectiveCamera).projectionMatrix.elements[5];
    (points.material as ShaderMaterial).uniformsNeedUpdate = true;
  };
}

export class LeafCloud {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];
  readonly size: number[] = [];
  private c = new Color();

  leaf(x: number, y: number, z: number, n: [number, number, number], tint: Color, size: number) {
    this.position.push(x, y, z);
    this.normal.push(...n);
    this.color.push(tint.r, tint.g, tint.b);
    this.size.push(size);
  }

  /** Leaves over an ellipsoid shell, thinner inside, darker toward the base. */
  crown(
    rnd: () => number,
    at: [number, number, number],
    r: number,
    h: number,
    tint: string,
    count: number,
    size: number
  ) {
    for (let i = 0; i < count; i += 1) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = 0.72 + 0.34 * Math.cbrt(rnd()) + 0.12 * Math.sin(a * 5 + u * 7);
      const n: [number, number, number] = [Math.cos(a) * s, u, Math.sin(a) * s];
      this.c.set(tint).multiplyScalar((0.62 + 0.42 * (u * 0.5 + 0.5)) * (0.78 + rnd() * 0.44));
      this.leaf(
        at[0] + n[0] * r * d,
        at[1] + h / 2 + (u * h * d) / 2,
        at[2] + n[2] * r * d,
        n,
        this.c,
        size * (0.7 + rnd() * 0.6)
      );
    }
  }

  build(world: World): Points {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute('aSize', new BufferAttribute(new Float32Array(this.size), 1));
    const material = new ShaderMaterial({
      vertexColors: true,
      uniforms: {
        uKey: { value: world.key },
        uLight: { value: world.sky.light },
        uZenith: { value: world.sky.mid },
        ...hazeUniforms(world),
        uFogRange: { value: new Vector3(60, 260, 0) },
        uPower: { value: 1 },
        uAmbient: { value: 1 },
        uTime: { value: 0 },
        uWind: { value: 0.05 },
        uScale: { value: 500 },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        uniform vec3 uKey, uLight, uZenith, uFogRange;
        ${HAZE}
        uniform float uPower, uAmbient, uTime, uWind, uScale;
        varying vec3 vCol;
        void main(){
          vec3 p = position;
          p.x += sin(uTime * 1.1 + position.x * 0.7 + position.z) * uWind;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vec4 mv = viewMatrix * w;
          vec3 n = normalize(normal);
          float lam = max(dot(n, uKey), 0.0);
          // Leaves pass light: a low sun behind a crown still sets its edge on fire.
          vec3 v = normalize(cameraPosition - w.xyz);
          float through = pow(max(dot(-v, uKey), 0.0), 3.0) * 0.8;
          vec3 light = uLight * uPower * (lam * 0.9 + through) * 0.42
                     + uZenith * uAmbient * (0.55 + 0.45 * n.y) * 1.25;
          vec3 c = color * light;
          float f = smoothstep(uFogRange.x, uFogRange.y, -mv.z) * uFogRange.z;
          vCol = mix(c, haze(w.xyz - cameraPosition), f);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(aSize * uScale / -mv.z, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          if (dot(q, q) > 0.25) discard;
          gl_FragColor = vec4(vCol, 1.0);
        }`,
    });
    const points = new Points(g, material);
    points.frustumCulled = false;
    sizeToTarget(points, material.uniforms.uScale);
    return points;
  }
}

export function lightLeaves(points: Points, world: World, fog: Vector3) {
  const u = (points.material as ShaderMaterial).uniforms;
  const open = world.stage === 'valley' ? 1.6 : 1;
  u.uPower.value = world.sky.power * open;
  u.uAmbient.value = world.sky.ambient * open;
  u.uTime.value = world.time;
  u.uFogRange.value.copy(fog);
}
