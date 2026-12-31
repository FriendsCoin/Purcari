/**
 * The summer as a record standing in the lake: one groove wound out from the middle, a
 * turn a day, in the colour the sky had at every minute of it. Midnight is at the top,
 * as on the dial, so daylight lies low over the water and narrows as the turns come out
 * to August. The quarters of the moon hang down the midnight side.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  RGBAFormat,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { SEASON, moonAt, moons, tip } from '../layouts';
import { LAKE_PHASE, SAME, SYNODIC, fullAt } from '../moon';
import { skyAt } from '../world';
import { sizeToTarget } from './points';
import { Choice } from './choice';
import { PLATE, ROOM, faceOf, lipsOf } from './plate';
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

/** Where one month gives way to the next, days from the first. */
function gaps(archive: Archive) {
  const first = Date.parse(`${archive.meta.firstDay}T00:00:00Z`);
  const out: number[] = [];
  for (let d = 1; d < archive.meta.days; d += 1)
    if (new Date(first + d * 864e5).getUTCDate() === 1) out.push(d - 0.5);
  return out;
}

export function buildSpiral(archive: Archive, fine: boolean) {
  const group = new Group();
  const sky = skyTexture(archive);
  const lamp = lampTexture(archive);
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
  // The plate lies in its own frame, round its axis, and is tipped up whole.
  const plate = new Group();
  plate.rotation.x = SEASON.tilt;
  plate.position.y = SEASON.hub;
  group.add(plate);

  const COLOUR = /* glsl */ `
    uniform sampler2D uSky;
    uniform float uDays;
    /** The sky at an hour of a day, as deep as it looks through glass. */
    vec3 skyOf(float u, float day){
      vec3 c = texture2D(uSky, vec2(u, (day + 0.5) / uDays)).rgb;
      float l = dot(c, vec3(0.3, 0.55, 0.15));
      // Between blue and flame the sky passes through grey; here it passes through gold.
      float top = max(c.r, max(c.g, c.b));
      float chroma = (top - min(c.r, min(c.g, c.b))) / max(top, 1e-4);
      c = mix(c * vec3(1.22, 0.9, 0.56), c, smoothstep(0.12, 0.5, chroma));
      return max(mix(vec3(l), c, 1.65), 0.0);
    }
    /** Glass as it cools: white, then gold, then a red that goes out. */
    vec3 hot(float t){
      return vec3(1.0, 0.5, 0.16) * exp(-t * 0.55) * 1.3 + vec3(1.0, 0.86, 0.6) * exp(-t * 2.4) * 2.6 + vec3(0.5, 0.05, 0.01) * exp(-t * 0.2) * 0.5;
    }`;

  const face = new Mesh(
    faceOf(archive, fine),
    new ShaderMaterial({
      transparent: true,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aAt;
        uniform float uTime, uDays;
        varying vec3 vAt, vN, vL, vEye;
        void main(){
          vAt = aAt;
          vN = normal;
          vL = position;
          vec4 w = modelMatrix * vec4(position, 1.0);
          // The eye, in the frame of the plate: it is only ever turned and moved, never bent.
          vEye = (vec4(cameraPosition - w.xyz, 0.0) * modelMatrix).xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uLamp, uMine;
        uniform vec2 uPoint, uOnly, uNeedle, uSound;
        uniform vec4 uMoon;
        uniform float uLevel, uHead, uTime;
        uniform mat4 modelMatrix;
        varying vec3 vAt, vN, vL, vEye;
        const float INNER = ${SEASON.inner.toFixed(1)}, SPAN = ${(SEASON.outer - SEASON.inner).toFixed(1)};
        ${COLOUR}
        ${ROOM}
        float grain(float n){ return fract(sin(n * 91.7) * 4375.5453); }
        void main(){
          vec3 v = normalize(vEye);
          vec3 out1 = normalize(vec3(vL.x, 0.0, vL.z));
          float passed = vAt.y, s = passed - vAt.x;
          // The glass lies flat until the summer has been poured there; then it stands up in hills.
          float risen = smoothstep(0.0, 5.0, uHead - passed);
          vec3 flat1 = normalize(vec3(-out1.x * vL.y * 2.0 / length(vL.xz), 1.0, -out1.z * vL.y * 2.0 / length(vL.xz)));
          vec3 hill = normalize(mix(flat1, normalize(vN), risen));
          // One groove a day; they run together before they could shimmer.
          float w = fwidth(s);
          float blur = smoothstep(0.14, 0.34, w);
          float ply = 0.5 + 0.5 * cos(6.28318 * s);
          // The months are left smooth, as the gaps between the pieces on a record are.
          float day1 = floor(s + 0.5);
          float gap = 0.0;
          ${gaps(archive)
            .map(d => `gap = max(gap, 1.0 - smoothstep(0.3, 0.55 + w, abs(s - ${d.toFixed(1)})));`)
            .join('\n          ')}
          float cut = (1.0 - blur) * (1.0 - gap) * smoothstep(-0.6, -0.2, passed) * smoothstep(uDays + 0.4, uDays, passed);
          vec3 n = normalize(hill - out1 * sin(6.28318 * s) * 0.34 * cut);

          // ---- into the glass, down to where the colours lie
          vec3 in1 = refract(-v, normalize(mix(hill, n, 0.25)), 0.66);
          float deep = ${PLATE.deep.toFixed(2)} + vAt.z * ${SEASON.swell.toFixed(2)};
          vec3 at = vL + in1 * deep / max(-in1.y, 0.2);
          float r = length(at.xz);
          float u = fract(atan(at.z, at.x) / 6.28318 + 0.25);
          float groove = (r - INNER) / SPAN * uDays;
          float day = clamp(floor(groove - u + 0.5), 0.0, uDays - 1.0);
          vec3 c = skyOf(u, day);
          float lamp = texture2D(uLamp, vec2(0.5, (day + 0.5) / uDays)).r;
          float own1 = 0.5 + 0.5 * cos(6.28318 * (groove - u));
          float thread = mix(0.52 + 0.48 * own1, 0.76, blur);
          float high = vAt.z;
          float heard = step(uSound.x, day) * step(day, uSound.y);
          float filled = smoothstep(0.0, max(w, 0.04) * 1.5, uHead - groove) * smoothstep(-0.7, -0.2, groove);

          // Light goes round in it as in a galaxy: two arms, turning. The hours do not.
          float arm = 0.5 + 0.5 * cos(12.56637 * u - 7.0 * log(max(r, 1.0)) - uTime * 0.16);
          vec3 lit = c * thread * (0.13 + 0.2 * arm);
          // A day is as bright as it was full, so the turns stand apart as the tracks on a record do.
          lit *= mix(0.5, 1.5, lamp) * mix(0.8 + 0.4 * grain(day), 1.0, blur * 0.4);
          // The hills have a lit side and a shaded one: the light comes from up on the left.
          float slope = dot(hill - flat1, normalize(vec3(-0.6, 0.35, -0.72)));
          lit *= clamp(1.0 + 1.5 * slope, 0.3, 1.9);
          // Where something was recorded it is lit from within.
          lit += (c * 0.8 + vec3(0.16, 0.08, 0.03)) * high * high * (0.35 + 0.65 * thread) * (0.6 + 0.4 * clamp(1.0 + 1.5 * slope, 0.0, 2.0)) * 0.62;
          // Something is always on its way along the thread.
          float run = fract((groove - uTime * 0.35) / 9.0);
          lit += (c * 1.2 + 0.08) * exp(-(1.0 - run) * (1.0 - run) * 186.6) * thread * (0.15 + 0.6 * heard);
          float point = uPoint.y * step(abs(day - uPoint.x), 0.25);
          lit += (c * 1.5 + vec3(0.42, 0.36, 0.26)) * point * thread;

          // Of a species in hand only its own hours are left alight, the rest goes dark.
          if (uOnly.y > 0.002) {
            float own = texture2D(uMine, vec2(u, (day + 0.5) / uDays)).r;
            // A day is a hair's breadth here: its neighbours on both sides take some of its light.
            own = max(own, 0.42 * max(texture2D(uMine, vec2(u, (day - 0.5) / uDays)).r, texture2D(uMine, vec2(u, (day + 1.5) / uDays)).r));
            vec3 kept = lit * 0.2 + (c * 0.7 + vec3(1.0, 0.64, 0.26)) * own * (0.35 + 0.65 * thread) * 1.05;
            lit = mix(lit, kept, uOnly.y);
          }
          // A moon taken in the hand: the nights it stood like that stay alight, in its own
          // light, and the rest of the summer goes dark.
          if (uMoon.y > 0.002) {
            float under = fract(0.5 + (day + u - uMoon.w) / ${SYNODIC.toFixed(6)});
            float off = abs(fract(under - uMoon.x + 0.5) - 0.5);
            float same = 1.0 - smoothstep(uMoon.z * 0.85, uMoon.z * 1.1, off);
            float dark = texture2D(uSky, vec2(u, (day + 0.5) / uDays)).a;
            float full = 0.5 - 0.5 * cos(6.28318 * uMoon.x);
            vec3 silver = mix(vec3(0.2, 0.24, 0.42), vec3(0.78, 0.86, 1.0), full);
            vec3 kept = lit * 0.14 + (lit * 1.6 + silver * (0.2 + 0.8 * thread) * (0.5 + 1.1 * high)) * same * dark;
            lit = mix(lit, kept, uMoon.y);
          }
          // The needle: what it has played glows behind it for a turn, what is to come waits.
          float behind = uNeedle.x - (day + u);
          float tail = step(0.0, behind) * exp(-max(behind, 0.0) * 2.6);
          lit *= mix(1.0, behind < 0.0 ? 0.56 : 1.0, uNeedle.y);
          lit += (c * 1.3 + vec3(0.5, 0.42, 0.3)) * tail * thread * uNeedle.y * 0.85;
          vec2 off1 = vec2((groove - uNeedle.x) * SPAN / uDays, (fract(u - fract(uNeedle.x) + 0.5) - 0.5) * 6.28318 * r);
          lit += vec3(1.0, 0.9, 0.7) * exp(-dot(off1, off1) * 1.6) * uNeedle.y * 2.4;

          // ---- the pouring: behind the head it cools, before it the clear glass is warmed
          float pouring = step(uHead, uDays);
          float since = max(uHead - groove, 0.0), ahead = max(groove - uHead, 0.0);
          lit = lit * filled + hot(since) * filled * pouring * (0.6 + 0.4 * thread);
          lit += vec3(1.0, 0.36, 0.1) * exp(-ahead * 0.34) * (1.0 - filled) * pouring * 0.3;

          // ---- what its face gives back
          float facing = clamp(dot(n, v), 0.0, 1.0);
          float fresnel = 0.045 + 0.955 * pow(max(1.0 - facing, 0.0), 5.0);
          vec3 back = reflect(-v, n);
          // Where the face turns faster than the picture can follow, a glint would only flicker.
          float vary = length(fwidth(hill));
          vec3 seen = min(room(normalize((modelMatrix * vec4(back, 0.0)).xyz)), 3.0);
          lit += seen * (fresnel + 0.05) / (1.0 + vary * 14.0);
          // Cut grooves throw a light back in a fan across the record, every groove its own
          // breadth of it; the fan goes round as the lamp does, and the hours stay.
          vec3 along = out1;
          float turn = uTime * 0.11;
          vec3 lamp1 = normalize(vec3(0.62 * cos(turn), 0.72, 0.62 * sin(turn)));
          vec3 lamp2 = normalize(vec3(-0.5, 0.8, -0.36));
          vec3 round1 = vec3(-out1.z, 0.0, out1.x);
          float mark = mix(0.55 + 0.9 * grain(day1), 1.0, blur);
          float a1 = dot(round1, normalize(lamp1 + v)), a2 = dot(round1, normalize(lamp2 + v));
          float fan1 = exp(-a1 * a1 * 110.0 / mark) + 0.22 * exp(-a1 * a1 * 18.0);
          float fan2 = exp(-a2 * a2 * 160.0 / mark);
          float rough = (1.0 - gap) * (0.4 + 0.6 * mark) * smoothstep(-0.6, 0.0, passed) * smoothstep(uDays + 0.4, uDays, passed);
          vec3 dressed = mix(vec3(0.25, 0.32, 0.5), c * 0.9 + vec3(0.2, 0.23, 0.3), filled);
          lit += dressed * (fan1 * 0.34 + fan2 * 0.2) * rough;

          // Clear glass lets the night through; full of a summer it does not.
          float body = mix(0.3 + 0.12 * cut * ply, 0.97, filled);
          body = max(body, fresnel);
          vec3 film = vec3(0.006, 0.009, 0.022) * (1.0 - filled);
          gl_FragColor = vec4(lit + film, body) * uLevel;
        }`,
    })
  );
  face.renderOrder = 6;
  plate.add(face);

  const lips = new Mesh(
    lipsOf(fine),
    new ShaderMaterial({
      transparent: true,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aLip;
        varying vec3 vLip, vN, vL, vEye;
        void main(){
          vLip = aLip;
          vN = normal;
          vL = position;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vEye = (vec4(cameraPosition - w.xyz, 0.0) * modelMatrix).xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uHead, uTime;
        uniform mat4 modelMatrix;
        varying vec3 vLip, vN, vL, vEye;
        ${COLOUR}
        ${ROOM}
        void main(){
          vec3 v = normalize(vEye), n = normalize(vN);
          float outer = step(0.5, vLip.z);
          // Ninety-six flats, a quarter of an hour each; every hour has a deeper cut.
          float q = vLip.x * ${PLATE.flats.toFixed(1)};
          float px = max(fwidth(q), 1e-4);
          float mid = (floor(q) + 0.5) / ${PLATE.flats.toFixed(1)};
          float a = (vLip.x - mid) * 6.28318;
          // The normal of the flat is that of its middle: undo the part of the turn past it.
          vec3 flat1 = vec3(n.x * cos(a) + n.z * sin(a), n.y, -n.x * sin(a) + n.z * cos(a));
          n = normalize(mix(n, flat1, outer));
          float edge = min(fract(q), 1.0 - fract(q));
          float seam = (1.0 - smoothstep(0.02, 0.05 + px, edge)) * outer;
          float hour = abs(fract(vLip.x * 24.0 + 0.5) - 0.5) / 24.0 * ${PLATE.flats.toFixed(1)};
          float tick = (1.0 - smoothstep(0.05, 0.1 + px, hour)) * outer * smoothstep(0.08, 0.16, vLip.y) * smoothstep(0.44, 0.34, vLip.y);

          float facing = clamp(dot(n, v), 0.0, 1.0);
          float fresnel = 0.05 + 0.95 * pow(max(1.0 - facing, 0.0), 4.0);
          vec3 back = normalize((modelMatrix * vec4(reflect(-v, n), 0.0)).xyz);
          vec3 through = normalize((modelMatrix * vec4(refract(-v, n, 0.66), 0.0)).xyz);
          vec3 lit = min(room(back), 3.0) * (fresnel * 1.2 + 0.2);
          // It is a lens for what stands behind it, and bends it the harder the nearer its edge.
          vec3 bent = normalize(through + 0.6 * (modelMatrix * vec4(-n, 0.0)).xyz);
          lit += min(room(bent), 3.0) * (1.0 - fresnel) * 0.55;
          // Its own two edges, where the glass turns away: a bright line and a dark one beside it.
          vec2 lines = (vLip.yy - vec2(0.12, 0.47)) * vec2(16.0, 22.0);
          float turn1 = exp(-lines.x * lines.x) + 0.6 * exp(-lines.y * lines.y);
          lit += vec3(0.32, 0.4, 0.62) * turn1 * (0.16 + 0.5 * seam);

          // What is lit inside runs out to the edge and shows there, as in the edge of a pane.
          float days = mix(0.0, uDays - 1.0, outer);
          float near = mix(uHead, uHead - uDays, outer);
          float reached = smoothstep(-26.0, 0.0, near);
          vec3 c = skyOf(vLip.x, days);
          float piped = 0.14 + 0.7 * pow(max(1.0 - facing, 0.0), 2.0) + 0.8 * seam;
          lit += (c * 0.62 + vec3(0.012, 0.016, 0.03)) * piped * reached;
          float pouring = step(uHead, uDays);
          lit += hot(abs(near)) * pouring * 0.35 * piped;
          lit += (c * reached * 0.6 + vec3(0.42, 0.46, 0.58)) * tick * 0.6;
          // Its outline is drawn out over a pixel or two: too bright a line for the smoothing alone.
          float rim = dot(normalize(vN), v);
          float outline = smoothstep(0.0, 2.2, rim / max(fwidth(rim), 1e-4));
          gl_FragColor = vec4(lit + vec3(0.01, 0.014, 0.03), max(0.72, fresnel)) * uLevel * outline;
        }`,
    })
  );
  lips.renderOrder = 5;
  plate.add(lips);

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
