/**
 * A frame of film that has been entered. The picture comes off the strip and takes the
 * window, and there it is no longer flat: how near everything in it is was worked out for
 * every frame of the clip, so an eye that moves sees round what stands in front. At night
 * the visitor has a torch, and the animal throws a shadow from it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector4,
} from 'three';
import { upright } from '../acts';
import { SHEET } from '../film/clips';
import { PACK } from '../film/pack';
import { RATIO } from '../film/paths';
import { ANIMAL } from './animal';

const GRID = 20;

const vertexShader = /* glsl */ `
  attribute vec2 uv;
  /** Corners of the picture on the page: lower left, lower right, upper left, upper right. */
  uniform vec4 uLow, uHigh;
  varying vec2 vPage;
  void main(){
    vPage = uv;
    vec2 low = mix(uLow.xy, uLow.zw, uv.x), high = mix(uHigh.xy, uHigh.zw, uv.x);
    gl_Position = vec4(mix(low, high, uv.y), 0.0, 1.0);
  }`;

/** Larger than it was taken, a picture read point by point shows its squares; this does not. */
const BICUBIC = /* glsl */ `
  vec3 cubic(sampler2D film, vec2 at, float edge){
    vec2 size = vec2(textureSize(film, 0));
    vec2 p = at * size;
    vec2 i = floor(p - 0.5) + 0.5, f = p - i;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, a = (i - 1.0) / size, b = (i + w2 / w12) / size, c = (i + 2.0) / size;
    edge += 1.0 / size.y;
    a.y = max(a.y, edge); b.y = max(b.y, edge);
    vec3 s = textureLod(film, b, 0.0).rgb * w12.x * w12.y
      + textureLod(film, vec2(b.x, a.y), 0.0).rgb * w12.x * w0.y + textureLod(film, vec2(b.x, c.y), 0.0).rgb * w12.x * w3.y
      + textureLod(film, vec2(a.x, b.y), 0.0).rgb * w0.x * w12.y + textureLod(film, vec2(c.x, b.y), 0.0).rgb * w3.x * w12.y;
    return clamp(s / (w12.x * w12.y + w12.x * (w0.y + w3.y) + (w0.x + w3.x) * w12.y), 0.0, 1.0);
  }`;

const fragmentShader = (steps: number, shade: number, fine: boolean) => /* glsl */ `
  precision highp float;
  uniform sampler2D uNow, uWas, uSheet, uPrint, uPrintWas;
  /** Which clips these are; whether they have come; how dark each was. */
  uniform vec4 uClip;
  uniform vec2 uHave, uNight;
  /** Middle and half the size of what is seen of the picture, for the one and the other. */
  uniform vec4 uSeen, uSeenWas;
  /** Whether there is anybody in them. */
  uniform vec2 uAny, uGround;
  /** How far the photographs have come up over the one and the other, and where they begin. */
  uniform vec2 uDev, uLine;
  uniform vec2 uLook, uTorch, uTile;
  uniform float uGrown, uPull, uWay, uDolly, uPort, uLight, uLamp;
  varying vec2 vPage;

  const float N = ${SHEET.toFixed(1)};
  const float TALL = ${PACK.picture.toFixed(6)};
  const vec3 DEEP = vec3(${PACK.depth.map(v => v.toFixed(6)).join(', ')});

  vec2 inPicture(vec2 p){ return vec2(clamp(p.x, 0.0015, 0.9985), 1.0 - clamp(1.0 - p.y, 0.002, 0.997) * TALL); }
  vec2 inDepth(vec2 p){ return vec2(clamp(p.x, 0.002, 0.995) * DEEP.y, 1.0 - DEEP.x - clamp(1.0 - p.y, 0.005, 0.995) * DEEP.z); }
  ${ANIMAL}
  ${fine ? BICUBIC : 'vec3 cubic(sampler2D film, vec2 at, float edge){ return textureLod(film, at, 0.0).rgb; }'}
  vec3 sharp(sampler2D film, vec2 at){ return cubic(film, inPicture(at), 1.0 - TALL); }
  vec3 small(vec2 p, float n, float lod){
    vec2 e = 0.5 * exp2(lod) / uTile;
    vec2 t = clamp(p, e, 1.0 - e);
    return textureLod(uSheet, vec2((mod(n, N) + t.x) / N, 1.0 - (floor(n / N) + 1.0 - t.y) / N), lod).rgb;
  }
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

  float cloud(vec2 p){
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }
  /**
   * The photograph as it comes up in the bath: the lamp goes out and the red one is lit, dark
   * tones come first and light ones last, and then there is day again. It begins where the
   * animal is, and runs from there as the bath does. \`t\`: 0 the frame, 1 the photograph.
   */
  vec3 develop(vec3 frame, vec3 pic, vec2 at, float near_, float t){
    if (t >= 1.0) return pic;
    vec2 q = at * vec2(${RATIO.toFixed(4)}, 1.0) * 2.6;
    float late = 0.55 * (cloud(q) * 0.65 + cloud(q * 2.7 + 4.0) * 0.35) + 0.45 * (1.0 - near_);
    float own = clamp(t * 1.7 - 0.7 * late, 0.0, 1.0);
    const vec3 LIGHT = vec3(0.3, 0.59, 0.11);
    float a = dot(frame, LIGHT), b = dot(pic, LIGHT);
    float come = smoothstep(b * 0.55, b * 0.55 + 0.45, (own - 0.2) / 0.55);
    // Wet paper: between the one and the other it is paler than either.
    float tone = mix(a, b, come) + 0.2 * come * (1.0 - come);
    vec3 red = vec3(0.64, 0.052, 0.045) * tone + vec3(0.03, 0.002, 0.002) + vec3(0.16, 0.05, 0.03) * tone * tone * tone;
    return mix(mix(frame, red, smoothstep(0.0, 0.22, own)), pic, smoothstep(0.74, 1.0, own));
  }

  // The sizes are given: what has been leant over has none of its own to go by. Of the relief a
  // smoothed one, or thin branches would shiver as one leans.
  #define NEAR(film, p) textureLod(film, inDepth(p), 1.0).r

  /** Where the line of sight through a point of the page meets the picture's relief. */
  #define MEET(film, page, seen, look, dolly, at, high) { \\
    vec2 c = (page - 0.5) * 2.0; \\
    vec2 flat_ = seen.xy + c * seen.zw; \\
    vec2 lean = c * seen.zw * dolly + look; \\
    float h = 1.0, was = 1.0, d = 0.0, dWas = 0.0; \\
    for (int i = 0; i <= ${steps}; i++) { \\
      h = 1.0 - float(i) / ${steps.toFixed(1)}; \\
      vec2 q = flat_ - lean * (h - 0.42); \\
      d = NEAR(film, q); \\
      if (d >= h) break; \\
      was = h; dWas = d; \\
    } \\
    float over = d - h, under = was - dWas; \\
    high = mix(h, was, clamp(over / max(over + under, 1e-4), 0.0, 1.0)); \\
    at = flat_ - lean * (high - 0.42); \\
  }

  vec3 lit(vec3 c, vec2 at, float night, vec4 relief){
    if (night < 0.01) return c;
    // The torch stands a little in front of everything; its light falls where it is pointed.
    vec3 lamp = vec3(uTorch * 0.5 + 0.5, 1.5);
    vec2 off = (at - lamp.xy) * vec2(${RATIO.toFixed(4)}, 1.0);
    float reach = exp(-dot(off, off) / 0.085);
    float halo = exp(-dot(off, off) / 0.42);
    vec3 n = normalize(vec3(relief.xy * -1.15, 1.0));
    vec3 to = normalize(vec3(-off * 1.1, 0.42));
    float face = clamp(dot(n, to) * 1.25, 0.0, 1.35);
    float torch = (reach * 1.35 + halo * 0.4) * mix(0.55, 1.0, face) * relief.z;
    vec3 warm = vec3(1.08, 1.0, 0.86);
    vec3 l = c * (0.38 + torch * warm);
    // What is white already stays a picture, however bright the lamp.
    l = mix(l, 0.55 + 0.43 * (1.0 - exp(-max(l - 0.55, 0.0) / 0.43)), step(0.55, l));
    return mix(c, l, night * uGrown);
  }

  /** The slope of the relief, and whether anything stands between it and the torch. */
  #define SLOPE(film, at, high, night, out_) { \\
    out_ = vec4(0.0, 0.0, 1.0, 1.0); \\
    if (night > 0.01) { \\
      vec2 e = vec2(0.006, 0.011); \\
      out_.x = (NEAR(film, at + vec2(e.x, 0.0)) - NEAR(film, at - vec2(e.x, 0.0))) / (2.0 * e.x * ${RATIO.toFixed(4)}); \\
      out_.y = (NEAR(film, at + vec2(0.0, e.y)) - NEAR(film, at - vec2(0.0, e.y))) / (2.0 * e.y); \\
      out_.xy = clamp(out_.xy, -6.0, 6.0) * 0.22; \\
      vec2 way = (uTorch * 0.5 + 0.5 - at) * 0.34; \\
      float dark = 0.0; \\
      float start = hash(gl_FragCoord.xy) * 0.6 + 0.4; \\
      for (int i = 0; i < ${shade}; i++) { \\
        float t = (float(i) + start) / ${shade.toFixed(1)}; \\
        float over = NEAR(film, at + way * t) - (high + 0.05 + t * 0.34); \\
        dark = max(dark, smoothstep(0.0, 0.14, over) * (1.0 - t * 0.6)); \\
      } \\
      out_.z = 1.0 - 0.72 * dark; \\
    } \\
  }

  void main(){
    vec2 page = vPage;
    // On an upright screen the picture has the upper part, and its own light the rest.
    float below = uPort > 0.999 ? 0.0 : smoothstep(-0.11, 0.0, (1.0 - uPort) - page.y);
    vec2 port = vec2(page.x, (page.y - (1.0 - uPort)) / uPort);

    // Pulled from one frame to the other: a strip of both, with the line between them.
    float gap = 0.045;
    float run = uPull * (1.0 + gap);
    float x = port.x + run * uWay;
    bool now = uWay > 0.0 ? x > 1.0 + gap * 0.5 : x < -gap * 0.5;
    float line = 0.0;
    if (uPull >= 1.0) now = true;
    else {
      float cut = uWay > 0.0 ? x - 1.0 : -x;
      line = smoothstep(0.0, 0.004, cut) * (1.0 - smoothstep(gap - 0.004, gap, cut));
    }
    vec2 p = vec2(now ? x - (1.0 + gap) * uWay : x, port.y);

    vec2 at; float high; vec4 relief; vec3 c;
    // Before it has the window it is as flat as it was on the film.
    float deep = uGrown * uGrown;
    // Beside the photograph the frame is as the camera gave it: no torch, and nobody put in the light.
    vec2 plain = smoothstep(0.0, 0.12, uDev);
    if (now) {
      if (uHave.x > 0.5) {
        MEET(uNow, p, uSeen, uLook * deep, uDolly * deep, at, high)
        vec3 raw = sharp(uNow, at);
        float near_ = about(uNow, at, 5.0);
        c = grade(raw, body(uNow, at), near_, uAny.x * mix(1.0, 0.5, uGrown), uGround.x);
        SLOPE(uNow, at, high, uNight.x, relief)
        c = mix(lit(c, at, uNight.x, relief), raw, plain.x);
        if (uDev.x > 0.0 && p.x > uLine.x) c = develop(c, cubic(uPrint, clamp(at, 0.001, 0.999), 0.0), at, near_, uDev.x);
      } else {
        at = uSeen.xy + (p - 0.5) * 2.0 * uSeen.zw;
        c = lit(small(at, uClip.x, 0.0), at, uNight.x, vec4(0.0, 0.0, 1.0, 1.0));
      }
    } else {
      if (uHave.y > 0.5) {
        MEET(uWas, p, uSeenWas, uLook * deep, uDolly * deep, at, high)
        vec3 raw = sharp(uWas, at);
        float near_ = about(uWas, at, 5.0);
        c = grade(raw, body(uWas, at), near_, uAny.y * mix(1.0, 0.5, uGrown), uGround.y);
        SLOPE(uWas, at, high, uNight.y, relief)
        c = mix(lit(c, at, uNight.y, relief), raw, plain.y);
        if (uDev.y > 0.0 && p.x > uLine.y) c = develop(c, cubic(uPrintWas, clamp(at, 0.001, 0.999), 0.0), at, near_, uDev.y);
      } else {
        at = uSeenWas.xy + (p - 0.5) * 2.0 * uSeenWas.zw;
        c = lit(small(at, uClip.y, 0.0), at, uNight.y, vec4(0.0, 0.0, 1.0, 1.0));
      }
    }
    c *= (1.0 - line) * uLamp;
    if (below > 0.0) {
      vec3 glow = small(vec2(0.5 + (page.x - 0.5) * 0.5, 0.06 + page.y * 0.2), uClip.x, 3.0);
      c = mix(c, glow * mix(0.34, 0.1, smoothstep(0.0, 0.3, (1.0 - uPort) - page.y)), below);
    }
    // Darker towards the rim, as through any lens, and a breath of grain.
    vec2 rim = (page - 0.5) * vec2(1.0, 0.86);
    c *= mix(1.0, 1.0 - mix(0.4, 0.14, now ? plain.x : plain.y) * smoothstep(0.34, 0.86, length(rim)), uGrown);
    c += (hash(gl_FragCoord.xy + fract(uLight) * 97.0) - 0.5) * 0.016;
    gl_FragColor = vec4(c, 1.0);
  }`;

export type Gate = ReturnType<typeof buildGate>;

export function buildGate(fine: boolean, tile: [number, number]) {
  const geometry = new BufferGeometry();
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= GRID; j += 1)
    for (let i = 0; i <= GRID; i += 1) {
      uv.push(i / GRID, j / GRID);
      if (i < GRID && j < GRID) {
        const a = j * (GRID + 1) + i;
        const b = a + GRID + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  // Nothing reads it, but without it there is nothing to draw.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array((uv.length / 2) * 3), 3));
  geometry.setIndex(index);
  const none = new Texture();
  const uniforms = {
    uNow: { value: none },
    uWas: { value: none },
    uSheet: { value: none },
    uPrint: { value: none },
    uPrintWas: { value: none },
    uDev: { value: new Vector2() },
    uLine: { value: new Vector2() },
    uClip: { value: new Vector4(0, 0, 0, 0) },
    uHave: { value: new Vector2() },
    uNight: { value: new Vector2() },
    uSeen: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uSeenWas: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uAny: { value: new Vector2() },
    uGround: { value: new Vector2(0.5, 0.5) },
    uLook: { value: new Vector2() },
    uTorch: { value: new Vector2() },
    uTile: { value: new Vector2(...tile) },
    uGrown: { value: 0 },
    uPull: { value: 1 },
    uWay: { value: 1 },
    uDolly: { value: 0 },
    uPort: { value: 1 },
    uLamp: { value: 1 },
    uLight: { value: 0 },
    uLow: { value: new Vector4(-1, -1, 1, -1) },
    uHigh: { value: new Vector4(-1, 1, 1, 1) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertexShader.replace('attribute vec2 uv;\n', ''),
    fragmentShader: fine ? fragmentShader(26, 9, true) : fragmentShader(15, 5, false),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  return {
    scene,
    camera: new OrthographicCamera(),
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * What is seen of a picture in a part of the page `w` by `h`, kept on a point of it, `x` and
 * `y` from its upper left corner. `half` is half of what is seen of its longer way there,
 * and where a page is too narrow for that, the other way gives in. `pan` −1…1 goes from one
 * end of the picture to the other. Middle and half sizes, in shares of it, from below.
 */
export function seenOf(
  at: { x: number; y: number; half: number },
  w: number,
  h: number,
  pan: number,
  out: Vector4,
  room = 1.07
): Vector4 {
  const shape = w / h / RATIO;
  // A little less than all of it, or the eye would look past its edge.
  const most = 0.5 / room;
  const half = Math.min(most, at.half);
  const [hx, hy] = shape < 1 ? [half * shape, half] : [half, half / shape];
  const free = [most - hx, most - hy];
  const keep = (v: number, by: number) => Math.min(0.5 + by, Math.max(0.5 - by, v));
  const from = keep(at.x, free[0]);
  const x = pan < 0 ? from + pan * (from - (0.5 - free[0])) : from + pan * (0.5 + free[0] - from);
  return out.set(x, keep(1 - at.y, free[1]), hx, hy);
}

/** Share of the window's height a picture has to itself on an upright screen. */
export const portOf = (w: number, h: number) => (upright(w, h) ? 0.62 : 1);
