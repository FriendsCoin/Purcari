/**
 * Glow, tone, a little grain. The scene is rendered in linear HDR with real
 * antialiasing, and the grain is there to stop dark skies banding on a projector.
 * Once in the piece the lens also goes under the surface of a glass of wine.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector2, Vector3 } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { DRY, type World } from '../world';
import { Shafts, withDepth } from './shafts';

/**
 * A close-up lens for the model. The dial lies flat, so height in the frame is
 * distance, and what is nearer or further than the hill melts into discs of light.
 */
const Macro = {
  uniforms: {
    tDiffuse: { value: null },
    /** Height of the sharp line, reach of the blur, aspect. */
    uFocus: { value: new Vector3(0.5, 0, 1.6) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uFocus;
    varying vec2 vUv;
    float blur(float y){ float d = y - uFocus.x; return smoothstep(0.1, 0.52, abs(d)) * (d < 0.0 ? 1.0 : 0.8); }
    void main(){
      float r = blur(vUv.y) * uFocus.y;
      vec3 sum = texture2D(tDiffuse, vUv).rgb;
      if (r < 0.0006) { gl_FragColor = vec4(sum, 1.0); return; }
      float n = 1.0;
      for (int i = 1; i < 30; i++) {
        float k = sqrt(float(i) / 29.5);
        float a = float(i) * 2.39996;
        vec2 at = vUv + vec2(cos(a) / uFocus.z, sin(a)) * k * r;
        vec3 c = texture2D(tDiffuse, at).rgb;
        // Lights keep their edge as discs instead of fading into the average.
        float w = 1.0 + min(dot(c, vec3(0.4)), 3.0) * 1.5;
        sum += c * w;
        n += w;
      }
      gl_FragColor = vec4(sum / n, 1.0);
    }`,
};

const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    /** Height of the wine in the frame, how much it hides, what still runs down the lens. */
    uWine: { value: new Vector3(DRY, 0, 0) },
    uAspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect;
    uniform vec3 uWine;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    /** Light folded by the surface above, seen from below it. */
    float folds(vec2 p){
      float a = noise(p + vec2(uTime * 0.6, uTime * 0.2)) - noise(p * 1.3 - vec2(uTime * 0.4, uTime * 0.5));
      return pow(1.0 - min(abs(a) * 1.6, 1.0), 5.0);
    }
    vec3 lens(vec2 at){
      vec2 uv = at;
      vec2 q = vec2(uv.x * uAspect, uv.y);
      // Drops left on the lens slide down it, each with the picture upside down inside.
      float wet = uWine.z;
      if (wet > 0.002) {
        vec2 g = vec2(q.x * 9.0, q.y * 3.2 + uTime * 0.35 * (0.5 + hash(vec2(floor(q.x * 9.0), 3.0))));
        vec2 cell = floor(g);
        float dice = hash(cell + 7.0);
        vec2 mid = vec2(0.3 + 0.4 * hash(cell + 1.7), 0.3 + 0.4 * hash(cell + 5.1));
        vec2 to = (fract(g) - mid) * vec2(1.0, 2.8);
        float r = 0.06 + 0.1 * hash(cell + 2.9);
        float drop = step(dice, wet * 0.6) * smoothstep(r, r * 0.3, length(to)) * smoothstep(0.0, 0.25, wet);
        uv -= to * drop * vec2(0.2 / uAspect, 0.16);
      }
      float line = uWine.x + (0.018 * sin(q.x * 5.0 + uTime * 2.6) + 0.011 * sin(q.x * 11.0 - uTime * 3.7) + 0.02 * (noise(vec2(q.x * 3.0, uTime * 1.4)) - 0.5));
      float below = line - uv.y;
      if (below < -0.03) return texture2D(tDiffuse, uv).rgb;
      float inside = smoothstep(0.0, 0.004, below);
      // Past the surface everything swims and comes closer.
      vec2 swim = vec2(sin(uv.y * 17.0 + uTime * 1.9), cos(q.x * 14.0 - uTime * 1.5)) * 0.011;
      vec2 bent = (uv - 0.5) * (1.0 - 0.1 * inside) + 0.5 + swim * inside + vec2(0.0, 0.05 * exp(-abs(below) * 55.0));
      vec3 c = texture2D(tDiffuse, clamp(bent, 0.002, 0.998)).rgb;
      float light = folds(q * 5.0) * exp(-below * 2.2) + 0.45 * folds(q * 2.6 + 9.0);
      float gloom = exp(-max(below, 0.0) * 1.5);
      vec3 wine = mix(vec3(0.1, 0.004, 0.014), vec3(0.46, 0.03, 0.055), gloom) + vec3(0.6, 0.09, 0.08) * light * 0.34 * (0.35 + 0.65 * gloom);
      // Fine bubbles, rising.
      vec2 b = vec2(q.x * 26.0, q.y * 26.0 - uTime * (3.0 + 2.0 * hash(vec2(floor(q.x * 26.0), 1.0))));
      vec2 s = fract(b) - 0.5;
      float bead = step(0.93, hash(floor(b))) * smoothstep(0.2, 0.14, length(s)) * (0.4 + 0.6 * smoothstep(0.05, 0.16, length(s - 0.05)));
      wine += vec3(0.75, 0.3, 0.26) * bead * 0.35;
      vec3 through = c * vec3(0.9, 0.16, 0.2) + vec3(0.05, 0.002, 0.008);
      vec3 red = mix(through, wine, clamp(max(uWine.y, 0.55 * (1.0 - exp(-below * 2.4))), 0.0, 1.0));
      c = mix(c, red, inside);
      // The skin of the wine climbs the glass and catches the light.
      c += vec3(1.0, 0.62, 0.55) * exp(-pow(below * 190.0, 2.0)) * 0.5;
      c *= 1.0 - 0.45 * exp(-pow((below - 0.014) * 75.0, 2.0));
      return c;
    }
    void main(){
      vec3 c = uWine.x > -0.1 || uWine.z > 0.002 ? lens(vUv) : texture2D(tDiffuse, vUv).rgb;
      float r = length((vUv - 0.5) * vec2(1.0, 0.86));
      c *= 1.0 - 0.42 * smoothstep(0.36, 0.86, r);
      c += (hash(gl_FragCoord.xy + fract(uTime) * 733.0) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function PostFX({
  world,
  samples,
  exposure = 1,
}: {
  world: World;
  samples: number;
  exposure?: number;
}) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree(s => s.viewport.dpr);

  const chain = useMemo(() => {
    const composer = new EffectComposer(gl, withDepth(samples));
    composer.addPass(new RenderPass(scene, camera));
    // Straight after the scene, while its depth is still at hand.
    const shafts = samples > 0 ? new Shafts(camera, world, samples > 2 ? 22 : 12) : null;
    if (shafts) composer.addPass(shafts);
    const macro = new ShaderPass(Macro);
    macro.enabled = false;
    composer.addPass(macro);
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.32, 0.6, 0.92);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const finish = new ShaderPass(Finish);
    composer.addPass(finish);
    return { composer, finish, macro, shafts, heart: new Vector3() };
  }, [gl, scene, camera, samples, world]);

  useEffect(() => {
    chain.composer.setPixelRatio(dpr);
    chain.composer.setSize(size.width, size.height);
  }, [chain, size, dpr]);

  useEffect(
    () => () => {
      chain.composer.passes.forEach(p => p.dispose());
      chain.composer.dispose();
    },
    [chain]
  );

  useFrame((_, delta) => {
    const close = samples > 0 && world.stage === 'model' ? world.aloft * (1 - world.flood) : 0;
    chain.macro.enabled = close > 0.02;
    if (chain.macro.enabled) {
      chain.heart.set(0, 0, 1.5).project(camera);
      chain.macro.uniforms.uFocus.value.set(
        chain.heart.y * 0.5 + 0.5,
        0.0105 * close,
        size.width / size.height
      );
    }
    chain.shafts?.step();
    const u = chain.finish.uniforms;
    u.uTime.value += delta;
    u.uAspect.value = size.width / size.height;
    const { line, full } = world.wine;
    const lens = u.uWine.value;
    // It drains off in a few seconds once the lens is out.
    const wet = line > 0.5 ? 1 : lens.z * Math.exp(-delta * 0.75);
    lens.set(line, full, wet < 0.02 ? 0 : wet);
    gl.toneMappingExposure = exposure;
    chain.composer.render(delta);
  }, 1);

  return null;
}
