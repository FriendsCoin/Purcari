/**
 * An animal made of a hundred thousand soft strokes. Each stroke is a small ellipsoid of
 * colour in space, so feathers and fur keep their softness from any side, and the whole
 * can come apart into sparks and gather again.
 *
 * A stroke knows its colour and nothing of light. What turns it to the lamp is worked out
 * when the cloud is read: which way is out of the body there, how deep in a fold it lies,
 * and the body itself as a small block of density, for the lamp to throw shadows through.
 */

import {
  AddEquation,
  Color,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  DataUtils,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAIntegerFormat,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  Float32BufferAttribute,
  type Camera,
  type IUniform,
  type WebGLRenderer,
} from 'three';

/** Strokes to a row of the textures they are kept in. */
const ROW = 1024;
/** Cells along the longest side of the block of density. */
const CELLS = 56;

export interface Strokes {
  count: number;
  /** Where each is, scene units: three numbers a stroke. */
  at: Float32Array;
  /** How much of the light it stops, 0–1. */
  solid: Float32Array;
  geo: DataTexture;
  shape: DataTexture;
  body: Data3DTexture;
  low: Vector3;
  span: Vector3;
}

/** Undoes the packing: `scripts/bake/clouds.py` writes it. */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(stream).arrayBuffer();
}

const LARGEST = [
  [1, 2, 3],
  [0, 2, 3],
  [0, 1, 3],
  [0, 1, 2],
];

/** One file of strokes, laid out in the arrays from `first` on. */
interface Laid {
  at: Float32Array;
  solid: Float32Array;
  scale: Float32Array;
  turn: Float32Array;
  tint: Uint8Array;
}
const HEAD = 36;

/**
 * Reads a cloud, `tall` scene units from its lowest stroke to its highest: the strokes that
 * matter most and, where there is a second file, the finer ones. It is a few frames' work,
 * and stops wherever a frame has no more time for it.
 */
export function* readStrokes(raws: ArrayBuffer[], tall: number): Generator<void, Strokes> {
  const counts = raws.map(r => new DataView(r).getUint32(0, true));
  const all = counts.reduce((n, c) => n + c, 0);
  const laid: Laid = {
    at: new Float32Array(all * 3),
    solid: new Float32Array(all),
    scale: new Float32Array(all * 3),
    turn: new Float32Array(all * 4),
    tint: new Uint8Array(all * 4),
  };
  let first = 0;
  for (const [k, raw] of raws.entries()) {
    yield* lay(raw, tall, first, laid);
    first += counts[k];
  }
  return yield* dress(all, laid);
}

/** A file is planes of bytes, neighbours in space following one another as differences. */
function* lay(raw: ArrayBuffer, tall: number, first: number, out: Laid): Generator<void> {
  const head = new DataView(raw);
  const count = head.getUint32(0, true);
  const f = (k: number) => head.getFloat32(4 + k * 4, true);
  const low = [f(0), f(1), f(2)];
  const high = [f(3), f(4), f(5)];
  const [thin, thick] = [f(6), f(7)];
  const size = tall / (high[1] - low[1]);
  const bytes = new Uint8Array(raw, HEAD);
  let from = 0;
  const plane = () => {
    const p = bytes.subarray(from, from + count);
    from += count;
    return p;
  };

  const at = out.at.subarray(first * 3);
  const scale = out.scale.subarray(first * 3);
  const turn = out.turn.subarray(first * 4);
  const tint = out.tint.subarray(first * 4);
  for (let axis = 0; axis < 3; axis += 1) {
    const big = plane();
    const small = plane();
    let v = 0;
    const span = (high[axis] - low[axis]) * size;
    // Stands on the ground, its middle over the origin.
    const off = axis === 1 ? 0 : -span / 2;
    for (let i = 0; i < count; i += 1) {
      const d = (big[i] << 8) | small[i];
      v = (v + ((d >> 1) ^ -(d & 1))) & 0xffff;
      at[i * 3 + axis] = off + (v / 65535) * span;
    }
    yield;
  }
  for (let axis = 0; axis < 3; axis += 1) {
    const p = plane();
    for (let i = 0; i < count; i += 1)
      scale[i * 3 + axis] = Math.exp(thin + (p[i] / 255) * (thick - thin)) * size;
    yield;
  }
  const which = plane();
  const rest = [plane(), plane(), plane()];
  for (let i = 0; i < count; i += 1) {
    const others = LARGEST[which[i]];
    let sum = 0;
    for (let k = 0; k < 3; k += 1) {
      const q = ((rest[k][i] - 127) / 127) * Math.SQRT1_2;
      turn[i * 4 + others[k]] = q;
      sum += q * q;
    }
    turn[i * 4 + which[i]] = Math.sqrt(Math.max(0, 1 - sum));
  }
  yield;
  for (let c = 0; c < 4; c += 1) {
    const p = plane();
    let v = 0;
    for (let i = 0; i < count; i += 1) {
      v = (v + p[i]) & 0xff;
      tint[i * 4 + c] = v;
    }
  }
  for (let i = 0; i < count; i += 1) out.solid[first + i] = tint[i * 4 + 3] / 255;
  yield;
}

/** Everything the shader needs of a cloud that can be known before there is any light. */
function* dress(count: number, { at, solid, scale, turn, tint }: Laid): Generator<void, Strokes> {
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < count * 3; i += 1) {
    const k = i % 3;
    if (at[i] < lo[k]) lo[k] = at[i];
    if (at[i] > hi[k]) hi[k] = at[i];
  }
  const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const cell = long / (CELLS - 6);
  const low = new Vector3(lo[0] - cell * 3, lo[1] - cell * 3, lo[2] - cell * 3);
  const n = [0, 1, 2].map(k => Math.min(CELLS, Math.ceil((hi[k] - lo[k]) / cell) + 6));
  const span = new Vector3(n[0] * cell, n[1] * cell, n[2] * cell);

  // The body as density: every stroke leaves its volume where it is.
  const [nx, ny, nz] = n;
  let den: Float32Array = new Float32Array(nx * ny * nz);
  for (let i = 0; i < count; i += 1) {
    const x = Math.floor((at[i * 3] - low.x) / cell);
    const y = Math.floor((at[i * 3 + 1] - low.y) / cell);
    const z = Math.floor((at[i * 3 + 2] - low.z) / cell);
    const s = scale[i * 3] * scale[i * 3 + 1] + scale[i * 3 + 1] * scale[i * 3 + 2];
    den[x + nx * (y + ny * z)] += (solid[i] * (s + scale[i * 3] * scale[i * 3 + 2])) / cell ** 2;
  }
  const step = [1, nx, nx * ny];
  const blur = (src: Float32Array) => {
    let a = src;
    for (let axis = 0; axis < 3; axis += 1) {
      const out = new Float32Array(a.length);
      const d = step[axis];
      for (let i = d; i < a.length - d; i += 1)
        out[i] = a[i - d] * 0.27 + a[i] * 0.46 + a[i + d] * 0.27;
      a = out;
    }
    return a;
  };
  yield;
  den = blur(den);
  // Strokes lie on the skin only: inside of it is as solid as the skin itself.
  const soft = blur(blur(den));
  yield;
  const look = (x: number, y: number, z: number) => {
    const fx = (x - low.x) / cell - 0.5;
    const fy = (y - low.y) / cell - 0.5;
    const fz = (z - low.z) / cell - 0.5;
    const ix = Math.min(nx - 2, Math.max(0, Math.floor(fx)));
    const iy = Math.min(ny - 2, Math.max(0, Math.floor(fy)));
    const iz = Math.min(nz - 2, Math.max(0, Math.floor(fz)));
    const [ax, ay, az] = [fx - ix, fy - iy, fz - iz];
    const k = ix + nx * (iy + ny * iz);
    const row = (o: number) => soft[o] * (1 - ax) + soft[o + 1] * ax;
    const near = row(k) * (1 - ay) + row(k + nx) * ay;
    const far = row(k + nx * ny) * (1 - ay) + row(k + nx * ny + nx) * ay;
    return near * (1 - az) + far * az;
  };
  const filled = fill(den, n);
  yield;
  const block = new Uint8Array(den.length);
  for (let i = 0; i < den.length; i += 1)
    block[i] = Math.min(255, Math.round((1 - Math.exp(-filled[i] * 1.6)) * 255));

  const rows = Math.ceil(count / ROW);
  const geo = new Uint32Array(ROW * rows * 4);
  const shape = new Uint32Array(ROW * rows * 4);
  const bits = new Float32Array(3);
  const word = new Uint32Array(bits.buffer);
  const half = DataUtils.toHalfFloat;
  for (let i = 0; i < count; i += 1) {
    if (i % 1500 === 0) yield;
    const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
    bits[0] = x;
    bits[1] = y;
    bits[2] = z;
    const t = i * 4;
    geo.set(word, t);
    geo[t + 3] = tint[t] | (tint[t + 1] << 8) | (tint[t + 2] << 16) | (tint[t + 3] << 24);

    const [qw, qx, qy, qz] = [turn[t], turn[t + 1], turn[t + 2], turn[t + 3]];
    const m = [
      1 - 2 * (qy * qy + qz * qz),
      2 * (qx * qy - qw * qz),
      2 * (qx * qz + qw * qy),
      2 * (qx * qy + qw * qz),
      1 - 2 * (qx * qx + qz * qz),
      2 * (qy * qz - qw * qx),
      2 * (qx * qz - qw * qy),
      2 * (qy * qz + qw * qx),
      1 - 2 * (qx * qx + qy * qy),
    ];
    const s = [scale[i * 3], scale[i * 3 + 1], scale[i * 3 + 2]];
    const v = (a: number, b: number) =>
      m[a * 3] * m[b * 3] * s[0] * s[0] +
      m[a * 3 + 1] * m[b * 3 + 1] * s[1] * s[1] +
      m[a * 3 + 2] * m[b * 3 + 2] * s[2] * s[2];
    shape[t] = half(v(0, 0)) | (half(v(0, 1)) << 16);
    shape[t + 1] = half(v(0, 2)) | (half(v(1, 1)) << 16);
    shape[t + 2] = half(v(1, 2)) | (half(v(2, 2)) << 16);

    // Out of the body is where it thins; a flat stroke lies the way its feather lies.
    const e = cell * 0.9;
    let gx = look(x - e, y, z) - look(x + e, y, z);
    let gy = look(x, y - e, z) - look(x, y + e, z);
    let gz = look(x, y, z - e) - look(x, y, z + e);
    let g = Math.hypot(gx, gy, gz) || 1;
    gx /= g;
    gy /= g;
    gz /= g;
    const flat = s[0] < s[1] ? (s[0] < s[2] ? 0 : 2) : s[1] < s[2] ? 1 : 2;
    const mid = s[0] + s[1] + s[2] - Math.min(...s) - Math.max(...s);
    const lies = 0.75 * Math.max(0, 1 - s[flat] / mid);
    const side = m[flat] * gx + m[flat + 3] * gy + m[flat + 6] * gz;
    const w = (side < 0 ? -lies : lies) * Math.min(1, Math.abs(side) * 2);
    gx += m[flat] * w;
    gy += m[flat + 3] * w;
    gz += m[flat + 6] * w;
    g = Math.hypot(gx, gy, gz) || 1;
    gx /= g;
    gy /= g;
    gz /= g;
    const deep =
      look(x + gx * cell * 2, y + gy * cell * 2, z + gz * cell * 2) +
      look(x + gx * cell * 4, y + gy * cell * 4, z + gz * cell * 4);
    const open = Math.exp(-deep * 1.1);
    // The two numbers a direction needs, folded out of an octahedron.
    const l = Math.abs(gx) + Math.abs(gy) + Math.abs(gz);
    let ox = gx / l;
    let oy = gy / l;
    if (gz < 0) {
      const f = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1);
      oy = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1);
      ox = f;
    }
    const dice = (Math.imul(i, 2654435761) >>> 24) & 255;
    shape[t + 3] =
      Math.round((ox * 0.5 + 0.5) * 255) |
      (Math.round((oy * 0.5 + 0.5) * 255) << 8) |
      (Math.round(open * 255) << 16) |
      (dice << 24);
  }
  const table = (data: Uint32Array) => {
    const tex = new DataTexture(data, ROW, rows, RGBAIntegerFormat, UnsignedIntType);
    tex.internalFormat = 'RGBA32UI';
    tex.minFilter = tex.magFilter = NearestFilter;
    tex.needsUpdate = true;
    return tex;
  };
  const body = new Data3DTexture(block, nx, ny, nz);
  body.format = RedFormat;
  body.type = UnsignedByteType;
  body.minFilter = body.magFilter = LinearFilter;
  body.unpackAlignment = 1;
  body.needsUpdate = true;
  return { count, at, solid, geo: table(geo), shape: table(shape), body, low, span };
}

/** What no way leads out of is inside, and is taken for solid. */
function fill(den: Float32Array, [nx, ny, nz]: number[]): Float32Array {
  const out = Float32Array.from(den);
  const open = new Uint8Array(den.length);
  const queue = [0];
  open[0] = 1;
  while (queue.length) {
    const i = queue.pop() as number;
    const x = i % nx;
    const y = Math.floor(i / nx) % ny;
    const z = Math.floor(i / (nx * ny));
    const go = (j: number) => {
      if (open[j] || den[j] > 0.35) return;
      open[j] = 1;
      queue.push(j);
    };
    if (x > 0) go(i - 1);
    if (x < nx - 1) go(i + 1);
    if (y > 0) go(i - nx);
    if (y < ny - 1) go(i + nx);
    if (z > 0) go(i - nx * ny);
    if (z < nz - 1) go(i + nx * ny);
  }
  for (let i = 0; i < out.length; i += 1) if (!open[i]) out[i] = Math.max(out[i], 1.2);
  return out;
}

/** What all the clouds of a scene are lit by. */
export interface CloudLight {
  [name: string]: IUniform;
  uLamp: { value: Vector3 };
  /** Its colour, and how strong it is a scene unit away. */
  uWarm: { value: Color };
  uMoon: { value: Vector3 };
  uCold: { value: Color };
  uSky: { value: Color };
  uDeep: { value: Color };
  uTime: { value: number };
}

const VERTEX = /* glsl */ `
  precision highp usampler2D;
  precision highp sampler3D;
  uniform usampler2D uGeo, uShape;
  uniform sampler3D uBody;
  uniform vec3 uLow, uSpan, uLamp, uWarm, uMoon, uCold, uSky, uDeep, uWind, uNeck, uFace, uSpark;
  uniform vec4 uBends;
  uniform vec2 uView;
  uniform float uTime, uGone, uTall, uFat, uShown, uBreath;
  attribute uint aI;
  varying vec4 vC;
  varying vec2 vQ;
  float body(vec3 p){
    vec3 uvw = (p - uLow) / uSpan;
    vec3 in1 = step(vec3(0.0), uvw) * step(uvw, vec3(1.0));
    return textureLod(uBody, uvw, 0.0).r * in1.x * in1.y * in1.z;
  }
  vec3 flow(vec3 p){
    return vec3(
      sin(p.y * 1.3 + uTime * 0.31) + sin(p.z * 2.1 - uTime * 0.23),
      sin(p.z * 1.1 + 2.0 + uTime * 0.27) + sin(p.x * 1.9 + uTime * 0.19),
      sin(p.x * 1.2 + 4.0 - uTime * 0.29) + sin(p.y * 2.3 + uTime * 0.21));
  }
  mat3 turned(vec4 q){
    vec3 a = q.xyz;
    float s = sin(q.w), c = cos(q.w), k = 1.0 - c;
    return mat3(
      a.x * a.x * k + c, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
      a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.z * a.y * k + a.x * s,
      a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c);
  }
  void main(){
    ivec2 cell = ivec2(int(aI) & ${ROW - 1}, int(aI) >> ${Math.log2(ROW)});
    uvec4 g = texelFetch(uGeo, cell, 0), h = texelFetch(uShape, cell, 0);
    vec3 p = uintBitsToFloat(g.xyz);
    vec4 c = vec4(uvec4(g.w, g.w >> 8, g.w >> 16, g.w >> 24) & 255u) / 255.0;
    vec4 e = vec4(uvec4(h.w, h.w >> 8, h.w >> 16, h.w >> 24) & 255u) / 255.0;
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);

    // Coming apart: from the top down or as chance has it, most strokes go out at once and
    // some fly off as sparks.
    float turnOf = 0.62 * e.w + 0.38 * (1.0 - clamp(p.y / uTall, 0.0, 1.0));
    float k = clamp(uGone * 1.75 - turnOf * 0.75, 0.0, 1.0);
    float spark = step(0.86, fract(e.w * 7.13 + c.g));
    float a = c.a * uShown * (1.0 - smoothstep(spark > 0.5 ? 0.62 : 0.04, spark > 0.5 ? 1.0 : 0.42, k));
    if (a < 0.004) return;

    vec2 xy = unpackHalf2x16(h.x), zy = unpackHalf2x16(h.y), yz = unpackHalf2x16(h.z);
    mat3 S = mat3(xy.x, xy.y, zy.x, xy.y, zy.y, yz.x, zy.x, yz.x, yz.y) * uFat * uFat;
    vec2 o = e.xy * 2.0 - 1.0;
    vec3 n = vec3(o, 1.0 - abs(o.x) - abs(o.y));
    if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
    n = normalize(n);

    // It looks round after the lamp: all beyond the neck turns, and the neck gives way.
    vec3 still = p;
    float w = smoothstep(-uBends.x, uBends.x, dot(p - uNeck, uFace)) * smoothstep(uBends.z, uBends.y, distance(p, uNeck));
    if (w > 0.001 && abs(uBends.w) > 0.0005) {
      mat3 R = turned(vec4(0.0, 1.0, 0.0, uBends.w * w));
      p = uNeck + R * (p - uNeck);
      n = R * n;
      S = R * S * transpose(R);
    }
    // And breathes, the more so the more of it there is.
    p += n * uBreath * uTall * 0.0022 * smoothstep(0.35, 0.8, body(still - n * uTall * 0.05)) * smoothstep(0.12, 0.3, still.y / uTall);

    mat3 turn = mat3(modelMatrix);
    vec3 at = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 N = normalize(turn * n);

    // ------------------------------------------------------------------ light
    vec3 albedo = pow(c.rgb, vec3(2.2));
    // A lantern makes warm coats warmer still; they are brown, not orange.
    albedo = mix(vec3(dot(albedo, vec3(0.3, 0.59, 0.11))), albedo, 0.84);
    vec3 toLamp = uLamp - at;
    float far = length(toLamp);
    vec3 L = toLamp / far;
    vec3 V = normalize(cameraPosition - at);
    // Through its own body: a few steps toward the lamp, in the body's own space.
    vec3 l = transpose(turn) * L;
    float reach = min(far, uTall * 0.5) / 9.0, through = 0.0;
    // It starts clear of the skin, or the skin would darken itself.
    for (int i = 1; i <= 9; i++) through += body(still + n * uTall * 0.036 + l * reach * (float(i) - 0.5 * e.w));
    float shade = exp(-max(through - 0.25, 0.0) * 0.85);
    float on = max((dot(N, L) + 0.28) / 1.28, 0.0);
    // Feathers let a little through, and the edge of them burns.
    float edge = pow(max(1.0 - abs(dot(N, V)), 0.0), 3.0);
    float open = mix(0.35, 1.0, e.z);
    vec3 warm = uWarm / (60.0 + far * far) * 60.0;
    vec3 light = warm * on * shade * mix(0.6, 1.0, e.z);
    vec3 H = normalize(L + V);
    // Dark plumage has no colour to be seen by: it is seen by its shine.
    float gloss = (pow(max(dot(N, H), 0.0), 26.0) * 0.08 + pow(max(dot(N, H), 0.0), 6.0) * 0.012) * shade;
    float back = max(dot(N, uMoon), 0.0);
    vec3 cold = uCold * (0.55 * back + 2.6 * edge * smoothstep(-0.25, 0.45, dot(N, uMoon))) * open;
    vec3 round = mix(uDeep, uSky, N.y * 0.5 + 0.5) * open;
    vec3 lit = albedo * (light + round) + warm * gloss + (albedo * 0.6 + 0.09) * cold;

    // White plumage close to the flame keeps its feathers: the light gives way at the top.
    float most = max(lit.r, max(lit.g, lit.b));
    if (most > 0.42) lit *= (0.42 + 0.62 * (1.0 - exp(-(most - 0.42) / 0.62))) / most;

    // ------------------------------------------------------------------ sparks
    float go = k * k * (3.0 - 2.0 * k);
    if (go > 0.0) {
      vec3 q = at * 0.16 + e.w * 3.0;
      at += (flow(q) * 2.4 + flow(q * 2.3 + 7.0)) * go * (0.5 + e.w)
        + uWind * go * go * (0.35 + 1.2 * fract(e.w * 5.7))
        + vec3(0.0, 1.0, 0.0) * go * (1.5 + 5.0 * fract(e.w * 11.3));
      float r = (0.05 + 0.06 * fract(e.w * 3.7)) * (1.0 - 0.6 * go);
      S = S * (1.0 - go) * (1.0 - go) + mat3(r * r * go);
      vec3 glow = uSpark * (0.4 + 1.6 * fract(e.w * 17.0)) * (0.7 + 0.3 * sin(uTime * 9.0 + e.w * 40.0));
      lit = mix(lit, mix(min(albedo * 4.0, vec3(1.1)), vec3(0.8), 0.45) * glow, smoothstep(0.02, 0.3, k) * mix(0.35, 1.0, spark));
    }

    // ------------------------------------------------------------------ onto the screen
    vec4 cam = viewMatrix * vec4(at, 1.0);
    if (cam.z > -0.5) return;
    mat3 M = mat3(viewMatrix) * turn;
    S = M * S * transpose(M);
    vec2 f = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * uView * 0.5;
    float z = -cam.z;
    vec3 jx = vec3(f.x / z, 0.0, f.x * cam.x / (z * z)), jy = vec3(0.0, f.y / z, f.y * cam.y / (z * z));
    vec3 sx = S * jx, sy = S * jy;
    float xx = dot(jx, sx) + 0.12, yy = dot(jy, sy) + 0.12, xyc = dot(jx, sy);
    float mid = 0.5 * (xx + yy), rad = length(vec2(0.5 * (xx - yy), xyc));
    float big = mid + rad, small = max(mid - rad, 0.08);
    vec2 way = abs(xyc) > 1e-5 ? normalize(vec2(xyc, big - xx)) : (xx >= yy ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    vec2 major = min(sqrt(2.0 * big), 420.0) * way, minor = min(sqrt(2.0 * small), 420.0) * vec2(-way.y, way.x);
    vec4 clip = projectionMatrix * cam;
    vQ = position.xy;
    vC = vec4(lit, a);
    gl_Position = clip + vec4((vQ.x * major + vQ.y * minor) / uView * 2.0 * clip.w, 0.0, 0.0);
  }`;

const FRAGMENT = /* glsl */ `
  varying vec4 vC;
  varying vec2 vQ;
  void main(){
    float r = dot(vQ, vQ);
    if (r > 4.0) discard;
    float a = exp(-r) * vC.a;
    gl_FragColor = vec4(vC.rgb * a, a);
  }`;

const QUAD = new Float32BufferAttribute([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0], 3);

/** Sorts strokes from the far ones to the near; a new order costs a few milliseconds. */
class Order {
  readonly attribute: InstancedBufferAttribute;
  private readonly keys: Uint16Array;
  private readonly slots = new Uint32Array(65537);
  private readonly from = new Vector3(0, 0, 0);
  constructor(
    private readonly at: Float32Array,
    private readonly every: number
  ) {
    const count = Math.ceil(at.length / 3 / every);
    this.keys = new Uint16Array(count);
    this.attribute = new InstancedBufferAttribute(new Uint32Array(count), 1);
    this.attribute.setUsage(35048);
  }
  /** `way` is where the eye looks, in the cloud's own space. */
  sort(way: Vector3): boolean {
    if (this.from.dot(way) > 0.9995) return false;
    this.from.copy(way);
    const { at, keys, slots, every } = this;
    const n = keys.length;
    const [x, y, z] = [way.x, way.y, way.z];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0, j = 0; i < n; i += 1, j += 3 * every) {
      const d = at[j] * x + at[j + 1] * y + at[j + 2] * z;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    const k = 65535 / (hi - lo || 1);
    slots.fill(0);
    for (let i = 0, j = 0; i < n; i += 1, j += 3 * every) {
      const key = (hi - at[j] * x - at[j + 1] * y - at[j + 2] * z) * k;
      keys[i] = key;
      slots[keys[i] + 1] += 1;
    }
    for (let i = 0; i < 65536; i += 1) slots[i + 1] += slots[i];
    const out = this.attribute.array as Uint32Array;
    for (let i = 0; i < n; i += 1) {
      out[slots[keys[i]]] = i * every;
      slots[keys[i]] += 1;
    }
    this.attribute.needsUpdate = true;
    return true;
  }
}

/** One cloud in the scene, and the thinner one the water shows. */
export class Cloud {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly mirror: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly own = {
    uGone: { value: 0 },
    uShown: { value: 1 },
    uWind: { value: new Vector3() },
    uSpark: { value: new Color(3.2, 1.7, 0.62) },
    uNeck: { value: new Vector3() },
    uFace: { value: new Vector3(0, 1, 0) },
    /** How soft the neck is, how far the head reaches whole, where it ends, the turn. */
    uBends: { value: new Vector4(1, 1e3, 2e3, 0) },
    uBreath: { value: 0 },
  };
  private readonly orders: [Order, Order];
  private readonly back = new Matrix4();
  private readonly way = new Vector3();
  private odd = 0;

  constructor(
    readonly strokes: Strokes,
    light: CloudLight,
    tall: number,
    private readonly eye: { camera: Camera | null },
    /** How much bigger the strokes are drawn where there are fewer of them. */
    fat = 1
  ) {
    const make = (every: number, more: number) => {
      const order = new Order(strokes.at, every);
      const g = new InstancedBufferGeometry();
      g.setAttribute('position', QUAD);
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aI', order.attribute);
      const uView = { value: new Vector2(1600, 900) };
      const mesh = new Mesh(
        g,
        new ShaderMaterial({
          uniforms: {
            ...light,
            ...this.own,
            uView,
            uGeo: { value: strokes.geo },
            uShape: { value: strokes.shape },
            uBody: { value: strokes.body },
            uLow: { value: strokes.low },
            uSpan: { value: strokes.span },
            uTall: { value: tall },
            uFat: { value: fat * more },
          },
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: CustomBlending,
          blendEquation: AddEquation,
          blendSrc: OneFactor,
          blendDst: OneMinusSrcAlphaFactor,
        })
      );
      mesh.frustumCulled = false;
      const count = order.attribute.count;
      mesh.onBeforeRender = (gl: WebGLRenderer, _scene, camera) => {
        // The water looks with an eye of its own, and has its own cloud to look at.
        g.instanceCount = (camera === eye.camera) === (every === 1) ? count : 0;
        const target = gl.getRenderTarget();
        if (target) uView.value.set(target.width, target.height);
        else gl.getDrawingBufferSize(uView.value);
        (mesh.material as ShaderMaterial).uniformsNeedUpdate = true;
      };
      return { mesh, order };
    };
    const seen = make(1, 1);
    const wet = make(3, 1.45);
    this.mesh = seen.mesh;
    this.mirror = wet.mesh;
    this.orders = [seen.order, wet.order];
  }

  /** Puts the strokes in order for the eye, one of the two clouds a frame. */
  sort(): void {
    if (!this.eye.camera) return;
    this.odd ^= 1;
    this.mesh.updateWorldMatrix(true, false);
    this.back.copy(this.mesh.matrixWorld).invert();
    const { way } = this;
    this.eye.camera.getWorldDirection(way);
    if (this.odd) way.y = -way.y;
    way.transformDirection(this.back);
    this.orders[this.odd].sort(way);
  }

  dispose(): void {
    for (const m of [this.mesh, this.mirror]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.strokes.geo.dispose();
    this.strokes.shape.dispose();
    this.strokes.body.dispose();
  }
}
