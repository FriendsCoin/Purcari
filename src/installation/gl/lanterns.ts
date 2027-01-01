/**
 * The stations at dusk: a paper lantern for every record, let go where it was made and
 * taken by the wind over the Dniester (see `aloft.ts`). The flame burns at the mouth; the
 * paper over it has the colour of the hour, and is red where a camera saw an animal.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcColorFactor,
  ShaderMaterial,
  type BufferGeometry,
  type Vector2,
} from 'three';
import { ALOFT, lanternsOf, streamed } from '../aloft';
import type { Archive } from '../data';
import { grainColor } from '../theme';
import type { World } from '../world';
import { AERIAL, HAZE, MIST, hazeUniforms, lanes } from './haze';
import { Choice } from './choice';

/** How tall one is, valley units. */
const TALL = 0.62;
/** The level the river lies at, and how much lower the eye takes it to be under a ripple. */
const RIVER = 0.47;

/** Half as wide as it is tall; narrow at the mouth, full at the shoulder, closed on top. */
const waist = (t: number) =>
  t < 0.66
    ? 0.25 + 0.13 * Math.sin((t / 0.66) * Math.PI * 0.5)
    : 0.38 * Math.sqrt(1 - ((t - 0.66) / 0.34) ** 2.4);

function bag(around: number, up: number) {
  const pos: number[] = [];
  const out: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= up; j += 1) {
    const t = 1 - (1 - j / up) ** 1.25;
    const slope = (waist(Math.min(0.999, t + 0.02)) - waist(Math.max(0, t - 0.02))) / 0.04;
    for (let i = 0; i <= around; i += 1) {
      const a = (i / around) * Math.PI * 2;
      pos.push(Math.cos(a) * waist(t), t, Math.sin(a) * waist(t));
      out.push(Math.cos(a), -slope, Math.sin(a));
      if (i < around && j < up) {
        const k = j * (around + 1) + i;
        index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
      }
    }
  }
  return { pos, out, index };
}

export function buildLanterns(archive: Archive, world: World, fine: boolean) {
  const group = new Group();
  const all = lanternsOf(archive);
  const n = archive.count;

  // What every one of them is, shared by the paper, its light and its likeness in the water.
  const who = new Float32Array(n * 4);
  const what = new Float32Array(n * 3);
  const tone = new Uint8Array(n * 3);
  const c = new Color();
  for (let i = 0; i < n; i += 1) {
    const station = archive.st[i];
    who.set([station, all.release[i], archive.sp[i], archive.kind[i]], i * 4);
    what.set([archive.minute[i], archive.stations[station].status === 'lost' ? 1 : 0, 0], i * 3);
    grainColor(archive.minute[i], archive.src[i] === 1, archive.kind[i], c);
    tone.set([c.r * 255, c.g * 255, c.b * 255], i * 3);
  }
  const flare = new InstancedBufferAttribute(new Float32Array(n), 1);
  const own: Array<[string, InstancedBufferAttribute]> = [
    ['aSeat', new InstancedBufferAttribute(all.seat, 4)],
    ['aWho', new InstancedBufferAttribute(who, 4)],
    ['aWhat', new InstancedBufferAttribute(what, 3)],
    ['aTone', new InstancedBufferAttribute(tone, 3, true)],
    ['aFlare', flare],
  ];
  const each = (pos: number[], index: number[], normal?: number[]) => {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    if (normal) g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setIndex(index);
    own.forEach(([name, attribute]) => g.setAttribute(name, attribute));
    g.instanceCount = n;
    return g;
  };
  const sheet = () => each([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], [0, 1, 2, 1, 3, 2]);

  const uniforms = {
    ...hazeUniforms(world),
    uStreams: { value: streamed(all) },
    uTime: { value: 0 },
    uLevel: { value: 0 },
    /** How much of it there is in the water: none while the valley is a model. */
    uWet: { value: 0 },
    uStation: { value: new Choice() },
    /** The day pointed at: all that were let go on it. */
    uDay: { value: new Choice() },
    /** The species in hand, the half of the archive, the hours: the rest all but go out. */
    uOnly: { value: new Choice() },
    uKind: { value: new Choice() },
    uWindow: { value: [0, 1440] },
    uBed: lanes.bed,
    uBedHalf: lanes.half,
  };

  const LIT = /* glsl */ `
    attribute vec4 aSeat, aWho;
    attribute vec3 aWhat, aTone;
    attribute float aFlare;
    uniform vec2 uStation, uDay, uOnly, uKind, uWindow;
    uniform float uLevel, uTime;
    ${ALOFT(archive.stations.length)}
    vec4 at;
    float power, open, kept;
    void lit(){
      at = aloft(int(aWho.x + 0.5), aSeat, uTime);
      // They are lit one after another, and not by rows.
      open = stepped(0.0, 0.4, uLevel * 1.4 - fract(aSeat.w * 7.31) * 0.95) * stepped(0.0, 0.3, at.w);
      float flame = 0.92 + 0.08 * sin(uTime * 2.9 + aSeat.w * 400.0) * sin(uTime * 4.3 + aSeat.w * 190.0);
      // A lost station's gutter.
      float fails = 0.3 + 0.5 * step(0.35, sin(uTime * (2.0 + aSeat.w * 3.0) + aSeat.w * 90.0) * sin(uTime * 5.3 + aSeat.w * 310.0) + 0.5);
      flame *= mix(1.0, fails, aWhat.y);
      float mine = 1.0;
      mine *= mix(1.0, mix(0.1, 1.25, step(abs(aWho.x - uStation.x), 0.5)), uStation.y);
      mine *= mix(1.0, mix(0.06, 1.35, step(abs(aWho.z - uOnly.x), 0.5)), uOnly.y);
      mine *= mix(1.0, mix(0.06, 1.0, step(abs(aWho.w - uKind.x), 0.5)), uKind.y);
      float minute = aWhat.x;
      float within = uWindow.x <= uWindow.y
        ? step(uWindow.x, minute) * step(minute, uWindow.y)
        : max(step(uWindow.x, minute), step(minute, uWindow.y));
      mine *= mix(0.06, 1.0, within);
      // One that is out of the question draws in and goes back into the sky.
      kept = stepped(0.06, 0.5, mine + aFlare);
      float day = step(abs(aWho.y - uDay.x), 0.5) * uDay.y;
      // The day pointed at stands out by the rest drawing back, and only then by its own light.
      power = flame * at.w * (mine * mix(1.0, 0.42, uDay.y) + day * 0.85) + aFlare * 1.8;
    }
  `;

  const shape = fine ? bag(12, 7) : bag(8, 5);
  const paper = new Mesh(
    each(shape.pos, shape.index, shape.out),
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        ${LIT}
        varying vec3 vN, vW, vTone;
        varying float vT, vPower, vKept;
        void main(){
          lit();
          vT = position.y; vPower = power; vTone = aTone; vKept = kept;
          float pulse = aSeat.w * 6.2831853;
          float turn = pulse * 5.0 + uTime * 0.08, tip = 0.15 * sin(uTime * 0.7 + pulse * 2.0);
          mat2 round = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
          float size = ${TALL.toFixed(3)} * (0.84 + 0.32 * fract(aSeat.w * 3.7)) * open * (1.0 + 0.3 * min(aFlare, 1.0)) * mix(0.38, 1.0, kept);
          vec3 p = position;
          vec3 to = normal;
          p.xz = round * p.xz; to.xz = round * to.xz;
          // It leans with the wind as a whole.
          p.x += tip * p.y; p.z += 0.1 * cos(uTime * 0.53 + pulse) * p.y;
          vN = normalize(to);
          vec4 w = modelMatrix * vec4(at.xyz + p * size, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${HAZE}
        ${MIST}
        ${AERIAL}
        varying vec3 vN, vW, vTone;
        varying float vT, vPower, vKept;
        void main(){
          vec3 look = vW - cameraPosition;
          float far = length(look);
          float face = abs(dot(normalize(vN), look / far));
          // The flame is at the mouth, and the paper passes its light on upward.
          float low = exp(-vT * vT * 7.0), high = exp(-(vT - 0.2) * (vT - 0.2) * 3.2);
          float through = mix(0.42, 1.0, pow(face, 1.2));
          float grey = dot(vTone, vec3(0.3, 0.55, 0.15));
          vec3 ink = max(mix(vec3(grey), vTone, 1.45), 0.0) * vec3(1.05, 0.66, 0.38);
          vec3 c = ink * through * (0.07 + 0.36 * high) + vec3(1.0, 0.56, 0.2) * (low * 0.85 * face + 0.05 * high);
          c *= max(vPower, 0.035);
          vec3 spot = (vW - uStand.xyz) / uStand.w;
          float air = aerial(spot, (cameraPosition - uStand.xyz) / uStand.w, far * uAir) * 0.5;
          gl_FragColor = vec4(mix(c, litAir(look), mix(0.62, air, vKept)), 1.0);
        }`,
    })
  );
  paper.renderOrder = 6;

  // Damp evening air round each of them.
  const halo = new Mesh(
    sheet(),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      // Many of them together are a glow of that colour, and never white.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcColorFactor,
      vertexShader: /* glsl */ `
        ${LIT}
        varying vec2 vAt;
        varying vec3 vTone;
        void main(){
          lit();
          vAt = position.xy;
          vTone = mix(vec3(1.0, 0.42, 0.12), aTone, 0.3) * power * open;
          vec4 v = viewMatrix * modelMatrix * vec4(at.xyz + vec3(0.0, ${(TALL * 0.3).toFixed(3)}, 0.0), 1.0);
          v.xy += position.xy * 1.6 * length(modelMatrix[1].xyz) * (1.0 + min(aFlare, 1.0) * 0.7);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        varying vec3 vTone;
        void main(){
          float off = dot(vAt, vAt);
          if (off > 1.0) discard;
          gl_FragColor = vec4(vTone * (exp(-off * 11.0) * 0.07 + exp(-off * 3.0) * 0.024) * (1.0 - off), 1.0);
        }`,
    })
  );
  halo.renderOrder = 5;

  // In the river: each one drawn upside down under the water, at the depth of the surface
  // it is seen in, so that whatever stands on the near bank is in front of it.
  const wet = new Mesh(
    sheet(),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        ${LIT}
        uniform float uWet;
        varying vec2 vAt;
        varying vec3 vTone, vW;
        void main(){
          lit();
          vAt = position.xy;
          vTone = mix(vec3(1.0, 0.4, 0.07), aTone * vec3(1.0, 0.6, 0.3), 0.3) * power * open * uWet;
          vec3 m = vec3(at.x, ${(2 * RIVER).toFixed(3)} - at.y, at.z);
          vec2 to = normalize(cameraPosition.xz - m.xz + vec2(1e-4));
          float far = distance(cameraPosition, m);
          // Ripples draw a light out towards the eye.
          m += vec3(to.y, 0.0, -to.x) * position.x * (0.2 + far * 0.0035);
          m.y += position.y * (0.5 + far * 0.03);
          m.y = min(m.y, ${(RIVER - 0.05).toFixed(3)});
          vW = m;
          float t = (cameraPosition.y - ${RIVER.toFixed(3)}) / max(cameraPosition.y - m.y, 1e-3);
          vec3 cross = cameraPosition + (m - cameraPosition) * t;
          mat4 see = projectionMatrix * viewMatrix;
          vec4 here = see * vec4(cross - (cross - cameraPosition) * 0.012 + vec3(0.0, 0.16, 0.0), 1.0);
          gl_Position = see * vec4(m, 1.0);
          gl_Position.z = here.z / max(here.w, 1e-3) * gl_Position.w;
          if (vTone.r + vTone.g < 0.004 || cameraPosition.y < ${(RIVER + 0.2).toFixed(2)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uBed;
        uniform vec2 uBedHalf;
        ${HAZE}
        ${MIST}
        ${AERIAL}
        varying vec2 vAt;
        varying vec3 vTone, vW;
        void main(){
          vec3 down = vW - cameraPosition;
          float t = (cameraPosition.y - ${RIVER.toFixed(3)}) / max(-down.y, 1e-3);
          vec3 cross = cameraPosition + down * t;
          vec2 on = cross.xz / uBedHalf;
          float rim = max(abs(on.x), abs(on.y));
          float water = rim < 0.93
            ? texture2D(uBed, on * 0.5 + 0.5).r
            : texture2D(uLanes, (cross.xz - uLanesBox.xy) * uLanesBox.zw).r;
          water = smoothstep(0.4, 0.7, water);
          if (water < 0.01) discard;
          float off = length(cross - cameraPosition);
          // Broken into flakes by the same small waves, finer the further off.
          vec2 p = mat2(0.83, 0.56, -0.56, 0.83) * cross.xz * mix(3.4, 1.4, smoothstep(8.0, 60.0, off));
          float flake = mistNoise(p * vec2(1.0, 2.6) + uTime * vec2(0.5, -0.9)) * 0.6 + mistNoise(p * vec2(2.7, 5.1) - uTime * vec2(1.1, 0.7)) * 0.4;
          float gleam = exp(-vAt.x * vAt.x * 3.2 - vAt.y * vAt.y * 2.2) * (1.0 - vAt.y * vAt.y) * (1.0 - vAt.x * vAt.x);
          float skim = pow(1.0 - clamp(-down.y / length(down), 0.0, 1.0), 3.0);
          float clear = 1.0 - aerial(cross, cameraPosition, off * uAir);
          gl_FragColor = vec4(vTone * gleam * smoothstep(0.42, 0.78, flake) * (0.18 + 0.82 * skim) * water * clear * 0.3, 1.0);
        }`,
    })
  );
  wet.renderOrder = 4;
  for (const mesh of [wet, halo, paper]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  let warm = false;
  return {
    group,
    uniforms,
    /** Blows on the flames of the records that have just been sung, and the one pointed at. */
    glow(sung: Vector2[], time: number, pointed: number) {
      const level = flare.array as Float32Array;
      if (warm) level.fill(0);
      const had = warm;
      warm = false;
      for (const { x: record, y: when } of sung) {
        const age = time - when;
        if (record < 0 || age < 0 || age > 5) continue;
        level[record] = Math.max(level[record], Math.exp(-age * 1.3));
        warm = true;
      }
      if (pointed >= 0) {
        level[pointed] = Math.max(level[pointed], 0.7);
        warm = true;
      }
      if (warm || had) flare.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [wet, halo, paper]) {
        (mesh.geometry as BufferGeometry).dispose();
        mesh.material.dispose();
      }
    },
  };
}
