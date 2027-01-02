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
import { PACK } from '../film/files';
import { RATIO } from '../film/paths';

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

const fragmentShader = (steps: number, shade: number) => /* glsl */ `
  precision highp float;
  uniform sampler2D uNow, uWas, uSheet;
  /** Which clips these are; whether they have come; how dark each was. */
  uniform vec4 uClip;
  uniform vec2 uHave, uNight;
  /** Middle and half the size of what is seen of the picture, for the one and the other. */
  uniform vec4 uSeen, uSeenWas;
  uniform vec2 uLook, uTorch, uTile;
  uniform float uGrown, uPull, uWay, uDolly, uPort, uLight;
  varying vec2 vPage;

  const float N = ${SHEET.toFixed(1)};
  const float TALL = ${PACK.picture.toFixed(6)};
  const vec3 DEEP = vec3(${PACK.depth.map(v => v.toFixed(6)).join(', ')});

  vec2 inPicture(vec2 p){ return vec2(clamp(p.x, 0.0015, 0.9985), 1.0 - clamp(1.0 - p.y, 0.002, 0.997) * TALL); }
  vec2 inDepth(vec2 p){ return vec2(clamp(p.x, 0.002, 0.995) * DEEP.y, 1.0 - DEEP.x - clamp(1.0 - p.y, 0.005, 0.995) * DEEP.z); }
  vec3 small(vec2 p, float n, float lod){
    vec2 e = 0.5 * exp2(lod) / uTile;
    vec2 t = clamp(p, e, 1.0 - e);
    return textureLod(uSheet, vec2((mod(n, N) + t.x) / N, 1.0 - (floor(n / N) + 1.0 - t.y) / N), lod).rgb;
  }
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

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
    if (now) {
      if (uHave.x > 0.5) {
        MEET(uNow, p, uSeen, uLook * deep, uDolly * deep, at, high)
        c = textureLod(uNow, inPicture(at), 0.0).rgb;
        SLOPE(uNow, at, high, uNight.x, relief)
        c = lit(c, at, uNight.x, relief);
      } else {
        at = uSeen.xy + (p - 0.5) * 2.0 * uSeen.zw;
        c = lit(small(at, uClip.x, 0.0), at, uNight.x, vec4(0.0, 0.0, 1.0, 1.0));
      }
    } else {
      if (uHave.y > 0.5) {
        MEET(uWas, p, uSeenWas, uLook * deep, uDolly * deep, at, high)
        c = textureLod(uWas, inPicture(at), 0.0).rgb;
        SLOPE(uWas, at, high, uNight.y, relief)
        c = lit(c, at, uNight.y, relief);
      } else {
        at = uSeenWas.xy + (p - 0.5) * 2.0 * uSeenWas.zw;
        c = lit(small(at, uClip.y, 0.0), at, uNight.y, vec4(0.0, 0.0, 1.0, 1.0));
      }
    }
    c *= 1.0 - line;
    if (below > 0.0) {
      vec3 glow = small(vec2(0.5 + (page.x - 0.5) * 0.5, 0.06 + page.y * 0.2), uClip.x, 3.0);
      c = mix(c, glow * mix(0.34, 0.1, smoothstep(0.0, 0.3, (1.0 - uPort) - page.y)), below);
    }
    // Darker towards the rim, as through any lens, and a breath of grain.
    vec2 rim = (page - 0.5) * vec2(1.0, 0.86);
    c *= mix(1.0, 1.0 - 0.4 * smoothstep(0.34, 0.86, length(rim)), uGrown);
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
    uClip: { value: new Vector4(0, 0, 0, 0) },
    uHave: { value: new Vector2() },
    uNight: { value: new Vector2() },
    uSeen: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uSeenWas: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uLook: { value: new Vector2() },
    uTorch: { value: new Vector2() },
    uTile: { value: new Vector2(...tile) },
    uGrown: { value: 0 },
    uPull: { value: 1 },
    uWay: { value: 1 },
    uDolly: { value: 0 },
    uPort: { value: 1 },
    uLight: { value: 0 },
    uLow: { value: new Vector4(-1, -1, 1, -1) },
    uHigh: { value: new Vector4(-1, 1, 1, 1) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertexShader.replace('attribute vec2 uv;\n', ''),
    fragmentShader: fine ? fragmentShader(26, 9) : fragmentShader(15, 5),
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
 * What is seen of a picture in a part of the page `w` by `h`: all of its height or all of its
 * width, and where it cannot all be had, the part with the animal in it. `pan` −1…1 goes from
 * one end of it to the other. Middle and half sizes, in shares of the picture, from below.
 */
export function seenOf(
  eye: [number, number],
  w: number,
  h: number,
  pan: number,
  out: Vector4,
  room = 1.07
): Vector4 {
  const shape = w / h / RATIO;
  // A little less than all of it, or the eye would look past its edge.
  const [hx, hy] = (shape < 1 ? [0.5 * shape, 0.5] : [0.5, 0.5 / shape]).map(v => v / room);
  const free = [0.5 / room - hx, 0.5 / room - hy];
  const keep = (v: number, by: number) => Math.min(0.5 + by, Math.max(0.5 - by, v));
  const from = keep(eye[0], free[0]);
  const x = pan < 0 ? from + pan * (from - (0.5 - free[0])) : from + pan * (0.5 + free[0] - from);
  return out.set(x, keep(1 - eye[1], free[1]), hx, hy);
}

/** Share of the window's height a picture has to itself on an upright screen. */
export const portOf = (w: number, h: number) => (upright(w, h) ? 0.62 : 1);
