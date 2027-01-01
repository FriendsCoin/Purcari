/**
 * The species strung as a harp on an old vine: its neck follows the curve the counts make,
 * and a string for each species is as long as its records are many. The common ones stand
 * on the water; the rare half hangs as berries in the tendril the vine ends in. A string
 * that sings is seen as the wave it stands in, and its leaf lights up.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  type DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type Vector2,
} from 'three';
import type { Archive } from '../data';
import { stringHeight, tailAt } from '../layouts';
import { INK } from '../theme';
import { SWELL } from '../voices';
import { LAKE_MOON, type World } from '../world';
import { Choice } from './choice';
import { OUTSIDE } from './crystal';
import { hazeUniforms } from './haze';
import { growVine } from './vine';

/** Voices that can be sounding at the same time. */
export const CHANTS = 12;

/**
 * How far a string of the species has swung sideways at a height above its lower end,
 * and how wide the room is it swings in. A long string also sounds in parts, so the room
 * has waists in it.
 */
export const PLUCK = /* glsl */ `
  uniform vec2 uChant[${CHANTS}];
  ${SWELL}
  vec2 pluck(float species, float y, float tall, float now){
    float at = clamp(y / tall, 0.0, 1.0);
    float reach = min(0.8, 0.06 + tall * 0.048);
    float parts = 1.0 + step(2.4, tall) + step(7.0, tall);
    float first = sin(3.14159 * at), nth = sin(3.14159 * parts * at);
    vec2 sum = vec2(sin(now * 0.9 + species * 0.7) * 0.03 * first, 0.0);
    for (int i = 0; i < ${CHANTS}; i++) {
      if (abs(species - uChant[i].x) > 0.5) continue;
      float age = max(now - uChant[i].y, 0.0);
      // It shakes as its bird is heard, and rings on a little after.
      float dies = (0.85 * swell(species, age) + 0.35 * exp(-age * 1.35)) * smoothstep(0.0, 0.05, age) * reach;
      sum.x += dies * (0.6 * first * cos(age * 27.0) + 0.4 * nth * cos(age * 51.0));
      sum.y += dies * (0.42 * first + 0.58 * abs(nth));
    }
    return sum;
  }
`;

/** Voices sounding now, for the pieces that shine with them. */
const VOICED = /* glsl */ `
  float voiced(float species, float now){
    float voice = 0.0;
    for (int i = 0; i < ${CHANTS}; i++)
      if (abs(species - uChant[i].x) < 0.5) {
        float age = max(now - uChant[i].y, 0.0);
        voice = max(voice, max(swell(species, age), 0.6 * exp(-age * 1.1)));
      }
    return voice;
  }
`;

/** How far the harp has grown past a place along its vine: it comes up from the root to the eye. */
const GROWN = /* glsl */ `
  float grown(float place, float level){ return level * 1.12 - 0.05 - place; }
`;

/** One species in hand: its own part comes forward and the others step back. */
const OWN = /* glsl */ `
  float own(float species, vec2 only, float back){
    return mix(1.0, mix(back, 1.5, step(abs(species - only.x), 0.5)), only.y);
  }
`;

export function buildHarp(
  archive: Archive,
  world: World,
  chant: Vector2[],
  swell: DataTexture,
  fine: boolean
) {
  const group = new Group();
  const uniforms = {
    uLevel: { value: 0 },
    uTime: { value: 0 },
    uChant: { value: chant },
    uSwell: { value: swell },
    /** The one species being looked at, or −1. */
    uOnly: { value: new Choice() },
    /** World units a pixel covers at a distance of one. */
    uPixel: { value: 0.001 },
  };

  const n = archive.species.length;
  const vine = growVine(archive, fine);

  const foot = new Float32Array(n * 4);
  const who = new Float32Array(n * 4);
  archive.species.forEach((s, i) => {
    const [x, z, low] = tailAt(archive, s.id);
    foot.set([x, z, stringHeight(s), s.id], i * 4);
    who.set([s.doubtful ? 1 : 0, (i * 0.618) % 1, low, vine.place[s.id]], i * 4);
  });
  const g = new InstancedBufferGeometry();
  const STEPS = 28;
  const at: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= STEPS; k += 1) {
    at.push(-1, k / STEPS, 0, 1, k / STEPS, 0);
    if (k < STEPS) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aFoot', new InstancedBufferAttribute(foot, 4));
  g.setAttribute('aWho', new InstancedBufferAttribute(who, 4));
  g.setIndex(index);
  g.instanceCount = n;
  const strings = new Mesh(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { ...uniforms, uDoubt: { value: new Color(INK.doubt) } },
      vertexShader: /* glsl */ `
        attribute vec4 aFoot; // x, z, length, species
        attribute vec4 aWho; // doubtful, seed, lower end, place along the neck
        uniform vec2 uOnly;
        uniform float uTime, uPixel, uLevel;
        ${PLUCK}
        ${VOICED}
        ${GROWN}
        ${OWN}
        varying vec4 vS; // across, along, the string's share of the width, voice
        varying vec4 vWho; // doubtful, seed, gauge, length
        varying float vShow;
        void main(){
          float y = position.y * aFoot.z;
          vec2 swing = pluck(aFoot.w, y, aFoot.z, uTime);
          vec3 w = (modelMatrix * vec4(aFoot.x, aWho.z + y, aFoot.y, 1.0)).xyz;
          float d = distance(w, cameraPosition);
          // A string of many records is a bass string; one record is a hair.
          float gauge = sqrt(clamp((aFoot.z - 0.35) / 16.4, 0.0, 1.0));
          float hair = mix(0.036, 0.016, smoothstep(0.4, 2.0, aFoot.z));
          float half1 = max(hair + 0.1 * gauge, uPixel * d * 0.8);
          // A shaking string is seen as the whole room it shakes in.
          float wide = half1 + swing.y;
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          w += right * position.x * wide;
          vS = vec4(position.x, position.y, half1 / wide, voiced(aFoot.w, uTime));
          vWho = vec4(aWho.xy, gauge, aFoot.z);
          // The strings are strung in the order the neck is drawn.
          vShow = smoothstep(0.0, 0.05, grown(aWho.w, uLevel)) * own(aFoot.w, uOnly, 0.12);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uDoubt;
        uniform float uLevel, uTime;
        varying vec4 vS;
        varying vec4 vWho;
        varying float vShow;
        /** A round string seen side on: full in the middle, soft at its edges, one line of light. */
        float strand(float off){
          float x = abs(off);
          return (1.0 - smoothstep(0.3, 1.0, x)) * (0.72 + 0.5 * exp(-(off + 0.3) * (off + 0.3) * 30.0));
        }
        void main(){
          float own = max(vS.z, 0.001);
          float room = 1.0 - own;
          // Where the string is now, and where the eye still has it from a moment ago.
          float body = 0.0;
          for (int k = 0; k < 4; k++) {
            float where = room * sin(uTime * (21.0 + 6.0 * float(k)) + vWho.y * 40.0 + float(k) * 1.9);
            body += strand((vS.x - where) / own) * (k == 0 ? 0.52 : 0.16);
          }
          // It is slowest where it turns back, so the room it swings in is brightest at its walls.
          float walls = smoothstep(1.0, 0.92, abs(vS.x)) * (0.12 + 0.88 * vS.x * vS.x) * smoothstep(0.0, 0.5, room);
          vec3 metal = mix(vec3(0.93, 0.9, 0.82), vec3(1.0, 0.68, 0.38), vWho.z);
          vec3 c = mix(metal, uDoubt * 1.9, vWho.x);
          // A gleam goes up each string in its own time.
          float up = fract(uTime * 0.09 + vWho.y);
          float gleam = exp(-(vS.y - up * 1.4 + 0.2) * (vS.y - up * 1.4 + 0.2) * 49.0);
          // A thick string is seen whole; a hair only where the light is on it.
          float rest = mix(0.2, 0.05 + 0.13 * vWho.z, smoothstep(0.4, 1.8, vWho.w));
          float lit = body * (rest + 0.42 * gleam + 0.7 * vS.w) + walls * 0.6 * vS.w;
          gl_FragColor = vec4(c * lit * vShow * uLevel, 1.0);
        }`,
    })
  );
  strings.frustumCulled = false;
  strings.renderOrder = 8;
  group.add(strings);

  const night = {
    ...uniforms,
    ...hazeUniforms(world),
    uZenith: { value: world.sky.zenith },
    uMid: { value: world.sky.mid },
    uMoon: { value: LAKE_MOON },
  };
  /** Where the moon stands for what faces the view: its glints are drawn round to the front. */
  const KEY = 'normalize(uMoon + vec3(-0.75, 0.5, 1.7))';

  // The wood: bronze, black in its hollows, worn to gold on its ridges.
  const wood = new Mesh(
    vine.wood,
    new ShaderMaterial({
      transparent: true,
      uniforms: night,
      vertexShader: /* glsl */ `
        attribute vec4 aCarve; // relief 0–1, length along, place along the vine, light of the strings
        varying vec3 vN, vW;
        varying vec4 vCarve;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = mat3(modelMatrix) * normal;
          vCarve = aCarve;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOnly;
        uniform float uLevel, uTime;
        varying vec3 vN, vW;
        varying vec4 vCarve;
        ${OUTSIDE}
        ${GROWN}
        void main(){
          float past = grown(vCarve.z, uLevel);
          if (past < 0.0) discard;
          vec3 n = normalize(vN);
          vec3 d = normalize(vW - cameraPosition);
          float nv = max(dot(n, -d), 0.0);
          float ridge = smoothstep(0.35, 0.95, vCarve.x);
          vec3 metal = mix(vec3(0.17, 0.12, 0.085), vec3(1.0, 0.54, 0.19), 0.1 + 0.9 * ridge);
          float open = 0.25 + 0.75 * smoothstep(0.1, 0.8, vCarve.x);
          // Bronze gives the night back in its own colour.
          vec3 r = reflect(d, n);
          float edge = 1.0 - nv;
          vec3 c = metal * shine(r) * (0.6 + 0.9 * edge * edge * edge) * open;
          // The night's own light comes off the open water, from the left and before it.
          float fill = max(dot(n, normalize(vec3(-0.5, 0.5, 0.7))), 0.0);
          c += metal * vec3(0.84, 0.9, 1.0) * (0.06 + 0.42 * fill * fill) * open;
          float key = max(dot(r, ${KEY}), 0.0);
          // Along a sharp ridge the glint is finer than a pixel: it is spread out, not left to sparkle.
          vec3 bend = fwidth(n);
          float fine = 1.0 / (1.0 / 60.0 + 0.6 * min(dot(bend, bend), 1.0));
          c += metal * vec3(1.0, 0.95, 0.85) * (pow(key, fine) * fine * 0.02 + pow(key, 7.0) * 0.24) * open;
          // What the strings give, on the side that is turned to them.
          c += metal * vec3(1.0, 0.72, 0.46) * vCarve.w * 0.85 * open;
          // The moon behind it burns in the edge.
          float back = max(dot(d, uMoon), 0.0);
          c += vec3(0.58, 0.72, 1.0) * edge * edge * edge * (0.12 + 0.75 * back * back * back) * open;
          // The water throws its light up the foot of it.
          float wave = sin(vW.y * 3.1 - uTime * 1.3 + sin(vW.x * 2.0 + uTime * 0.7) * 1.4);
          c += metal * vec3(0.6, 0.75, 1.0) * 0.34 * wave * wave * wave * wave * smoothstep(5.5, 0.0, vW.y);
          // A gleam runs along the vine.
          float at = fract(uTime * 0.06) * 1.3 - 0.1 - vCarve.z;
          c += metal * vec3(1.0, 0.85, 0.6) * exp(-at * at * 260.0) * 0.55 * open;
          // While it grows, the end of it is alight.
          c += vec3(1.0, 0.7, 0.35) * 1.6 * exp(-past * 34.0) * (1.0 - smoothstep(0.9, 1.0, uLevel));
          c *= 0.5 * mix(1.0, 0.55, uOnly.y);
          // Wet at the waterline.
          c *= mix(1.5, 1.0, smoothstep(0.0, 0.3, vW.y));
          gl_FragColor = vec4(min(c, vec3(2.4)), smoothstep(0.0, 0.2, uLevel));
        }`,
    })
  );

  // The leaves: enamel between veins of gold, as thick glass as the night can come through.
  const leaves = new Mesh(
    vine.leaves,
    new ShaderMaterial({
      transparent: true,
      side: DoubleSide,
      uniforms: night,
      vertexShader: /* glsl */ `
        attribute vec2 aBlade; // from the stalk to the edge, angle from the midrib
        attribute vec4 aRoot; // where the blade begins, its size
        attribute vec4 aRib; // the midrib, the species
        attribute vec4 aCross; // across the blade, place along the vine
        attribute vec2 aLeaf; // seed, how it hangs in the air
        attribute vec3 aTint;
        uniform vec2 uOnly;
        uniform float uTime, uLevel;
        ${PLUCK}
        ${VOICED}
        ${GROWN}
        ${OWN}
        varying vec3 vN, vW, vTint;
        varying vec4 vBlade; // across, along, stalk to edge, angle
        varying vec4 vLit; // voice, own share, seed, enamel or bronze
        void main(){
          float voice = aRib.w < -0.5 ? 0.0 : voiced(aRib.w, uTime);
          // It opens a little after the vine has passed it.
          float open = smoothstep(0.0, 0.16, grown(aCross.w, uLevel) - 0.01);
          float phase = aLeaf.x * 6.283;
          float sway = aLeaf.y * (0.09 * sin(uTime * 0.8 + phase) + 0.05 * sin(uTime * 1.9 + phase * 2.3));
          sway += 0.12 * voice * sin(uTime * 23.0 + phase);
          vec3 m = aRib.xyz, x = aCross.xyz, z = cross(x, m);
          // It turns on its stalk: nodding, and rolling about its midrib.
          float nod = sway + (1.0 - open) * 1.5;
          vec3 m2 = m * cos(nod) + z * sin(nod);
          vec3 z2 = cross(x, m2);
          float roll = sway * 1.4 + 0.1 * sin(uTime * 0.53 + phase * 1.7);
          vec3 x2 = x * cos(roll) + z2 * sin(roll);
          z2 = cross(x2, m2);
          float size = aRoot.w * (0.12 + 0.88 * open);
          vec3 p = aRoot.xyz + (x2 * position.x + m2 * position.y + z2 * position.z) * size;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          vN = mat3(modelMatrix) * (x2 * normal.x + m2 * normal.y + z2 * normal.z);
          vTint = aTint;
          vBlade = vec4(position.xy, aBlade);
          vLit = vec4(voice, aRib.w < -0.5 ? mix(1.0, 0.35, uOnly.y) : own(aRib.w, uOnly, 0.22), aLeaf.x, step(-0.5, aRib.w));
          gl_Position = open < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uTime;
        varying vec3 vN, vW, vTint;
        varying vec4 vBlade;
        varying vec4 vLit;
        ${OUTSIDE}
        void main(){
          vec3 n = normalize(vN);
          vec3 d = normalize(vW - cameraPosition);
          if (dot(n, d) > 0.0) n = -n;
          // The veins: one down each lobe, and the finer ones that leave it.
          vec2 b = vec2(abs(vBlade.x), vBlade.y);
          float r = length(b), a = atan(b.x, b.y);
          float lobe = a < 0.46 ? 0.0 : a < 1.42 ? 0.92 : 1.92;
          float off = r * abs(sin(a - lobe)), down = r * cos(a - lobe);
          float px = fwidth(r) + 0.0004;
          float main1 = 1.0 - smoothstep(0.0, px * 1.4, off - 0.017 * (1.15 - r));
          float rung = abs(fract((down - off * 0.75) * 6.5) - 0.5) / 6.5;
          float side = (1.0 - smoothstep(0.0, px * 1.4, rung - 0.0045)) * smoothstep(0.1, 0.2, down);
          float rim = smoothstep(0.935, 0.965, vBlade.z);
          // From afar the gold is finer than a pixel, and would only bleach the enamel.
          float near = 1.0 - smoothstep(0.012, 0.045, px);
          float gold = max(max(main1 * (0.45 + 0.55 * near), rim * (0.5 + 0.5 * near)), side * 0.7 * near);
          // Enamel lies thin by the veins and thick between them, so it is deeper there.
          float deep = smoothstep(0.0, 0.09, off) * smoothstep(0.0, 0.03, rung) * smoothstep(1.0, 0.8, vBlade.z);
          vec3 glass = mix(vTint, vTint * vTint * 0.9, 0.7 * deep) * mix(0.5, 1.0, vLit.w);
          float nv = max(dot(n, -d), 0.0), edge = pow(1.0 - nv, 4.0);
          vec3 refl = reflect(d, n);
          float back = max(dot(d, uMoon), 0.0);
          float through = 0.2 + 0.55 * back * back + 0.35 * max(dot(-n, uMoon), 0.0);
          float fill = max(dot(n, normalize(vec3(-0.5, 0.5, 0.7))), 0.0);
          // Each is lit from its own stalk, like a lamp of coloured glass, and goes deep at its tips.
          float lamp = exp(-r * 2.3) * (0.85 + 0.15 * sin(uTime * 0.7 + vLit.z * 40.0)) * vLit.w;
          vec3 c = glass * mix(1.0, 0.55, vLit.w) * (through + 0.34 * fill + 0.1) * (0.72 + 0.5 * vLit.z);
          c += vTint * (0.5 + 0.5 * vTint) * lamp * 1.4;
          c += glass * vLit.x * (1.6 + 0.8 * (1.0 - r));
          c += shine(refl) * mix(vTint * 0.9, vec3(0.03 + 0.4 * edge), vLit.w);
          float key = max(dot(refl, ${KEY}), 0.0);
          c += vec3(1.0, 0.95, 0.86) * (pow(key, 130.0) * 0.8 + pow(key, 16.0) * 0.07);
          vec3 metal = vec3(1.0, 0.58, 0.22) * (mix(0.16, 0.05, vLit.w) + mix(0.45, 0.2, vLit.w) * fill + 0.5 * pow(key, 8.0) + 0.45 * edge + 0.25 * lamp + 0.8 * vLit.x);
          c = mix(c, metal, gold);
          gl_FragColor = vec4(min(c * 0.62 * vLit.y, vec3(2.4)), smoothstep(0.0, 0.2, uLevel));
        }`,
    })
  );

  // The rare ones: berries of glass, one for each record, each with a spark in it.
  const berries = new Mesh(
    vine.berries,
    new ShaderMaterial({
      transparent: true,
      uniforms: night,
      vertexShader: /* glsl */ `
        attribute vec4 aSpot; // where it hangs, its size
        attribute vec3 aBerry; // species, place along the vine, seed
        attribute vec3 aTint;
        uniform vec2 uOnly;
        uniform float uTime, uLevel;
        ${PLUCK}
        ${VOICED}
        ${GROWN}
        ${OWN}
        varying vec3 vN, vW, vTint;
        varying vec3 vLit;
        void main(){
          float voice = voiced(aBerry.x, uTime);
          float ripe = smoothstep(0.0, 0.1, grown(aBerry.y, uLevel) - 0.01);
          float phase = aBerry.x * 1.7;
          vec3 p = aSpot.xyz + position * aSpot.w * ripe * (1.0 + 0.25 * voice);
          // The bunch swings as one.
          p.x += 0.035 * sin(uTime * 0.9 + phase) + 0.06 * voice * sin(uTime * 21.0 + phase);
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          vN = position;
          vTint = aTint;
          vLit = vec3(voice, own(aBerry.x, uOnly, 0.16), aBerry.z);
          gl_Position = ripe < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uTime;
        varying vec3 vN, vW, vTint;
        varying vec3 vLit;
        ${OUTSIDE}
        void main(){
          vec3 n = normalize(vN);
          vec3 d = normalize(vW - cameraPosition);
          float nv = max(dot(n, -d), 0.0), edge = pow(1.0 - nv, 3.0);
          vec3 refl = reflect(d, n);
          // The moon comes in at the top and gathers on the far side, low down.
          float well = pow(max(dot(n, normalize(vec3(0.25, -0.7, 0.55))), 0.0), 3.0);
          float spark = pow(nv, 14.0) * (0.75 + 0.25 * sin(uTime * 1.4 + vLit.z * 6.283));
          vec3 c = vTint * (0.16 + 0.75 * well + 0.35 * edge);
          c += mix(vTint, vec3(1.0, 0.86, 0.62), 0.65) * spark * 0.9;
          c += vTint * vLit.x * 2.2;
          c += shine(refl) * (0.05 + 0.7 * edge);
          float key = max(dot(refl, ${KEY}), 0.0);
          c += vec3(1.0, 0.95, 0.86) * pow(key, 70.0) * 1.1;
          gl_FragColor = vec4(min(c * vLit.y, vec3(2.4)), smoothstep(0.0, 0.2, uLevel));
        }`,
    })
  );

  for (const [k, part] of [wood, leaves, berries].entries()) {
    part.frustumCulled = false;
    // Over the water and the mist on it, under its own strings.
    part.renderOrder = 4 + k;
    group.add(part);
  }
  return { group, uniforms };
}
