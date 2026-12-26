/**
 * Linnaeus wanted a clock made of flowers, each opening at its own hour. This is that
 * clock with what the microphones heard: twenty-four petals round the model of the
 * valley, each as long as its hour was loud, and the one the hand has come to opens.
 * The photographs stand outside them as stamens.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import type { Archive } from '../data';
import { DIAL, PETAL, STAMEN, hourAngle, petalSpan, stamenAt } from '../layouts';
import { INK, hourColor } from '../theme';
import { skyAt } from '../world';
import { Lines } from './lines';
import { Choice } from './choice';

const f = (n: number) => n.toFixed(4);

/** How far a petal leans out at a given minute of the hand, and where that puts it. */
export const LEAN = /* glsl */ `
  float leanOf(float hour, vec2 now){
    float gap = abs(hour * 60.0 + 5.0 - now.x);
    gap = min(gap, 1440.0 - gap);
    return ${f(PETAL.shut)} + ${f(PETAL.open - PETAL.shut)} * now.y * exp(-gap * gap / ${f(PETAL.reach ** 2)});
  }
  /** Distance from the axis and height of a point so far along a petal. */
  vec2 petalAt(float along, float lean){
    float a = lean * ${f(PETAL.root)}, b = lean * ${f(PETAL.bend)};
    float t = a + b * along;
    return vec2(${f(DIAL.inner)} + (cos(a) - cos(t)) / b, ${f(PETAL.foot)} + (sin(t) - sin(a)) / b);
  }
`;

export function buildCorolla(archive: Archive) {
  const group = new Group();
  const ACROSS = 10;
  const ALONG = 26;
  const at: number[] = [];
  const hourly: number[] = [];
  const tint: number[] = [];
  const deep: number[] = [];
  const index: number[] = [];
  const c = new Color();
  archive.hourly.audio.forEach((count, hour) => {
    const long = count * DIAL.audioStep;
    if (!long) return;
    hourColor(hour + 0.1, c);
    const { mid, zenith } = skyAt(hour + 0.1);
    const root = mid.clone().lerp(zenith, 0.45);
    const base = at.length / 3;
    for (let j = 0; j <= ALONG; j += 1) {
      const t = j / ALONG;
      for (let i = 0; i <= ACROSS; i += 1) {
        const u = (i / ACROSS) * 2 - 1;
        at.push(hourAngle(hour * 60 + 5) + u * petalSpan(t, long), t * long, u);
        hourly.push(hour, long);
        tint.push(c.r, c.g, c.b);
        deep.push(root.r, root.g, root.b);
        if (i < ACROSS && j < ALONG) {
          const k = base + j * (ACROSS + 1) + i;
          index.push(k, k + ACROSS + 1, k + 1, k + 1, k + ACROSS + 1, k + ACROSS + 2);
        }
      }
    }
  });
  const g = new BufferGeometry();
  // Angle, distance along the petal, and side: the shader bends it from there.
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aHour', new BufferAttribute(new Float32Array(hourly), 2));
  g.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 3));
  g.setAttribute('aDeep', new BufferAttribute(new Float32Array(deep), 3));
  g.setIndex(index);
  const uniforms = {
    uNow: { value: new Choice() },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    /** Hour of the petal pointed at, or −1. */
    uPoint: { value: new Choice() },
    /** The species in hand, and how far up each hour's petal its light goes. */
    uOnly: { value: new Choice() },
    uMine: { value: new Float32Array(24) },
  };
  const petals = new Mesh(
    g,
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec2 aHour;
        attribute vec3 aTint, aDeep;
        uniform vec2 uNow;
        uniform float uLevel, uTime;
        uniform float uMine[24];
        varying vec3 vTint, vDeep, vP;
        varying vec2 vAt;
        varying float vNear, vHour, vMine;
        ${LEAN}
        void main(){
          float hour = aHour.x;
          float lean = leanOf(hour, uNow);
          vNear = (lean - ${f(PETAL.shut)}) / ${f(PETAL.open - PETAL.shut)};
          vHour = hour;
          vMine = uMine[int(hour + 0.5)];
          // They come up one after another, and stir a little.
          float up = smoothstep(0.0, 0.5, uLevel * 1.5 - hour / 24.0);
          lean += 0.02 * sin(uTime * 0.8 + hour * 1.9);
          vec2 q = petalAt(position.y * up, lean);
          vec3 p = vec3(cos(position.x) * q.x, q.y, sin(position.x) * q.x);
          vAt = vec2(position.z, position.y / aHour.y);
          vTint = aTint;
          vDeep = aDeep;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vP = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uPoint, uOnly;
        uniform float uLevel, uTime;
        varying vec3 vTint, vDeep, vP;
        varying vec2 vAt;
        varying float vNear, vHour, vMine;
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main(){
          vec3 n = cross(dFdx(vP), dFdy(vP));
          n /= max(length(n), 1e-12);
          float face = abs(dot(n, normalize(cameraPosition - vP)));
          float side = abs(vAt.x), t = vAt.y;
          // Veins run the length of it and draw together at the tip.
          float across = vAt.x * 7.0;
          float w = fwidth(across);
          float vein = (1.0 - smoothstep(0.04, 0.05 + w * 1.4, abs(fract(across + 0.5) - 0.5))) * (1.0 - smoothstep(0.3, 0.8, w));
          float silk = noise(vec2(vAt.x * 16.0 + vHour * 31.0, t * 3.0)) * 0.6 + noise(vec2(vAt.x * 5.0 + vHour * 17.0, t * 7.0)) * 0.4;
          float rim = smoothstep(0.82, 1.0, side) * (0.35 + 0.65 * t);
          float lit = 0.62 + 1.0 * vNear;
          lit *= mix(1.0, abs(uPoint.x - vHour) < 0.5 ? 1.5 : 0.65, uPoint.y);
          // Of a species in hand only its own hours are lit, as far up as it was heard in them.
          float own = step(0.001, vMine) * (1.0 - smoothstep(vMine - 0.04, vMine + 0.04, t));
          lit *= mix(1.0, mix(0.28, 1.5, own), uOnly.y);
          // The sky of its hour at the root, the light of it at the tip.
          vec3 body = mix(vDeep * 1.5 + vTint * 0.06, vTint * (0.55 + 0.45 * vTint), smoothstep(0.02, 0.72, t + (silk - 0.5) * 0.22));
          // At noon that light is white, and white silk is a blank: by day the petal keeps
          // the blue all the way up and only its edge and veins are in the sun.
          float noon = smoothstep(0.42, 0.72, vTint.b) * (1.0 - smoothstep(0.0, 0.2, vTint.b - vTint.r));
          vec3 blue = mix(vDeep * vec3(0.7, 1.0, 1.4), vDeep * vec3(0.75, 1.3, 1.75), smoothstep(0.0, 0.95, t + (silk - 0.5) * 0.4));
          body = mix(body, blue, noon * 0.94);
          vec3 gold = mix(body, vec3(1.0, 0.74, 0.36), noon);
          float glow = 0.2 + 0.36 * t + 0.3 * pow(max(1.0 - face, 0.0), 1.6);
          vec3 c = (body * glow * (0.72 + 0.5 * silk) * (1.0 + 0.7 * noon) + gold * ((0.11 + 0.1 * noon * t) * vein + 0.42 * rim)) * lit;
          // Thinner at the foot, so the model shows between.
          float a = (0.2 + 0.32 * t + 0.2 * rim) * (0.8 + 0.2 * vNear);
          // The clay behind would turn that blue to grey.
          a = mix(a, 0.5 + 0.25 * t, noon);
          a *= mix(1.0, mix(0.6, 1.35, own), uOnly.y);
          c += vec3(1.0, 0.76, 0.4) * own * uOnly.y * (0.16 + 0.2 * vein + 0.34 * rim);
          float foot = smoothstep(-0.02, 0.14, t);
          c *= foot;
          a *= foot;
          gl_FragColor = vec4(c, a) * uLevel;
        }`,
    })
  );
  petals.frustumCulled = false;
  petals.renderOrder = 7;
  group.add(petals);

  const threads = new Lines();
  const seen = new Int32Array(144);
  for (let i = 0; i < archive.count; i += 1)
    if (archive.src[i] === 1) seen[Math.floor(archive.minute[i] / 10)] += 1;
  seen.forEach((many, bin) => {
    if (many) threads.add(stamenAt(bin, 0), stamenAt(bin, many - 0.4), INK.ember, 0.34);
  });
  threads.path(
    t => [Math.cos(t * Math.PI * 2) * STAMEN.r, 0, Math.sin(t * Math.PI * 2) * STAMEN.r],
    220,
    INK.ember,
    0.16
  );
  group.add(threads.build());

  return {
    group,
    uniforms,
    /** The hours of one species, each against its fullest. */
    only(hours: number[]) {
      const top = Math.max(1, ...hours);
      hours.forEach((n, h) => (uniforms.uMine.value[h] = n ? 0.12 + 0.88 * (n / top) : 0));
    },
  };
}
