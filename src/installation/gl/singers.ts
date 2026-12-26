/**
 * The choir, turned in glass. Every species is a figure on the lake: as tall as it was
 * heard often, and as wide at each height as it sang at that hour, from the small hours
 * at the foot to the next night at the top. A lark is a bell, an owl is all head.
 * They are solid, with a core in the colours of the hours cased in clear glass, so the
 * night outside hangs in the casing upside down and the core fills it from edge to edge.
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
import { OUTSIDE } from './crystal';
import { hazeUniforms } from './haze';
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
      varying vec3 vSing; // where the voice is, the hand, the species
      varying vec4 vStand; // its axis, its height as drawn now, its girth
      varying float vRow;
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
        float breath = 1.0 + 0.02 * sin(uTime * 0.9 + aWho.z * 40.0 + t * 3.0) + 0.14 * voiced + 0.06 * lifted;
        r *= breath;
        // They come up out of the water one after another.
        float up = smoothstep(0.0, 0.55, uLevel * 1.45 - aWho.z * 0.45);
        vec3 p = vec3(aSeat.x + position.x * r, y - (1.0 - up) * (tall + 0.4), aSeat.y + position.z * r);
        vN = normalize(vec3(position.x, -slope, position.z));
        vAt = vec4(t, r, p.y, wide(t));
        vSing = vec3(max(voiced, 0.55 * held), lifted, aWho.x);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vStand = vec4((modelMatrix * vec4(aSeat.x, 0.0, aSeat.y, 1.0)).xz, tall, aSeat.w * breath);
        vRow = aWho.y;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHours, uProfile;
      uniform vec4 uBaton;
      uniform vec2 uOnly;
      uniform float uLevel, uTime;
      ${OUTSIDE}
      varying vec3 vW, vN;
      varying vec4 vAt;
      varying vec3 vSing;
      varying vec4 vStand;
      varying float vRow;
      const float GLASS = 1.46;
      float wide(float t){ return texture2D(uProfile, vec2((clamp(t, 0.0, 1.0) * ${(FIGURE.steps - 1).toFixed(1)} + 0.5) / ${FIGURE.steps.toFixed(1)}, vRow)).r; }
      void main(){
        if (vAt.z < 0.0) discard;
        vec3 n = normalize(vN), d = normalize(vW - cameraPosition);
        // One turned ring for every record, while there are pixels to show them.
        float turn = vAt.z / ${CHOIR_STEP.toFixed(3)};
        float seen = 1.0 - smoothstep(0.12, 0.4, fwidth(turn));
        float groove = sin(turn * 6.28318) * seen;
        n = normalize(n + vec3(0.0, groove * 0.07, 0.0));
        float nv = clamp(-dot(n, d), 0.0, 1.0);
        float fresnel = 0.04 + 0.9 * pow(1.0 - nv, 4.0);

        // Into the solid glass and across it to the far wall: in plan it is a circle.
        vec3 bent = refract(d, n, 1.0 / GLASS);
        vec2 in2 = vW.xz - vStand.xy;
        float run = max(dot(bent.xz, bent.xz), 1e-3);
        float chord = clamp(-2.0 * dot(in2, bent.xz) / run, 0.0, 8.0 * vAt.y);
        float mid = clamp(vAt.x + bent.y * chord * 0.5 / vStand.z, 0.0, 1.0);
        float end = clamp(vAt.x + bent.y * chord / vStand.z, 0.0, 1.0);
        vec2 out2 = in2 + bent.xz * chord;
        const float E = 0.012;
        float lean = (wide(end + E) - wide(end - E)) * vStand.w / (2.0 * E * vStand.z);
        vec3 far = normalize(vec3(out2 / max(length(out2), 1e-3), -lean).xzy);
        vec3 gone = refract(bent, -far, GLASS);
        if (dot(gone, gone) < 0.5) gone = reflect(bent, -far);
        // The casing is nearly clear: a breath of blue where there is much of it.
        vec3 c = around(gone) * exp(-chord * vec3(0.16, 0.09, 0.05)) * (1.0 - fresnel);

        // How far from its axis the bent ray goes by, and so how much of the core it crosses.
        float off = abs(in2.x * bent.z - in2.y * bent.x) / sqrt(run);
        float core = wide(mid) * vStand.w * 0.43;
        float share = clamp(1.0 - off / max(core, 1e-3), 0.0, 1.0);
        float deep = sqrt(share * (2.0 - share));
        float loud = wide(mid);
        vec3 tone = texture2D(uHours, vec2(mid, 0.5)).rgb;
        float sung = vSing.x, hand = vSing.y;
        float power = (0.22 + 0.78 * loud) * (0.92 + 0.08 * sin(uTime * 1.7 + vSing.z * 5.0)) + 2.4 * sung + 0.8 * hand;
        // While someone leads, the rest hold back.
        power *= mix(1.0, 0.45 + 0.55 * max(hand, sung), uBaton.w);
        // With one species in hand it alone is alight, however quiet a singer it is.
        power = mix(power, abs(uOnly.x - vSing.z) < 0.5 ? power * 1.6 + 1.5 : power * 0.14, uOnly.y);
        // Coloured glass takes the night out of the light and puts its own hour in.
        float body = smoothstep(0.0, 0.12, share);
        vec3 deepTone = tone * tone;
        c *= mix(vec3(1.0), deepTone * 0.7, body * 0.85);
        c += (deepTone * 0.7 + tone * 0.1) * body * power * (0.16 + 0.84 * deep * deep * deep) * (1.0 + 0.22 * groove);
        // Its heart, where a loud hour is nearly white.
        c += mix(tone, vec3(1.0, 0.93, 0.8), 0.6) * power * pow(share, 7.0) * (0.3 + 0.75 * loud);
        // The skin of the core catches a line of light.
        c += tone * smoothstep(0.0, 0.05, share) * smoothstep(0.17, 0.06, share) * 0.2 * min(power, 1.4);
        // Its light goes out through the casing, and most of it stays at the outer wall.
        c += tone * power * (1.0 - body) * (0.05 + 0.3 * pow(1.0 - nv, 2.0));

        // What lies on the outside: the sky, the moon, two tall lights of the shore.
        vec3 r = reflect(d, n);
        c += shine(r) * fresnel * 1.25;
        float moon = max(dot(r, normalize(uMoon + vec3(-0.75, 0.5, 1.7))), 0.0);
        c += vec3(0.9, 0.95, 1.0) * (pow(moon, 420.0) * 1.3 + pow(moon, 40.0) * 0.07);
        // The moon behind it burns in the edge.
        float back = max(dot(d, uMoon), 0.0);
        c += vec3(0.62, 0.74, 1.0) * pow(1.0 - nv, 3.0) * (0.05 + 0.5 * pow(back, 4.0));

        // Wet at the waterline.
        c *= mix(1.5, 1.0, smoothstep(0.0, 0.1, vAt.z));
        gl_FragColor = vec4(min(c, vec3(2.6)), 0.985);
      }`,
  });

  // The few loud ones are seen close; the many quiet ones are beads.
  for (const [own, around, up] of [
    [seats.filter(s => heardOf(s.species) < 20), fine ? 18 : 12, 24],
    [seats.filter(s => heardOf(s.species) >= 20), fine ? 44 : 26, fine ? 96 : 60],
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
