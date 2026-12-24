/**
 * The summer, wound from one thread: a turn a day, in the colour the sky had at
 * every minute of it. The bright band down one side is daylight, and it narrows as
 * August comes. The quarters of the moon hang on the midnight side.
 */

import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DataUtils,
  FrontSide,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  RGBAFormat,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
} from 'three';
import type { Archive } from '../data';
import { SEASON, hourAngle, moons, seasonY } from '../layouts';
import { reliefOf } from '../relief';
import { skyAt } from '../world';
import { sizeToTarget } from './points';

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
      data[k + 3] = DataUtils.toHalfFloat(1);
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

/** The thread, wound over the relief of the records. */
function cloth(archive: Archive) {
  const { days } = archive.meta;
  const AROUND = 288;
  const PER_DAY = 2;
  const relief = reliefOf(archive);
  const out = (u: number, day: number) => SEASON.radius + relief.at(u * 1440, day) * SEASON.swell;
  const pos: number[] = [];
  const nor: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const rows = days * PER_DAY;
  const perDay = SEASON.height / days;
  for (let j = 0; j <= rows; j += 1) {
    const d = j / PER_DAY;
    for (let i = 0; i <= AROUND; i += 1) {
      const u = i / AROUND;
      const a = hourAngle(u * 1440);
      const r = out(u, d + u);
      pos.push(Math.cos(a) * r, seasonY(archive, d + u), Math.sin(a) * r);
      // Slope round the clock and up the summer, taken from the relief itself.
      const e = 1 / 144;
      const round = (out(u + e, d + u) - out(u - e, d + u)) / (2 * e * Math.PI * 2 * r);
      const up = (out(u, d + u + 0.5) - out(u, d + u - 0.5)) / perDay;
      const l = Math.hypot(1, round, up);
      nor.push(
        (Math.cos(a) + Math.sin(a) * round) / l,
        -up / l,
        (Math.sin(a) - Math.cos(a) * round) / l
      );
      at.push(u, d + u, (r - SEASON.radius) / SEASON.swell);
      if (i < AROUND && j < rows) {
        const k = j * (AROUND + 1) + i;
        index.push(k, k + AROUND + 1, k + 1, k + 1, k + AROUND + 1, k + AROUND + 2);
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
  const geometry = cloth(archive);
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
    uPoint: { value: -1 },
  };
  const side = (which: typeof FrontSide | typeof BackSide) => {
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        side: which,
        transparent: true,
        depthWrite: false,
        uniforms,
        defines: which === BackSide ? { INSIDE: '' } : {},
        vertexShader: /* glsl */ `
          attribute vec3 aAt;
          uniform float uTime;
          varying vec3 vAt, vN, vE, vUp;
          void main(){
            vAt = aAt;
            vec3 p = position;
            // It hangs loose at the hem and breathes a little.
            float a = atan(p.z, p.x);
            p.xz *= 1.0 + 0.012 * sin(a * 5.0 + p.y * 0.35 - uTime * 0.5);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vN = normalMatrix * normal;
            vUp = normal;
            vE = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSky, uLamp;
          uniform float uLevel, uDays, uHead, uTime, uPoint;
          uniform vec2 uSound;
          varying vec3 vAt, vN, vE, vUp;
          void main(){
            float day = vAt.y;
            if (day > uHead) discard;
            vec3 c = texture2D(uSky, vec2(vAt.x, day / uDays)).rgb;
            // Dyed glass, not painted wool: the colour is what the lamp leaves of it.
            float l = dot(c, vec3(0.3, 0.55, 0.15));
            c = max(mix(vec3(l), c, 1.8), 0.0);
            float lamp = texture2D(uLamp, vec2(0.5, day / uDays)).r;
            // One thread a day, twisted from strands; both dissolve before they shimmer.
            float w = fwidth(day), v = fwidth(vAt.x) * 480.0;
            float ply = 0.5 + 0.5 * cos(6.28318 * day);
            float blur = smoothstep(0.22, 0.6, w);
            // Turns lie apart: between them one looks in.
            float body = mix(smoothstep(0.34 - w * 0.6, 0.48 + w * 0.6, ply), 0.58, blur);
            float round1 = mix(sqrt(clamp((ply - 0.34) / 0.66, 0.0, 1.0)), 0.6, blur);
            float twist = 0.5 + 0.5 * sin(6.28318 * (vAt.x * 480.0 + day * 1.5));
            twist = mix(twist, 0.5, smoothstep(0.25, 0.7, v));
            float facing = abs(dot(normalize(vN), normalize(vE)));
            float heard = step(uSound.x, day) * step(day, uSound.y + 1.0);
            float fresh = exp(-max(uHead - day, 0.0) * 0.9) * step(uHead, uDays);
            vec3 warm = vec3(1.0, 0.56, 0.22);
            #ifdef INSIDE
              // The far wall faces the lamp.
              vec3 lit = (c * 0.6 + warm * 0.3) * (0.1 + 1.35 * lamp * lamp) * (0.55 + 0.45 * round1);
            #else
              vec3 n = normalize(vUp);
              float light = 0.42 + 0.5 * max(dot(n, vec3(-0.12, 0.86, 0.5)), 0.0) + 0.42 * max(dot(n, vec3(0.42, 0.1, 0.9)), 0.0);
              vec3 lit = c * light * (0.1 + 0.46 * round1 * round1) * (0.8 + 0.4 * twist);
              // Light bends round a glass thread and comes out along its edges.
              lit += (c * 1.5 + warm * 0.05) * (1.0 - round1 * 0.75) * (0.06 + 0.8 * lamp * lamp) * (0.35 + 0.3 * facing);
              lit += (c + 0.05) * pow(1.0 - facing, 3.0) * 0.5;
              // It is one thread, and something is always on its way along it.
              float run = fract((day - uTime * 0.35) / 9.0);
              lit += (c * 1.5 + 0.14) * exp(-pow((1.0 - run) * 9.0 * 2.4, 2.0) * 0.4) * round1 * (0.35 + 0.65 * heard);
            #endif
            lit += (c + 0.12) * fresh * 1.8;
            float point = step(0.0, uPoint) * step(uPoint, day) * step(day, uPoint + 1.0);
            lit += (c * 1.6 + vec3(0.4, 0.35, 0.26)) * point * round1;
            gl_FragColor = vec4(lit, uLevel * body);
          }`,
      })
    );
    mesh.renderOrder = which === BackSide ? 5 : 6;
    return mesh;
  };
  group.add(side(BackSide), side(FrontSide));

  // The lamp itself: a column of light on the axis, and the glow it leaves in the mist.
  const wide = 46;
  const flame = new Mesh(
    new PlaneGeometry(wide * 2, SEASON.height + 24, 1, 1),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main(){
          // It turns to whoever is looking, but stays upright.
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          vP = position.xy;
          vec3 w = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz + right * position.x + vec3(0.0, position.y, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uLamp;
        uniform float uLevel, uDays, uHead, uTime;
        varying vec2 vP;
        void main(){
          float h = vP.y / ${SEASON.height.toFixed(1)} + 0.5;
          float at = clamp(h, 0.0, 1.0);
          float burn = texture2D(uLamp, vec2(0.5, at)).r;
          // Further from the wick the days run together.
          float soft = 0.0;
          for (int i = -3; i <= 3; i++) soft += texture2D(uLamp, vec2(0.5, clamp(at + float(i) * 0.045, 0.0, 1.0))).r;
          soft /= 7.0;
          float lit = smoothstep(0.0, 1.0, uHead - at * uDays);
          float out1 = max(max(-h, h - 1.0), 0.0) * ${SEASON.height.toFixed(1)};
          float x = abs(vP.x);
          float flick = 0.94 + 0.06 * sin(uTime * 2.1 + vP.y * 0.7) * sin(uTime * 3.3 - vP.y * 0.4);
          vec3 c = vec3(1.0, 0.58, 0.24) * burn * burn * exp(-x * x * 0.55) * 2.4 * exp(-out1 * 2.0);
          c += vec3(1.0, 0.44, 0.14) * soft * soft * exp(-x * x * 0.014) * 0.95 * exp(-out1 * out1 * 0.05);
          c += vec3(0.75, 0.42, 0.3) * soft * soft * exp(-x * 0.085) * 0.12 * exp(-out1 * 0.12) * smoothstep(${wide.toFixed(1)}, ${(wide * 0.6).toFixed(1)}, x);
          gl_FragColor = vec4(c * flick * lit * uLevel, 1.0);
        }`,
    })
  );
  flame.position.y = SEASON.base + SEASON.height / 2;
  flame.frustumCulled = false;
  flame.renderOrder = 5.5;
  group.add(flame);

  const quarters = moons(archive);
  const midnight = hourAngle(0);
  const g = new BufferGeometry();
  const spot = SEASON.radius + 5.6;
  g.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array(
        quarters.flatMap(q => [
          Math.cos(midnight) * spot,
          seasonY(archive, q.day),
          Math.sin(midnight) * spot,
        ])
      ),
      3
    )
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
          gl_PointSize = 2.5 * uScale / -mv.z;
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
          vec3 c = vec3(1.0, 0.95, 0.84) * (0.055 + 0.95 * lit * sea);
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
  return {
    group,
    uniforms,
    dispose: () => {
      sky.dispose();
      lamp.dispose();
    },
  };
}
