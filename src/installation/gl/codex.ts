/**
 * The Red Book, open over the night lake. The left page is written, and on the right one
 * the animal of the old plate stands up out of its paper, with its landscape behind it.
 * To turn a page the picture lies down, the leaf goes over, and the next one stands up.
 */

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  type IUniform,
} from 'three';
import { BOOK, SEAL, pageRise, plateOf } from '../bookModel';
import type { Archive } from '../data';
import { plateFile } from '../plateFiles';
import { redOf, type RedEntry } from '../red';
import type { World } from '../world';
import { faces, writeLeaf } from './leaf';
import { loadPicture } from './picture';

/** Seconds from one page to the next: lying down, going over, standing up. */
const LIES = 0.5;
const GOES = [0.38, 1.5];
const STANDS = [1.36, 2.7];
const { wide: W, tall: D } = BOOK;

const COMMON = /* glsl */ `
  uniform vec3 uLamp, uMoonlit;
  uniform sampler2D uPlate;
  uniform vec2 uCard;
  uniform float uLean, uPower, uOver;
  const vec3 PAPER = vec3(0.862, 0.784, 0.624);
  const float RISE = ${pageRise(BOOK.middle).toFixed(4)};
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 straight(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
  // The sheet a plate comes on: the picture, under it its two masks, and under those the
  // landscape with the animal painted out.
  vec2 whole(vec2 uv){ return vec2(uv.x, 1.0 - (1.0 - uv.y) / 1.75); }
  vec2 mask(vec2 uv, float which){ return vec2((clamp(uv.x, 0.004, 0.996) + which) * 0.5, 1.0 - (1.0 + clamp(1.0 - uv.y, 0.004, 0.996) * 0.5) / 1.75); }
  vec2 empty(vec2 uv){ return vec2(uv.x * 0.25, 1.0 - (1.5 + (1.0 - uv.y) * 0.25) / 1.75); }
  float inside(vec2 uv){ vec2 a = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return a.x * a.y; }
  /** How much of the lamp a standing card leaves to a point of the book. */
  float leaves(vec3 p, float gap, float which){
    vec3 n = vec3(0.0, cos(uLean), sin(uLean)), up = vec3(0.0, sin(uLean), -cos(uLean));
    vec3 o = vec3(${BOOK.middle.toFixed(2)}, RISE, ${BOOK.hinge.toFixed(2)}) + n * gap;
    vec3 l = uLamp - p;
    float k = dot(o - p, n) / dot(l, n);
    if (k <= 0.0005 || k >= 1.0) return 1.0;
    vec3 q = p + l * k - o;
    vec2 uv = vec2(q.x / uCard.x + 0.5, dot(q, up) / uCard.y);
    if (inside(uv) < 0.5) return 1.0;
    float far = length(l) * k;
    float m = textureLod(uPlate, mask(uv, which), clamp(1.0 + far * 0.45, 1.0, 5.5)).r;
    // Read this soft, the sheet's neighbouring pictures would come in at the edges.
    m *= smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.03, 1.0 - uv.y) * smoothstep(0.0, 0.03, uv.x) * smoothstep(0.0, 0.03, 1.0 - uv.x);
    return 1.0 - 0.78 * m * smoothstep(0.02, 0.4, sin(uLean)) / (1.0 + far * 0.03);
  }
  /** How much of it the leaf that is going over leaves. */
  float past(vec3 p){
    if (uOver < 0.0) return 1.0;
    vec2 way = vec2(cos(uOver * 3.14159265), sin(uOver * 3.14159265));
    vec3 l = uLamp - p;
    float k = (way.y * p.x - way.x * p.y) / (way.x * l.y - way.y * l.x);
    if (k <= 0.0 || k >= 1.0) return 1.0;
    vec3 q = p + l * k;
    float r = dot(q.xy, way), soft = 0.2 + k * length(l) * 0.16;
    float there = smoothstep(${W.toFixed(1)} + soft, ${W.toFixed(1)} - soft, r) * smoothstep(-0.2, 0.4, r)
      * smoothstep(${(D / 2).toFixed(1)} + soft, ${(D / 2).toFixed(1)} - soft, abs(q.z));
    return 1.0 - 0.62 * there * smoothstep(0.0, 0.12, uOver) * smoothstep(1.0, 0.88, uOver);
  }
  /** How far out from the middle of the seal, 1 at its uneven edge. */
  float sealed(vec2 q){
    float a = atan(q.y, q.x);
    return length(q) / (${SEAL.r.toFixed(2)} * (1.0 + 0.045 * sin(a * 3.0 + 1.0) + 0.035 * sin(a * 7.0) + 0.02 * sin(a * 13.0 + 2.0)));
  }
  /** Gilt has been rubbed into its letters, so they can be read across a room. */
  vec3 waxen(float letter){ return mix(vec3(0.27, 0.006, 0.008), vec3(0.95, 0.62, 0.27), 0.85 * smoothstep(0.25, 0.75, letter)); }
  /** The lamp hangs over the reader's left shoulder; the rest is the night. */
  vec3 lit(vec3 albedo, vec3 n, vec3 p, float open){
    vec3 l = uLamp - p;
    float far = length(l);
    float on = max((dot(n, l / far) + 0.22) / 1.22, 0.0);
    vec3 lamp = vec3(1.0, 0.735, 0.45) * uPower * 900.0 / (420.0 + far * far);
    return albedo * (lamp * on * open + uMoonlit * (0.55 + 0.45 * n.y));
  }`;

/** A page as it lies: a strip from the spine out, with its cut edges. */
function pages(): BufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  const N = 36;
  const add = (x: number, y: number, z: number, edge: number) => {
    at.push(x, y, z, edge);
    return at.length / 4 - 1;
  };
  for (const side of [-1, 1]) {
    let [a, b] = [-1, -1];
    const rim: [number, number][] = [];
    for (let i = 0; i <= N; i += 1) {
      const s = W * (i / N) ** 1.6;
      const y = pageRise(s);
      const c = add(side * s, y, -D / 2, 0);
      const d = add(side * s, y, D / 2, 0);
      if (i) index.push(a, b, c, c, b, d);
      [a, b] = [c, d];
      rim.push([s, y]);
    }
    for (const z of [-D / 2, D / 2])
      rim.forEach(([s, y], i) => {
        const c = add(side * s, y, z, 1);
        const d = add(side * s, 0, z, 1);
        if (i) index.push(c - 2, d - 2, c, c, d - 2, d);
      });
    const top = pageRise(W);
    const c = [
      add(side * W, top, -D / 2, 2),
      add(side * W, 0, -D / 2, 2),
      add(side * W, top, D / 2, 2),
      add(side * W, 0, D / 2, 2),
    ];
    index.push(c[0], c[1], c[2], c[2], c[1], c[3]);
  }
  const g = new BufferGeometry();
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 4));
  g.setAttribute('position', new BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  g.setIndex(index);
  return g;
}

/** A flat grid of its own two coordinates, 0–1, a number of times over. */
function grid(n: number, m: number, layers = 1): BufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (let l = layers - 1; l >= 0; l -= 1)
    for (let j = 0; j <= m; j += 1)
      for (let i = 0; i <= n; i += 1) {
        at.push(i / n, j / m, l);
        const k = at.length / 3 - 1;
        if (i && j) index.push(k - n - 2, k - n - 1, k - 1, k - 1, k - n - 1, k);
      }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

const BLANK = () => {
  const t = new Texture();
  t.minFilter = LinearFilter;
  return t;
};

export function buildCodex(archive: Archive, world: World, fine: boolean) {
  const entries = redOf(archive);
  const group = new Group();
  const book = new Group();
  book.rotation.x = BOOK.tilt;
  book.position.set(0, BOOK.y, BOOK.z);
  group.add(book);

  const shared = {
    uLamp: { value: new Vector3(-13, 24, 19) },
    uMoonlit: { value: new Color(0.05, 0.065, 0.13) },
    uPlate: { value: BLANK() as Texture },
    uCard: { value: new Vector2(1, 1) },
    uLean: { value: 0 },
    uPower: { value: 0 },
    /** How far the leaf in the air has gone, 0–1, or -1. */
    uOver: { value: -1 },
    uTime: { value: 0 },
  };
  const material = (
    own: Record<string, IUniform>,
    vertexShader: string,
    fragmentShader: string,
    cover = false
  ) =>
    new ShaderMaterial({
      uniforms: { ...shared, ...own },
      vertexShader,
      fragmentShader: COMMON + fragmentShader,
      side: DoubleSide,
      alphaToCoverage: cover,
    });

  // The two pages that lie there.
  const uText = { value: BLANK() as Texture };
  const lying = new Mesh(
    pages(),
    material(
      { uText },
      /* glsl */ `
      attribute vec4 aAt;
      varying vec4 vAt;
      void main(){
        vAt = aAt;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt.xyz, 1.0);
      }`,
      /* glsl */ `
      uniform sampler2D uText;
      varying vec4 vAt;
      void main(){
        vec3 p = vAt.xyz;
        float s = abs(p.x), side = sign(p.x);
        if (vAt.w > 0.5) {
          // The cut edges of the leaves.
          float leaf = noise(vec2((vAt.w > 1.5 ? p.z : p.x) * 0.35, p.y * 26.0));
          vec3 n = vAt.w > 1.5 ? vec3(side, 0.0, 0.0) : vec3(0.0, 0.0, sign(p.z));
          gl_FragColor = vec4(lit(PAPER * (0.45 + 0.6 * leaf), n, p, 1.0), 1.0);
          return;
        }
        float slope = 1.3125 * exp(-s * 1.25) - 0.6 * s / ${(W * W).toFixed(1)};
        vec3 n = normalize(vec3(-side * slope, 1.0, 0.0));
        vec3 paper = PAPER * (0.965 + 0.05 * noise(p.xz * 5.0) + 0.02 * noise(p.xz * 23.0));
        float open = 1.0;
        vec3 shine = vec3(0.0);
        if (side < 0.0) {
          vec2 uv = vec2(1.0 - s / ${W.toFixed(1)}, 0.5 - p.z / ${D.toFixed(1)});
          vec2 q = vec2(s - ${SEAL.s.toFixed(2)}, p.z - ${SEAL.z.toFixed(2)});
          float r = length(q), edge = sealed(q), reach = r / max(edge, 0.001);
          float over = 1.0 - smoothstep(0.985, 1.0, edge);
          paper = straight(texture2D(uText, uv).rgb) * (0.97 + 0.05 * noise(p.xz * 5.0));
          // Where the wax has run a little over the letters' own black ground, paper again.
          paper = mix(paper, PAPER, (1.0 - over) * (1.0 - smoothstep(1.35, 1.4, r / ${SEAL.r.toFixed(2)})));
          open = 1.0 - 0.55 * smoothstep(1.35, 0.95, length(q + vec2(-0.14, -0.12)) / reach) * (1.0 - over);
          if (over > 0.0) {
            // Wax: a thick rim pressed up round a flat middle, and the letters standing in it.
            vec2 e = vec2(0.05 / ${W.toFixed(1)}, 0.05 / ${D.toFixed(1)});
            float here = texture2D(uText, uv).r;
            float dx = texture2D(uText, uv + vec2(e.x, 0.0)).r - here, dz = here - texture2D(uText, uv + vec2(0.0, e.y)).r;
            float ring = smoothstep(0.62, 0.8, edge) - smoothstep(0.86, 1.0, edge);
            float swell = 3.0 * (smoothstep(0.6, 0.72, edge) * (1.0 - smoothstep(0.72, 0.84, edge))) - 4.5 * smoothstep(0.86, 1.0, edge);
            vec2 out2 = q / max(r, 0.01);
            float lump = noise(q * 3.0) - 0.5;
            vec3 m = normalize(vec3(-out2.x * swell * 0.35 - dx * 1.5 + lump * 0.12, 1.0, -out2.y * swell * 0.35 - dz * 1.5 + lump * 0.1));
            m.x = -m.x;
            vec3 l = normalize(uLamp - p), v = normalize(vec3(0.0, 0.75, 0.66));
            float h = max(dot(m, normalize(l + v)), 0.0);
            vec3 wax = waxen(here);
            shine = over * vec3(1.0, 0.75, 0.55) * uPower * (0.6 * pow(max(h, 0.0), 90.0) + 0.07 * pow(max(h, 0.0), 14.0));
            paper = mix(paper, wax * (0.8 + 0.3 * ring), over);
            n = normalize(mix(n, m, over));
          }
        } else {
          open = leaves(p, 0.0, 1.0) * leaves(p, ${BOOK.gap.toFixed(2)}, 0.0);
        }
        // It is dark down in the gutter.
        float deep = 1.0 - 0.62 * exp(-s * 1.1);
        open *= past(p);
        gl_FragColor = vec4(lit(paper, n, p, open) * deep + shine * open, 1.0);
      }`
    )
  );
  book.add(lying);

  // The leaf that goes over: the old picture on the one side, the new page on the other.
  const over = {
    uTurn: { value: 0 },
    uOld: { value: BLANK() as Texture },
    uOldCard: { value: new Vector2(1, 1) },
    uText: { value: BLANK() as Texture },
  };
  const leaf = new Mesh(
    grid(40, 1),
    material(
      over,
      /* glsl */ `
      uniform float uTurn;
      varying vec3 vP, vN;
      varying vec2 vS;
      void main(){
        float s = position.x * ${W.toFixed(1)};
        float a = uTurn * 3.14159265;
        // The hand lifts its edge first, and the air holds it back at the end.
        float curl = 0.95 * sin(2.0 * a) / ${W.toFixed(1)};
        float from = a - curl * ${(W * 0.42).toFixed(2)};
        float now = from + curl * s;
        vec2 q = abs(curl) < 1e-4 ? s * vec2(cos(a), sin(a)) : vec2(sin(now) - sin(from), cos(from) - cos(now)) / curl;
        float rise = 1.05 * (1.0 - exp(-s * 1.25)) - 0.3 * pow(max(position.x, 0.0), 2.0);
        q.y = max(q.y, 0.0) + rise * (1.0 - 0.5 * sin(a)) + 0.05;
        vP = vec3(q.x, q.y, (position.y - 0.5) * ${D.toFixed(1)});
        vN = normalize(vec3(-sin(now), cos(now), 0.0));
        vS = vec2(s, vP.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
      }`,
      /* glsl */ `
      uniform sampler2D uOld, uText;
      uniform vec2 uOldCard;
      varying vec3 vP, vN;
      varying vec2 vS;
      void main(){
        // Wound the way it is, the side that lies uppermost before it is turned is its back.
        bool front = !gl_FrontFacing;
        vec3 paper = PAPER * (0.965 + 0.05 * noise(vS * 5.0));
        if (front) {
          vec2 uv = vec2((vS.x - ${BOOK.middle.toFixed(2)}) / uOldCard.x + 0.5, (${BOOK.hinge.toFixed(2)} - vS.y) / uOldCard.y);
          if (inside(uv) > 0.5) {
            float there = max(texture2D(uOld, mask(uv, 0.0)).r, texture2D(uOld, mask(uv, 1.0)).r);
            paper = mix(paper, straight(texture2D(uOld, whole(uv)).rgb), there);
          }
        } else {
          vec2 uv = vec2(1.0 - vS.x / ${W.toFixed(1)}, 0.5 - vS.y / ${D.toFixed(1)});
          paper = straight(texture2D(uText, uv).rgb);
          vec2 q = vec2(vS.x - ${SEAL.s.toFixed(2)}, vS.y - ${SEAL.z.toFixed(2)});
          float edge = sealed(q);
          vec3 wax = waxen(paper.r) * (1.0 - 0.45 * smoothstep(0.62, 0.72, edge) * smoothstep(0.84, 0.76, edge));
          paper = mix(paper, mix(PAPER, wax, 1.0 - smoothstep(0.98, 1.0, edge)), 1.0 - smoothstep(1.35, 1.4, length(q) / ${SEAL.r.toFixed(2)}));
        }
        vec3 n = front ? vN : -vN;
        vec3 c = lit(paper, n, vP, 1.0);
        // Paper lets some of the lamp through.
        c += paper * vec3(1.0, 0.6, 0.3) * uPower * 0.16 * max(dot(-n, normalize(uLamp - vP)), 0.0);
        gl_FragColor = vec4(c, 1.0);
      }`
    )
  );
  leaf.visible = false;
  book.add(leaf);

  // The picture: its landscape, and in front of it the animal, each cut out of thick paper.
  const LAYERS = 4;
  const cut = (which: 0 | 1) => {
    const gap = which ? 0 : BOOK.gap;
    return new Mesh(
      grid(1, 1, LAYERS),
      material(
        { uWhich: { value: which } },
        /* glsl */ `
        uniform float uLean;
        uniform vec2 uCard;
        varying vec3 vP, vN;
        varying vec2 vUv2;
        varying float vLayer;
        void main(){
          vec3 n = vec3(0.0, cos(uLean), sin(uLean)), up = vec3(0.0, sin(uLean), -cos(uLean));
          float out1 = ${gap.toFixed(2)} * smoothstep(0.0, 0.5, uLean) + ${which ? '0.03' : '0.09'} - position.z * 0.055 * smoothstep(0.0, 0.3, uLean);
          vP = vec3(${BOOK.middle.toFixed(2)} + (position.x - 0.5) * uCard.x, ${pageRise(BOOK.middle).toFixed(4)}, ${BOOK.hinge.toFixed(2)}) + up * position.y * uCard.y + n * out1;
          vN = n; vUv2 = position.xy; vLayer = position.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
        }`,
        /* glsl */ `
        uniform float uWhich;
        varying vec3 vP, vN;
        varying vec2 vUv2;
        varying float vLayer;
        void main(){
          float sharp = texture2D(uPlate, mask(vUv2, uWhich)).r;
          // A little of the paper is left all round, as scissors leave it.
          // The sheet's neighbouring pictures would come in at the edges.
          vec2 near = min(vUv2, 1.0 - vUv2);
          float wide = textureLod(uPlate, mask(clamp(vUv2, 0.03, 0.97), uWhich), 3.6).r * smoothstep(0.0, 0.03, min(near.x, near.y));
          float edge = max(fwidth(wide), 0.02);
          float shape = max(smoothstep(0.2 - edge, 0.2 + edge, wide), smoothstep(0.4, 0.6, sharp));
          if (shape < 0.05) discard;
          if (vLayer > 0.5) {
            gl_FragColor = vec4(lit(PAPER * 0.62, vN, vP, 0.7), shape);
            return;
          }
          vec3 c = straight(texture2D(uPlate, whole(vUv2)).rgb);
          float open = 1.0;
          if (uWhich > 0.5) {
            float hole = smoothstep(0.05, 0.3, textureLod(uPlate, mask(clamp(vUv2, 0.02, 0.98), 0.0), 3.0).r);
            c = mix(c, straight(texture2D(uPlate, empty(vUv2)).rgb), hole);
            open = leaves(vP, ${BOOK.gap.toFixed(2)}, 0.0);
          }
          c = mix(PAPER * 1.04, c, smoothstep(0.35, 0.65, sharp));
          c = lit(c, vN, vP, open);
          gl_FragColor = vec4(c, shape);
        }`,
        true
      )
    );
  };
  const land = cut(1);
  const animal = cut(0);
  land.renderOrder = 1;
  animal.renderOrder = 2;
  book.add(land, animal);

  // Boards and spine, in the red leather such books are bound in.
  const leather = material(
    {},
    /* glsl */ `
    varying vec3 vP, vN;
    void main(){
      vP = (vec4(position, 1.0)).xyz; vN = normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    /* glsl */ `
    varying vec3 vP, vN;
    void main(){
      vec2 q = vP.xz;
      float grain = noise(q * 6.0) * 0.5 + noise(q * 14.0) * 0.5;
      vec3 c = vec3(0.15, 0.012, 0.014) * (0.7 + 0.6 * grain);
      // Two gilt lines run round it.
      float in1 = min(${(W + 0.55).toFixed(2)} - abs(q.x), ${(D / 2 + 0.45).toFixed(2)} - abs(q.y));
      float gilt = max(1.0 - smoothstep(0.03, 0.06, abs(in1 - 0.2)), 1.0 - smoothstep(0.015, 0.035, abs(in1 - 0.34)));
      vec3 l = normalize(uLamp - vP);
      vec3 v = normalize(vec3(0.0, 0.75, 0.66));
      float h = pow(max(dot(vN, normalize(l + v)), 0.0), 30.0);
      c = mix(c, vec3(0.62, 0.36, 0.12), gilt * 0.9);
      gl_FragColor = vec4(lit(c, vN, vP, 1.0) + vec3(1.0, 0.7, 0.4) * uPower * h * (0.03 + 0.5 * gilt), 1.0);
    }`
  );
  const board = new BoxGeometry(2 * (W + 0.55), 0.42, D + 0.9);
  board.translate(0, -0.21, 0);
  book.add(new Mesh(board, leather));

  for (const o of book.children) o.frustumCulled = false;

  // ------------------------------------------------------------------ its pages
  const plates = new Map<number, Texture>();
  const leaves = new Map<number, CanvasTexture>();
  let ready = false;
  faces().then(() => {
    ready = true;
  });
  const keepNear = <T extends Texture>(kept: Map<number, T>, near: number, most: number) => {
    if (kept.size <= most) return;
    const far = [...kept.keys()].sort((a, b) => Math.abs(b - near) - Math.abs(a - near));
    for (const k of far.slice(0, kept.size - most)) {
      kept.get(k)?.dispose();
      kept.delete(k);
    }
  };
  const plateAt = (n: number) => {
    const had = plates.get(n);
    if (had) return had;
    const plate = plateOf(entries[n].sci);
    const url = plate && plateFile(plate.name);
    const t = url ? loadPicture(url) : BLANK();
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 4;
    plates.set(n, t);
    return t;
  };
  const leafAt = (n: number) => {
    const had = leaves.get(n);
    if (had) return had;
    const t = new CanvasTexture(writeLeaf(archive, entries[n], entries.length, fine ? 1 : 0.62));
    t.anisotropy = 8;
    leaves.set(n, t);
    return t;
  };
  const cardOf = ({ sci }: RedEntry, out: Vector2) => {
    const plate = plateOf(sci);
    return out.set(plate?.width ?? 1, plate?.height ?? 1);
  };
  const wrapped = (n: number) => (n + entries.length) % entries.length;

  /** The page that is open, and the one it is being turned to. */
  let shown = -1;
  let next = -1;
  let way: 1 | -1 = 1;
  let t = 0;
  /** Seconds the picture has been standing up for. */
  let up = 0;

  const showPlate = (n: number) => {
    shared.uPlate.value = plateAt(n);
    cardOf(entries[n], shared.uCard.value);
  };

  return {
    group,
    /** Which page is open, or -1 while a leaf is going over. */
    get open() {
      return next < 0 && up > 0.5 ? shown : -1;
    },
    /** One frame: `page` is the one that is wanted, `level` how much of the scene is here. */
    step(delta: number, page: number, level: number) {
      if (!ready || page < 0) {
        group.visible = false;
        return;
      }
      shared.uTime.value = world.time;
      // It comes up out of the water, and goes back.
      const deep = (1 - level) * (1 - level);
      book.position.y = BOOK.y - deep * 26 + Math.sin(world.time * 0.7) * 0.12;
      book.rotation.x = BOOK.tilt + Math.sin(world.time * 0.53) * 0.006 + deep * 0.5;
      book.rotation.z = Math.sin(world.time * 0.41) * 0.006;
      shared.uPower.value = 1.55 * level * (0.985 + 0.015 * Math.sin(world.time * 2.3));

      if (shown < 0 || level < 0.02) {
        shown = page;
        next = -1;
        up = 0;
        showPlate(page);
        uText.value = leafAt(page);
      }
      if (next < 0 && page !== shown) {
        next = page;
        const n = entries.length;
        way = wrapped(page - shown) <= n / 2 ? 1 : -1;
        t = 0;
        plateAt(page);
        leafAt(page);
      }
      if (next >= 0) {
        // Whoever leafs on in a hurry is not kept waiting.
        t += delta * (page !== next ? 2.4 : 1);
        const before = leaf.visible;
        const went = Math.min(1, Math.max(0, (t - GOES[0]) / (GOES[1] - GOES[0])));
        leaf.visible = t > GOES[0] && t < GOES[1];
        if (leaf.visible && !before) {
          const [picture, words] = way > 0 ? [shown, next] : [next, shown];
          over.uOld.value = plateAt(picture);
          cardOf(entries[picture], over.uOldCard.value);
          over.uText.value = leafAt(words);
          if (way > 0) showPlate(next);
          else uText.value = leafAt(next);
        }
        const eased = went * went * (3 - 2 * went);
        over.uTurn.value = way > 0 ? eased : 1 - eased;
        shared.uOver.value = leaf.visible ? over.uTurn.value : -1;
        if (t < GOES[0]) {
          const k = Math.min(1, t / LIES);
          shared.uLean.value = BOOK.lean * (1 - k * k * (3 - 2 * k)) * (up > 0 ? 1 : 0);
        } else shared.uLean.value = 0;
        if (t >= STANDS[0] && t >= GOES[1]) {
          showPlate(next);
          uText.value = leafAt(next);
          shown = next;
          next = -1;
          up = 0;
          leaf.visible = false;
          keepNear(plates, shown, 5);
          keepNear(leaves, shown, 5);
        }
      } else {
        leaf.visible = false;
        shared.uOver.value = -1;
        // It waits for its picture, and for the book to be out of the water.
        if (level > 0.75 && plateAt(shown).image) up += delta;
        const k = up / (STANDS[1] - STANDS[0]);
        shared.uLean.value = BOOK.lean * (1 - Math.exp(-5.2 * k) * Math.cos(7.5 * k));
        // The neighbours, for whoever turns next.
        if (up > 0.8) {
          plateAt(wrapped(shown + 1));
          if (up > 1.6) leafAt(wrapped(shown + 1));
        }
      }
      animal.visible = land.visible = shared.uLean.value > 0.004 || next < 0;
    },
    dispose() {
      for (const o of book.children) {
        (o as Mesh).geometry.dispose();
        ((o as Mesh).material as ShaderMaterial).dispose();
      }
      plates.forEach(p => p.dispose());
      leaves.forEach(p => p.dispose());
    },
  };
}
