/**
 * Glow, tone, a little grain. The scene is rendered in linear HDR with real
 * antialiasing; the only lens effect left is the one that stops dark skies
 * banding on a projector.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { HalfFloatType, Vector2, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const Finish = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float r = length((vUv - 0.5) * vec2(1.0, 0.86));
      c *= 1.0 - 0.42 * smoothstep(0.36, 0.86, r);
      c += (hash(gl_FragCoord.xy + fract(uTime) * 733.0) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function PostFX({ samples, exposure = 1 }: { samples: number; exposure?: number }) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);

  const chain = useMemo(() => {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
    const composer = new EffectComposer(gl, target);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const finish = new ShaderPass(Finish);
    composer.addPass(finish);
    return { composer, finish, bloom };
  }, [gl, scene, camera, samples]);

  useEffect(() => {
    chain.composer.setPixelRatio(dpr);
    chain.composer.setSize(size.width, size.height);
  }, [chain, size, dpr]);

  useEffect(
    () => () => {
      chain.composer.passes.forEach((p) => p.dispose());
      chain.composer.dispose();
    },
    [chain]
  );

  useFrame((_, delta) => {
    chain.finish.uniforms.uTime.value += delta;
    gl.toneMappingExposure = exposure;
    chain.composer.render(delta);
  }, 1);

  return null;
}
