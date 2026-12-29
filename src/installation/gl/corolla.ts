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
  type LineSegments,
  type Material,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector2,
} from 'three';
import type { Archive } from '../data';
import { DIAL, PETAL, STAMEN, hourAngle, stamenAt } from '../layouts';
import { INK, hourColor } from '../theme';
import { skyAt } from '../world';
import { Lines } from './lines';
import { Choice } from './choice';

const f = (n: number) => n.toFixed(4);

/** How far a petal leans out at a given minute of the hand, and where that puts it. */
export const LEAN = /* glsl */ `
  uniform vec2 uPose;
  float leanOf(float hour, vec2 now){
    float gap = abs(hour * 60.0 + 5.0 - now.x);
    gap = min(gap, 1440.0 - gap);
    return uPose.x + (uPose.y - uPose.x) * now.y * exp(-gap * gap / ${f(PETAL.reach ** 2)});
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
  /** The longest petal there is: the fullest hour of a species in hand is as long. */
  const top = Math.max(...archive.hourly.audio) * DIAL.audioStep;
  archive.hourly.audio.forEach((count, hour) => {
    // An hour nobody sang in has a petal too, of no length: one species may yet fill it.
    const long = count * DIAL.audioStep;
    hourColor(hour + 0.1, c);
    const { mid, zenith } = skyAt(hour + 0.1);
    const root = mid.clone().lerp(zenith, 0.45);
    const base = at.length / 3;
    for (let j = 0; j <= ALONG; j += 1) {
      const t = j / ALONG;
      for (let i = 0; i <= ACROSS; i += 1) {
        const u = (i / ACROSS) * 2 - 1;
        at.push(hourAngle(hour * 60 + 5), t, u);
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
  // Angle of its hour, share of its length, and side: the shader bends it from there.
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aHour', new BufferAttribute(new Float32Array(hourly), 2));
  g.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 3));
  g.setAttribute('aDeep', new BufferAttribute(new Float32Array(deep), 3));
  g.setIndex(index);
  const uniforms = {
    uNow: { value: new Choice() },
    /** How the petals stand: `Pose` of the layouts. */
    uPose: { value: new Vector2(PETAL.shut, PETAL.open) },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    /** Hour of the petal pointed at, or −1. */
    uPoint: { value: new Choice() },
    /** How far the flower has folded to the day of the species in hand, and that day. */
    uHeld: { value: 0 },
    uMine: { value: new Float32Array(24) },
  };
  /** The day the flower is folding to: each hour against the fullest. */
  const goal = new Float32Array(24);
  let held = false;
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
        uniform float uLevel, uTime, uHeld;
        uniform float uMine[24];
        varying vec3 vTint, vDeep, vP;
        varying vec2 vAt;
        varying float vNear, vHour;
        ${LEAN}
        /** Half of a petal's width at a share of its length: petalSpan of the layouts. */
        float spanOf(float t, float reach){
          return (min(2.75, 0.45 + 0.42 * reach) / ${f(DIAL.inner)})
            * (0.46 + 0.54 * sin(min(1.0, t / 0.5) * 1.5707963))
            * pow(max(1.0 - pow(max(t, 0.0), 2.3), 0.0), 0.85);
        }
        void main(){
          float hour = aHour.x;
          float lean = leanOf(hour, uNow);
          vNear = (lean - uPose.x) / (uPose.y - uPose.x);
          vHour = hour;
          // With a species in hand every petal is as long as that species sang in its hour.
          float reach = mix(aHour.y, ${f(top)} * uMine[int(hour + 0.5)], uHeld);
          // They come up one after another, and stir a little.
          float up = smoothstep(0.0, 0.5, uLevel * 1.5 - hour / 24.0);
          lean += 0.02 * sin(uTime * 0.8 + hour * 1.9);
          vec2 q = petalAt(position.y * reach * up, lean);
          float turn = position.x + position.z * spanOf(position.y, reach);
          vec3 p = vec3(cos(turn) * q.x, q.y, sin(turn) * q.x);
          vAt = vec2(position.z, position.y);
          vTint = aTint;
          vDeep = aDeep;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vP = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uPoint;
        uniform float uLevel, uTime, uHeld;
        varying vec3 vTint, vDeep, vP;
        varying vec2 vAt;
        varying float vNear, vHour;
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
          // Folded to one species the flower is fewer petals, and they are lit the more.
          lit *= 1.0 + 0.3 * uHeld;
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
          a *= 1.0 + 0.25 * uHeld;
          c += vec3(1.0, 0.76, 0.4) * uHeld * (0.05 + 0.16 * vein + 0.3 * rim);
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

  const seen = new Int32Array(144);
  for (let i = 0; i < archive.count; i += 1)
    if (archive.src[i] === 1) seen[Math.floor(archive.minute[i] / 10)] += 1;
  /** Stamens: the photographs of every ten minutes of the day. */
  const stems = (has: (bin: number) => boolean, level: number) => {
    const l = new Lines();
    seen.forEach((many, bin) => {
      if (many && has(bin)) l.add(stamenAt(bin, 0), stamenAt(bin, many - 0.4), INK.ember, level);
    });
    return l.build();
  };
  const everyone = stems(() => true, 0.34);
  group.add(everyone);
  const ring = new Lines();
  ring.path(
    t => [Math.cos(t * Math.PI * 2) * STAMEN.r, 0, Math.sin(t * Math.PI * 2) * STAMEN.r],
    220,
    INK.ember,
    0.16
  );
  group.add(ring.build());
  /** The stamens a species in hand was photographed on. */
  let own: LineSegments | null = null;
  const drop = () => {
    if (!own) return;
    group.remove(own);
    own.geometry.dispose();
    (own.material as Material).dispose();
    own = null;
  };

  return {
    group,
    uniforms,
    /**
     * Folds the flower to one species: the hours it sang in, each against its fullest,
     * and the ten-minute stretches it was photographed in. Null opens it to everyone again.
     */
    only(sung: ArrayLike<number> | null, shots?: ArrayLike<number>) {
      held = sung !== null;
      if (!sung) return;
      const most = Math.max(1, ...Array.from(sung));
      for (let h = 0; h < 24; h += 1) goal[h] = sung[h] ? 0.12 + 0.88 * (sung[h] / most) : 0;
      drop();
      own = stems(bin => (shots?.[bin] ?? 0) > 0, 0.6);
      own.userData.level = uniforms.uHeld.value;
      group.add(own);
    },
    /** One species' flower grows out of another's, and out of everyone's. */
    tick(delta: number) {
      const u = uniforms;
      u.uHeld.value += ((held ? 1 : 0) - u.uHeld.value) * (1 - Math.exp(-delta * 4));
      if (u.uHeld.value < 0.002 && !held) u.uHeld.value = 0;
      const k = 1 - Math.exp(-delta * 6);
      for (let h = 0; h < 24; h += 1) u.uMine.value[h] += (goal[h] - u.uMine.value[h]) * k;
      everyone.userData.level = 1 - 0.8 * u.uHeld.value;
      if (own) own.userData.level = u.uHeld.value;
      if (own && !held && u.uHeld.value === 0) drop();
    },
    /** How long each petal stands now against its length with everyone in it. */
    scale(out: Float32Array) {
      const folded = uniforms.uHeld.value;
      archive.hourly.audio.forEach((count, h) => {
        const long = count * DIAL.audioStep;
        out[h] = long > 0 ? 1 + ((top * uniforms.uMine.value[h]) / long - 1) * folded : 1;
      });
    },
    /** As many voices as each petal is long for now: where a hand finds it. */
    voices(out: number[]) {
      const folded = uniforms.uHeld.value;
      archive.hourly.audio.forEach((count, h) => {
        const mine = (top / DIAL.audioStep) * uniforms.uMine.value[h];
        out[h] = count + (mine - count) * folded;
      });
    },
    dispose: drop,
  };
}
