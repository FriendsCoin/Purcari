/**
 * The choir, turned in glass. Every species is a figure on the lake: as tall as it was
 * heard often, and as wide at each height as it sang at that hour, from the small hours
 * at the foot to the next night at the top. A lark is a bell, an owl is all head.
 * One of them singing lights up from the water to the crown.
 */

import {
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  BufferAttribute,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { CHOIR_STEP, FIGURE, choirSeats, figureOf, heardOf, singerHeight } from '../layouts';
import { hourColor } from '../theme';
import { SWELL } from '../voices';
import { LAKE_MOON, type World } from '../world';
import { CHANTS } from './harp';
import { HAZE, hazeUniforms } from './haze';
import { Choice } from './choice';

/** A tube of so many sides and steps, to be given its shape by the shader. */
function blank(around: number, up: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= up; j += 1)
    for (let i = 0; i <= around; i += 1) {
      const a = (i / around) * Math.PI * 2;
      at.push(Math.cos(a), j / up, Math.sin(a));
      if (i < around && j < up) {
        const k = j * (around + 1) + i;
        index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
      }
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

export function buildSingers(
  archive: Archive,
  world: World,
  chant: Vector2[],
  swell: DataTexture,
  fine: boolean
) {
  const group = new Group();
  // Farthest first: glass in front has to be laid over the glass behind it.
  const seats = [...choirSeats(archive).seats.values()]
    .filter(s => heardOf(s.species) > 0)
    .sort((a, b) => a.z - b.z);

  const shape = new Uint16Array(FIGURE.steps * seats.length);
  seats.forEach((s, row) =>
    figureOf(archive, s.species).forEach((r, k) => {
      shape[row * FIGURE.steps + k] = DataUtils.toHalfFloat(r);
    })
  );
  const profile = new DataTexture(shape, FIGURE.steps, seats.length, RedFormat, HalfFloatType);
  profile.minFilter = LinearFilter;
  profile.magFilter = LinearFilter;
  profile.needsUpdate = true;

  // The light in the glass is the light of the hour.
  const bands = new Uint8Array(96 * 4);
  const c = new Color();
  for (let k = 0; k < 96; k += 1) {
    hourColor((FIGURE.dawn + ((k + 0.5) / 96) * 24) % 24, c);
    bands.set([c.r * 255, c.g * 255, c.b * 255, 255], k * 4);
  }
  const hours = new DataTexture(bands, 96, 1, RGBAFormat, UnsignedByteType);
  hours.minFilter = LinearFilter;
  hours.magFilter = LinearFilter;
  hours.needsUpdate = true;

  const uniforms = {
    ...hazeUniforms(world),
    uZenith: { value: world.sky.zenith },
    uMid: { value: world.sky.mid },
    uMoon: { value: LAKE_MOON },
    uProfile: { value: profile },
    uHours: { value: hours },
    uChant: { value: chant },
    uSwell: { value: swell },
    uBaton: { value: new Vector4() },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    /** The one species being looked at, or −1. */
    uOnly: { value: new Choice() },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aSeat; // x, z, height, girth
      attribute vec3 aWho;  // species, row of the profile, seed
      uniform sampler2D uProfile;
      uniform vec2 uChant[${CHANTS}];
      ${SWELL}
      uniform vec4 uBaton;
      uniform float uLevel, uTime;
      varying vec3 vW, vN;
      varying vec4 vAt;   // share of the height, radius, height, how loud the hour is
      varying vec3 vSing; // where the voice is, the hand, seed
      float wide(float t){ return texture2D(uProfile, vec2((t * ${(FIGURE.steps - 1).toFixed(1)} + 0.5) / ${FIGURE.steps.toFixed(1)}, aWho.y)).r; }
      void main(){
        float t = position.y, tall = aSeat.z, y = t * tall;
        vec2 gap = aSeat.xy - uBaton.xz;
        float lifted = exp(-dot(gap, gap) / 5.0) * uBaton.w;
        float voiced = 0.0, held = 0.0;
        for (int i = 0; i < ${CHANTS}; i++) {
          if (abs(aWho.x - uChant[i].x) > 0.5) continue;
          float age = max(uTime - uChant[i].y, 0.0);
          // The phrase goes up the glass as it is heard, its first note foremost.
          float front = y - age * 9.0;
          voiced = max(voiced, max(swell(aWho.x, age - y / 9.0), 0.5 * exp(-front * front * 0.5 - age * 0.7)));
          // What it leaves behind goes on ringing for a while.
          held = max(held, smoothstep(0.6, -0.8, front) * exp(-age * 0.9));
        }
        const float E = 0.012;
        float r = wide(t) * aSeat.w;
        float slope = (wide(min(t + E, 1.0)) - wide(max(t - E, 0.0))) * aSeat.w / ((min(t + E, 1.0) - max(t - E, 0.0)) * tall);
        // Breath: a slow swell all the time, a quick one as the voice goes by.
        r *= 1.0 + 0.025 * sin(uTime * 0.9 + aWho.z * 40.0 + t * 3.0) + 0.3 * voiced + 0.08 * lifted;
        // They come up out of the water one after another.
        float up = smoothstep(0.0, 0.55, uLevel * 1.45 - aWho.z * 0.45);
        vec3 p = vec3(aSeat.x + position.x * r, y - (1.0 - up) * (tall + 0.4), aSeat.y + position.z * r);
        vN = normalize(vec3(position.x, -slope, position.z));
        vAt = vec4(t, r, p.y, wide(t));
        vSing = vec3(max(voiced, 0.55 * held), lifted, aWho.x);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHours;
      uniform vec3 uZenith, uMid, uMoon;
      uniform vec4 uBaton;
      uniform vec2 uOnly;
      uniform float uLevel, uTime;
      ${HAZE}
      varying vec3 vW, vN;
      varying vec4 vAt;
      varying vec3 vSing;
      vec3 sky(vec3 d){
        float h = abs(d.y);
        vec3 c = mix(haze(d), uMid, smoothstep(0.0, 0.24, h));
        c = mix(c, uZenith, smoothstep(0.14, 0.75, h));
        // The woods stand all the way round, darker than the air over them.
        return c * mix(0.35, 1.0, smoothstep(0.03, 0.11, h));
      }
      void main(){
        if (vAt.z < 0.0) discard;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        // One turned ring for every record, while there are pixels to show them.
        float turn = vAt.z / ${CHOIR_STEP.toFixed(3)};
        float seen = 1.0 - smoothstep(0.25, 0.6, fwidth(turn));
        float groove = sin(turn * 6.28318) * seen;
        n = normalize(n + vec3(0.0, groove * 0.22, 0.0));
        float nv = clamp(dot(n, v), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - nv, 4.0);

        // Solid glass draws whatever is on its axis wide: a thread of light fills half of it.
        vec2 nh = normalize(vN.xz + 1e-5), vh = normalize(v.xz + 1e-5);
        float off = abs(nh.x * vh.y - nh.y * vh.x);
        float loud = vAt.w;
        vec3 tone = texture2D(uHours, vec2(vAt.x, 0.5)).rgb;
        float sung = vSing.x, hand = vSing.y;
        float power = (0.3 + 0.7 * loud) * (0.85 + 0.08 * sin(uTime * 1.7 + vSing.z * 5.0)) + 2.6 * sung + 0.9 * hand;
        // While someone leads, the rest hold back.
        power *= mix(1.0, 0.45 + 0.55 * max(hand, sung), uBaton.w);
        power *= mix(1.0, abs(uOnly.x - vSing.z) < 0.5 ? 1.5 : 0.18, uOnly.y);
        float thread = exp(-off * off * mix(11.0, 4.5, clamp(sung + 0.4 * hand, 0.0, 1.0)));
        float body = sqrt(max(1.0 - off * off, 0.0));
        vec3 light = tone * tone * 0.7 + tone * 0.45;
        vec3 c = light * power * (0.62 * thread + 0.16 * body);
        // At the heart of a loud hour it is nearly white.
        c += vec3(1.0, 0.93, 0.82) * power * pow(thread, 5.0) * (0.12 + 0.3 * loud);

        // What the outside does to it: the sky in the skin, the moon behind the edge.
        c += sky(reflect(-v, n)) * fresnel * 1.5;
        float back = max(dot(-v, uMoon), 0.0);
        c += vec3(0.62, 0.72, 0.95) * pow(1.0 - nv, 2.2) * (0.12 + 0.5 * pow(back, 3.0));
        float glint = pow(max(dot(reflect(-v, n), normalize(uMoon + vec3(-0.75, 0.5, 1.7))), 0.0), 90.0);
        c += vec3(0.9, 0.94, 1.0) * glint * 0.8;

        float cover = 0.4 + 0.5 * pow(1.0 - nv, 2.0) + 0.25 * thread * min(power, 1.0);
        // Wet at the waterline.
        float wet = smoothstep(0.0, 0.1, vAt.z);
        gl_FragColor = vec4(c * mix(1.6, 1.0, wet), clamp(cover, 0.0, 0.96));
      }`,
  });

  // The few loud ones are seen close; the many quiet ones are beads.
  for (const [own, around, up] of [
    [seats.filter(s => heardOf(s.species) < 20), 12, 22],
    [seats.filter(s => heardOf(s.species) >= 20), fine ? 30 : 22, fine ? 80 : 60],
  ] as const) {
    const g = blank(around, up);
    const seat = new Float32Array(own.length * 4);
    const who = new Float32Array(own.length * 3);
    own.forEach((s, i) => {
      seat.set([s.x, s.z, singerHeight(s.species), FIGURE.girth(heardOf(s.species))], i * 4);
      const row = (seats.indexOf(s) + 0.5) / seats.length;
      who.set([s.species.id, row, (s.species.id * 0.618) % 1], i * 3);
    });
    g.setAttribute('aSeat', new InstancedBufferAttribute(seat, 4));
    g.setAttribute('aWho', new InstancedBufferAttribute(who, 3));
    g.instanceCount = own.length;
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    // Over the water and the mist on it, under the birds.
    mesh.renderOrder = 4;
    group.add(mesh);
  }

  return {
    group,
    uniforms,
    dispose: () => {
      profile.dispose();
      hours.dispose();
    },
  };
}
