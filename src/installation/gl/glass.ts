/**
 * The measuring glasses, refracted for real: each pixel follows its ray through
 * wall, wine and wall again and looks up whatever sky it comes out facing. That is
 * why the shore hangs upside down in them, as it does in any full glass.
 */

import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  DataUtils,
  DoubleSide,
  FrontSide,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  RGBAFormat,
  RedFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { FIELD, GLASS, glassField, innerRadius, levelOf } from '../glassModel';
import { cellar, mulberry32, wineY, type Measure } from '../layouts';
import { LAKE_MOON, type World } from '../world';
import { Choice } from './choice';
import { OUTSIDE } from './crystal';
import { hazeUniforms } from './haze';

function fieldTexture() {
  const data = Uint16Array.from(glassField(), v => DataUtils.toHalfFloat(v));
  const t = new DataTexture(data, FIELD.w, FIELD.h, RGBAFormat, HalfFloatType);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const DEPTH = 512;
/** How far from a seam between two species the texture still measures, share of the depth. */
const NEAR = 0.05;
/** One species is a little denser than the next, or a full glass would be one flat colour. */
const DENSE = [0.78, 1.3, 0.92, 1.45, 0.7, 1.15];
/** And of its own shade: how far the white leans to amber, the red to rosé. */
const SHADE = [0, 0.13, 0.04, 0.17, 0.08];
/**
 * The wine by height, a row for each glass: how dense it is, how red, how far off the
 * nearest seam between two species lies, and how much there is on both sides of it.
 */
function wineTexture(row: Measure[]) {
  const data = new Uint8Array(DEPTH * row.length * 4);
  row.forEach(({ layers }, j) => {
    if (!layers.length) return;
    const seams = layers.slice(1).map((l, i) => {
      const under = layers[i];
      const thin = Math.min(l.to - l.from, under.to - under.from);
      // Sixty rare species are a blend, not sixty stripes.
      return { at: l.from, weight: Math.min(1, Math.max(0, thin - 0.01) / 0.07) };
    });
    const order = new Map<boolean, number>();
    const own = layers.map(l => {
      const k = order.get(l.seen) ?? 0;
      order.set(l.seen, k + 1);
      const known = Math.min(1, (l.to - l.from) / 0.035);
      // Its own shade as well: straw to amber in the white, ruby to garnet in the red.
      const shade = SHADE[k % SHADE.length] * known;
      return {
        dense: 1 + (DENSE[k % DENSE.length] - 1) * known,
        red: l.seen ? 1 - shade : shade,
        known,
        from: l.from,
        to: l.to,
      };
    });
    const at = (y: number) => {
      const i = layers.findIndex(l => y < l.to);
      const o = own[i < 0 ? own.length - 1 : i];
      // A layer has depth: heavier at its floor, clearing towards the one above.
      const within = Math.min(1, Math.max(0, (y - o.from) / Math.max(o.to - o.from, 1e-4)));
      return { dense: o.dense * (1 + (0.3 - 0.58 * within) * o.known), red: o.red };
    };
    for (let i = 0; i < DEPTH; i += 1) {
      const y = (i + 0.5) / DEPTH;
      // They run into one another a little, as poured wines do.
      let dense = 0;
      let red = 0;
      for (let k = -4; k <= 4; k += 1) {
        const o = at(Math.min(1, Math.max(0, y + k * 0.003)));
        dense += o.dense / 9;
        red += o.red / 9;
      }
      let off = 1;
      let weight = 0;
      for (const seam of seams) {
        const d = Math.abs(seam.at - y);
        if (seam.weight > 0 && d < off) [off, weight] = [d, seam.weight];
      }
      data.set(
        [dense * 127, red * 255, Math.min(1, off / NEAR) * 255, weight * 255],
        (j * DEPTH + i) * 4
      );
    }
  });
  const t = new DataTexture(data, DEPTH, row.length, RGBAFormat);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const FRAGMENT = /* glsl */ `
  uniform sampler2D uField, uWine, uMine;
  uniform vec2 uOnly;
  uniform vec3 uCentre;
  uniform float uLevel, uRow, uAmount, uTime, uPixel, uBottom, uPerPoint, uStir, uInside;
  uniform vec2 uTilt;
  #define SUNLIT
  ${OUTSIDE}
  varying vec3 vW;

  vec4 shape(vec3 p){
    return texture2D(uField, vec2(length(p.xz) / ${FIELD.r.toFixed(1)}, (p.y - ${FIELD.y0.toFixed(1)}) / ${(FIELD.y1 - FIELD.y0).toFixed(1)}));
  }
  vec2 field(vec3 p){ return shape(p).rg; }
  vec3 normalAt(vec3 p){
    vec2 out2 = p.xz / max(length(p.xz), 1e-3);
    vec2 wall = shape(p).ba;
    return normalize(vec3(out2.x * wall.x, wall.y, out2.y * wall.x) + 1e-6);
  }

  /** The surface swings as one plane; a knock on the rim sends rings in from the wall. */
  float levelAt(vec2 at){ return uLevel + dot(at, uTilt); }
  vec3 surfaceAt(vec2 at){
    float r = max(length(at), 1e-3);
    vec2 wave = at / r * sin(r * 5.2 + uTime * 21.0) * 0.16 * uStir * smoothstep(0.2, 2.0, r);
    return normalize(vec3(-uTilt.x - wave.x, 1.0, -uTilt.y - wave.y));
  }
  /** Distance along a ray to the surface, or −1. */
  float toSurface(vec3 p, vec3 d){
    float fall = d.y - dot(d.xz, uTilt);
    return abs(fall) > 1e-5 ? (levelAt(p.xz) - p.y) / fall : -1.0;
  }

  /** What a unit of either wine takes out of the light. */
  const vec3 GOLD = vec3(0.002, 0.04, 0.13), RED = vec3(0.05, 0.32, 0.22);
  float deep(vec3 p){
    // The layers lean with the surface, less the deeper they lie.
    float y = p.y - dot(p.xz, uTilt) * smoothstep(uBottom, uLevel, p.y);
    return (y - uBottom) / (uLevel - uBottom);
  }
  vec4 wineAt(vec3 p){ return texture2D(uWine, vec2(deep(p), uRow)); }
  vec3 seam(vec3 p, float pixel){
    vec4 wine = wineAt(p);
    float off = wine.b * NEAR * (uLevel - uBottom);
    float wide = max(0.05, pixel * 0.9);
    float line = (1.0 - smoothstep(wide * 0.4, wide * 1.6, off)) * wine.a * min(1.0, 0.05 / wide + 0.35);
    return mix(vec3(1.0, 0.8, 0.46), vec3(1.0, 0.36, 0.3), wine.g) * line;
  }

  /** Follows a ray to the glass surface from outside (side 1) or inside (−1). */
  float reach(vec3 p, vec3 d, float side, float far, inout float near){
    float t = 0.02;
    for (int i = 0; i < STEPS; i++){
      vec3 q = p + d * t;
      float s = field(q).r * side;
      if (s < 0.0025) {
        // Land on the surface itself, or the bend is taken from the wrong slope.
        t += s;
        return t + field(p + d * t).r * side;
      }
      near = min(near, s);
      t += max(s * 0.96, 0.012);
      if (t > far) return -1.0;
    }
    return t;
  }

  void main(){
    vec3 d = normalize(vW - cameraPosition);
    vec3 start = mix(vW, cameraPosition, uInside);
    vec3 p = start - uCentre;
    float dist = length(start - cameraPosition);
    float pixel = uPixel * dist;
    float near = 1e3;
    vec3 straight = d;
    float t = reach(p, d, 1.0, 34.0, near);
    // Looking down through the mouth the first thing met is the wine itself.
    float down = toSurface(p, d);
    bool dive = d.y < 0.0 && down > 0.0 && (t < 0.0 || down < t) && field(p + d * down).g < 0.0;
    // A ray that ran out of steps skimming past has met nothing.
    if (!dive && (t < 0.0 || field(p + d * t).r > 0.03)) discard;
    p += d * (dive ? down : t);
    vec3 first = p;
    vec3 n = dive ? surfaceAt(p.xz) : normalAt(p);
    if (dot(n, d) > 0.0) n = -n;
    float cosi = clamp(dot(n, -d), 0.0, 1.0);
    float fresnel = 0.04 + 0.9 * pow(1.0 - cosi, 3.6);
    vec3 gleam = shine(reflect(d, n)) * fresnel;
    vec3 pass = vec3(1.0 - fresnel);
    vec3 glow = vec3(0.0);
    // Against the light: how much of the risen sun stands behind what is looked at.
    float lit = daybreak() * (0.35 + 0.65 * pow(max(dot(straight, normalize(vec3(uSun.x, 0.0, uSun.z) + 1e-5)), 0.0), 3.0));
    d = refract(d, n, dive ? 1.0 / 1.34 : 1.0 / 1.5);
    p += d * 0.02;
    int medium = dive ? 2 : 1; // 0 air, 1 glass, 2 wine
    const float IOR[3] = float[3](1.0, 1.5, 1.34);
    float lost = 0.0;
    float wet = dive ? 1.0 : 0.0;
    for (int k = 0; k < BOUNCES; k++){
      float go;
      int next;
      vec3 m;
      if (medium == 1) {
        go = reach(p, d, -1.0, 16.0, lost);
        if (go < 0.0) go = 0.02;
        vec3 q = p + d * go;
        m = normalAt(q);
        vec3 beyond = q + m * 0.05;
        next = field(beyond).g < 0.0 && beyond.y < levelAt(beyond.xz) ? 2 : 0;
        pass *= exp(-go * vec3(0.012, 0.005, 0.009));
      } else {
        go = reach(p, d, 1.0, 34.0, lost);
        float flatAt = toSurface(p, d);
        bool surface = flatAt > 0.001 && (go < 0.0 || flatAt < go) && field(p + d * flatAt).g < 0.0;
        if (surface) {
          go = flatAt;
          next = medium == 2 ? 0 : 2;
          m = surfaceAt(p.xz + d.xz * go);
        } else {
          if (go < 0.0) break;
          next = 1;
          m = normalAt(p + d * go);
        }
        if (medium == 2) {
          wet = 1.0;
          // Each species ends in a thread of light around the wall, seen on both sides.
          glow += pass * seam(p, pixel) * 0.34;
          for (int s = 0; s < 4; s++){
            vec3 spot = p + d * go * (float(s) + 0.5) * 0.25;
            vec4 wine = wineAt(spot);
            vec3 drinks = mix(GOLD, RED, wine.g) * wine.r * 2.0;
            vec3 step4 = exp(-drinks * go * 0.25);
            // The layer of a species in hand is lit from within, wherever it lies.
            if (uOnly.y > 0.002) {
              float own = texture2D(uMine, vec2(deep(spot), uRow)).r * uOnly.y;
              glow += pass * own * (1.0 - exp(-go * 0.16)) * mix(vec3(1.0, 0.7, 0.24), vec3(1.0, 0.36, 0.26), wine.g) * 0.95;
              drinks *= 1.0 + 0.7 * uOnly.y * (1.0 - own);
              step4 = exp(-drinks * go * 0.25);
            }
            // And some it scatters: a full glass holds a little light of its own,
            // and a great deal of it with the sun standing behind.
            glow += pass * (1.0 - exp(-go * wine.r * 0.013)) * mix(vec3(0.62, 0.3, 0.05), vec3(0.16, 0.003, 0.012), wine.g);
            glow += pass * (1.0 - exp(-go * wine.r * 0.03)) * mix(vec3(1.0, 0.56, 0.1), vec3(0.9, 0.05, 0.04), wine.g) * lit * 0.26;
            pass *= step4;
          }
          glow += pass * seam(p + d * go, pixel) * 0.26;
        }
      }
      p += d * go;
      if (dot(m, d) > 0.0) m = -m;
      vec3 bent = refract(d, m, IOR[medium] / IOR[next]);
      if (dot(bent, bent) < 0.5) {
        d = reflect(d, m);
      } else {
        // Every surface keeps a little of the light for itself.
        float f = pow(1.0 - clamp(dot(m, -d), 0.0, 1.0), 5.0);
        gleam += pass * shine(reflect(d, m)) * (medium == 2 || next == 2 ? 0.02 : 0.04 + 0.4 * f) * 0.6;
        pass *= 1.0 - 0.3 * f;
        d = bent;
        medium = next;
      }
      p += d * 0.02;
    }
    // Where the walls are thin the ray comes out as it went in, and the real shore
    // behind shows; where the glass is full it is the bent one that counts.
    // Not through water: there even a straight ray belongs to the picture it hangs in.
    float clear = smoothstep(0.985, 0.9995, dot(d, straight)) * (1.0 - wet);
    // Wine evens out the light it gathers: a blue zenith would turn a white one green.
    vec3 far = nightSide(d);
    float light = dot(far, vec3(0.34, 0.46, 0.2));
    // That was measured for the night; a morning sky would bleach the wine white.
    light /= 1.0 + 2.4 * daybreak() * light;
    far = mix(far * 1.15, light * (0.55 + 1.5 * light) * vec3(3.0, 2.3, 1.8) + vec3(0.13, 0.09, 0.06), 0.88 * wet);
    // The sun is no part of that evening out: through a full glass it is still the sun.
    // And so bright that a white wine cannot dye it: left to the wine it comes out lime.
    vec3 dye = mix(pass, max(pass, pass.g * vec3(1.6, 1.0, 0.5)), wet);
    vec3 c = (far * pass + sunIn(d) * mix(vec3(1.0), vec3(1.25, 1.0, 0.8), wet) * dye) * (1.0 - clear) + gleam + glow;

    // Just inside the lip a ray can lose its way among the walls and come back black.
    c = max(c, scene(straight) * smoothstep(23.0, 25.0, first.y));

    // A mark etched at every whole point. They turn to face whoever is reading.
    vec2 reader = cameraPosition.xz - uCentre.xz;
    float az = atan(first.x * reader.y - first.z * reader.x, dot(first.xz, reader));
    float point = (first.y - uBottom) / uPerPoint;
    float whole = floor(point + 0.5);
    if (whole > 0.5 && whole < 3.5 && first.y > uBottom && !dive) {
      float line = 1.0 - smoothstep(0.35, 1.15, abs(point - whole) * uPerPoint / pixel);
      c += vec3(0.7, 0.74, 0.8) * line * step(abs(az - 0.1), 0.16) * 0.5;
    }
    float cover = 1.0 - clear * dot(pass, vec3(0.3334));
    // At a grazing angle a wall is all reflection, and thinner than a pixel can trace.
    // The moon is left out: one pixel of it on an edge is only a white speck.
    vec3 skim = scene(reflect(straight, n)) * 1.1;
    float graze = dive ? 0.0 : 1.0 - smoothstep(0.14, 0.4, cosi);
    // So are the lip of the glass and the ring where the wine meets the wall.
    float lip = smoothstep(26.36, 26.56, first.y);
    // The far side of the lip, seen through the near wall, is finer still.
    vec3 eye = cameraPosition - uCentre;
    vec3 over = eye + straight * (26.75 - eye.y) / (abs(straight.y) < 1e-4 ? 1e-4 : straight.y);
    float across = length(over.xz);
    float fine = max(fwidth(across), 1e-3);
    float hem = 1.0 - smoothstep(0.3, 0.3 + fine * 1.4, abs(across - 6.33));
    // At eye level that plane runs off to the horizon, and every pixel of it is wide.
    hem *= step(abs(across - 6.33), 1.5);
    lip = max(lip, hem * step(dot(first - eye, straight), dot(over - eye, straight)) * 0.8);
    float ring = dive
      ? 1.0 - smoothstep(0.03, 0.03 + pixel * 2.0, -field(first).g)
      : step(uBottom, first.y) * (1.0 - smoothstep(0.6, 1.8, abs(first.y - levelAt(first.xz)) / pixel));
    // The lip is not one even line: it catches the sky in two places and thins out between.
    // Which way round the rim it is, told without an angle: on the axis there is none.
    vec2 here = first.xz / max(length(first.xz), 1e-4), there = over.xz / max(length(over.xz), 1e-4);
    float turned = dot(there, vec2(-0.3233, 0.9463));
    float glint = pow(max(0.5 - 0.5 * dot(here, vec2(0.6967, -0.7174)), 0.0), 12.0) + pow(turned * turned, 15.0) * hem;
    vec3 bright = haze(straight) * (1.25 + 0.9 * glint) + 0.05 + 0.25 * glint;
    c = mix(mix(c, skim, graze), bright, max(lip, ring * 0.8));
    cover = mix(mix(cover, 0.7, graze), 0.75, max(lip, ring * 0.8));
    // Clear crystal below the bowl: the lake shows through its foot.
    float heavy = mix(0.6, 1.0, smoothstep(2.0, 9.0, first.y));
    c *= heavy;
    cover *= heavy;
    // The outline is feathered by hand: the box around it has no edge to smooth.
    float soft = max(dive ? 1.0 : smoothstep(0.02, 0.2, cosi), lip * 0.6) * uAmount;
    // Too bright to show, it pales to candlelight. Cut off channel by channel gold goes lime.
    float most = max(c.r, max(c.g, c.b)) / 1.1;
    if (most > 1.0) c = mix(c / most, vec3(2.4, 1.6, 0.7), smoothstep(1.2, 9.0, most));
    gl_FragColor = vec4(c, cover) * soft;
  }
`;

/**
 * Light that has been through the wine lies on the water on the near side of each glass:
 * a pool in its colour, with the bright fold a round glass draws in it.
 */
function buildPools(row: Measure[], shared: Record<string, { value: unknown }>) {
  const LONG = 26;
  const WIDE = 12;
  const at: number[] = [];
  const lie: number[] = [];
  const tint: number[] = [];
  const index: number[] = [];
  row.forEach(({ x, z, layers, index: h }, i) => {
    const red = layers.reduce((n, l) => n + (l.seen ? l.to - l.from : 0), 0);
    const full = layers.length ? 0.35 + 0.65 * Math.min(1, h / 3) : 0.16;
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      at.push(x, 0.04, z);
      lie.push(u * WIDE, v * LONG - 5);
      tint.push(layers.length ? red : -1, full);
    }
    const k = i * 4;
    index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aLie', new BufferAttribute(new Float32Array(lie), 2));
  g.setAttribute('aTint', new BufferAttribute(new Float32Array(tint), 2));
  g.setIndex(index);
  const pools = new Mesh(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: shared,
      vertexShader: /* glsl */ `
        attribute vec2 aLie, aTint;
        uniform vec3 uMoon, uSun;
        varying vec2 vLie, vTint;
        varying vec3 vW;
        varying float vDay;
        void main(){
          // By night it is the moon's light, short; a sun just up lays it out long.
          vDay = smoothstep(-0.03, 0.02, uSun.y);
          vec2 away = normalize(vec2(1e-5) - mix(uMoon.xz, uSun.xz, vDay));
          vec3 w = position;
          w.xz += away * aLie.y * (1.0 + 1.5 * vDay) + vec2(away.y, -away.x) * aLie.x * (1.0 - 0.2 * vDay);
          vLie = aLie;
          vTint = aTint;
          vW = w;
          // Not in the mirror: what the water carries it does not reflect.
          gl_Position = cameraPosition.y < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAmount, uTime;
        varying vec2 vLie, vTint;
        varying vec3 vW;
        varying float vDay;
        void main(){
          // The water it lies on is never quite still.
          vec2 p = vLie;
          float far = clamp(p.y / 21.0, 0.0, 1.0);
          p.x += (sin(vW.z * 1.9 + uTime * 1.3 + vW.x * 0.4) * 0.45 + sin(vW.z * 4.3 - uTime * 2.1) * 0.2) * (0.3 + far);
          p.y += sin(vW.x * 1.3 + uTime * 0.9) * 0.5 * far;
          float wide = 6.6 - 2.6 * far;
          float body = exp(-pow(abs(p.x) / wide, 2.0) * 1.6) * smoothstep(-5.0, 1.5, p.y) * smoothstep(21.0, 5.0, p.y);
          // Two arms folding to a point, as at the bottom of a cup.
          float arm = 5.6 * pow(clamp(1.0 - p.y / 11.0, 0.0, 1.0), 1.5);
          float fold = exp(-abs(abs(p.x) - arm) * 2.1) * smoothstep(0.0, 3.0, p.y) * smoothstep(13.0, 9.0, p.y);
          float beam = exp(-abs(p.x) * 1.8) * smoothstep(6.0, 11.0, p.y) * smoothstep(21.0, 11.0, p.y);
          float grain = 0.72 + 0.28 * sin(vW.z * 6.0 + sin(vW.x * 1.7 + uTime * 0.8) * 1.4 - uTime * 1.6);
          vec3 tone = vTint.x < 0.0 ? vec3(0.5, 0.55, 0.7) : mix(vec3(1.0, 0.56, 0.13), vec3(0.95, 0.03, 0.07), vTint.x);
          // Sunlight through wine is the wine's own colour at full strength.
          tone = mix(tone, tone * tone * 1.5 + tone * 0.35, vDay);
          vec3 c = tone * (body * 0.2 + (fold * 0.5 + beam * 0.45) * grain) * vTint.y * (1.0 + 1.3 * vDay);
          gl_FragColor = vec4(c * uAmount, 1.0);
        }`,
    })
  );
  pools.frustumCulled = false;
  pools.renderOrder = 3;
  return pools;
}

const RIBS = 17;
/** A bubble for every voice, going up through the gold for as long as anyone looks. */
function buildBubbles(row: Measure[], cups: Vector4[], shared: Record<string, { value: unknown }>) {
  const rnd = mulberry32(2649);
  const seat: number[] = [];
  const run: number[] = [];
  row.forEach((m, i) => {
    const gold = m.layers.filter(l => !l.seen);
    if (!gold.length) return;
    const voices = gold.reduce((n, l) => n + l.count, 0);
    for (let k = 0; k < voices; k += 1) {
      seat.push(wineY(m, gold[0].from), levelOf(m.index), i);
      // Threads of them come from a few points at the bottom, the rest from anywhere.
      const thread = rnd() < 0.4 ? Math.floor(rnd() * 5) : -1;
      const turn = thread < 0 ? rnd() * Math.PI * 2 : thread * 2.39996 + i;
      const out = thread < 0 ? Math.sqrt(rnd()) * 0.92 : 0.2 + 0.13 * thread;
      run.push(rnd(), 0.035 + 0.06 * rnd(), turn, out);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(seat), 3));
  g.setAttribute('aRun', new BufferAttribute(new Float32Array(run), 4));
  const ribs = Array.from({ length: RIBS }, (_, i) =>
    innerRadius(GLASS.bottom + ((GLASS.height - GLASS.bottom) * i) / (RIBS - 1))
  );
  const bubbles = new Points(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...shared, uCups: { value: cups }, uRibs: { value: ribs }, uDense: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aRun; // phase, laps a second, which way from the middle, how far
        uniform vec4 uCups[${row.length}]; // x, z, slope of the wine
        uniform float uRibs[${RIBS}];
        uniform float uTime, uPixel, uDense;
        varying float vLit;
        void main(){
          vec4 cup = uCups[int(position.z + 0.5)];
          float t = fract(aRun.x + uTime * aRun.y);
          // A bubble gathers speed as it grows.
          float y = mix(position.x, position.y, t * (0.55 + 0.45 * t));
          float rib = clamp((y - ${GLASS.bottom.toFixed(1)}) / ${(GLASS.height - GLASS.bottom).toFixed(1)}, 0.0, 1.0) * ${(RIBS - 1).toFixed(1)};
          int low = int(min(rib, ${(RIBS - 2).toFixed(1)}));
          float r = mix(uRibs[low], uRibs[low + 1], rib - float(low)) * aRun.w;
          float turn = aRun.z + 0.12 * sin(y * 2.2 + aRun.x * 40.0);
          vec2 at = vec2(cos(turn), sin(turn)) * r;
          vec4 w = vec4(cup.x + at.x, y + dot(at, cup.zw) * t, cup.y + at.y, 1.0);
          float d = distance(w.xyz, cameraPosition);
          float px = (0.1 + 0.16 * t) / (uPixel * d) * uDense;
          // Smaller than a pixel it is fainter, not smaller.
          vLit = smoothstep(0.0, 0.08, t) * min(1.0, px * px / 2.0) * (0.35 + 0.65 * smoothstep(0.9, 1.0, t));
          gl_PointSize = clamp(px, 1.5, 9.0 * uDense);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAmount;
        varying float vLit;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q) * 2.0;
          // Bright where the light gets in and where it gets out.
          float skin = smoothstep(1.0, 0.8, r) * (0.3 + 0.7 * smoothstep(0.35, 0.85, r));
          gl_FragColor = vec4(vec3(1.0, 0.87, 0.56) * skin * vLit * uAmount * 0.8, 1.0);
        }`,
    })
  );
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 5;
  return bubbles;
}

export interface Cup {
  x: number;
  z: number;
  level: number;
  /** Slope of the wine's surface, and how fast it is changing. */
  tilt: Vector2;
  speed: Vector2;
  /** Rings on it after a knock, 0–1. */
  stir: { value: number };
  inside: { value: number };
}
/** Square of the wine's own frequency, rad/s. */
const SWING = 38;

export function buildGlasses(archive: Archive, world: World, fine: boolean) {
  const group = new Group();
  const field = fieldTexture();
  const row = cellar(archive);
  const wine = wineTexture(row);
  /** Where in each glass the species in hand lies, by height. */
  const MINE = 256;
  const mine = new DataTexture(new Uint8Array(MINE * row.length), MINE, row.length, RedFormat);
  mine.minFilter = LinearFilter;
  mine.magFilter = LinearFilter;
  const box = new BoxGeometry(GLASS.reach * 2, GLASS.height + 0.2, GLASS.reach * 2);
  box.translate(0, GLASS.height / 2, 0);
  const shared = {
    ...hazeUniforms(world),
    uField: { value: field },
    uWine: { value: wine },
    uMine: { value: mine },
    uOnly: { value: new Choice() },
    uZenith: { value: world.sky.zenith },
    uMid: { value: world.sky.mid },
    uMoon: { value: LAKE_MOON },
    uAmount: { value: 0 },
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uBottom: { value: GLASS.bottom },
    uPerPoint: { value: GLASS.perPoint },
  };
  const cups: Cup[] = [];
  const meshes: Array<Mesh<BoxGeometry, ShaderMaterial>> = [];
  row.forEach(({ x, z, index, layers }, i) => {
    const cup: Cup = {
      x,
      z,
      // A station that sent nothing has a dry glass.
      level: layers.length ? levelOf(index) : GLASS.bottom - 1,
      tilt: new Vector2(),
      speed: new Vector2(),
      stir: { value: 0 },
      inside: { value: 0 },
    };
    cups.push(cup);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      defines: { STEPS: fine ? 56 : 48, BOUNCES: fine ? 7 : 6, NEAR },
      uniforms: {
        ...shared,
        uCentre: { value: new Vector3(x, 0, z) },
        uLevel: { value: cup.level },
        uTilt: { value: cup.tilt },
        uStir: cup.stir,
        uInside: cup.inside,
        uRow: { value: (i + 0.5) / row.length },
      },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main(){
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: FRAGMENT,
    });
    const mesh = new Mesh(box, material);
    mesh.position.set(x, 0, z);
    mesh.renderOrder = 4;
    meshes.push(mesh);
    group.add(mesh);
  });
  const slopes = cups.map(cup => new Vector4(cup.x, cup.z, 0, 0));
  const bubbles = buildBubbles(row, slopes, shared);
  group.add(bubbles, buildPools(row, shared));
  return {
    group,
    uniforms: shared,
    dense: bubbles.material.uniforms.uDense as { value: number },
    /** Where each glass stands and how its wine lies: x, z and the slope. */
    slopes,
    /** The station each belongs to. */
    stations: row.map(m => m.station),
    /** A knock on one of them, from the visitor's side. */
    knock(i: number) {
      cups[i].stir.value = 1;
      cups[i].speed.y -= 0.32;
    },
    /** Lets the wine swing, and follows a camera that goes inside. */
    step(delta: number, eye: Vector3, push: number) {
      const dt = Math.min(delta, 0.05);
      cups.forEach((cup, i) => {
        // Pendulum: a bowl this size rocks about once a second.
        cup.speed.x += push;
        cup.speed.addScaledVector(cup.tilt, -SWING * dt).multiplyScalar(Math.exp(-dt * 0.9));
        cup.tilt.addScaledVector(cup.speed, dt).clampLength(0, 0.16);
        slopes[i].set(cup.x, cup.z, cup.tilt.x, cup.tilt.y);
        cup.stir.value *= Math.exp(-dt * 1.6);
        const within =
          Math.abs(eye.x - cup.x) < GLASS.reach + 0.4 &&
          Math.abs(eye.z - cup.z) < GLASS.reach + 0.4 &&
          eye.y < GLASS.height + 0.6;
        cup.inside.value = within ? 1 : 0;
        const m = meshes[i].material;
        m.side = within ? BackSide : FrontSide;
        m.depthTest = !within;
      });
    },
    /** Marks the layer of one species in every glass that holds it. */
    only(species: number) {
      const data = mine.image.data as Uint8Array;
      data.fill(0);
      row.forEach(({ layers }, j) => {
        // Heard and seen it lies in two places: in the white wine and in the red.
        for (const l of layers.filter(o => o.species.id === species)) {
          // A single record is a film too thin to be seen: it is shown a finger wide.
          const mid = (l.from + l.to) / 2;
          const half = Math.max((l.to - l.from) / 2, 0.022);
          for (let i = 0; i < MINE; i += 1) {
            const off = Math.abs((i + 0.5) / MINE - mid) - half;
            const lit = 255 * Math.max(0, Math.min(1, 1 - off / 0.012));
            data[j * MINE + i] = Math.max(data[j * MINE + i], lit);
          }
        }
      });
      mine.needsUpdate = true;
    },
    dispose: () => {
      field.dispose();
      wine.dispose();
      mine.dispose();
    },
  };
}
