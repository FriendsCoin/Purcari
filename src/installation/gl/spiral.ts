/**
 * The summer as a record standing in the lake: one groove wound out from the middle, a
 * turn a day, in the colour the sky had at every minute of it. Midnight is at the top,
 * as on the dial, so daylight lies low over the water and narrows as the turns come out
 * to August. The quarters of the moon hang down the midnight side.
 */

import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DataUtils,
  FrontSide,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  Points,
  RGBAFormat,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { SEASON, moonAt, moons, seasonAt, tip } from '../layouts';
import { LAKE_PHASE, SAME, SYNODIC, fullAt } from '../moon';
import { reliefOf } from '../relief';
import { skyAt } from '../world';
import { sizeToTarget } from './points';
import { Choice } from './choice';
import { needleAt } from './touch';

/** Sunrise and sunset of the day `skyAt` is tuned to, minutes. */
const RISE = 346;
const SET = 1228;

/** Colour of the sky by minute (across) and day (down). */
function skyTexture(archive: Archive) {
  const W = 288;
  const H = archive.meta.days;
  const data = new Uint16Array(W * H * 4);
  const c = new Color();
  for (let d = 0; d < H; d += 1) {
    const [rise, set] = archive.sun[d];
    for (let i = 0; i < W; i += 1) {
      const m = ((i + 0.5) / W) * 1440;
      // The same sky, stretched to this day's own sunrise and sunset.
      const at =
        m < rise
          ? (m / rise) * RISE
          : m > set
            ? SET + ((m - set) / (1440 - set)) * (1440 - SET)
            : RISE + ((m - rise) / (set - rise)) * (SET - RISE);
      const sky = skyAt(at / 60);
      const e = sky.elevation;
      const low = Math.exp(-((e / 7) ** 2));
      // From the glow through a pale gold morning to the blue of noon.
      const early = e > 0 ? Math.exp(-(((e - 15) / 13) ** 2)) : 0;
      c.copy(sky.mid)
        .lerp(sky.zenith, 0.25)
        .lerp(sky.horizon, early * 0.55)
        .lerp(sky.light, early * 0.3)
        .lerp(sky.glow, low * 0.85);
      const k = (d * W + i) * 4;
      data[k] = DataUtils.toHalfFloat(c.r);
      data[k + 1] = DataUtils.toHalfFloat(c.g);
      data[k + 2] = DataUtils.toHalfFloat(c.b);
      // And how dark it was: the nights are what a moon in the hand picks out.
      data[k + 3] = DataUtils.toHalfFloat(Math.min(1, Math.max(0, (-1 - e) / 5)));
    }
  }
  const t = new DataTexture(data, W, H, RGBAFormat, HalfFloatType);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** How brightly the lamp burns at each day: its records, on a log scale. */
function lampTexture(archive: Archive) {
  const { days } = archive.meta;
  const count = new Float32Array(days);
  for (let i = 0; i < archive.count; i += 1) count[archive.day[i]] += 1;
  const top = Math.log1p(Math.max(...count));
  const data = new Uint8Array(days);
  for (let d = 0; d < days; d += 1) data[d] = (255 * Math.log1p(count[d])) / top;
  const t = new DataTexture(data, 1, days, RedFormat);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The thread, wound out from the middle over the relief of the records. */
function whorl(archive: Archive) {
  const { days } = archive.meta;
  const AROUND = 288;
  const PER_DAY = 2;
  const relief = reliefOf(archive);
  const lift = (u: number, day: number) => relief.at(u * 1440, day + u) * SEASON.swell;
  const p = (u: number, day: number) =>
    new Vector3(...seasonAt(archive, u * 1440, day, lift(u, day)));
  const pos: number[] = [];
  const nor: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const rows = days * PER_DAY;
  const e = 1 / 144;
  for (let j = 0; j <= rows; j += 1) {
    // Half a turn's width on either side of the first and the last thread.
    const day = j / PER_DAY - 0.5;
    for (let i = 0; i <= AROUND; i += 1) {
      const u = i / AROUND;
      p(u, day).toArray(pos, pos.length);
      const round = p(u + e, day).sub(p(u - e, day));
      const out = p(u, day + 0.5).sub(p(u, day - 0.5));
      round.cross(out).normalize().toArray(nor, nor.length);
      at.push(u, day, lift(u, day) / SEASON.swell);
      if (i < AROUND && j < rows) {
        const k = j * (AROUND + 1) + i;
        index.push(k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

export function buildSpiral(archive: Archive) {
  const group = new Group();
  const sky = skyTexture(archive);
  const lamp = lampTexture(archive);
  const geometry = whorl(archive);
  const { days } = archive.meta;
  const mine = new DataTexture(new Uint8Array(24 * days), 24, days, RedFormat);
  mine.minFilter = LinearFilter;
  mine.magFilter = LinearFilter;
  mine.wrapS = RepeatWrapping;
  const uniforms = {
    uLamp: { value: lamp },
    uSky: { value: sky },
    uLevel: { value: 0 },
    uDays: { value: archive.meta.days },
    /** How much of the summer has been woven, days. */
    uHead: { value: 1e3 },
    uSound: { value: archive.meta.acousticSpan },
    uTime: { value: 0 },
    /** Day under the visitor's hand. */
    uPoint: { value: new Choice() },
    /** The species in hand, and the hours of the days it was recorded in. */
    uOnly: { value: new Choice() },
    uMine: { value: mine },
    /** The moon taken in the hand: its phase, how firmly, how wide it is the same moon, and when it was full. */
    uMoon: { value: new Vector4(LAKE_PHASE, 0, SAME, fullAt(archive)) },
    /** Where the needle is, in days from the first midnight, and how far down it is. */
    uNeedle: { value: new Vector2(-1, 0) },
    /** The voice the needle last let out: seconds ago, and whether it was a photograph. */
    uVoice: { value: new Vector2(99, 0) },
  };
  const side = (which: typeof FrontSide | typeof BackSide) => {
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        side: which,
        transparent: true,
        depthWrite: which === FrontSide,
        uniforms,
        defines: which === BackSide ? { UNDER: '' } : {},
        vertexShader: /* glsl */ `
          attribute vec3 aAt;
          uniform float uTime, uDays;
          varying vec3 vAt, vN, vW;
          void main(){
            vAt = aAt;
            vec3 p = position;
            // It breathes: a slow swell runs outward through it, widest at the rim.
            float r = 6.0 + 31.0 * aAt.y / uDays;
            p += normal * 0.34 * sin(r * 0.2 - uTime * 0.55 + aAt.x * 12.56637) * smoothstep(8.0, 37.0, r);
            vN = normal;
            vec4 w = modelMatrix * vec4(p, 1.0);
            vW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSky, uLamp, uMine;
          uniform vec2 uPoint, uOnly, uNeedle;
          uniform float uLevel, uDays, uHead, uTime;
          uniform vec2 uSound;
          uniform vec4 uMoon;
          varying vec3 vAt, vN, vW;
          void main(){
            float s = vAt.y, day = floor(s + 0.5);
            float passed = s + vAt.x;
            if (passed > uHead) discard;
            vec3 c = texture2D(uSky, vec2(vAt.x, (day + 0.5) / uDays)).rgb;
            float l = dot(c, vec3(0.3, 0.55, 0.15));
            // Between blue and flame the sky passes through grey; here it passes through gold.
            float top = max(c.r, max(c.g, c.b));
            float chroma = (top - min(c.r, min(c.g, c.b))) / max(top, 1e-4);
            c = mix(c * vec3(1.22, 0.9, 0.56), c, smoothstep(0.12, 0.5, chroma));
            c = max(mix(vec3(l), c, 1.65), 0.0);
            float lamp = texture2D(uLamp, vec2(0.5, (day + 0.5) / uDays)).r;
            // One thread a day; the threads run together before they could shimmer.
            float w = fwidth(s);
            float blur = smoothstep(0.18, 0.42, w);
            float ply = 0.5 + 0.5 * cos(6.28318 * s);
            float body = mix(smoothstep(0.16 - w * 0.5, 0.36 + w * 0.5, ply), 0.72, blur);
            float round1 = mix(sqrt(max(ply, 0.0)), 0.66, blur);
            vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
            float facing = abs(dot(n, v));
            float high = vAt.z;
            float r = 6.0 + 31.0 * max(passed, 0.0) / uDays;
            // Light goes round in it as in a galaxy: two arms, turning. The hours do not.
            float arm = 0.5 + 0.5 * cos(12.56637 * vAt.x - 7.0 * log(r) - uTime * 0.16);
            float heard = step(uSound.x, day) * step(day, uSound.y);
            float fresh = exp(-max(uHead - passed, 0.0) * 0.9) * step(uHead, uDays);
            float point = uPoint.y * step(abs(day - uPoint.x), 0.25);
            #ifdef UNDER
              vec3 lit = c * (0.22 + 0.5 * lamp * lamp) * (0.5 + 0.5 * round1);
            #else
              vec3 lit = c * (0.16 + 0.34 * round1 * round1) * (0.62 + 0.75 * arm);
              // The hills are lit from within: where something was recorded, it glows.
              lit += (c * 1.2 + vec3(0.22, 0.1, 0.03)) * high * high * (0.25 + 0.75 * round1) * 0.66;
              // A groove throws light back in a fan across the record, and the fan goes
              // round as the lamp does: the record plays, and its hours stay where they are.
              vec3 along = dFdx(vW) * dFdy(s) - dFdy(vW) * dFdx(s);
              along /= max(length(along), 1e-9);
              float turn = uTime * 0.11;
              vec3 lamp1 = normalize(vec3(0.62 * cos(turn), 0.62 * sin(turn) + 0.12, 0.78));
              float across = dot(along, normalize(lamp1 + v));
              float fan = exp(-across * across * 26.0);
              lit += (c * 0.85 + vec3(0.2, 0.23, 0.3)) * fan * (0.3 + 0.7 * round1) * (1.0 - 0.5 * blur) * 0.42;
              lit += (c + 0.04) * pow(max(1.0 - facing, 0.0), 3.0) * 0.4;
              // Something is always on its way along the thread.
              float run = fract((passed - uTime * 0.35) / 9.0);
              lit += (c * 1.4 + 0.12) * exp(-(1.0 - run) * (1.0 - run) * 186.6) * round1 * (0.25 + 0.75 * heard);
            #endif
            lit += (c + 0.12) * fresh * 1.8;
            lit += (c * 1.5 + vec3(0.42, 0.36, 0.26)) * point * round1;
            // Of a species in hand only its own hours are left alight, the rest goes dark.
            if (uOnly.y > 0.002) {
              float own = texture2D(uMine, vec2(vAt.x, (day + 0.5) / uDays)).r;
              // A day is a hair's breadth here: its neighbours on both sides take some of its light.
              own = max(own, 0.42 * max(texture2D(uMine, vec2(vAt.x, (day - 0.5) / uDays)).r, texture2D(uMine, vec2(vAt.x, (day + 1.5) / uDays)).r));
              vec3 kept = lit * 0.2 + (c * 0.7 + vec3(1.0, 0.64, 0.26)) * own * (0.35 + 0.65 * round1) * 1.05;
              lit = mix(lit, kept, uOnly.y);
            }
            float groove = day + vAt.x;
            // A moon taken in the hand: the nights it stood like that stay alight, in its own
            // light, and the rest of the summer goes dark.
            if (uMoon.y > 0.002) {
              float under = fract(0.5 + (groove - uMoon.w) / ${SYNODIC.toFixed(6)});
              float off = abs(fract(under - uMoon.x + 0.5) - 0.5);
              float same = 1.0 - smoothstep(uMoon.z * 0.85, uMoon.z * 1.1, off);
              float dark = texture2D(uSky, vec2(vAt.x, (day + 0.5) / uDays)).a;
              float full = 0.5 - 0.5 * cos(6.28318 * uMoon.x);
              vec3 silver = mix(vec3(0.2, 0.24, 0.42), vec3(0.78, 0.86, 1.0), full);
              vec3 kept = lit * 0.14 + (lit * 1.6 + silver * (0.2 + 0.8 * round1) * (0.5 + 1.1 * high)) * same * dark;
              lit = mix(lit, kept, uMoon.y);
            }
            // The needle: what it has played glows behind it for a turn, what is to come waits.
            float behind = uNeedle.x - groove;
            float tail = step(0.0, behind) * exp(-max(behind, 0.0) * 2.6);
            lit *= mix(1.0, behind < 0.0 ? 0.56 : 1.0, uNeedle.y);
            lit += (c * 1.3 + vec3(0.5, 0.42, 0.3)) * tail * round1 * uNeedle.y * 0.85;
            vec2 off = vec2((passed - uNeedle.x) * ${(SEASON.outer - SEASON.inner).toFixed(1)} / uDays, (fract(vAt.x - fract(uNeedle.x) + 0.5) - 0.5) * 6.28318 * r);
            lit += vec3(1.0, 0.9, 0.7) * exp(-dot(off, off) * 1.6) * uNeedle.y * 2.4;
            // A dark film between the threads keeps the glitter of the water out of them.
            float film = mix(0.62, 1.0, body);
            gl_FragColor = vec4(lit * body / film, uLevel * film * smoothstep(-0.5, -0.3, s));
          }`,
      })
    );
    mesh.renderOrder = which === BackSide ? 5 : 6;
    return mesh;
  };
  group.add(side(BackSide), side(FrontSide));

  // What it sheds on the water before it: noon in the middle, the two twilights at the sides.
  const spill = new Mesh(
    new CircleGeometry(130, 96),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main(){
          vP = (modelMatrix * vec4(position, 1.0)).xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSky;
        uniform float uLevel, uDays, uHead, uTime;
        varying vec2 vP;
        void main(){
          // The hour that stands over this water: six in the morning on the right.
          float u = 0.5 - 0.25 * clamp(vP.x / ${SEASON.outer.toFixed(1)}, -1.3, 1.3);
          vec3 c = vec3(0.0);
          for (int i = -3; i <= 3; i++) c += texture2D(uSky, vec2(u + float(i) * 0.03, 0.6)).rgb;
          c /= 7.0;
          float grown = smoothstep(0.0, uDays, uHead);
          vec2 q = vec2(vP.x / 52.0, (vP.y - 26.0) / 74.0);
          float far = dot(q, q);
          float a = exp(-far * 2.6) * 0.13 + exp(-far * 9.0) * 0.1;
          a *= 0.9 + 0.1 * sin(uTime * 0.6 + vP.y * 0.3);
          gl_FragColor = vec4(c * a * grown * uLevel * smoothstep(130.0, 90.0, length(vP)), 1.0);
        }`,
    })
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.y = 0.04;
  spill.renderOrder = 2;
  group.add(spill);

  // And on the night air around it.
  const halo = new Mesh(
    new CircleGeometry(SEASON.outer * 2.1, 96),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vP;
        varying float vUp;
        void main(){
          vP = position.xy;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vUp = w.y;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSky;
        uniform float uLevel, uDays, uHead, uTime;
        varying vec2 vP;
        varying float vUp;
        void main(){
          // As wide as the record has been wound so far.
          float grown = smoothstep(0.0, uDays, uHead);
          float wound = mix(${SEASON.inner.toFixed(1)}, ${SEASON.outer.toFixed(1)}, clamp(uHead / uDays, 0.0, 1.0));
          float r = length(vP) / wound;
          // Round the face as the hours go round it: midnight up.
          float u = atan(vP.x, vP.y) / 6.28318;
          vec3 c = vec3(0.0);
          for (int i = -2; i <= 2; i++) c += texture2D(uSky, vec2(u + float(i) * 0.035, 0.6)).rgb;
          c = c / 5.0 + vec3(0.012, 0.02, 0.04);
          float out1 = max(r - 0.96, 0.0), in1 = max(0.2 - r, 0.0);
          float a = exp(-out1 * 5.5) * 0.34 + exp(-out1 * 1.7) * 0.1;
          // Down at the water it is the water that shines, not the air.
          a *= exp(-in1 * 30.0) * smoothstep(2.1, 1.4, length(vP) / ${SEASON.outer.toFixed(1)}) * smoothstep(0.5, 16.0, vUp);
          a *= 0.92 + 0.08 * sin(uTime * 0.5 + u * 18.0);
          gl_FragColor = vec4(c * a * grown * uLevel, 1.0);
        }`,
    })
  );
  // It lies in the plane of the record, a little behind it.
  halo.rotation.x = SEASON.tilt - Math.PI / 2;
  const [hx, hy, hz] = tip(0, -1.2, 0);
  halo.position.set(hx, hy + SEASON.hub, hz);
  halo.renderOrder = 4;
  group.add(halo);

  const quarters = moons(archive);
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(quarters.flatMap(q => moonAt(archive, q.day))), 3)
  );
  g.setAttribute(
    'aMoon',
    new BufferAttribute(new Float32Array(quarters.flatMap(q => [q.phase, q.day])), 2)
  );
  const discs = new Points(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uLevel: uniforms.uLevel, uHead: uniforms.uHead, uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute vec2 aMoon;
        uniform float uScale, uHead;
        varying float vPhase, vShow;
        void main(){
          vPhase = aMoon.x;
          vShow = step(aMoon.y, uHead);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 2.1 * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying float vPhase, vShow;
        void main(){
          vec2 p = (gl_PointCoord - 0.5) * vec2(2.6, -2.6);
          float r = length(p);
          float px = fwidth(r);
          float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, r);
          float x = p.x / sqrt(max(1.0 - p.y * p.y, 0.02));
          float edge = cos(6.28318 * vPhase);
          // Waxing it is lit from the right, waning from the left.
          float lit = vPhase < 0.5 ? smoothstep(-0.06, 0.06, x - edge) : smoothstep(-0.06, 0.06, -edge - x);
          float sea = 0.86 + 0.14 * sin(p.x * 5.0 + 1.0) * sin(p.y * 4.0 + p.x * 2.0);
          vec3 c = vec3(1.0, 0.95, 0.84) * (0.025 + 0.95 * lit * sea);
          float halo = exp(-max(r - 1.0, 0.0) * 9.0) * (1.0 - disc) * abs(vPhase * 2.0 - 1.0 < 0.0 ? vPhase * 2.0 : 2.0 - vPhase * 2.0) * 0.22;
          float a = max(disc, halo) * smoothstep(1.3, 1.1, r);
          if (a < 0.01) discard;
          gl_FragColor = vec4(c * disc + vec3(1.0, 0.92, 0.78) * halo, a * uLevel * vShow);
        }`,
    })
  );
  sizeToTarget(discs, discs.material.uniforms.uScale);
  discs.renderOrder = 7;
  discs.frustumCulled = false;
  group.add(discs);

  // The point of the needle, as a light standing on the groove.
  const tipAt = new BufferGeometry();
  tipAt.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  const point = new Points(
    tipAt,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: {
        uLevel: uniforms.uLevel,
        uNeedle: uniforms.uNeedle,
        uVoice: uniforms.uVoice,
        uTime: uniforms.uTime,
        uScale: { value: 500 },
      },
      vertexShader: /* glsl */ `
        uniform float uScale;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(27.0 * uScale / -mv.z, 42.0, 288.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uNeedle, uVoice;
        uniform float uLevel, uTime;
        void main(){
          // The light itself keeps to the middle third; the rest is room for a voice to ring in.
          vec2 p = (gl_PointCoord * 2.0 - 1.0) * 3.0;
          float r = length(p);
          // A hard point in a soft light, and four fine rays that breathe.
          float core = exp(-r * r * 70.0);
          float glow = exp(-r * 5.0) * 0.3;
          float rays = (exp(-abs(p.x) * 34.0) + exp(-abs(p.y) * 34.0)) * exp(-r * 3.2) * (0.5 + 0.12 * sin(uTime * 3.1));
          float a = (core * 1.6 + glow + rays) * (1.0 - smoothstep(0.7, 1.0, r));
          vec3 c = vec3(1.0, 0.88, 0.66) * a;
          // Each voice goes out from the point as a ring, and a second, fainter, after it.
          float age = max(uVoice.x, 0.0);
          float gone = 1.0 - smoothstep(0.0, 1.15, age);
          float out1 = 0.22 + 2.3 * (1.0 - exp(-age * 2.6));
          float out2 = 0.22 + 2.3 * (1.0 - exp(-max(age - 0.16, 0.0) * 2.6));
          float thin = 26.0 / (1.0 + age * 5.0) + 7.0;
          float ring = exp(-(r - out1) * (r - out1) * thin * thin * 0.25)
            + 0.45 * step(0.16, age) * exp(-(r - out2) * (r - out2) * thin * thin * 0.25);
          vec3 tint = mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.46, 0.3), uVoice.y);
          c += tint * ring * gone * gone * 0.7 * (1.0 - smoothstep(2.4, 3.0, r));
          // The point itself starts at the voice.
          c += vec3(1.0, 0.9, 0.72) * exp(-r * r * 9.0) * exp(-age * 5.0) * 0.8;
          gl_FragColor = vec4(c * uNeedle.y * uLevel, 1.0);
        }`,
    })
  );
  sizeToTarget(point, point.material.uniforms.uScale);
  point.renderOrder = 8;
  point.frustumCulled = false;
  group.add(point);

  return {
    group,
    uniforms,
    /** Leaves alight the hours of the days a species was recorded in: 24 to a day. */
    only(grid: ArrayLike<number>) {
      let top = 1;
      for (let i = 0; i < grid.length; i += 1) top = Math.max(top, grid[i]);
      const data = mine.image.data as Uint8Array;
      for (let i = 0; i < data.length; i += 1)
        data[i] = grid[i] ? 255 * (0.45 + 0.55 * Math.sqrt(grid[i] / top)) : 0;
      mine.needsUpdate = true;
    },
    /** Sets the needle on the groove; `at` in days from the first midnight, −1 lifts it. */
    needle(at: number, delta: number) {
      const n = uniforms.uNeedle.value;
      const down = at >= 0;
      if (down) n.x = at;
      n.y += ((down ? 1 : 0) - n.y) * (1 - Math.exp(-delta * (down ? 9 : 5)));
      if (n.x < 0) return;
      tipAt.attributes.position.setXYZ(0, ...needleAt(archive, n.x, 0.5));
      tipAt.attributes.position.needsUpdate = true;
    },
    /** The needle has let a voice out, `ago` seconds since; a photograph rings redder. */
    voice(ago: number, shot: boolean) {
      uniforms.uVoice.value.set(Math.min(ago, 99), shot ? 1 : 0);
    },
    dispose: () => {
      sky.dispose();
      lamp.dispose();
      mine.dispose();
    },
  };
}
