import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  Points,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import moonUrl from '../assets/moon.webp';
import { MODEL, mulberry32 } from '../layouts';
import { litOf } from '../moon';
import { SEEN_MOON, moonlight, type World } from '../world';
import { HAZE, MIST, air, bound, drift, hazeUniforms, stand } from './haze';
import { loadPicture } from './picture';
import { skyOver } from './routes';

const RADIUS = 700;
const ESTATE_MOON = new Vector3(0.1, 0.27, -0.95).normalize();
/** Pole of the galactic band. */
const POLE = new Vector3(0.7, 0.1, -0.7).normalize();
/** How far the sky has wheeled by the time the moon is down: the band then comes to the water
 *  behind the harp, on its clear side, and leans the way the neck does. */
const WHEEL = new Quaternion().setFromUnitVectors(
  POLE,
  new Vector3(0.825, 0.56, -0.062).normalize()
);
/** Behind the model of the day it runs across the upper corner, over the words. */
const ASKEW = new Quaternion().setFromUnitVectors(
  POLE,
  new Vector3(0.433, -0.879, 0.2).normalize()
);
const turned = new Quaternion();
const ahead = new Vector3();
const matrix = new Matrix4();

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
        /** From the sky as it stands to the sky as it was laid out. */
        uTurn: { value: new Matrix3() },
        /** How far down the Milky Way is seen: 0 only overhead, 1 to the horizon. */
        uLow: { value: 0 },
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
        uniform float uAloft, uGain, uNight, uStars, uTime, uMirror, uLow;
        uniform mat3 uTurn;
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
          // Away from a sun that has just gone the earth's own shadow stands on the horizon,
          // slate blue, and over it a belt of the last rose light.
          float gone = smoothstep(0.015, -0.045, uSun.y) * smoothstep(-0.2, -0.1, uSun.y) * (1.0 - uAloft);
          if (gone > 0.0) {
            float away = max(-dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz + vec2(1e-5))), 0.0);
            float tall = 0.05 - uSun.y * 0.75;
            float over1 = (h - tall - 0.075) / (h > tall + 0.075 ? 0.13 : 0.06);
            c = mix(c, c * vec3(0.66, 0.8, 1.06), gone * away * smoothstep(tall + 0.03, tall - 0.05, h));
            c += vec3(0.3, 0.085, 0.085) * gone * away * exp(-over1 * over1);
          }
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
            float a = smoothstep(0.44, 0.74, cirrus) * smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.35, 0.95, h) * 0.6) * (1.0 - 0.8 * uLow);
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
          vec3 e = uTurn * d;
          float lane = dot(e, uPole);
          float cloud = noise(e * 7.0) * 0.6 + noise(e * 17.0) * 0.4;
          float dust = smoothstep(0.42, 0.62, noise(e * 5.0 + 3.7)) * exp(-lane * lane * 260.0);
          float milky = exp(-lane * lane * 34.0) * (0.35 + cloud) * (1.0 - 0.75 * dust);
          c += vec3(0.034, 0.033, 0.052) * milky * uStars * mix(smoothstep(0.05, 0.4, d.y), 1.0, uAloft);
          // Straight up there is no air in the way, and it is seen as it is: a river of
          // light, warm in the middle, split by the dark of its own dust. With no moon up it
          // is seen so all the way down to the mist.
          // Among the stars there is no horizon for it to go down to.
          float clear = mix(smoothstep(mix(0.42, 0.0, uLow), mix(0.9, 0.2, uLow), d.y), 0.68, uAloft) * uStars;
          if (clear > 0.01) {
            float bend = lane + (noise(e * 2.6 + 5.0) - 0.5) * 0.16;
            float glow = exp(-bend * bend * 15.0), core = exp(-bend * bend * 75.0);
            float puffs = noise(e * 6.0) * 0.48 + noise(e * 14.0) * 0.28 + noise(e * 33.0) * 0.15 + noise(e * 71.0) * 0.11 + uLow * (noise(e * 150.0) - 0.5) * 0.08;
            float side = bend - 0.035;
            float rift = smoothstep(0.42, 0.62, noise(e * 4.3 + 3.7) * 0.55 + noise(e * 12.0 + 1.0) * 0.3 + noise(e * 31.0) * 0.15 + uLow * (noise(e * 67.0) - 0.5) * 0.12) * exp(-side * side * 160.0);
            vec3 river = vec3(0.05, 0.075, 0.17) * glow * (0.35 + puffs);
            river += mix(vec3(0.16, 0.18, 0.34), vec3(0.42, 0.3, 0.22), smoothstep(0.4, 0.75, puffs)) * core * smoothstep(0.22, 0.75, puffs) * 0.9;
            river += vec3(0.3, 0.05, 0.12) * smoothstep(0.6, 0.8, noise(e * 9.0 + 21.0)) * core * 0.35;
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
            // Either way the lit side leans down to where the sun is.
            float tip = 0.45 * clamp(1.7 * uPhase.y * sqrt(max(1.0 - uPhase.x * uPhase.x, 0.0)), -1.0, 1.0);
            vec2 q = mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * face;
            float x = q.x / sqrt(max(1.0 - q.y * q.y, 0.03));
            // The dark of it is never quite dark: the Earth shines on it.
            float thin = smoothstep(0.35, 0.05, uPhase.z);
            lit *= mix(0.07, 1.0 + 1.5 * thin, smoothstep(mix(-0.12, -0.05, thin), mix(0.16, 0.07, thin), x * uPhase.y + uPhase.x));
            // Its real face, from the maps of the Lunar Reconnaissance Orbiter.
            float seas = texture2D(uSeas, q * 0.485 + 0.5).r;
            lit *= 0.3 + 0.85 * seas;
            lit *= 0.75 + 0.25 * sqrt(max(1.0 - dot(q, q), 0.0));
          } else {
            lit *= smoothstep(0.0118, 0.0135, acos(clamp(dot(d, normalize(uMoon + vec3(-0.0062, 0.0058, 0.0))), -1.0, 1.0)));
          }
          // In the twilight it has the colour of the low air it is seen through.
          vec3 pale = mix(vec3(1.0, 0.8, 0.56), vec3(1.0, 0.95, 0.85), max(smoothstep(-0.06, -0.19, uSun.y), step(uFace.y, 0.0)));
          c += pale * lit * uNight * (1.0 - uAloft) * mix(1.4, 0.95, step(0.01, uFace.y)) * (1.0 - 0.6 * uMirror);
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
  const N = 11200;
  const FIELD = 4200;
  /** From here on they are dust: seen only where the Milky Way is seen whole. */
  const DUST = 7200;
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
    if (i >= DUST) {
      // Thick along the middle of the band, thinning out to its edges.
      const off = (rnd() + rnd() + rnd() - 1.5) * 0.26;
      v.addScaledVector(POLE, off - v.dot(POLE)).normalize();
    }
    v.multiplyScalar(RADIUS * 0.96).toArray(pos, i * 3);
    mag[i] = i < FIELD ? Math.pow(rnd(), 5) * 1.9 + (band ? 0.35 : 0.55) : 0.18 + rnd() * 0.24;
    if (i >= DUST) mag[i] = -(0.14 + rnd() ** 3 * 0.5);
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
      uLow: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aMag, aTint;
      uniform float uNight, uAloft, uTime, uPx, uMirror, uLow;
      varying float vA;
      varying vec3 vHue;
      void main(){
        // Dust is marked by the sign, and gone wherever the band is not there.
        float mag = abs(aMag), there = aMag < 0.0 ? uLow : 1.0;
        vHue = mix(vec3(1.0, 0.76, 0.56), vec3(0.68, 0.8, 1.0), smoothstep(0.08, 0.5, aTint));
        float y = normalize((modelMatrix * vec4(position, 0.0)).xyz).y;
        float clear = mix(smoothstep(0.02, mix(0.34, 0.16, uLow), y), 1.0, uAloft);
        vA = uNight * clear * there * min(mag, 1.0) * (0.78 + 0.22 * sin(uTime * (0.6 + mag) + position.x));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // Water breaks a star up into almost nothing.
        vA *= 1.0 - 0.8 * uMirror;
        gl_PointSize = (1.0 + mag * 1.25) * uPx * (1.0 - 0.4 * uMirror) * step(0.004, vA);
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
    const sky = skyOver(world.chart, camera.getWorldDirection(ahead).y);
    dome.visible = stars.visible = sky > 0;
    air.value = world.air * world.clear;
    u.uNight.value = lake || world.stage === 'estate' ? world.night : 0;
    // The lake brings its moon along as it rises.
    if (world.stage === 'model') u.uNight.value *= world.flood;
    u.uMoon.value = lake ? SEEN_MOON : ESTATE_MOON;
    u.uFace.value.set(lake ? 1.8 : 1, lake ? 0.8 : 0);
    u.uPhase.value.set(
      -Math.cos(world.phase * Math.PI * 2),
      world.phase < 0.5 ? 1 : -1,
      litOf(world.phase) * world.up
    );
    // By first light it pales.
    if (lake) u.uNight.value *= 1 - 0.55 * MathUtils.smoothstep(world.sky.elevation, -10, -5);
    u.uStars.value = Math.max(world.night, world.aloft * 0.8);
    // The stars wheel as the moon goes down, and without it the Milky Way reaches the water.
    stars.quaternion
      .identity()
      .slerp(WHEEL, 1 - world.up)
      .slerp(ASKEW, world.aloft);
    u.uTurn.value.setFromMatrix4(
      matrix.makeRotationFromQuaternion(turned.copy(stars.quaternion).invert())
    );
    // In the twilight there is none of it, whatever the moon.
    u.uLow.value = lake
      ? Math.max(0, 1 - moonlight(world)) * MathUtils.smoothstep(-world.sky.elevation, 9, 14)
      : 0;
    u.uGain.value = gain.current * sky;
    u.uTime.value = world.time;
    drift.value = world.time;
    const s = (stars.material as ShaderMaterial).uniforms;
    // Round the model of the day they are out at every hour: it hangs among them.
    s.uNight.value = Math.max(world.night, world.aloft * 1.15) * (0.4 + 0.6 * gain.current) * sky;
    // With the moon down to a sliver there are more of them.
    if (lake) s.uNight.value *= 1 + 0.55 * Math.max(0, 1 - moonlight(world));
    s.uLow.value = u.uLow.value;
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
