/**
 * The film as a thing: a long ribbon with holes along both edges, a picture in every frame
 * lit from behind, and the print of the camera along the rim. All of it is one object; what
 * is on it is worked out from how far along it a point lies.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  RedFormat,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { CLIPS, SHEET } from '../film/clips';
import { PACK } from '../film/pack';
import { hasPrint } from '../film/prints';
import { BEFORE, MANY, PICTURE, PITCH, RATIO, STEP } from '../film/paths';
import { ANIMAL, SHOWN } from './animal';

/** Vertices across it. */
export const ACROSS = 5;
/** How far it is bent across its width, in widths. */
export const CUP = 0.035;

const DAY = (at: string) => `${at.slice(8, 10)}.${at.slice(5, 7)}.${at.slice(2, 4)}`;

/** What is printed along the rim of every frame: the camera, the day, the hour and the degrees. */
export function printRim(tall: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = tall * 22;
  canvas.height = tall * CLIPS.length;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.textBaseline = 'middle';
  c.font = `600 ${Math.round(tall * 0.74)}px Golos, system-ui, sans-serif`;
  CLIPS.forEach((clip, i) => {
    const y = tall * (i + 0.54);
    const deg = clip.degrees === undefined ? '' : `${String(clip.degrees).replace('-', '−')} °C`;
    const words = [clip.camera, DAY(clip.at), clip.at.slice(11), deg];
    [0.02, 0.27, 0.55, 0.8].forEach((x, k) => c.fillText(words[k], x * canvas.width, y));
  });
  const t = new CanvasTexture(canvas);
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  return t;
}

const vertexShader = /* glsl */ `
  attribute vec2 film;
  varying vec2 vFilm;
  varying vec3 vAt, vFacing;
  void main(){
    vFilm = film;
    vAt = position;
    vFacing = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }`;

/**
 * What a piece of film lets through: `n` is the clip, `f` how far along it a point lies in
 * frames, `x` and `v` where that is from the middle of the frame, in widths of the film.
 * Whoever uses it says what a frame without a clip looks like, and in which light it is shown.
 */
export const FILM = /* glsl */ `
  uniform sampler2D uSheet, uLiveA, uLiveB, uPrint;
  uniform vec2 uTile;
  uniform vec4 uLive;
  /** The windows on the two pictures at full size: middle and half the size, from below. */
  uniform vec4 uSeenA, uSeenB;
  /** Whether there is anybody in them. */
  uniform vec2 uAny, uGround;
  /** How far the animal of the gate has stepped out of its frame. */
  uniform float uStep;
  /** The lamp blinks where a clip begins again. */
  uniform vec2 uLamp;

  const float PITCH = ${PITCH.toFixed(5)};
  const vec2 HALF = vec2(${((PICTURE * RATIO) / 2).toFixed(5)}, ${(PICTURE / 2).toFixed(5)});
  const float N = ${SHEET.toFixed(1)};

  float box(vec2 p, vec2 b, float r){
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  float hash(float n){ return fract(sin(n * 91.345) * 47453.5453); }

  ${ANIMAL}
  vec3 whole(sampler2D live, vec4 seen, float any, float ground, vec2 p){
    vec2 q = seen.xy + (p * 2.0 - 1.0) * seen.zw;
    vec3 c = texture2D(live, vec2(clamp(q.x, 0.003, 0.997), 1.0 - clamp(1.0 - q.y, 0.004, 0.996) * ${PACK.picture.toFixed(5)})).rgb;
    return grade(c, body(live, q), about(live, q, 5.0), any, ground);
  }
  /** The place in the picture that the animal has left: dark, and filled from what is round it. */
  vec3 left(vec4 seen, vec2 p, float turn){
    vec2 q = seen.xy + (p * 2.0 - 1.0) * seen.zw;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 20; i++) {
      float a = (float(i) + turn) * 2.39996, r = 0.16 + 0.05 * float(i);
      vec2 o = clamp(q + vec2(cos(a), sin(a)) * r * seen.zw, 0.01, 0.99);
      float free = 1.0 - smoothstep(0.02, 0.3, about(uLiveA, o, 2.0));
      vec3 c = textureLod(uLiveA, vec2(o.x, 1.0 - (1.0 - o.y) * ${PACK.picture.toFixed(5)}), 3.0).rgb;
      sum += vec4(c, 1.0) * (free / (r * r) + 1e-4);
    }
    return grade(sum.rgb / sum.w, 0.0, 0.4, 1.0, uGround.x) * 0.8;
  }

  /** Light that comes through a point of it, and whether there is film at all. */
  vec4 piece(float n, float f, float x, float v, float aa, float lod){
    // Half as much again: somebody has picked this one.
    bool picked = fract(n) > 0.25;
    n = floor(n + 0.01);
    // Ten holes to a frame, along both rims.
    vec2 q = vec2((fract(f * 10.0) - 0.5) * PITCH / 10.0, abs(v) - 0.405);
    float hole = smoothstep(-aa, aa, box(q, vec2(0.026, 0.034), 0.012));
    vec3 c = vec3(0.0);
    float in_ = 1.0 - smoothstep(-aa, aa, box(vec2(x, v), HALF, 0.014));
    vec2 p = vec2(x / HALF.x, v / HALF.y) * 0.5 + 0.5;
    if (n < -0.5) {
      return vec4(blankFrame(n, p, in_), hole);
    }
    if (in_ > 0.0) {
      vec2 e = 0.5 * exp2(lod) / uTile;
      vec2 t = clamp(p, e, 1.0 - e);
      float col = mod(n, N), row = floor(n / N);
      vec3 s = textureLod(uSheet, vec2((col + t.x) / N, 1.0 - (row + 1.0 - t.y) / N), lod).rgb;
      if (abs(n - uLive.x) < 0.5) s = mix(s, whole(uLiveA, uSeenA, uAny.x, uGround.x, p) * uLamp.x, uLive.y);
      else if (abs(n - uLive.z) < 0.5) s = mix(s, whole(uLiveB, uSeenB, uAny.y, uGround.y, p) * uLamp.y, uLive.w);
      if (uStep > 0.01 && abs(n - uLive.x) < 0.5) {
        float gone = smoothstep(0.02, 0.35, about(uLiveA, uSeenA.xy + (p * 2.0 - 1.0) * uSeenA.zw, 2.0));
        if (gone > 0.0) s = mix(s, left(uSeenA, p, hash(gl_FragCoord.x + gl_FragCoord.y * 0.37)) * uLamp.x, gone * uStep * uLive.y);
      }
      // At dusk these cameras see some of the dark as well, and it comes out purple.
      s.b -= 0.8 * max(min(s.r, s.b) - s.g, 0.0);
      // As small as this, what is light and what is dark have to be further apart.
      c = lampOf(mix(s, s * s * (3.0 - 2.0 * s), 0.3) * 1.08);
      // The lamp behind it is brightest in the middle, and it is a warm one.
      vec2 off = p - 0.5;
      c *= (1.12 - 0.5 * dot(off, off)) * vec3(1.04, 1.0, 0.95);
    }
    // Round the pictures it is brown, and the lamp comes through that too: most of it where
    // the holes are.
    vec3 bare = vec3(0.094, 0.033, 0.011) * (0.5 + 0.9 * smoothstep(0.34, 0.41, abs(v)) * (1.0 - smoothstep(0.43, 0.5, abs(v))));
    c = mix(bare, c, in_);
    // The print along the rim: over the picture what the camera says, under it which frame it is.
    float rim = (abs(v) - 0.449) / 0.044;
    if (rim > 0.0 && rim < 1.0 && v > 0.0) {
      float ink = texture2D(uPrint, vec2(x / PITCH + 0.5, 1.0 - (n + 1.0 - rim) / (N * N))).a;
      c = mix(c, vec3(1.0, 0.6, 0.19) * 0.62, ink);
    }
    if (v < 0.0 && abs(v) > 0.458 && abs(v) < 0.486) {
      // Bars of light at the foot of it, as the makers of film print them.
      float bar = step(0.5, hash(floor(f * 150.0) + n * 3.0)) * step(abs(x / PITCH + 0.2), 0.05);
      c += vec3(0.95, 0.5, 0.13) * bar * 0.3 * (1.0 - smoothstep(0.004, 0.012, aa));
    }
    if (picked) {
      // As one marks a contact sheet: round the frame in red, with a wax pencil, by hand.
      vec2 w = vec2(x, v);
      w += 0.012 * vec2(sin(v * 9.0 + n), sin(x * 7.0 + n * 1.7)) + 0.004 * vec2(sin(v * 31.0 + n * 3.0), sin(x * 27.0 + n * 2.0));
      w = mat2(1.0, 0.018, -0.018, 1.0) * w;
      float line = abs(box(w, HALF * vec2(0.985, 0.975), 0.16)) - 0.011 - 0.004 * sin((x - v) * 13.0 + n);
      float wax = 1.0 - smoothstep(-aa, aa + 0.003, line);
      // It catches on the grain of the film and skips where the hand was quick.
      wax *= 0.72 + 0.28 * smoothstep(0.25, 0.6, hash(floor(x * 190.0) + floor(v * 190.0) * 57.0));
      c = mix(c, vec3(0.62, 0.035, 0.018), wax * 0.9);
    }
    return vec4(c, hole);
  }`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform highp sampler2D uOrder;
  uniform vec3 uSky, uFog, uKey, uKeyLight, uLit;
  uniform float uAt, uCount, uBlur, uGain, uHaze, uGateFar, uOver;
  uniform vec2 uEnds;
  varying vec2 vFilm;
  varying vec3 vAt, vFacing;
  ${SHOWN}
  vec3 lampOf(vec3 s){ return shown(s); }
  /** The end of the roll was lit up when it was put in. */
  vec3 blankFrame(float n, vec2 p, float in_){
    float burn = smoothstep(0.1, 0.95, p.x + 0.16 * sin(p.y * 5.0 + 1.3) + 0.07 * sin(p.y * 13.0));
    vec3 c = mix(vec3(0.02, 0.004, 0.002), vec3(0.95, 0.3, 0.05), burn) + vec3(1.0, 0.75, 0.4) * pow(burn, 5.0) * 0.8;
    return c * mix(0.25, 1.0, in_) * 0.5;
  }
  ${FILM}
  vec4 film(float f, float v, float aa, float lod){
    float idx = floor(f + 0.5);
    return piece(texelFetch(uOrder, ivec2(int(mod(idx, uCount) + 0.5), 0), 0).r, f, (f - idx) * PITCH, v, aa, lod);
  }

  void main(){
    float s = vFilm.x, v = vFilm.y;
    // Its far end is lost in the air, and the near one goes past the eye.
    float ends = smoothstep(uEnds.x, uEnds.x + 2.6, s) * (1.0 - smoothstep(uEnds.y - 0.35, uEnds.y, s));
    if (ends < 0.004) discard;
    float f = s + uAt;
    vec2 dx = dFdx(vFilm), dy = dFdy(vFilm);
    float aa = max(0.0008, 0.75 * max(length(vec2(dx.x * PITCH, dx.y)), length(vec2(dy.x * PITCH, dy.y))));
    vec2 px = vec2(length(vec2(dx.x, dy.x)) * PITCH / (2.0 * HALF.x), length(vec2(dx.y, dy.y)) / (2.0 * HALF.y)) * uTile;
    float lod = clamp(log2(max(px.x, px.y)) - 0.35, 0.0, 3.0);
    vec4 got = vec4(0.0);
    if (uBlur < 0.03) got = film(f, v, aa, lod);
    else {
      // So fast that the frames run into one another while the shutter is open.
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < 6; i++) got += film(f + uBlur * ((float(i) + turn) / 6.0 - 0.5), v, aa + uBlur * 0.05, max(lod, 1.0)) / 6.0;
    }
    float alpha = got.a * ends * (1.0 - smoothstep(0.5 - aa, 0.5, abs(v)));
    if (alpha < 0.01) discard;

    vec3 V = normalize(cameraPosition - vAt);
    vec3 n = normalize(vFacing);
    float side = dot(n, V);
    vec3 N_ = side < 0.0 ? -n : n;
    float face = abs(side);
    // Behind the picture is the dull side: less light comes to that, and less colour.
    vec3 c = got.rgb * uGain;
    if (side < 0.0) c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 0.9, 0.75), 0.35) * 0.7;
    // The frame in the gate has the lamp; the rest wait their turn.
    c *= mix(uLit.x, uLit.y, exp(-s * s * 1.7)) * (1.0 + uLit.z * exp(-(s - uOver) * (s - uOver) * 5.0));
    // Whoever has stepped out of it throws a shadow on it, holes and all.
    if (uStep > 0.01 && abs(s) < 1.1) {
      vec2 q = vec2(s * PITCH, v) / HALF * 0.5 + 0.5 - vec2(0.035, -0.06) * uStep;
      q = uSeenA.xy + (q * 2.0 - 1.0) * uSeenA.zw;
      vec2 in_ = step(vec2(0.0), q) * step(q, vec2(1.0));
      c *= 1.0 - mix(0.8, 0.45, uGround.x) * uStep * in_.x * in_.y * smoothstep(0.05, 0.9, about(uLiveA, q, 3.0));
    }
    // Seen along its surface hardly any of the light gets out.
    c *= smoothstep(0.02, 0.36, face);

    // The film itself: dark, a little brown, and shiny.
    vec3 base = vec3(0.016, 0.0115, 0.01);
    float fresnel = 0.035 + 0.55 * pow(max(1.0 - face, 0.0), 4.0);
    vec3 R = reflect(-V, N_);
    vec3 shine = uSky * (0.4 + 0.3 * R.y) * fresnel;
    float spec = pow(max(dot(R, uKey), 0.0), 70.0) + 0.25 * pow(max(dot(R, uKey), 0.0), 9.0);
    shine += uKeyLight * spec * (0.16 + fresnel);
    c += base * (0.4 + uSky * 1.4) + shine;
    // It is cut from a sheet, and the cut catches the light.
    c += (uSky * 0.35 + uKeyLight * 0.1) * smoothstep(0.5 - 0.006 - aa * 2.0, 0.5 - aa, abs(v));

    float far = length(cameraPosition - vAt) / uGateFar;
    c = mix(c, uFog, uHaze * smoothstep(1.6, 6.5, far));
    gl_FragColor = vec4(c, alpha);
  }`;

const blank = () => {
  const t = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

export type Strip = ReturnType<typeof buildStrip>;

export function buildStrip(tile: [number, number], printTall: number) {
  const geometry = new BufferGeometry();
  const count = MANY * ACROSS;
  const at = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const facing = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const film = new Float32Array(count * 2);
  for (let i = 0; i < MANY; i += 1)
    for (let j = 0; j < ACROSS; j += 1)
      film.set([(i - BEFORE) * STEP, j / (ACROSS - 1) - 0.5], (i * ACROSS + j) * 2);
  const index = new BufferAttribute(new Uint16Array((MANY - 1) * (ACROSS - 1) * 6), 1).setUsage(
    DynamicDrawUsage
  );
  geometry.setAttribute('position', at);
  geometry.setAttribute('normal', facing);
  geometry.setAttribute('film', new BufferAttribute(film, 2));
  geometry.setIndex(index);

  const order = new DataTexture(new Float32Array(128), 128, 1, RedFormat, FloatType);
  order.minFilter = NearestFilter;
  order.magFilter = NearestFilter;
  const nothing = blank();
  const uniforms = {
    uSheet: { value: nothing as Texture },
    uLiveA: { value: nothing as Texture },
    uLiveB: { value: nothing as Texture },
    uPrint: { value: nothing as Texture },
    uOrder: { value: order },
    uTile: { value: new Vector2(...tile) },
    /** Clip and weight, twice. */
    uLive: { value: new Vector4(-9, 0, -9, 0) },
    uSky: { value: new Color() },
    uFog: { value: new Color() },
    uKey: { value: new Vector3(0, 1, 0) },
    uKeyLight: { value: new Color() },
    uSeenA: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uSeenB: { value: new Vector4(0.5, 0.5, 0.5, 0.5) },
    uAny: { value: new Vector2() },
    uGround: { value: new Vector2(0.5, 0.5) },
    uStep: { value: 0 },
    uLamp: { value: new Vector2(1, 1) },
    /** How bright the frames are, the one in the gate, and the one under the hand on top of that. */
    uLit: { value: new Vector3(1, 1.25, 0) },
    uAt: { value: 0 },
    uCount: { value: 1 },
    uBlur: { value: 0 },
    uGain: { value: 1 },
    uHaze: { value: 0.18 },
    uGateFar: { value: 1 },
    uOver: { value: -99 },
    uEnds: { value: new Vector2(-1, 1) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    transparent: true,
    toneMapped: false,
  });
  // Both sides in one go: which of them is nearer is settled by the order of its pieces.
  material.forceSinglePass = true;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;

  const pieces = Array.from({ length: MANY - 1 }, (_, i) => i);
  const depth = new Float32Array(MANY - 1);
  return {
    mesh,
    uniforms,
    at,
    facing,
    /** The print is drawn when it is first wanted: the letters have come by then. */
    dress() {
      if (uniforms.uPrint.value === nothing) uniforms.uPrint.value = printRim(printTall);
    },
    /** What is on it, in order. */
    load(frames: number[]) {
      const data = order.image.data as Float32Array;
      // The ones a photograph was made from are marked.
      frames.forEach((n, i) => (data[i] = n + (hasPrint(n) ? 0.5 : 0)));
      order.needsUpdate = true;
      uniforms.uCount.value = frames.length;
    },
    /** Its pieces from the farthest to the nearest, or its near part would hide behind the far. */
    sort(x: number, y: number, z: number) {
      const p = at.array as Float32Array;
      for (let i = 0; i < MANY - 1; i += 1) {
        const k = (i * ACROSS + 2) * 3;
        depth[i] = (p[k] - x) ** 2 + (p[k + 1] - y) ** 2 + (p[k + 2] - z) ** 2;
      }
      pieces.sort((a, b) => depth[b] - depth[a]);
      const to = index.array as Uint16Array;
      let n = 0;
      for (const i of pieces)
        for (let j = 0; j < ACROSS - 1; j += 1) {
          const a = i * ACROSS + j;
          const b = a + ACROSS;
          to[n] = a;
          to[n + 1] = b;
          to[n + 2] = a + 1;
          to[n + 3] = a + 1;
          to[n + 4] = b;
          to[n + 5] = b + 1;
          n += 6;
        }
      index.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      order.dispose();
      nothing.dispose();
      if (uniforms.uPrint.value !== nothing) uniforms.uPrint.value.dispose();
    },
  };
}
