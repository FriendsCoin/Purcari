import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  MathUtils,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import moonUrl from '../assets/moon.webp';
import { MODEL, mulberry32 } from '../layouts';
import { litOf } from '../moon';
import { LAKE_MOON, moonlight, type World } from '../world';
import { HAZE, MIST, air, bound, drift, hazeUniforms, stand } from './haze';
import { loadPicture } from './picture';

const RADIUS = 700;
const ESTATE_MOON = new Vector3(0.1, 0.27, -0.95).normalize();
/** Pole of the galactic band. */
const POLE = new Vector3(0.7, 0.1, -0.7).normalize();

/**
 * The Moon as it faces the Earth, turned from the flat map of NASA's Lunar
 * Reconnaissance Orbiter (public domain).
 */
const seas = () => loadPicture(moonUrl);

function buildDome(world: World) {
  return new Mesh(
    new SphereGeometry(RADIUS, 48, 32),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        ...hazeUniforms(world),
        uZenith: { value: world.sky.zenith },
        uMid: { value: world.sky.mid },
        uAloft: { value: 0 },
        // On the lake the moon's road stands for most of its reflection.
        uMirror: { value: 0 },
        uGain: { value: 1 },
        uNight: { value: 0 },
        uStars: { value: 0 },
        uPole: { value: POLE },
        uMoon: { value: ESTATE_MOON },
        /** Where the lens points: the visitor's, or the water's. */
        uAhead: { value: new Vector3(0, 0, -1) },
        uSeas: { value: seas() },
        /** Apparent size, and how far past half it has waxed; 0 is the thin crescent. */
        uFace: { value: new Vector2(1, 0) },
        /** Over the lake: where its shadow's edge is, which side is lit, how much of it is. */
        uPhase: { value: new Vector3(0.8, 1, 0.9) },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${HAZE}
        ${MIST}
        uniform vec3 uZenith, uMid, uMoon, uPole, uAhead;
        uniform sampler2D uSeas;
        uniform float uAloft, uGain, uNight, uStars, uTime, uMirror;
        uniform vec2 uFace;
        uniform vec3 uPhase;
        varying vec3 vDir;
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float noise(vec3 p){
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y),
            f.z);
        }
        void main(){
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 near = mist(d);
          vec3 c = mix(near, uMid, smoothstep(0.0, 0.24, h));
          c = mix(c, uZenith, smoothstep(0.14, 0.75, h));
          float s = max(dot(d, uSun), 0.0);
          float up = smoothstep(-0.03, 0.02, uSun.y);
          // Once it is well up the air round it is gold and not white, and it stands out of it.
          float risen = smoothstep(0.07, 0.15, uSun.y);
          vec3 air = uGlow * mix(vec3(1.0), vec3(1.0, 0.86, 0.6), risen);
          c += air * (pow(s, 1400.0) * mix(1.3, 0.7, risen) + pow(s, 60.0) * mix(0.28, 0.13, risen) + pow(s, 9.0) * mix(0.1, 0.075, risen)) * up;
          // Sun and moon are laid out on the picture and not on the dome, or a wide lens
          // would pull them into eggs near the edge of the frame.
          vec3 right = normalize(cross(uAhead, vec3(0.0, 1.0, 0.0)));
          vec3 over = cross(right, uAhead);
          vec3 onto = d / max(dot(d, uAhead), 0.05);
          vec3 fromSun = onto - uSun / max(dot(uSun, uAhead), 0.05);
          // Low air presses it a little flat.
          vec2 sol = vec2(dot(fromSun, right), dot(fromSun, over) * 1.07) / 0.0142;
          float past = length(sol);
          float soft = max(fwidth(sol.x) + fwidth(sol.y), 0.02);
          float disc = smoothstep(1.0 + soft * 0.5, 1.0 - soft, past) * step(0.0, dot(d, uSun)) * up * (1.0 - uAloft);
          c += air * (exp(-past * 0.5) * 0.1 + exp(-past * 0.16) * 0.1) * up * step(0.2, dot(d, uSun)) * (1.0 - uAloft);
          if (uAloft < 0.99) {
            // High cloud, combed by wind and lit from underneath by a sun near the ground.
            vec2 q = d.xz / (h + 0.13);
            q = mat2(0.8, -0.6, 0.6, 0.8) * q + vec2(uTime * 0.006, 0.0);
            float warp = noise(vec3(q * 0.9, 1.0));
            vec3 w = vec3(q.x * 0.75 + warp * 1.1, q.y * 2.6 + warp * 0.7, 3.0);
            float cirrus = noise(w) * 0.5 + noise(w * 2.3) * 0.27 + noise(w * 5.1) * 0.15 + noise(w * 11.0) * 0.08;
            float a = smoothstep(0.44, 0.74, cirrus) * smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.35, 0.95, h) * 0.6);
            float toward = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5, 0.0), 3.0);
            float low = 1.0 - smoothstep(0.05, 0.5, uSun.y);
            vec3 lit = mix(uMid * 0.85 + uHorizon * 0.3, uGlow * 1.35 + uHorizon * 0.5, toward * low);
            c = mix(c, lit, a * mix(0.85, 0.42, uStars));
            // High cloud veils the sun; it does not paint over it.
            disc *= 1.0 - 0.45 * a;
          }
          // Whitest at the top; its foot is already in the thicker, redder air.
          vec3 fire = uGlow / max(uGlow.r, 0.001) * mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 1.22, 1.3), smoothstep(-1.1, 0.5, sol.y));
          c = mix(c, fire * mix(2.6, 5.2 + 4.0 * risen, sqrt(max(1.0 - past * past, 0.0))), disc);
          // Floating acts have no ground: the night closes underneath as well.
          // Whatever the hour it keeps the depth of late dusk, and daylight arrives
          // only as a tint, because the grains have to outshine it.
          vec3 day = mix(uMid, uZenith, smoothstep(-0.7, 0.45, d.y));
          day /= 1.0 + 16.0 * dot(day, vec3(0.3, 0.5, 0.2));
          float fold = sin(d.x * 2.1 + sin(d.y * 3.4 + 1.3) * 1.2) * sin(d.z * 1.7 - d.y * 2.6 + 0.6);
          vec3 deep = mix(vec3(0.052, 0.022, 0.058), vec3(0.0055, 0.0095, 0.034), smoothstep(-0.95, 0.12, d.y));
          deep += vec3(0.016, 0.012, 0.042) * smoothstep(-0.1, 0.9, fold);
          c = mix(c, deep + day * 0.55, uAloft);
          // The Milky Way, in late July overhead by midnight.
          float lane = dot(d, uPole);
          float cloud = noise(d * 7.0) * 0.6 + noise(d * 17.0) * 0.4;
          float dust = smoothstep(0.42, 0.62, noise(d * 5.0 + 3.7)) * exp(-lane * lane * 260.0);
          float milky = exp(-lane * lane * 34.0) * (0.35 + cloud) * (1.0 - 0.75 * dust);
          c += vec3(0.034, 0.033, 0.052) * milky * uStars * mix(smoothstep(0.05, 0.4, d.y), 1.0, uAloft);
          // Straight up there is no air in the way, and it is seen as it is: a river of
          // light, warm in the middle, split by the dark of its own dust.
          float clear = smoothstep(0.42, 0.9, d.y) * uStars * (1.0 - uAloft);
          if (clear > 0.01) {
            float bend = lane + (noise(d * 2.6 + 5.0) - 0.5) * 0.16;
            float glow = exp(-bend * bend * 15.0), core = exp(-bend * bend * 75.0);
            float puffs = noise(d * 6.0) * 0.48 + noise(d * 14.0) * 0.28 + noise(d * 33.0) * 0.16 + noise(d * 71.0) * 0.08;
            float side = bend - 0.035;
            float rift = smoothstep(0.42, 0.62, noise(d * 4.3 + 3.7) * 0.55 + noise(d * 12.0 + 1.0) * 0.3 + noise(d * 31.0) * 0.15) * exp(-side * side * 160.0);
            vec3 river = vec3(0.05, 0.075, 0.17) * glow * (0.35 + puffs);
            river += mix(vec3(0.16, 0.18, 0.34), vec3(0.42, 0.3, 0.22), smoothstep(0.4, 0.75, puffs)) * core * smoothstep(0.22, 0.75, puffs) * 0.9;
            river += vec3(0.3, 0.05, 0.12) * smoothstep(0.6, 0.8, noise(d * 9.0 + 21.0)) * core * 0.35;
            c += river * (1.0 - 0.88 * rift) * clear;
          }
          float m = acos(clamp(dot(d, uMoon), -1.0, 1.0)) / uFace.x;
          float lit = smoothstep(0.0135, 0.0125, m);
          vec3 fromMoon = onto - uMoon / max(dot(uMoon, uAhead), 0.05);
          vec2 face = vec2(dot(fromMoon, right), dot(fromMoon, over)) / (uFace.x * 0.0131);
          if (uFace.y > 0.0) {
            float wide = fwidth(face.x) + fwidth(face.y);
            lit = smoothstep(1.0, 1.0 - max(wide, 0.01), length(face)) * step(0.0, dot(d, uMoon));
            // Waxing toward full, lit from the right; the terminator is half an ellipse.
            vec2 q = mat2(0.9, 0.43, -0.43, 0.9) * face;
            float x = q.x / sqrt(max(1.0 - q.y * q.y, 0.03));
            // The dark of it is never quite dark: the Earth shines on it.
            lit *= mix(0.07, 1.0, smoothstep(-0.12, 0.16, x * uPhase.y + uPhase.x));
            // Its real face, from the maps of the Lunar Reconnaissance Orbiter.
            float seas = texture2D(uSeas, q * 0.485 + 0.5).r;
            lit *= 0.3 + 0.85 * seas;
            lit *= 0.75 + 0.25 * sqrt(max(1.0 - dot(q, q), 0.0));
          } else {
            lit *= smoothstep(0.0118, 0.0135, acos(clamp(dot(d, normalize(uMoon + vec3(-0.0062, 0.0058, 0.0))), -1.0, 1.0)));
          }
          c += vec3(1.0, 0.95, 0.85) * lit * uNight * (1.0 - uAloft) * mix(1.4, 0.95, step(0.01, uFace.y)) * (1.0 - 0.6 * uMirror);
          // A fuller moon lights the air around itself.
          float ring = uNight * (1.0 - uAloft) * step(0.01, uFace.y) * uPhase.z * 1.1;
          c += vec3(0.62, 0.7, 0.9) * ring * (exp(-m * 16.0) * 0.1 + exp(-m * 3.4) * 0.02);
          c *= uGain;
          c += (hash(gl_FragCoord.xy) - 0.5) * 0.004;
          gl_FragColor = vec4(max(c, 0.0), 1.0);
        }`,
    })
  );
}

function buildStars() {
  const rnd = mulberry32(88);
  const N = 7200;
  const FIELD = 4200;
  const pos = new Float32Array(N * 3);
  const mag = new Float32Array(N);
  const tint = new Float32Array(N);
  const v = new Vector3();
  for (let i = 0; i < N; i += 1) {
    v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    // Two in five are pulled toward a band: a galaxy seen from inside.
    // The rest are the small ones that make up its light.
    const band = i >= FIELD || i % 5 < 2;
    if (band) v.addScaledVector(POLE, -v.dot(POLE) * (0.82 + rnd() * 0.18)).normalize();
    v.multiplyScalar(RADIUS * 0.96).toArray(pos, i * 3);
    mag[i] = i < FIELD ? Math.pow(rnd(), 5) * 1.9 + (band ? 0.35 : 0.55) : 0.18 + rnd() * 0.24;
    // From the orange of Arcturus to the blue of Vega, which both stand up there in July.
    tint[i] = (i * 0.6180339887) % 1;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aMag', new BufferAttribute(mag, 1));
  g.setAttribute('aTint', new BufferAttribute(tint, 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    uniforms: {
      uNight: { value: 0 },
      uAloft: { value: 0 },
      uTime: { value: 0 },
      uPx: { value: 1 },
      uMirror: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aMag, aTint;
      uniform float uNight, uAloft, uTime, uPx, uMirror;
      varying float vA;
      varying vec3 vHue;
      void main(){
        vHue = mix(vec3(1.0, 0.76, 0.56), vec3(0.68, 0.8, 1.0), smoothstep(0.08, 0.5, aTint));
        float y = normalize(position).y;
        float clear = mix(smoothstep(0.02, 0.34, y), 1.0, uAloft);
        vA = uNight * clear * min(aMag, 1.0) * (0.78 + 0.22 * sin(uTime * (0.6 + aMag) + position.x));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // Water breaks a star up into almost nothing.
        vA *= 1.0 - 0.8 * uMirror;
        gl_PointSize = (1.0 + aMag * 1.25) * uPx * (1.0 - 0.4 * uMirror);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      varying vec3 vHue;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(mix(vHue, vec3(1.0), smoothstep(0.5, 0.0, d) * 0.6) * vA * smoothstep(1.0, 0.1, d), 1.0);
      }`,
  });
  return new Points(g, material);
}

export function Sky({ world, gain }: { world: World; gain: React.MutableRefObject<number> }) {
  const { dome, stars } = useMemo(() => {
    const d = buildDome(world);
    const s = buildStars();
    d.renderOrder = -100;
    s.renderOrder = -99;
    d.frustumCulled = false;
    s.frustumCulled = false;
    return { dome: d, stars: s };
  }, [world]);

  useEffect(
    () => () => {
      for (const o of [dome, stars]) {
        o.geometry.dispose();
        (o.material as ShaderMaterial).dispose();
      }
    },
    [dome, stars]
  );

  useFrame(({ camera, gl }) => {
    stars.onBeforeRender = (_r, _s, eye) => {
      (stars.material as ShaderMaterial).uniforms.uMirror.value = eye === camera ? 0 : 1;
    };
    dome.onBeforeRender = (_r, _s, eye) => {
      eye.getWorldDirection(dome.material.uniforms.uAhead.value);
      dome.material.uniforms.uMirror.value =
        eye !== camera && (world.stage === 'lake' || world.flood > 0) ? 1 : 0;
    };
    dome.position.copy(camera.position);
    stars.position.copy(camera.position);
    const u = dome.material.uniforms;
    u.uAloft.value = world.aloft;
    const lake = world.stage === 'lake' || world.flood > 0;
    const k = MODEL.scale;
    bound.value =
      world.stage !== 'model'
        ? 1
        : MathUtils.smoothstep(world.disc, MODEL.radius, MODEL.radius + 8);
    // The mist belongs to the valley for as long as any of it lies around the model.
    if (world.stage === 'model' && (!lake || bound.value > 0))
      stand.value.set(-MODEL.x * k, -MODEL.level * k, -MODEL.z * k, k);
    else stand.value.set(0, 0, 0, 1);
    air.value = world.air * world.clear;
    u.uNight.value = lake || world.stage === 'estate' ? world.night : 0;
    // The lake brings its moon along as it rises.
    if (world.stage === 'model') u.uNight.value *= world.flood;
    u.uMoon.value = lake ? LAKE_MOON : ESTATE_MOON;
    u.uFace.value.set(lake ? 1.8 : 1, lake ? 0.8 : 0);
    u.uPhase.value.set(
      -Math.cos(world.phase * Math.PI * 2),
      world.phase < 0.5 ? 1 : -1,
      litOf(world.phase)
    );
    // By first light it pales.
    if (lake) u.uNight.value *= 1 - 0.55 * MathUtils.smoothstep(world.sky.elevation, -10, -5);
    u.uStars.value = Math.max(world.night, world.aloft * 0.8);
    u.uGain.value = gain.current;
    u.uTime.value = world.time;
    drift.value = world.time;
    const s = (stars.material as ShaderMaterial).uniforms;
    // Round the model of the day they are out at every hour: it hangs among them.
    s.uNight.value = Math.max(world.night, world.aloft * 1.15) * (0.4 + 0.6 * gain.current);
    // With the moon down to a sliver there are more of them.
    if (lake) s.uNight.value *= 1 + 0.55 * Math.max(0, 1 - moonlight(world));
    s.uAloft.value = world.aloft;
    s.uTime.value = world.time;
    s.uPx.value = gl.getPixelRatio();
  });

  return (
    <>
      <primitive object={dome} />
      <primitive object={stars} />
    </>
  );
}
