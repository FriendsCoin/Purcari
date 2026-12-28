import type { Mesh, PerspectiveCamera, Points, ShaderMaterial, WebGLRenderer } from 'three';

/** Sizes sprites in world units on whatever target is being drawn, mirror included. */
export function sizeToTarget(points: Points | Mesh, uniform: { value: number }) {
  points.onBeforeRender = (renderer: WebGLRenderer, _s, camera) => {
    const target = renderer.getRenderTarget();
    const h = target ? target.height : renderer.domElement.height;
    uniform.value = h * 0.5 * (camera as PerspectiveCamera).projectionMatrix.elements[5];
    (points.material as ShaderMaterial).uniformsNeedUpdate = true;
  };
}
