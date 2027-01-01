import {
  BufferAttribute,
  DataTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
} from 'three';
import { chart, Ground, HOUSE, PLOTS, WAYS } from '../data/estate';
import { TOUCH_UNIFORMS } from '../engine/glsl';
import { clamp } from './ChapterBase';
import { LIE, LIT, type EstateUniforms } from './estateLight';
import { ROW, seeded } from './estatePaint';
import { relief, rows, type Tract, walk } from './estateRelief';

/**
 * Everything on the estate that grows: the vines, row by row as they are
 * planted, and the woods.
 *
 * None of it is modelled. A tree is one sheet turned to the visitor with a crown
 * painted on it, and a row of vines is a ribbon that always shows its broad
 * side; what makes them solid is that the brush that painted them left behind
 * which way each leaf faces, so the sun can go round them.
 */

/** Which crown: two of a broad tree, a poplar, and a bush. */
const CROWNS = { oak: 0, lime: 1, poplar: 2, bush: 3 } as const;
const SIDE = 256;

/** Leaves: which way each faces in red and green, how light it is in blue, and the gaps between. */
function paintLeaves(): DataTexture {
  const wide = SIDE * 4;
  const high = SIDE * 2;
  const data = new Uint8Array(wide * high * 4);

  const dab = (
    x: number,
    y: number,
    long: number,
    broad: number,
    turn: number,
    n: [number, number],
    tone: number,
    box: [number, number, number, number],
    wraps = false
  ): void => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const reach = Math.ceil(Math.max(long, broad)) + 1;
    for (let j = Math.floor(y - reach); j <= y + reach; j += 1) {
      if (j < box[1] || j >= box[3]) continue;
      for (let i = Math.floor(x - reach); i <= x + reach; i += 1) {
        const at = wraps ? ((i % wide) + wide) % wide : i;
        if (at < box[0] || at >= box[2]) continue;
        const u = ((i - x) * c + (j - y) * s) / long;
        const v = ((j - y) * c - (i - x) * s) / broad;
        const d = Math.sqrt(u * u + v * v);
        if (d >= 1) continue;
        const over = clamp((1 - d) * broad * 0.8, 0, 1);
        const k = (j * wide + at) * 4;
        // A leaf catches the light along one edge.
        const lit = tone * (0.9 + 0.22 * v + 0.1 * u);
        data[k] += (127.5 + n[0] * 127 - data[k]) * over;
        data[k + 1] += (127.5 + n[1] * 127 - data[k + 1]) * over;
        data[k + 2] += (clamp(lit, 0, 1) * 255 - data[k + 2]) * over;
        data[k + 3] = Math.max(data[k + 3], over * 255);
      }
    }
  };

  // Widths and heights as shares of the cell, and how ragged the edge is.
  const shapes: [number, number, number, number][] = [
    [0.84, 0.78, 420, 0.2],
    [0.72, 0.86, 380, 0.28],
    [0.3, 0.93, 300, 0.12],
    [0.9, 0.62, 260, 0.34],
  ];
  shapes.forEach(([rx, ry, count, ragged], cell) => {
    const box: [number, number, number, number] = [cell * SIDE, 0, (cell + 1) * SIDE, SIDE];
    const half = SIDE / 2;
    const leaves = Array.from({ length: count }, (_, i) => {
      const a = seeded(i * 1.31 + cell * 77) * Math.PI * 2;
      const r = Math.sqrt(seeded(i * 2.17 + cell * 31)) * (1 - ragged * seeded(a * 3 + cell));
      return { a, r, z: Math.sqrt(Math.max(0, 1 - r * r)), h: seeded(i * 3.7 + cell) };
    }).sort((p, q) => p.z - q.z);
    for (const { a, r, z, h } of leaves) {
      const ux = Math.cos(a) * r;
      const uy = Math.sin(a) * r;
      const clump = 0.5 + 0.5 * Math.sin(ux * 7 + cell * 2 + Math.sin(uy * 6) * 1.4);
      const tone = 0.34 + 0.3 * h + 0.2 * clump + 0.16 * uy + 0.1 * z;
      dab(
        box[0] + half + ux * rx * half * 0.9,
        half + uy * ry * half * 0.92,
        half * (0.1 + 0.07 * h),
        half * (0.055 + 0.035 * seeded(h * 97)),
        a + Math.PI / 2 + (h - 0.5) * 1.3,
        [
          clamp(ux * 0.95 + (h - 0.5) * 0.5, -1, 1),
          clamp(uy * 0.95 + (seeded(h * 41) - 0.5) * 0.5, -1, 1),
        ],
        tone,
        box
      );
    }
  });

  // The hedge: it runs the whole width and joins up with itself.
  const low: [number, number, number, number] = [0, SIDE, wide, SIDE * 2];
  const sprays = Array.from({ length: 900 }, (_, i) => {
    const v = seeded(i * 1.7 + 5) * 2 - 1;
    return { x: seeded(i * 2.9) * wide, v, h: seeded(i * 4.3), z: 1 - Math.abs(v) };
  }).sort((p, q) => p.z - q.z);
  for (const { x, v, h, z } of sprays) {
    const bulge =
      0.8 + 0.2 * Math.sin((x / wide) * Math.PI * 22) * Math.sin((x / wide) * Math.PI * 6);
    dab(
      x,
      SIDE * 1.5 + v * SIDE * 0.42 * bulge,
      SIDE * (0.05 + 0.05 * h),
      SIDE * (0.03 + 0.03 * seeded(h * 71)),
      (seeded(h * 53) - 0.5) * 2.2,
      [clamp((h - 0.5) * 1.1, -1, 1), clamp(v * 0.9 + (seeded(h * 29) - 0.5) * 0.5, -1, 1)],
      0.36 + 0.34 * h + 0.2 * z + 0.12 * v,
      low,
      true
    );
  }

  const leaves = new DataTexture(data, wide, high, RGBAFormat);
  leaves.wrapS = RepeatWrapping;
  leaves.generateMipmaps = true;
  leaves.minFilter = LinearMipmapLinearFilter;
  leaves.magFilter = LinearFilter;
  leaves.needsUpdate = true;
  return leaves;
}

export interface Tree {
  x: number;
  z: number;
  /** From its foot to its top. */
  tall: number;
  crown: number;
  /** 0 a dark green, 1 a light one; past that it has begun to turn. */
  hue: number;
}

/** Every tree there is, for the planter and for the shade they throw. */
export function plant(tract: Tract): Tree[] {
  const trees: Tree[] = [];
  const house = { x: chart.x(HOUSE.at[0]), z: chart.z(HOUSE.at[1]) };
  const add = (x: number, z: number, tall: number, crown: number, hue: number): void => {
    // The lawn round the house is kept clear, and the view of it from the front.
    const dx = (x - house.x - 1.3) / 8.4;
    const dz = (z - house.z - 1.5) / 7;
    if (dx * dx + dz * dz < 1) return;
    trees.push({ x, z, tall, crown, hue });
  };

  // Woods: one for every square of a loose grid, where there is wood.
  const step = 0.94;
  let n = 0;
  for (let z = chart.z(3072); z < chart.z(0); z += step)
    for (let x = chart.x(3840); x < chart.x(0); x += step) {
      n += 1;
      const px = chart.px(x + (seeded(n) - 0.5) * step * 1.2);
      const py = chart.py(z + (seeded(n + 0.37) - 0.5) * step * 1.2);
      const kind = tract.kindAt(px, py);
      const h = seeded(n + 0.71);
      const k = seeded(n + 0.13);
      const at = [chart.x(px), chart.z(py)] as const;
      if (kind === Ground.Wood)
        add(
          ...at,
          1.35 + h * 0.95,
          k > 0.45 ? CROWNS.oak : CROWNS.lime,
          0.05 + 0.55 * h + (k > 0.93 ? 0.7 : 0)
        );
      else if (kind === Ground.Belt && h > 0.42)
        add(
          ...at,
          1.1 + k * 1.1,
          k > 0.74 ? CROWNS.poplar : k > 0.3 ? CROWNS.lime : CROWNS.bush,
          0.3 + 0.6 * k
        );
      else if (kind === Ground.Garden && h > 0.74)
        add(
          ...at,
          0.7 + k * 0.7,
          k > 0.8 ? CROWNS.poplar : k > 0.35 ? CROWNS.oak : CROWNS.bush,
          0.3 + 0.7 * k
        );
      else if (kind === Ground.Scrub && h > 0.84)
        add(...at, 0.5 + k * 0.6, CROWNS.bush, 0.35 + 0.9 * k);
    }

  for (const way of WAYS) {
    if (!way.trees) continue;
    walk(way.line, way.trees, (px, py, dx, dy, gone) => {
      const h = seeded(gone * 0.7 + way.width);
      const off = way.hedge ? 0 : way.width * 0.5 + 9;
      for (const side of way.hedge ? [0] : [-1, 1])
        add(
          chart.x(px - dy * off * side),
          chart.z(py + dx * off * side),
          1 + 0.5 * seeded(h * 31 + side),
          h > 0.5 ? CROWNS.poplar : CROWNS.oak,
          0.25 + 0.6 * h
        );
    });
  }

  PLOTS.forEach((plot, i) => {
    if (plot.kind !== Ground.Orchard) return;
    rows(plot.corners, plot.along, (ROW / chart.unit) * 1.35, (from, to, row) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      for (let at = 6; at < length; at += 0.62 / chart.unit) {
        const px = from[0] + ((to[0] - from[0]) / length) * at;
        const py = from[1] + ((to[1] - from[1]) / length) * at;
        add(chart.x(px), chart.z(py), 0.62, CROWNS.bush, 0.6 + 0.5 * seeded(at + row * 3 + i));
      }
    });
  });
  return trees;
}

function quad(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

export class Grove {
  readonly trees: Mesh;
  readonly vines: Mesh;

  constructor(uniforms: EstateUniforms, tract: Tract, trees: Tree[]) {
    const leaves = { ...uniforms, tLeaves: { value: paintLeaves() } };

    // Farthest first would be right for glass; these are solid, so nearest
    // first, and what stands behind them is never painted.
    const ordered = [...trees].sort((a, b) => b.z - a.z);
    const at = new Float32Array(ordered.length * 4);
    const look = new Float32Array(ordered.length * 3);
    ordered.forEach((tree, i) => {
      at.set([tree.x, relief(tree.x, tree.z), tree.z, tree.tall], i * 4);
      look.set([tree.crown, tree.hue, seeded(i * 0.77)], i * 3);
    });
    const wood = quad();
    wood.setAttribute('aAt', new InstancedBufferAttribute(at, 4));
    wood.setAttribute('aLook', new InstancedBufferAttribute(look, 3));
    wood.instanceCount = ordered.length;
    this.trees = new Mesh(
      wood,
      new ShaderMaterial({
        uniforms: leaves,
        vertexShader: TREE_VERTEX,
        fragmentShader: TREE_FRAGMENT,
      })
    );

    const from: number[] = [];
    const to: number[] = [];
    PLOTS.forEach((plot, i) => {
      if (plot.kind !== Ground.Vine) return;
      // Each block is a grape of its own, and no two turn on the same day.
      const grape = seeded(i * 5.77 + 2);
      rows(plot.corners, plot.along, ROW / chart.unit, (a, b, row) => {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const count = Math.max(1, Math.round((length * chart.unit) / 1.15));
        for (let k = 0; k < count; k += 1) {
          const s = k / count;
          const e = (k + 1) / count;
          const p = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
          const q = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
          if (tract.kindAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) !== Ground.Vine) continue;
          const px = chart.x(p[0]);
          const pz = chart.z(p[1]);
          const qx = chart.x(q[0]);
          const qz = chart.z(q[1]);
          from.push(px, relief(px, pz), pz, s * length * chart.unit + seeded(row * 3.3 + i) * 7);
          to.push(qx, relief(qx, qz), qz, grape);
        }
      });
    });
    const rowsOf = quad();
    rowsOf.setAttribute('aFrom', new InstancedBufferAttribute(Float32Array.from(from), 4));
    rowsOf.setAttribute('aTo', new InstancedBufferAttribute(Float32Array.from(to), 4));
    rowsOf.instanceCount = from.length / 4;
    this.vines = new Mesh(
      rowsOf,
      new ShaderMaterial({
        uniforms: leaves,
        vertexShader: VINE_VERTEX,
        fragmentShader: VINE_FRAGMENT,
      })
    );
    for (const mesh of [this.trees, this.vines]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = -6;
    }
  }
}

const TREE_VERTEX = /* glsl */ `
uniform float uTime;
attribute vec4 aAt;
attribute vec3 aLook;
varying vec2 vUv;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vToward;
varying vec3 vAt;
varying vec3 vLook;
varying float vRise;
${LIE}
void main(){
  float keep = stays(aAt.xz, 6.0);
  float tall = aAt.w * keep;
  vec3 foot = vec3(aAt.x, lie(aAt.xz, aAt.y), aAt.z);
  vec3 eye = normalize(cameraPosition - foot);
  vRight = normalize(cross(vec3(0.0, 1.0, 0.0), eye));
  vUp = normalize(mix(vec3(0.0, 1.0, 0.0), cross(eye, vRight), 0.55));
  vToward = eye;
  // A breath of wind goes over the wood from the west.
  float sway = sin(uTime * 0.9 + aAt.x * 0.35 + aAt.z * 0.2 + aLook.z * 3.0) * 0.03;
  vec2 q = position.xy;
  float half_ = tall * 0.56;
  vec3 p = foot + vec3(0.0, tall * 0.5, 0.0) + vRight * (q.x + sway * (q.y + 1.0)) * half_ + vUp * q.y * half_;
  float flip = aLook.z > 0.5 ? -1.0 : 1.0;
  vRight *= flip;
  vUv = vec2((q.x * flip * 0.5 + 0.5 + aLook.x) * 0.25, (q.y * 0.5 + 0.5) * 0.5);
  vAt = foot;
  vLook = aLook;
  vRise = q.y * 0.5 + 0.5;
  gl_Position = keep < 0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const TREE_FRAGMENT = /* glsl */ `
uniform sampler2D tLeaves;
uniform sampler2D tShade;
varying vec2 vUv;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vToward;
varying vec3 vAt;
varying vec3 vLook;
varying float vRise;
${TOUCH_UNIFORMS}
${LIT}
void main(){
  vec4 leaf = texture2D(tLeaves, vUv);
  if (leaf.a < 0.42) discard;
  vec2 q = leaf.rg * 2.0 - 1.0;
  vec3 n = normalize(vRight * q.x + vUp * q.y + vToward * sqrt(max(0.06, 1.0 - dot(q, q))));
  float tone = leaf.b;
  vec3 green = mix(vec3(0.026, 0.078, 0.032), vec3(0.100, 0.180, 0.040), clamp(vLook.y, 0.0, 1.0));
  green = mix(green, vec3(0.34, 0.17, 0.035), clamp(vLook.y - 0.75, 0.0, 0.6));
  green *= 0.8 + 0.4 * vLook.z;
  vec3 c = green * (0.22 + 1.75 * tone * tone);
  float sun = texture2D(tShade, onCanvas(vAt.xz)).g;
  float open = 0.35 + 0.65 * vRise;
  vec3 light = lightOn(n, sun * (0.35 + 0.65 * vRise), open);
  // Light comes through the leaves on the far side of it.
  light += uLampLight * pow(max(0.0, dot(vToward, -uLamp)), 2.0) * 0.5 * tone * sun;
  c = c * light * 1.6;
  c += uGold * touchGlow(vAt, 3.4) * 0.16 * tone;
  gl_FragColor = vec4(finish(c, vAt), 1.0);
}
`;

const VINE_VERTEX = /* glsl */ `
uniform vec2 uFrame;
attribute vec4 aFrom;
attribute vec4 aTo;
varying vec2 vUv;
varying vec3 vSide;
varying vec3 vToward;
varying vec3 vAlong;
varying vec3 vAt;
varying float vGrape;
varying float vFine;
${LIE}
void main(){
  float t = position.x * 0.5 + 0.5;
  vec3 a = vec3(aFrom.x, lie(aFrom.xz, aFrom.y), aFrom.z);
  vec3 b = vec3(aTo.x, lie(aTo.xz, aTo.y), aTo.z);
  vec3 run = b - a;
  vec3 at = a + run * t;
  float keep = stays(at.xz, 5.0);
  at.y += 0.17;
  vAlong = normalize(run);
  vToward = normalize(cameraPosition - at);
  vec3 side = cross(vAlong, vToward);
  vSide = normalize(side.y < 0.0 ? -side : side);
  float reach = distance(cameraPosition, at);
  // Never thinner than can be drawn: past that it is the gap that closes.
  float pixel = reach * 2.0 / (projectionMatrix[1][1] * uFrame.y);
  float half_ = max(0.185, pixel * 0.62) * keep;
  vFine = smoothstep(0.16, 0.03, pixel);
  vec3 p = at + vSide * position.y * half_;
  vUv = vec2((aFrom.w + length(run) * t) * 0.27, 0.75 + position.y * 0.235);
  vAt = at;
  vGrape = aTo.w;
  gl_Position = keep < 0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const VINE_FRAGMENT = /* glsl */ `
uniform sampler2D tLeaves;
uniform sampler2D tShade;
varying vec2 vUv;
varying vec3 vSide;
varying vec3 vToward;
varying vec3 vAlong;
varying vec3 vAt;
varying float vGrape;
varying float vFine;
${TOUCH_UNIFORMS}
${LIT}
void main(){
  vec4 leaf = texture2D(tLeaves, vUv);
  if (leaf.a < 0.45 * vFine) discard;
  vec2 q = leaf.rg * 2.0 - 1.0;
  vec3 n = normalize(vAlong * q.x + vSide * q.y + vToward * sqrt(max(0.06, 1.0 - dot(q, q))));
  float tone = leaf.b;
  vec3 green = mix(vec3(0.070, 0.165, 0.034), vec3(0.180, 0.235, 0.040), fract(vGrape * 3.7));
  green = mix(green, vec3(0.360, 0.140, 0.045), smoothstep(0.74, 0.80, vGrape) * 0.72);
  green = mix(green, vec3(0.320, 0.235, 0.045), smoothstep(0.20, 0.14, vGrape) * 0.7);
  vec3 c = green * (0.25 + 1.7 * tone * tone);
  // Fruit, under the leaves.
  float bunch = smoothstep(0.62, 0.70, fract(vUv.x * 9.0 + sin(vUv.y * 60.0) * 0.1)) * smoothstep(0.66, 0.60, vUv.y) * vFine;
  c = mix(c, vec3(0.085, 0.022, 0.060), bunch * 0.8);
  float sun = texture2D(tShade, onCanvas(vAt.xz)).r;
  float rise = clamp((vUv.y - 0.515) / 0.47, 0.0, 1.0);
  vec3 light = lightOn(n, sun * (0.45 + 0.55 * rise), 0.5 + 0.5 * rise);
  light += uLampLight * pow(max(0.0, dot(vToward, -uLamp)), 2.0) * 0.6 * tone * sun;
  c = c * light * 1.6;
  c += uGold * touchGlow(vAt, 3.4) * 0.2 * tone;
  gl_FragColor = vec4(finish(c, vAt), 1.0);
}
`;
