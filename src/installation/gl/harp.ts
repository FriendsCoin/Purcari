/**
 * The species strung as a harp: a column, a neck that is the curve the counts make, and a
 * string for each species, as long as its records are many. The common ones stand on the
 * water; the rare half hangs in the scroll the neck ends in. A string that sings is seen
 * as the wave it stands in.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  type DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Archive } from '../data';
import { HARP, harpTo, pegAt, scrollAt, stringHeight, tailAt } from '../layouts';
import { INK } from '../theme';
import { SWELL } from '../voices';
import { LAKE_MOON, type World } from '../world';
import { Choice } from './choice';
import { OUTSIDE } from './crystal';
import { hazeUniforms } from './haze';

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

/** The column in profile: radius at a height, from the water to the finial. */
function columnProfile(top: number): Vector2[] {
  const foot: [number, number][] = [
    [0, 0],
    [1.05, 0],
    [1.05, 0.22],
    [0.8, 0.36],
    [0.8, 0.5],
    [0.56, 0.74],
    [0.5, 1.05],
    [0.56, 1.3],
    [0.44, 1.5],
  ];
  const head: [number, number][] = [
    [0.33, -2.2],
    [0.42, -2.05],
    [0.33, -1.9],
    [0.36, -1.5],
    [0.6, -1.15],
    [0.66, -0.95],
    [0.5, -0.8],
    [0.72, -0.5],
    [0.78, -0.32],
    [0.52, -0.2],
    [0.34, -0.02],
    [0.22, 0.14],
    [0.3, 0.3],
    [0.33, 0.48],
    [0.22, 0.68],
    [0, 0.82],
  ];
  return [
    ...foot.map(([r, y]) => new Vector2(r, y)),
    ...head.map(([r, y]) => new Vector2(r, top + y)),
  ];
}

export function buildHarp(archive: Archive, world: World, chant: Vector2[], swell: DataTexture) {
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
  // The neck: off the column, through the top of every string, and on into the eye.
  const lead = 2;
  const [cx, cz] = harpTo(HARP.column);
  const tall = stringHeight(archive.species[0]);
  const through: Vector3[] = [
    new Vector3(cx, tall + 0.62, cz),
    new Vector3(...harpAt(HARP.column * 0.42, tall + 0.5)),
  ];
  archive.species.forEach(s => {
    const [u, v] = pegAt(archive, s.id);
    through.push(new Vector3(...harpAt(u, v)));
  });
  through.push(new Vector3(...harpAt(...scrollAt(1))));
  /** How far along the neck a string is fastened, 0–1: the neck is drawn in that order. */
  const along = (rank: number) => (rank + lead) / (through.length - 1);

  const foot = new Float32Array(n * 4);
  const who = new Float32Array(n * 4);
  archive.species.forEach((s, i) => {
    const [x, z, low] = tailAt(archive, s.id);
    foot.set([x, z, stringHeight(s), s.id], i * 4);
    who.set([s.doubtful ? 1 : 0, (i * 0.618) % 1, low, along(s.id)], i * 4);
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
          float voice = 0.0;
          for (int i = 0; i < ${CHANTS}; i++)
            if (abs(aFoot.w - uChant[i].x) < 0.5) {
              float age = max(uTime - uChant[i].y, 0.0);
              voice = max(voice, max(swell(aFoot.w, age), 0.6 * exp(-age * 1.1)));
            }
          vS = vec4(position.x, position.y, half1 / wide, voice);
          vWho = vec4(aWho.xy, gauge, aFoot.z);
          // The strings are strung in the order the neck is drawn.
          float strung = smoothstep(0.0, 0.05, uLevel * 1.24 - 0.14 - aWho.w);
          vShow = strung * mix(1.0, mix(0.12, 1.6, step(abs(aFoot.w - uOnly.x), 0.5)), uOnly.y);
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

  // The wood: gilt, dark against the night, lit by the moon behind it and by its own seam.
  const gilt = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    uniforms: {
      ...uniforms,
      ...hazeUniforms(world),
      uZenith: { value: world.sky.zenith },
      uMid: { value: world.sky.mid },
      uMoon: { value: LAKE_MOON },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCarve; // around 0–1, length along in world units, place along the neck
      varying vec3 vN, vW, vCarve;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vCarve = aCarve;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uOnly;
      uniform float uLevel, uTime;
      varying vec3 vN, vW, vCarve;
      ${OUTSIDE}
      void main(){
        // It is drawn from the foot of the column to the eye of the scroll.
        float drawn = smoothstep(0.0, 0.03, uLevel * 1.24 - 0.14 - vCarve.z);
        if (drawn < 0.02) discard;
        vec3 n = normalize(vN);
        vec3 d = normalize(vW - cameraPosition);
        if (dot(n, d) > 0.0) n = -n;
        // Carved: flutes that wind slowly round it.
        float wind = vCarve.x * (vCarve.z < 0.0 ? 9.0 : 3.0) + vCarve.y * 0.4;
        float flute = 0.5 + 0.5 * cos(wind * 6.28318);
        float groove = smoothstep(0.0, 0.5, flute);
        float nv = max(dot(n, -d), 0.0);
        vec3 gold = vec3(1.0, 0.66, 0.29);
        // Gilt gives the night back in its own colour.
        vec3 r = reflect(d, n);
        vec3 c = gold * shine(r) * (0.55 + 0.45 * pow(1.0 - nv, 5.0)) * (0.5 + 0.5 * groove);
        // What light the night has falls on it from the open water.
        float fill = max(dot(n, normalize(vec3(-0.4, 0.55, 0.74))), 0.0);
        c += gold * vec3(1.0, 0.86, 0.68) * (0.045 + 0.24 * fill * fill) * (0.3 + 0.7 * groove);
        float moon = max(dot(r, normalize(uMoon + vec3(-0.75, 0.5, 1.7))), 0.0);
        c += gold * (pow(moon, 90.0) * 0.5 + pow(moon, 12.0) * 0.06) * groove;
        // The moon behind it burns in the edge.
        float back = max(dot(d, uMoon), 0.0);
        c += vec3(0.62, 0.74, 1.0) * pow(1.0 - nv, 3.0) * (0.1 + 0.6 * pow(back, 4.0));
        // A seam of light runs along the face of it, and a gleam along the seam.
        float run = fract(uTime * 0.07);
        float gleam = exp(-(vCarve.z - run * 1.3 + 0.1) * (vCarve.z - run * 1.3 + 0.1) * 169.0);
        float seam = smoothstep(0.045, 0.0, abs(vCarve.x - 0.25)) * step(0.0, vCarve.z);
        c += vec3(1.0, 0.8, 0.52) * seam * (0.5 + 1.5 * gleam) * mix(1.0, 0.4, uOnly.y);
        c += gold * 0.1 * gleam * groove;
        // The eye of the scroll is a lamp.
        float lamp = step(0.995, vCarve.z);
        c += vec3(1.0, 0.84, 0.6) * lamp * (0.55 + 0.9 * pow(1.0 - nv, 3.0) + 0.25 * sin(uTime * 1.3));
        // Wet at the waterline.
        c *= mix(1.6, 1.0, smoothstep(0.0, 0.25, vW.y));
        gl_FragColor = vec4(min(c, vec3(2.4)), drawn * smoothstep(0.0, 0.2, uLevel));
      }`,
  });

  // The plane of the harp, and the way it faces.
  const [ax, az] = harpTo(0);
  const [bx, bz] = harpTo(1);
  const face = new Vector3(bx - ax, 0, bz - az).normalize().cross(new Vector3(0, 1, 0));
  const bend = new CatmullRomCurve3(through, false, 'centripetal');
  const FINE = 6;
  const AROUND = 10;
  const spine = bend.getPoints((through.length - 1) * FINE);
  const np: number[] = [];
  const nn: number[] = [];
  const nc: number[] = [];
  const ni: number[] = [];
  let run = 0;
  const side = new Vector3();
  const tangent = new Vector3();
  spine.forEach((p, i) => {
    const [a, b] = [spine[Math.max(0, i - 1)], spine[Math.min(spine.length - 1, i + 1)]];
    if (i > 0) run += p.distanceTo(a);
    tangent.subVectors(b, a).normalize();
    side.crossVectors(face, tangent).normalize();
    const share = i / (spine.length - 1);
    // Stout at the column, fine in the scroll; deeper in its own plane than it is thick.
    const girth = 0.1 + 0.27 * (1 - share) ** 1.4;
    const [deep, thick] = [girth * 1.2, girth * 0.78];
    for (let k = 0; k <= AROUND; k += 1) {
      const turn = (k / AROUND) * Math.PI * 2;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      np.push(
        p.x + side.x * c * deep + face.x * s * thick,
        p.y + side.y * c * deep + face.y * s * thick,
        p.z + side.z * c * deep + face.z * s * thick
      );
      const normal = new Vector3()
        .addScaledVector(side, c / deep)
        .addScaledVector(face, s / thick)
        .normalize();
      nn.push(normal.x, normal.y, normal.z);
      nc.push(k / AROUND, run, share);
    }
    if (i < spine.length - 1)
      for (let k = 0; k < AROUND; k += 1) {
        const [q, r] = [i * (AROUND + 1) + k, (i + 1) * (AROUND + 1) + k];
        ni.push(q, q + 1, r, q + 1, r + 1, r);
      }
  });
  const ng = new BufferGeometry();
  ng.setAttribute('position', new BufferAttribute(new Float32Array(np), 3));
  ng.setAttribute('normal', new BufferAttribute(new Float32Array(nn), 3));
  ng.setAttribute('aCarve', new BufferAttribute(new Float32Array(nc), 3));
  ng.setIndex(ni);
  const neck = new Mesh(ng, gilt);

  const crown = tall + HARP.crown;
  const cg = new LatheGeometry(columnProfile(crown), 28);
  const lathe = cg.getAttribute('position');
  const carve = new Float32Array(lathe.count * 3);
  const round = cg.getAttribute('uv');
  for (let i = 0; i < lathe.count; i += 1) {
    const y = lathe.getY(i);
    // It stands before the neck is drawn; the fluting is on the shaft alone.
    const shaft = y > 1.5 && y < crown - 2.2;
    carve.set([shaft ? round.getX(i) : 0, 0, -0.14 * (1 - y / (crown + 0.82))], i * 3);
  }
  cg.setAttribute('aCarve', new BufferAttribute(carve, 3));
  cg.translate(cx, 0, cz);
  const column = new Mesh(cg, gilt);

  // The eye of the scroll, where the neck comes to rest.
  const end = through[through.length - 1];
  const eg = new SphereGeometry(0.34, 20, 14);
  const ec = new Float32Array(eg.getAttribute('position').count * 3);
  for (let i = 0; i < ec.length; i += 3) ec.set([0, 0, 0.999], i);
  eg.setAttribute('aCarve', new BufferAttribute(ec, 3));
  eg.scale(1, 1, 0.7);
  eg.rotateY(Math.atan2(face.x, face.z));
  eg.translate(end.x, end.y, end.z);
  const eye = new Mesh(eg, gilt);

  for (const wood of [neck, column, eye]) {
    wood.frustumCulled = false;
    // Over the water and the mist on it, under its own strings.
    wood.renderOrder = 4;
    group.add(wood);
  }
  return { group, uniforms };
}

/** A place in the plane of the harp, in the world. */
function harpAt(u: number, v: number): [number, number, number] {
  const [x, z] = harpTo(u);
  return [x, v, z];
}
