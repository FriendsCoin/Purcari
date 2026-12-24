/**
 * The summer, wound from one thread: a turn a day, in the colour the sky had at
 * every minute of it. The bright band down one side is daylight, and it narrows as
 * August comes. The quarters of the moon hang on the midnight side.
 */

import {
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
  Points,
  RGBAFormat,
  RepeatWrapping,
  ShaderMaterial,
} from 'three';
import type { Archive } from '../data';
import { SEASON, hourAngle, moons, seasonY } from '../layouts';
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
      const low = Math.exp(-((sky.elevation / 7) ** 2));
      c.copy(sky.mid)
        .lerp(sky.zenith, 0.2)
        .lerp(sky.glow, low * 0.8);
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

function cloth(archive: Archive) {
  const { days } = archive.meta;
  const AROUND = 180;
  const pos: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  for (let d = 0; d <= days; d += 1) {
    for (let i = 0; i <= AROUND; i += 1) {
      const u = i / AROUND;
      const a = hourAngle(u * 1440);
      pos.push(Math.cos(a) * SEASON.radius, seasonY(archive, d + u), Math.sin(a) * SEASON.radius);
      at.push(u, d + u);
      if (i < AROUND && d < days) {
        const k = d * (AROUND + 1) + i;
        index.push(k, k + AROUND + 1, k + 1, k + 1, k + AROUND + 1, k + AROUND + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 2));
  g.setIndex(index);
  return g;
}

export function buildSpiral(archive: Archive) {
  const group = new Group();
  const sky = skyTexture(archive);
  const geometry = cloth(archive);
  const uniforms = {
    uSky: { value: sky },
    uLevel: { value: 0 },
    uDays: { value: archive.meta.days },
    /** How much of the summer has been woven, days. */
    uHead: { value: 1e3 },
    uSound: { value: archive.meta.acousticSpan },
    uTime: { value: 0 },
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
          attribute vec2 aAt;
          uniform float uTime;
          varying vec2 vAt;
          varying vec3 vN, vE;
          void main(){
            vAt = aAt;
            vec3 p = position;
            // It hangs loose at the hem and breathes a little.
            float a = atan(p.z, p.x);
            p.xz *= 1.0 + 0.012 * sin(a * 5.0 + p.y * 0.35 - uTime * 0.5);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vN = normalize(normalMatrix * vec3(p.x, 0.0, p.z));
            vE = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSky;
          uniform float uLevel, uDays, uHead, uTime;
          uniform vec2 uSound;
          varying vec2 vAt;
          varying vec3 vN, vE;
          void main(){
            float day = vAt.y;
            if (day > uHead) discard;
            vec3 c = texture2D(uSky, vec2(vAt.x, day / uDays)).rgb;
            // One thread a day, twisted from strands; both dissolve before they shimmer.
            float w = fwidth(day), v = fwidth(vAt.x) * 480.0;
            float ply = 0.5 + 0.5 * cos(6.28318 * day);
            ply = mix(ply, 0.5, smoothstep(0.25, 0.7, w));
            float twist = 0.5 + 0.5 * sin(6.28318 * (vAt.x * 480.0 + day * 1.5));
            twist = mix(twist, 0.5, smoothstep(0.25, 0.7, v));
            float facing = abs(dot(normalize(vN), normalize(vE)));
            float heard = step(uSound.x, day) * step(day, uSound.y + 1.0);
            float fresh = exp(-max(uHead - day, 0.0) * 0.9) * step(uHead, uDays);
            // No two days were dyed in the same bath.
            float bath = fract(sin(floor(day) * 12.9898) * 43758.5453);
            c *= mix(0.72 + 0.5 * bath, 0.97, smoothstep(0.3, 0.9, w));
            vec3 lit = c * (0.34 + 0.5 * ply) * (0.8 + 0.4 * twist) * mix(0.6, 1.0, heard);
            lit *= 0.45 + 0.55 * pow(facing, 0.7);
            lit += vec3(0.012, 0.016, 0.045) * ply;
            lit += (c + 0.12) * fresh * 1.6;
            #ifdef INSIDE
              lit *= 0.42;
            #endif
            gl_FragColor = vec4(lit, uLevel * mix(0.5, 0.94, ply));
          }`,
      })
    );
    mesh.renderOrder = which === BackSide ? 5 : 6;
    return mesh;
  };
  group.add(side(BackSide), side(FrontSide));

  const quarters = moons(archive);
  const midnight = hourAngle(0);
  const g = new BufferGeometry();
  const spot = SEASON.radius + 4.2;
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
  return { group, uniforms, dispose: () => sky.dispose() };
}
