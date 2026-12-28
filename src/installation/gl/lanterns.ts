/**
 * The stations at dusk: over each a string of paper lanterns, one for every day it
 * recorded anything. A lantern is as tall as its day was full and carries, from the
 * bottom up, the colours of the hours its records were made in.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  ShaderMaterial,
  type Vector2,
} from 'three';
import type { Archive } from '../data';
import { COLUMN_HEIGHT, lanternWaist, lanterns } from '../layouts';
import { INK, grainColor } from '../theme';
import type { World } from '../world';
import { AERIAL, HAZE, MIST, hazeUniforms } from './haze';
import { Lines } from './lines';
import { Choice } from './choice';

/** Colours up a lantern: its records in the order of their minutes. */
const TONES = 32;
/** There is a hoop for every so many records, so the paper is also a ruler. */
const HOOP = 25;

function toneTexture(archive: Archive) {
  const all = lanterns(archive);
  const data = new Uint16Array(TONES * all.length * 4);
  const c = new Color();
  const sum = new Color();
  all.forEach((l, row) => {
    for (let k = 0; k < TONES; k += 1) {
      // Averaged over a few neighbours: ink soaks into paper.
      sum.setRGB(0, 0, 0);
      for (let d = -2; d <= 2; d += 1) {
        const t = Math.min(0.999, Math.max(0, (k + 0.5 + d * 0.8) / TONES));
        const i = l.records[Math.floor(t * l.records.length)];
        sum.add(grainColor(archive.minute[i], archive.src[i] === 1, archive.kind[i], c));
      }
      sum.multiplyScalar(0.2);
      const at = (row * TONES + k) * 4;
      data[at] = DataUtils.toHalfFloat(sum.r);
      data[at + 1] = DataUtils.toHalfFloat(sum.g);
      data[at + 2] = DataUtils.toHalfFloat(sum.b);
      data[at + 3] = DataUtils.toHalfFloat(1);
    }
  });
  const t = new DataTexture(data, TONES, all.length, RGBAFormat, HalfFloatType);
  t.magFilter = LinearFilter;
  t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

export function buildLanterns(archive: Archive, world: World) {
  const group = new Group();
  const all = lanterns(archive);
  /** Which lantern a record is in. */
  const home = new Int32Array(archive.count);
  all.forEach((l, k) => l.records.forEach(i => (home[i] = k)));

  const AROUND = 28;
  const UP = 20;
  const pos: number[] = [];
  const out: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= UP; j += 1) {
    // Closer together where the paper turns in.
    const t = 0.5 - 0.5 * Math.cos((j / UP) * Math.PI);
    const slope =
      (lanternWaist(Math.min(1, t + 0.01)) - lanternWaist(Math.max(0, t - 0.01))) / 0.02;
    for (let i = 0; i <= AROUND; i += 1) {
      const a = (i / AROUND) * Math.PI * 2;
      pos.push(Math.cos(a) * lanternWaist(t), t, Math.sin(a) * lanternWaist(t));
      out.push(Math.cos(a), -slope, Math.sin(a));
      if (i < AROUND && j < UP) {
        const k = j * (AROUND + 1) + i;
        index.push(k, k + AROUND + 1, k + 1, k + 1, k + AROUND + 1, k + AROUND + 2);
      }
    }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(out), 3));
  g.setIndex(index);
  // Drawn from the far end of the valley forward, for the paper lets light through.
  const order = all.map((_, k) => k).sort((a, b) => all[a].z - all[b].z || a - b);
  const foot = new Float32Array(all.length * 3);
  const form = new Float32Array(all.length * 4);
  const mark = new Float32Array(all.length * 2);
  order.forEach((k, at) => {
    const l = all[k];
    foot.set([l.x, l.from, l.z], at * 3);
    form.set([l.to - l.from, l.girth, (k + 0.5) / all.length, l.records.length], at * 4);
    mark.set([l.station, archive.stations[l.station].status === 'lost' ? 1 : 0], at * 2);
  });
  const place = new Int32Array(all.length);
  order.forEach((k, at) => (place[k] = at));
  g.setAttribute('aFoot', new InstancedBufferAttribute(foot, 3));
  g.setAttribute('aForm', new InstancedBufferAttribute(form, 4));
  g.setAttribute('aMark', new InstancedBufferAttribute(mark, 2));
  const flare = new InstancedBufferAttribute(new Float32Array(all.length), 1);
  g.setAttribute('aFlare', flare);
  /** How much of each lantern is the species in hand. */
  const mine = new InstancedBufferAttribute(new Float32Array(all.length), 1);
  g.setAttribute('aMine', mine);
  g.instanceCount = all.length;

  const uniforms = {
    ...hazeUniforms(world),
    uTones: { value: toneTexture(archive) },
    uTime: { value: 0 },
    uLevel: { value: 0 },
    uStation: { value: new Choice() },
    /** The species in hand: only the days it was recorded on stay lit. */
    uOnly: { value: new Choice() },
  };
  const paper = new Mesh(
    g,
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec3 aFoot;
        attribute vec4 aForm;
        attribute vec2 aMark;
        attribute float aFlare, aMine;
        uniform vec2 uStation, uOnly;
        uniform float uLevel;
        varying vec3 vN, vW;
        varying float vT, vRow, vMany, vFlare, vLost, vTall;
        void main(){
          vT = position.y; vRow = aForm.z; vMany = aForm.w; vTall = aForm.x;
          vFlare = aFlare; vLost = aMark.y;
          vFlare = mix(vFlare, abs(uStation.x - aMark.x) < 0.5 ? max(aFlare, 0.35) : -0.75, uStation.y);
          vFlare = mix(vFlare, aMine > 0.0 ? max(aFlare, aMine) : -0.8, uOnly.y);
          // They open one after another from the ground up.
          float open = smoothstep(0.0, 0.35, uLevel * 1.35 - (aFoot.y + aForm.x) * 0.034);
          vec3 p = aFoot + vec3(position.x * aForm.y * open, position.y * aForm.x, position.z * aForm.y * open);
          vN = normalize(vec3(normal.x, normal.y * aForm.y / aForm.x, normal.z));
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTones;
        uniform float uTime, uLevel;
        ${HAZE}
        ${MIST}
        ${AERIAL}
        varying vec3 vN, vW;
        varying float vT, vRow, vMany, vFlare, vLost, vTall;
        void main(){
          vec3 look = vW - cameraPosition;
          float far = length(look);
          float face = abs(dot(normalize(vN), look / far));
          vec3 tone = texture2D(uTones, vec2(vT, vRow)).rgb;
          // The lamp hangs a little under the middle; paper spreads it, edges thicken it.
          float lamp = exp(-(vT - 0.42) * (vT - 0.42) * 4.41);
          float through = mix(0.3, 1.0, pow(face, 1.3)) * (0.5 + 0.75 * lamp);
          float hot = pow(face, 5.0) * lamp;
          // Hoops: one for every ${HOOP} records.
          float n = vT * vMany / ${HOOP.toFixed(1)};
          float w = fwidth(n);
          float hoop = (1.0 - smoothstep(w * 0.7, w * 1.6, abs(fract(n + 0.5) - 0.5))) * (1.0 - smoothstep(0.12, 0.4, w)) * step(0.5, n);
          float cap = smoothstep(0.06, 0.0, min(vT, 1.0 - vT) * max(vTall, 0.3));
          float flame = 0.9 + 0.1 * sin(uTime * 2.3 + vRow * 400.0) * sin(uTime * 3.7 + vRow * 190.0);
          // A lost station's lamps are going out.
          float fails = step(0.42, mistNoise(vec2(uTime * 2.6, vRow * 90.0))) * 0.5 + 0.12;
          flame *= mix(1.0, fails, vLost);
          float power = max(flame * (0.72 + 1.5 * vFlare), 0.05);
          // Oiled paper: whatever colour the hours have, it comes through warmer.
          float grey = dot(tone, vec3(0.3, 0.55, 0.15));
          vec3 ink = max(mix(vec3(grey), tone, 1.7), 0.0) * vec3(1.02, 0.7, 0.44);
          vec3 c = ink * through * power * 0.95 + vec3(1.0, 0.66, 0.32) * hot * power * 0.62;
          // Fibres in it, and a crease here and there.
          c *= 0.86 + 0.28 * mistNoise(vec2(atan(vN.x, vN.z) * 9.0, vT * vTall * 9.0 + vRow * 300.0));
          c *= 1.0 - 0.45 * hoop;
          c *= 1.0 - 0.7 * cap;
          vec3 at = (vW - uStand.xyz) / uStand.w;
          float air = aerial(at, (cameraPosition - uStand.xyz) / uStand.w, far * uAir) * 0.55;
          // Bright paper on a dark valley: the last pixel of it is let go gently, or a
          // lantern far off is a flight of steps.
          float rim = smoothstep(0.0, clamp(fwidth(face) * 1.6, 0.02, 0.6), face);
          gl_FragColor = vec4(mix(c, litAir(look), air), 0.9) * uLevel * rim;
        }`,
    })
  );
  paper.frustumCulled = false;
  paper.renderOrder = 6;

  // The cord they hang on, from the post in the ground to a little over the last.
  const cord = new Lines();
  const each = COLUMN_HEIGHT / Math.max(...archive.stations.map(s => s.total));
  for (const s of archive.stations) {
    if (!s.total) continue;
    const [x, z] = archive.projection.project(s.lat, s.lng);
    const y = archive.projection.ground(s.lat, s.lng);
    cord.add([x, y, z], [x, y + 1.3 + s.total * each, z], INK.stone, 0.5);
  }
  const line = cord.build();
  line.renderOrder = 5;

  // Damp evening air round each string, lit from inside. A sheet that always faces the eye.
  const halo: number[] = [];
  const side: number[] = [];
  const tall: number[] = [];
  const sheets: number[] = [];
  const top = Math.max(...archive.stations.map(s => s.total));
  for (const s of archive.stations) {
    if (!s.total) continue;
    const [x, z] = archive.projection.project(s.lat, s.lng);
    const y = archive.projection.ground(s.lat, s.lng);
    const k = halo.length / 3;
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      halo.push(x, y, z);
      side.push(u, v);
      tall.push(
        s.total * each,
        s.status === 'lost' ? 1 : 0,
        0.55 + 0.45 * Math.sqrt(s.total / top)
      );
    }
    sheets.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const haloes = new BufferGeometry();
  haloes.setAttribute('position', new BufferAttribute(new Float32Array(halo), 3));
  haloes.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 2));
  haloes.setAttribute('aTall', new BufferAttribute(new Float32Array(tall), 3));
  haloes.setIndex(sheets);
  const lit = new Mesh(
    haloes,
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aSide;
        attribute vec3 aTall;
        varying vec2 vAt;
        varying vec3 vTall;
        void main(){
          const float WIDE = 6.5, OVER = 5.0;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec2 to = normalize(cameraPosition.xz - w.xz + vec2(1e-4));
          float grow = length(modelMatrix[1].xyz);
          vAt = vec2(aSide.x * WIDE, mix(-2.0, aTall.x + OVER, aSide.y));
          vTall = aTall;
          w.xyz += vec3(to.y * vAt.x, vAt.y, -to.x * vAt.x) * grow;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uTime;
        varying vec2 vAt;
        varying vec3 vTall;
        void main(){
          // How far it is to the nearest lamp of the string.
          float off = length(vec2(vAt.x, max(max(-vAt.y, vAt.y - vTall.x), 0.0)));
          float near = exp(-off * 1.5) * 0.2 + exp(-off * 0.62) * 0.11;
          near *= smoothstep(6.5, 4.0, off) * smoothstep(-2.0, 1.0, vAt.y);
          float fails = vTall.y * (0.35 + 0.25 * sin(uTime * 2.6) * sin(uTime * 4.1));
          vec3 tone = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.12, 0.05), vTall.y);
          gl_FragColor = vec4(tone * near * vTall.z * (1.0 - fails) * uLevel, 1.0);
        }`,
    })
  );
  lit.frustumCulled = false;
  lit.renderOrder = 4;
  group.add(lit, line, paper);

  return {
    group,
    uniforms,
    /** Lights the lanterns whose records have just been sung, and the one pointed at. */
    glow(sung: Vector2[], time: number, pointed: number) {
      const level = flare.array as Float32Array;
      level.fill(0);
      for (const { x: record, y: when } of sung) {
        const age = time - when;
        if (record < 0 || age < 0 || age > 5) continue;
        const at = place[home[record]];
        level[at] = Math.max(level[at], Math.exp(-age * 1.5));
      }
      if (pointed >= 0) level[place[pointed]] = Math.max(level[place[pointed]], 0.6);
      flare.needsUpdate = true;
    },
    /** Marks the lanterns of the days a species was recorded on, brighter the more of it. */
    only(species: number) {
      const level = mine.array as Float32Array;
      all.forEach((l, k) => {
        const own = l.records.reduce((n, i) => n + (archive.sp[i] === species ? 1 : 0), 0);
        level[place[k]] = own ? 0.25 + 0.75 * Math.sqrt(own / l.records.length) : 0;
      });
      mine.needsUpdate = true;
    },
    dispose() {
      uniforms.uTones.value.dispose();
    },
  };
}
