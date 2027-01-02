/**
 * Glow, tone, a little grain. The scene is rendered in linear HDR with real
 * antialiasing, and the grain is there to stop dark skies banding on a projector.
 * Once in the piece the lens also goes into a berry, and is under its juice.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector2, Vector3 } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Show } from '../study/show';
import { DRY, type World } from '../world';
import type { Flight, Focus } from './Director';
import { Governor } from './pace';
import { Shafts, withDepth } from './shafts';
import { guarded } from './sound';
import { Depth, Streak } from './streak';

/** For taking pictures on a slow machine: full size, however long a frame takes. */
const PINNED = new URLSearchParams(globalThis.location?.search ?? '').has('pin');
/** Most pixels the scene itself is drawn at. */
const PIXELS = 4.2e6;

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
    float blur(float y){ float d = y - uFocus.x; return smoothstep(0.1, 0.52, abs(d)) * (d < 0.0 ? 0.5 : 0.8); }
    void main(){
      float r = blur(vUv.y) * uFocus.y;
      vec3 sum = texture2D(tDiffuse, vUv).rgb;
      if (r < 0.0006) { gl_FragColor = vec4(sum, 1.0); return; }
      float n = 1.0;
      // Turned a little from pixel to pixel, or a point of light would come out as a
      // rosette of points and not as a disc.
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < 44; i++) {
        float k = sqrt((float(i) + 0.35 + 0.6 * turn) / 44.0);
        float a = float(i) * 2.39996 + turn * 1.3;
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
    /** Height of the juice in the frame, how much it hides, what still runs down the lens. */
    uWine: { value: new Vector3(DRY, 0, 0) },
    uAspect: { value: 1.6 },
    /** One pixel of the picture as it was drawn, and how much crispness to give it back. */
    uPixel: { value: new Vector3(1 / 1600, 1 / 900, 0.1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect;
    uniform vec3 uWine, uPixel;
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
      // It is a golden berry, and what comes of those is white wine.
      vec3 wine = mix(vec3(0.15, 0.06, 0.01), vec3(0.62, 0.34, 0.07), gloom) + vec3(0.8, 0.52, 0.18) * light * 0.34 * (0.35 + 0.65 * gloom);
      // Fine bubbles, rising.
      vec2 b = vec2(q.x * 26.0, q.y * 26.0 - uTime * (3.0 + 2.0 * hash(vec2(floor(q.x * 26.0), 1.0))));
      vec2 s = fract(b) - 0.5;
      float bead = step(0.93, hash(floor(b))) * smoothstep(0.2, 0.14, length(s)) * (0.4 + 0.6 * smoothstep(0.05, 0.16, length(s - 0.05)));
      wine += vec3(1.0, 0.82, 0.5) * bead * 0.4;
      vec3 through = c * vec3(0.98, 0.7, 0.3) + vec3(0.03, 0.013, 0.0);
      vec3 gold = mix(through, wine, clamp(max(uWine.y, 0.55 * (1.0 - exp(-below * 2.4))), 0.0, 1.0));
      c = mix(c, gold, inside);
      // The skin of it climbs the lens and catches the light.
      c += vec3(1.0, 0.86, 0.62) * exp(-below * below * 36100.0) * 0.5;
      c *= 1.0 - 0.45 * exp(-(below - 0.014) * (below - 0.014) * 5625.0);
      return c;
    }
    /** Sharpens what bringing it up to size has softened, and never past its neighbours. */
    vec3 crisp(vec2 at){
      vec3 c = texture2D(tDiffuse, at).rgb;
      vec3 n = texture2D(tDiffuse, at + vec2(0.0, uPixel.y)).rgb, s = texture2D(tDiffuse, at - vec2(0.0, uPixel.y)).rgb;
      vec3 e = texture2D(tDiffuse, at + vec2(uPixel.x, 0.0)).rgb, w = texture2D(tDiffuse, at - vec2(uPixel.x, 0.0)).rgb;
      vec3 low = min(c, min(min(n, s), min(e, w))), high = max(c, max(max(n, s), max(e, w)));
      vec3 k = -sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-3), 0.0, 1.0)) * uPixel.z;
      return clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), low, high);
    }
    void main(){
      vec3 c = uWine.x > -0.1 || uWine.z > 0.002 ? lens(vUv) : crisp(vUv);
      float r = length((vUv - 0.5) * vec2(1.0, 0.86));
      c *= 1.0 - 0.42 * smoothstep(0.36, 0.86, r);
      // Grain as film has it, most of it in the middle tones; in the dark just enough to
      // keep the sky from falling into steps.
      float seed = fract(uTime) * 733.0;
      float grain = hash(gl_FragCoord.xy + seed) + hash(gl_FragCoord.yx + seed + 61.7) - 1.0;
      float l = dot(c, vec3(0.3, 0.59, 0.11));
      c += grain * (0.0055 + 0.02 * l * (1.0 - l));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function PostFX({
  world,
  samples,
  flight,
  focus,
  show,
  exposure = 1,
  start = 0,
}: {
  world: World;
  samples: number;
  flight: React.MutableRefObject<Flight>;
  /** An open point is read, so nothing round it is out of focus. */
  focus: React.MutableRefObject<Focus>;
  /** The stage of one species, when it is on in place of the scene. */
  show: React.MutableRefObject<Show>;
  exposure?: number;
  /** Which of the governor's steps to begin at. */
  start?: number;
}) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree(s => s.viewport.dpr);

  const chain = useMemo(() => {
    const composer = new EffectComposer(gl, withDepth(samples));
    const sight = new RenderPass(scene, camera);
    composer.addPass(sight);
    const depth = new Depth();
    composer.addPass(depth);
    const streak = samples > 0 ? new Streak(camera, world, depth) : null;
    if (streak) composer.addPass(streak);
    const shafts = samples > 0 ? new Shafts(camera, world, depth, samples > 2 ? 22 : 12) : null;
    if (shafts) composer.addPass(shafts);
    const macro = new ShaderPass(Macro);
    macro.enabled = false;
    composer.addPass(macro);
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.32, 0.6, 0.92);
    bloom.materialHighPassFilter.fragmentShader = guarded(
      bloom.materialHighPassFilter.fragmentShader
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const finish = new ShaderPass(Finish);
    composer.addPass(finish);
    return {
      composer,
      sight,
      depth,
      finish,
      macro,
      streak,
      shafts,
      heart: new Vector3(),
      frames: 0,
      /** Height of the picture as it is drawn, pixels. */
      tall: 900,
    };
  }, [gl, scene, camera, samples, world]);
  const governor = useMemo(() => new Governor(PINNED ? 0 : start), [start]);

  /** The scene is drawn at a share of the canvas's own size; the last pass brings it up. */
  const fit = useCallback(() => {
    // Four million pixels, four times over for the edges, is as much as anyone can see.
    const most = Math.min(1, Math.sqrt(PIXELS / (size.width * size.height * dpr * dpr)));
    const share = most * governor.scale;
    const [w, h] = [size.width, size.height].map(side =>
      Math.max(1, Math.round(side * dpr * share))
    );
    chain.composer.setPixelRatio(1);
    chain.composer.setSize(w, h);
    chain.tall = h;
    chain.finish.uniforms.uPixel.value.set(1 / w, 1 / h, 0.045 + 0.24 * (1 - share));
  }, [chain, size, dpr, governor]);

  useEffect(fit, [fit]);

  useEffect(
    () => () => {
      chain.composer.passes.forEach(p => p.dispose());
      chain.composer.dispose();
    },
    [chain]
  );

  /** Another scene through the same lens, with nothing in it that belongs to the first. */
  const staged = useRef(false);
  const drawStage = useCallback(
    (light = 1) => {
      const { stage } = show.current;
      if (!stage) return;
      Object.assign(chain.sight, { scene: stage.scene, camera: stage.camera });
      for (const pass of [chain.macro, chain.streak, chain.shafts]) if (pass) pass.enabled = false;
      chain.finish.uniforms.uWine.value.set(DRY, 0, 0);
      chain.finish.uniforms.uAspect.value = size.width / size.height;
      gl.shadowMap.needsUpdate = true;
      gl.toneMappingExposure = stage.exposure * light;
      stage.glow.tall.value = chain.tall;
      chain.composer.render(0);
      staged.current = true;
    },
    [chain, gl, show, size]
  );
  useEffect(() => {
    const now = show.current;
    now.draw = drawStage;
    return () => {
      now.draw = null;
    };
  }, [drawStage, show]);
  /** The canvas is black already, and stays so. */
  const black = useRef(false);

  useFrame((_, delta) => {
    const { on, dark, stage, cover } = show.current;
    if (!PINNED && governor.frame(delta, flight.current.t >= 1 && dark === 0 && !cover)) fit();
    if (cover >= 1) return;
    if (dark >= 1 && black.current) return;
    black.current = dark >= 1;
    const light = (1 - dark) ** 2;
    chain.finish.uniforms.uTime.value += delta;
    if (on && stage) {
      drawStage(light);
      return;
    }
    if (staged.current) {
      staged.current = false;
      Object.assign(chain.sight, { scene, camera });
      // Its shadows are as they were left, but what was asked for meanwhile went elsewhere.
      gl.shadowMap.needsUpdate = true;
    }
    // Passes that wait for their moment are gone through once before it, one a frame.
    const { composer } = chain;
    if (++chain.frames > 40) {
      const pass = [chain.macro, chain.streak, chain.shafts][chain.frames - 41];
      pass?.render(gl, composer.writeBuffer, composer.readBuffer, delta, false);
    }
    const sharp = samples > 0 && !governor.lean;
    const close =
      sharp && world.stage === 'model'
        ? world.aloft * (1 - world.flood) * (1 - focus.current.weight)
        : 0;
    chain.macro.enabled = close > 0.02;
    if (chain.macro.enabled) {
      chain.heart.set(0, 0, 1.5).project(camera);
      chain.macro.uniforms.uFocus.value.set(
        chain.heart.y * 0.5 + 0.5,
        0.0105 * close,
        size.width / size.height
      );
    }
    chain.streak?.step(size.width / size.height);
    chain.shafts?.step();
    if (chain.shafts && governor.lean) chain.shafts.enabled = false;
    const u = chain.finish.uniforms;
    u.uAspect.value = size.width / size.height;
    const { line, full } = world.wine;
    const lens = u.uWine.value;
    // It drains off in a few seconds once the lens is out.
    const wet = line > 0.5 ? 1 : lens.z * Math.exp(-delta * 0.75);
    lens.set(line, full, wet < 0.02 ? 0 : wet);
    gl.toneMappingExposure = exposure * world.exposure * light;
    chain.composer.render(delta);
  }, 1);

  return null;
}
