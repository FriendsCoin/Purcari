/**
 * The choir, blown in clear glass. Every species is a vessel standing in the lake, as tall
 * as it was often heard, and its own voice is written into the wall: pitch upwards, time
 * round the glass, line over line like a ribbon wound up it. When a species sings its glass
 * turns like the barrel of a musical box, so that what is being heard goes by in front,
 * white-hot, and cools behind.
 */

import {
  BufferAttribute,
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  MathUtils,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import {
  FIGURE,
  SECTIONS,
  choirSeats,
  figureOf,
  heardOf,
  singerHeight,
  type Seat,
} from '../layouts';
import { hourColor } from '../theme';
import { traceOf } from '../held';
import { SWELL, recordingOf } from '../voices';
import { LAKE_MOON, moonlight, type World } from '../world';
import { blankPages, pageOf, writtenPages } from '../writing';
import { Choice } from './choice';
import { OUTSIDE } from './crystal';
import { CHANTS } from './harp';
import { hazeUniforms } from './haze';

const WHITE = new Color(1, 1, 1);

/** Records to a turn of the ribbon, on a glass tall enough for more than one. */
const TURN = 42;
const LIP = 7;

/**
 * A tube of so many sides and steps with a rounded rim, to be given its shape by the shader:
 * how far round from the side that faces the eye, how high, and how far over the rim. The
 * far wall is first in it, so the near one is laid over it.
 */
function blank(around: number, up: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const at: number[] = [];
  const rows = up + LIP;
  for (let j = 0; j <= rows; j += 1)
    for (let i = 0; i <= around; i += 1)
      at.push((i / around) * 2 - 1, Math.min(1, j / up), Math.max(0, (j - up) / LIP));
  const sides = Array.from({ length: around }, (_, i) => i).sort(
    (a, b) => Math.abs(b + 0.5 - around / 2) - Math.abs(a + 0.5 - around / 2)
  );
  const index = sides.flatMap(i =>
    Array.from({ length: rows }, (_, j) => {
      const k = j * (around + 1) + i;
      return [k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1];
    }).flat()
  );
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

/** How the ribbon lies on a glass: where it starts, how high a line is, how many turns, how steep. */
export function ribbonOf(tall: number, many: number): [foot: number, line: number, turns: number] {
  const foot = Math.min(0.24, tall * 0.16);
  const room = tall - foot - Math.min(0.3, tall * 0.14);
  const turns = many / TURN;
  return turns < 1.6 ? [foot, Math.min(room, 2.3), 0] : [foot, room / (turns + 1), turns];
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

  const shape = Uint16Array.from(
    SECTIONS.flatMap((_, i) => [...figureOf(i)].map(r => DataUtils.toHalfFloat(r)))
  );
  const profile = new DataTexture(shape, FIGURE.steps, SECTIONS.length, RedFormat, HalfFloatType);
  profile.minFilter = LinearFilter;
  profile.magFilter = LinearFilter;
  profile.needsUpdate = true;

  const uniforms = {
    ...hazeUniforms(world),
    uZenith: { value: world.sky.zenith },
    uMid: { value: world.sky.mid },
    uMoon: { value: LAKE_MOON },
    /** What lights its edges: the moon, or the sky where the sun is coming. */
    uRim: { value: new Color(0.62, 0.76, 1) },
    uProfile: { value: profile },
    uWriting: { value: blankPages() },
    /** Whether the writing is there. */
    uWritten: { value: 0 },
    uChant: { value: chant },
    uSwell: { value: swell },
    uBaton: { value: new Vector4() },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    /** The one species being looked at, or −1. */
    uOnly: { value: new Choice() },
  };
  let gone = false;
  writtenPages().then(
    pages => {
      if (gone) return pages.dispose();
      uniforms.uWriting.value.dispose();
      uniforms.uWriting.value = pages;
      uniforms.uWritten.value = 1;
    },
    () => undefined
  );

  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    defines: fine ? { FINE: 1 } : {},
    vertexShader: /* glsl */ `
      attribute vec4 aSeat;   // x, z, height, girth
      attribute vec4 aWho;    // species, row of the profile, seed, seconds of its phrase
      attribute vec4 aRibbon; // foot, line, turns, page
      attribute vec3 aTone;
      uniform sampler2D uProfile;
      uniform vec2 uChant[${CHANTS}];
      ${SWELL}
      uniform vec4 uBaton;
      uniform float uLevel, uTime;
      varying vec3 vW, vN, vTone;
      varying vec4 vAt;      // how far round the glass, height, its whole height, over the rim
      varying vec4 vSing;    // since it began, how loud, the hand, the species
      varying vec4 vRibbon;
      varying vec3 vGrown;   // how much of it is out of the water, its phrase, its girth
      float wide(float t){ return texture2D(uProfile, vec2((t * ${(FIGURE.steps - 1).toFixed(1)} + 0.5) / ${FIGURE.steps.toFixed(1)}, aWho.y)).r; }
      void main(){
        float t = position.y, tall = aSeat.z, y = t * tall;
        vec2 gap = aSeat.xy - uBaton.xz;
        float lifted = exp(-dot(gap, gap) / 5.0) * uBaton.w;
        // Since it last began to sing.
        float age = 1e3;
        for (int i = 0; i < ${CHANTS}; i++)
          if (abs(aWho.x - uChant[i].x) < 0.5 && uTime >= uChant[i].y) age = min(age, uTime - uChant[i].y);
        float loud = swell(aWho.x, age);

        const float E = 0.012;
        float hi = min(t + E, 1.0), lo = max(t - E, 0.0);
        float r = wide(t) * aSeat.w;
        float slope = (wide(hi) - wide(lo)) * aSeat.w / ((hi - lo) * tall);
        float breath = 1.0 + 0.05 * loud + 0.02 * lifted;
        r *= breath;
        // The rim is a round of glass as thick as a finger.
        float over = position.z * 4.4, lip = min(0.085, 0.03 + tall * 0.008);
        vec2 out2 = position.z > 0.0 ? vec2(cos(over), sin(over)) : normalize(vec2(1.0, -slope));
        if (position.z > 0.0) { r += lip * (out2.x - 1.0); y += lip * out2.y; }

        // They come up out of the water one after another.
        float up = smoothstep(0.0, 0.55, uLevel * 1.45 - aWho.z * 0.45);
        // Its near side is always the side towards the eye; glass is round, so nobody sees it turn.
        vec3 stands = (modelMatrix * vec4(aSeat.x, 0.0, aSeat.y, 1.0)).xyz;
        vec2 f = normalize(cameraPosition.xz - stands.xz);
        vec2 side = vec2(f.y, -f.x);
        float a = position.x * 3.14159265;
        vec2 round2 = f * cos(a) + side * sin(a);
        vec3 p = vec3(aSeat.x + round2.x * r, y - (1.0 - up) * (tall + 0.4), aSeat.y + round2.y * r);
        vN = vec3(round2.x * out2.x, out2.y, round2.y * out2.x);
        vAt = vec4(position.x * 0.5, y, tall, position.z);
        vSing = vec4(age, loud, lifted, aWho.x);
        vRibbon = aRibbon;
        vGrown = vec3(smoothstep(0.35 + 0.25 * aWho.z, 1.0, uLevel), aWho.w, aSeat.w);
        vTone = aTone;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uWriting;
      uniform vec4 uBaton;
      uniform vec2 uOnly;
      uniform vec3 uRim;
      uniform float uLevel, uTime, uWritten;
      ${OUTSIDE}
      varying vec3 vW, vN, vTone;
      varying vec4 vAt, vSing, vRibbon;
      varying vec3 vGrown;
      void main(){
        if (vW.y < 0.0) discard;
        vec3 n = normalize(vN), d = normalize(vW - cameraPosition);
        float away = dot(n, d);
        // The far wall is seen from the inside.
        float inside = step(0.0, away);
        n *= 1.0 - 2.0 * inside;

        // ------------------------------------------------ what is written on it
        float age = vSing.x, phrase = vGrown.y, seed = fract(vSing.w * 0.618);
        // At rest it sways. Singing, it turns so that what is heard is in front, and goes on
        // round to where it was.
        float rest = 0.25 + 0.045 * sin(uTime * 0.27 + seed * 40.0);
        float turned = age < phrase
          ? mix(rest, age / phrase, smoothstep(0.0, 0.45, age))
          : 1.0 + rest * smoothstep(phrase, phrase + 2.2, age);
        float u = vAt.x + turned;
        float along = fract(u);
        float climbs = step(0.5, vRibbon.z);
        float q = (vAt.y - vRibbon.x) / vRibbon.y;
        vec2 dx = vec2(dFdx(vAt.x), dFdx(q)), dy = vec2(dFdy(vAt.x), dFdy(q));
        dx.y -= climbs * dx.x; dy.y -= climbs * dy.x;
        q -= climbs * along;
        float row = floor(q), v = (q - row - 0.06) / 0.88;
        float k = row + along;
        float last = max(vRibbon.z, 1.0);
        float drawn = vGrown.x * uWritten * step(-0.5, vRibbon.w);
        // It is written from the foot up, and the end of it is still hot.
        float front = drawn * (last + 0.3) - k;
        float on = drawn * step(0.0, k) * step(k, last) * step(0.0, v) * step(v, 1.0) * step(vAt.w, 0.0) * smoothstep(0.0, 0.06, front);
        float ink = 0.0, halo = 0.0;
        vec3 page = vec3(along, clamp(v, 0.0, 1.0), vRibbon.w);
        if (drawn > 0.0) {
          ink = textureGrad(uWriting, page, dx, dy).r * on;
          halo = textureGrad(uWriting, page, dx * 5.0 + vec2(0.02, 0.0), dy * 5.0 + vec2(0.0, 0.05)).r * on;
          #ifdef FINE
          // The thread stands out of the wall and catches the light on its shoulder.
          vec2 step2 = vec2(1.0 / 256.0, 1.0 / 96.0) * 1.5;
          float right = textureGrad(uWriting, page + vec3(step2.x, 0.0, 0.0), dx, dy).r;
          float above = textureGrad(uWriting, page + vec3(0.0, step2.y, 0.0), dx, dy).r;
          vec3 east = normalize(vec3(-n.z, 0.0, n.x));
          n = normalize(n - on * (1.0 - inside) * 0.5 * ((right - ink) * -east + (above - ink) * vec3(0.0, 1.0, 0.0)));
          #endif
        }

        // ------------------------------------------------ how hot it is
        float since = age - along * phrase;
        float sings = smoothstep(0.0, 0.2, age) * smoothstep(phrase + 3.0, phrase, age);
        float head = sings * exp(-since * since * 260.0);
        float cooling = sings * step(0.0, since) * exp(-max(since, 0.0) * 1.5);
        float heat = 0.95 + 0.15 * sin(uTime * 0.8 + seed * 30.0 + k * 1.7);
        heat *= mix(1.0, 0.45, sings);
        heat += 3.2 * head + 1.5 * cooling + 0.9 * vSing.z + 1.6 * exp(-max(front, 0.0) * 2.6) * (1.0 - smoothstep(0.9, 1.0, vGrown.x));
        // While someone leads, the rest hold back.
        float sung = vSing.y;
        heat *= mix(1.0, 0.45 + 0.55 * max(vSing.z, sings), uBaton.w);
        // With one species in hand it alone is alight, however quiet a singer it is.
        float mine = abs(uOnly.x - vSing.w) < 0.5 ? 1.7 : 0.12;
        float told = mix(1.0, mine, uOnly.y);
        heat *= told;
        vec3 tone = vTone, deep = tone * tone * 1.15;
        vec3 gold = mix(tone, vec3(1.0, 0.94, 0.84), clamp(0.18 + 0.34 * heat, 0.0, 0.85));
        vec3 glow = gold * ink * (0.9 + ink * 1.5) * heat + deep * halo * (1.1 * heat + 0.03);
        // The far side comes through the glass, dimmer.
        glow *= 1.0 - 0.7 * inside;

        // ------------------------------------------------ the glass
        float nv = clamp(-dot(n, d), 0.0, 1.0);
        float edge = 1.0 - nv;
        float fresnel = 0.03 + 0.9 * edge * edge * edge * edge * edge;
        // A thin wall is hardly there until it is looked along.
        float wall = 1.0 - exp(-0.055 / max(nv, 0.03));
        float lip = smoothstep(0.0, 0.15, vAt.w);
        vec3 r = reflect(d, n);
        vec3 c = shine(r) * fresnel * mix(1.15, 0.5, inside);
        // Looked along, it is deep clear water-green glass with the night in it.
        c += around(normalize(vec3(d.x, abs(d.y) + 0.12, d.z))) * vec3(0.72, 0.95, 1.08) * wall * 0.75;
        c += uRim * edge * edge * edge * 0.16 * (1.0 - 0.5 * inside);
        // Moonlight down the length of it, as on any bottle: a broad soft one and a thin one.
        float round2 = vAt.x * 6.2832, share = vAt.y / vAt.z;
        float lean = 0.1 * sin(seed * 50.0), broad = (round2 + 0.74 + lean) / 0.085, thin = (round2 - 0.98 + lean) / 0.03;
        float ends = smoothstep(0.03, 0.2, share) * smoothstep(1.0, 0.8, share);
        float streak = exp(-broad * broad) * (0.5 + 0.5 * sin(vAt.y * 0.9 + seed * 20.0) * sin(vAt.y * 0.37 + seed * 9.0)) + 0.55 * exp(-thin * thin);
        c += mix(uRim, vec3(1.0), 0.5) * streak * ends * 0.42 * (1.0 - inside);
        float behind = max(dot(d, uMoon), 0.0);
        c += uRim * edge * edge * edge * 0.7 * behind * behind * behind * behind;
        #ifdef FINE
        // The skin of a blown bubble.
        c += (0.5 + 0.5 * cos(6.2832 * (nv * 1.3 + vAt.y * 0.07 + seed + vec3(0.0, 0.33, 0.67)))) * edge * edge * 0.055;
        #endif
        // The rim: a round rod of glass full of what is round it, and of the light below.
        c += lip * (uRim * 0.74 * (0.16 + 0.5 * pow(max(n.y, 0.0), 3.0)) + tone * 0.3 * told * (0.5 + 1.6 * sung));

        // The light of the writing hangs in the glass, most of all low down in a small one.
        // Sung, it fills the middle of the glass, and least of it near the rim.
        float full = sung * (0.05 * nv + 0.17 * nv * nv * nv) * (1.0 - 0.55 * share) * (0.8 + 0.2 * sin(vAt.y * 2.2 - uTime * 5.0));
        float air = 0.012 * (0.35 + nv) + 0.11 * exp(-vAt.y * 1.3) * nv + full;
        c += deep * air * told * mix(1.0, 0.5, inside) * vGrown.x;
        c += glow;

        // Wet at the waterline, where its light meets its own reflection.
        float wet = exp(-vAt.y * 9.0);
        c += (tone * 0.35 * told + uRim * 0.24) * wet * (0.4 + 0.6 * edge);
        float alpha = clamp(0.045 + wall * 0.62 + fresnel * 0.6 + lip * 0.3 + min(ink * 0.55, 0.5), 0.0, 0.96);
        gl_FragColor = vec4(min(c, vec3(3.2)), alpha);
      }`,
  });

  // The few loud ones are seen close; the many quiet ones are lights on the water.
  const make = (own: Seat[], around: number, up: number, first: number) => {
    const g = blank(around, up);
    const rows = { aSeat: 4, aWho: 4, aRibbon: 4, aTone: 3 };
    const data = Object.entries(rows).map(([name, size]) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(own.length * size), size);
      g.setAttribute(name, attribute);
      return attribute.array;
    });
    const c = new Color();
    own.forEach((s, i) => {
      const many = heardOf(s.species);
      const tall = singerHeight(s.species);
      data[0].set([s.x, s.z, tall, FIGURE.girth(many)], i * 4);
      data[1].set(
        [
          s.species.id,
          (s.section + 0.5) / SECTIONS.length,
          (s.species.id * 0.618) % 1,
          recordingOf(s.species.sci)?.seconds ?? 2,
        ],
        i * 4
      );
      data[2].set([...ribbonOf(tall, many), pageOf(s.species.sci)], i * 4);
      // The light in the glass is the light of the hour it sings at most.
      hourColor(traceOf(archive, s.species.id).loud + 0.1, c);
      data[3].set([c.r, c.g, c.b], i * 3);
    });
    g.instanceCount = own.length;
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    // Over the water and the mist on it, under the birds.
    mesh.renderOrder = first;
    group.add(mesh);
  };
  make(
    seats.filter(s => heardOf(s.species) < 20),
    fine ? 32 : 20,
    fine ? 14 : 8,
    4
  );
  make(
    seats.filter(s => heardOf(s.species) >= 20),
    fine ? 64 : 36,
    fine ? 60 : 32,
    4.01
  );

  const cool = new Color(0.62, 0.76, 1);
  return {
    group,
    uniforms,
    /** With little moon and the day coming the glass takes the colour of the low sky. */
    lit: () => {
      const { horizon } = world.sky;
      const top = Math.max(horizon.r, horizon.g, horizon.b, 1e-3);
      const warm =
        Math.max(0, 1 - moonlight(world)) * MathUtils.smoothstep(world.sky.elevation, -11, -7);
      uniforms.uRim.value
        .copy(horizon)
        .multiplyScalar(0.9 / top)
        .lerp(WHITE, 0.3)
        .lerp(cool, 1 - warm);
    },
    dispose: () => {
      gone = true;
      profile.dispose();
      uniforms.uWriting.value.dispose();
    },
  };
}
