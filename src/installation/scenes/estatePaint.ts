import {
  ClampToEdgeWrapping,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { chart, Ground, PLOTS, RIVER, WAYS } from '../data/estate';
import { rows, Tract, walk } from './estateRelief';

/** The canvas, in scene units: the traced sheet and a margin of guesswork round it. */
export const CANVAS = { west: -150, east: 150, far: -92, near: 100 } as const;

/** Scene units from one row of vines to the next. Theirs are two and a half metres apart; these can be seen. */
export const ROW = 0.62;

type Tone = [number, number, number];

/** What each kind of ground is mixed from, in linear light: body, light and dark. */
const PAINT: Record<number, [Tone, Tone, Tone]> = {
  [Ground.Meadow]: [
    [0.1, 0.135, 0.04],
    [0.19, 0.2, 0.06],
    [0.05, 0.085, 0.035],
  ],
  [Ground.Vine]: [
    [0.15, 0.1, 0.05],
    [0.22, 0.155, 0.07],
    [0.085, 0.07, 0.035],
  ],
  [Ground.Plough]: [
    [0.1, 0.055, 0.042],
    [0.15, 0.085, 0.055],
    [0.055, 0.034, 0.034],
  ],
  [Ground.Stubble]: [
    [0.37, 0.225, 0.07],
    [0.5, 0.32, 0.11],
    [0.23, 0.135, 0.05],
  ],
  [Ground.Crop]: [
    [0.105, 0.17, 0.045],
    [0.18, 0.25, 0.07],
    [0.05, 0.105, 0.04],
  ],
  [Ground.Garden]: [
    [0.13, 0.14, 0.05],
    [0.24, 0.19, 0.08],
    [0.06, 0.085, 0.04],
  ],
  [Ground.Wood]: [
    [0.035, 0.06, 0.027],
    [0.06, 0.085, 0.034],
    [0.018, 0.036, 0.024],
  ],
  [Ground.Scrub]: [
    [0.22, 0.185, 0.075],
    [0.34, 0.27, 0.11],
    [0.12, 0.125, 0.055],
  ],
  [Ground.Sand]: [
    [0.33, 0.23, 0.11],
    [0.43, 0.31, 0.16],
    [0.21, 0.15, 0.075],
  ],
  [Ground.Road]: [
    [0.38, 0.28, 0.17],
    [0.5, 0.38, 0.24],
    [0.26, 0.19, 0.12],
  ],
  [Ground.Water]: [
    [0.02, 0.055, 0.06],
    [0.03, 0.075, 0.08],
    [0.012, 0.036, 0.046],
  ],
  [Ground.Yard]: [
    [0.42, 0.34, 0.25],
    [0.55, 0.46, 0.34],
    [0.28, 0.22, 0.16],
  ],
  [Ground.Orchard]: [
    [0.13, 0.155, 0.05],
    [0.2, 0.21, 0.07],
    [0.08, 0.1, 0.04],
  ],
  [Ground.Belt]: [
    [0.07, 0.1, 0.038],
    [0.12, 0.15, 0.05],
    [0.035, 0.06, 0.03],
  ],
};

/** A field of sunflowers in August, and one that was cut and has come green again. */
const SUNFLOWER: [Tone, Tone, Tone] = [
  [0.44, 0.27, 0.035],
  [0.66, 0.43, 0.06],
  [0.19, 0.17, 0.04],
];

/** Small plots inside the villages: one is beans, the next is maize, the next is bare. */
const BEDS: Tone[] = [
  [0.11, 0.17, 0.05],
  [0.2, 0.17, 0.07],
  [0.12, 0.075, 0.045],
  [0.07, 0.12, 0.04],
  [0.3, 0.21, 0.08],
];

export function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Broad light and shade over a field, so that none of them is one flat colour. */
function drift(x: number, z: number): number {
  return (
    0.5 +
    0.28 * Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2.1) * Math.sin(z * 0.17 + 1.3) +
    0.22 * Math.sin(x * 0.53 + z * 0.41 + 2.0) * Math.sin(z * 0.61 - x * 0.19)
  );
}

/** One touch of a flat brush: where, which way, how long, how wide, and of what. */
class Strokes {
  private readonly at: number[] = [];
  private readonly mix: number[] = [];

  add(
    x: number,
    z: number,
    turn: number,
    long: number,
    wide: number,
    tone: Tone,
    light: number,
    wet = 0
  ): void {
    this.at.push(x, z, turn, long, wide, seeded(this.at.length * 0.137));
    this.mix.push(tone[0] * light, tone[1] * light, tone[2] * light, wet);
  }

  geometry(): InstancedBufferGeometry {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const count = this.at.length / 6;
    const lay = new Float32Array(count * 4);
    const size = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      lay.set([this.at[i * 6], this.at[i * 6 + 1], this.at[i * 6 + 2], this.at[i * 6 + 5]], i * 4);
      size.set([this.at[i * 6 + 3], this.at[i * 6 + 4]], i * 2);
    }
    geometry.setAttribute('aLay', new InstancedBufferAttribute(lay, 4));
    geometry.setAttribute('aSize', new InstancedBufferAttribute(size, 2));
    geometry.setAttribute('aMix', new InstancedBufferAttribute(Float32Array.from(this.mix), 4));
    geometry.instanceCount = count;
    return geometry;
  }
}

/**
 * Paints the ground, once, and keeps the canvas.
 *
 * It is done the way it would be by hand: a wash over everything with a wide
 * brush, then the fields, each along its own furrows, then the rows between the
 * vines, the roads over them and the water last. What is kept is colour only;
 * the light falls on it afterwards, by the hour.
 */
export function paintGround(
  renderer: WebGLRenderer,
  tract: Tract,
  wide: number
): WebGLRenderTarget {
  const strokes = new Strokes();
  const look = (x: number, z: number): [kind: number, turn: number, tone: number] => {
    const px = chart.px(x);
    const py = chart.py(z);
    const cx = Math.floor(px / 3);
    const cy = Math.floor(py / 3);
    if (cx < 0 || cy < 0 || cx >= tract.width || cy >= tract.height) {
      // Off the sheet: more of the same country, in fields of its own.
      const fx = Math.floor((x + z * 0.35) / 17);
      const fz = Math.floor((z - x * 0.3) / 13);
      const h = seeded(fx * 13.7 + fz * 41.3);
      const kinds = [Ground.Stubble, Ground.Plough, Ground.Crop, Ground.Stubble, Ground.Scrub];
      return [
        kinds[Math.floor(h * kinds.length)],
        h > 0.5 ? 0.33 : 1.9,
        Math.floor(seeded(h * 91) * 250),
      ];
    }
    const at = (cy * tract.width + cx) * 4;
    return [tract.data[at], (tract.data[at + 1] / 255) * Math.PI, tract.data[at + 2]];
  };

  const lay = (
    step: number,
    long: number,
    broad: number,
    only?: (kind: number, x: number, z: number) => boolean
  ): void => {
    let n = step * 1000;
    for (let z = CANVAS.far; z < CANVAS.near; z += step)
      for (let x = CANVAS.west; x < CANVAS.east; x += step) {
        n += 1;
        // Off the sheet nobody ever comes near it.
        if (step < 1 && Math.abs(x) > 106) continue;
        const px = x + (seeded(n) - 0.5) * step * 1.3;
        const pz = z + (seeded(n + 0.37) - 0.5) * step * 1.3;
        const [kind, turn, tone] = look(px, pz);
        if (kind === Ground.Water || (only && !only(kind, px, pz))) continue;
        const h = seeded(n + 0.71);
        const field = kind === Ground.Stubble || kind === Ground.Plough || kind === Ground.Crop;
        let set = PAINT[kind];
        if (kind === Ground.Crop && tone % 5 < 2) set = SUNFLOWER;
        let body = set[0];
        if (h > 0.72) body = set[1];
        else if (h < 0.26) body = set[2];
        if (kind === Ground.Garden) {
          const bed = seeded(
            Math.floor((px + pz * 0.4) / 1.5) * 7.3 + Math.floor((pz - px * 0.4) / 2.2) * 3.1
          );
          const c = BEDS[Math.floor(bed * BEDS.length)];
          body = [(c[0] + body[0]) / 2, (c[1] + body[1]) / 2, (c[2] + body[2]) / 2];
        }
        const light =
          (0.72 + 0.5 * drift(px, pz)) *
          (0.86 + (tone / 251) * 0.3) *
          (0.9 + 0.2 * seeded(n + 0.19));
        const loose =
          kind === Ground.Wood ||
          kind === Ground.Meadow ||
          kind === Ground.Scrub ||
          kind === Ground.Belt;
        const way = loose ? seeded(n + 0.53) * Math.PI : turn + (seeded(n + 0.53) - 0.5) * 0.14;
        strokes.add(px, pz, way, long * (field ? 1.7 : 1), broad * (field ? 0.62 : 1), body, light);
      }
  };

  lay(1.6, 1.5, 1.1);
  lay(0.78, 0.8, 0.36);
  lay(0.42, 0.42, 0.13, (kind, _x, z) => z > -34 && kind !== Ground.Road && kind !== Ground.Yard);

  // Between two rows a strip of grass; under each, its own shade.
  for (const [i, plot] of PLOTS.entries()) {
    if (plot.kind !== Ground.Vine && plot.kind !== Ground.Orchard) continue;
    rows(plot.corners, plot.along, ROW / chart.unit, (from, to, row) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const step = 0.62 / chart.unit;
      for (let at = step / 2; at < length; at += step) {
        const px = from[0] + ((to[0] - from[0]) / length) * at;
        const py = from[1] + ((to[1] - from[1]) / length) * at;
        if (tract.kindAt(px, py) !== plot.kind) continue;
        const h = seeded(at * 0.37 + row * 5.1 + i * 31);
        const x = chart.x(px);
        const z = chart.z(py);
        const across = ROW * 0.5;
        const nx = -Math.sin(plot.along) * across;
        const nz = Math.cos(plot.along) * across;
        strokes.add(x, z, plot.along, 0.46, 0.15, [0.036, 0.05, 0.022], 0.8 + 0.5 * h);
        if (h > 0.25)
          strokes.add(
            x + nx,
            z + nz,
            plot.along,
            0.44,
            0.09,
            h > 0.62 ? [0.15, 0.17, 0.05] : [0.24, 0.17, 0.08],
            0.75 + 0.5 * h
          );
      }
    });
  }

  for (const way of WAYS) {
    if (way.hedge) continue;
    walk(way.line, 0.26 / chart.unit, (px, py, dx, dy, gone) => {
      const h = seeded(gone * 0.31 + way.width);
      const wider = (way.width * chart.unit) / 2;
      const side = (seeded(gone * 0.77) - 0.5) * wider;
      const [body, light_, dark] = PAINT[Ground.Road];
      strokes.add(
        chart.x(px - dy * (side / chart.unit)),
        chart.z(py + dx * (side / chart.unit)),
        Math.atan2(dy, dx) + (h - 0.5) * 0.1,
        0.4,
        wider * 0.72,
        h > 0.66 ? light_ : h < 0.2 ? dark : body,
        0.85 + 0.3 * seeded(gone)
      );
    });
  }

  // The water, along itself.
  const half = (RIVER.width / 2) * 0.96;
  walk(RIVER.line, 0.34 / chart.unit, (px, py, dx, dy, gone) => {
    for (let k = 0; k < 7; k += 1) {
      const side = (((k + 0.5 + (seeded(gone + k * 3.1) - 0.5) * 0.8) / 7) * 2 - 1) * half;
      const h = seeded(gone * 0.7 + k * 9.7);
      const tone = PAINT[Ground.Water][h > 0.7 ? 1 : h < 0.3 ? 2 : 0];
      strokes.add(
        chart.x(px - dy * side),
        chart.z(py + dx * side),
        Math.atan2(dy, dx),
        0.5,
        0.3,
        tone,
        1,
        1
      );
    }
  });
  // Standing water is found cell by cell, for it has no length to follow.
  for (let y = 0; y < tract.height; y += 1)
    for (let x = 0; x < tract.width; x += 1) {
      if (tract.data[(y * tract.width + x) * 4] !== Ground.Water) continue;
      const h = seeded(x * 3.3 + y * 7.7);
      const tone = PAINT[Ground.Water][h > 0.7 ? 1 : h < 0.3 ? 2 : 0];
      strokes.add(chart.x((x + 0.5) * 3), chart.z((y + 0.5) * 3), 0.1, 0.17, 0.1, tone, 1, 1);
    }

  const across = CANVAS.east - CANVAS.west;
  const deep = CANVAS.near - CANVAS.far;
  const canvas = new WebGLRenderTarget(wide, Math.round((wide * deep) / across), {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
  });
  canvas.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const studio = new Scene();
  const brush = new Mesh(
    strokes.geometry(),
    new ShaderMaterial({
      uniforms: {
        uCanvas: {
          value: new Vector4(
            (CANVAS.east + CANVAS.west) / 2,
            (CANVAS.near + CANVAS.far) / 2,
            2 / across,
            2 / deep
          ),
        },
      },
      vertexShader: STROKE_VERTEX,
      fragmentShader: STROKE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    })
  );
  brush.frustumCulled = false;
  studio.add(brush);

  const held = renderer.getRenderTarget();
  renderer.setRenderTarget(canvas);
  renderer.render(studio, new OrthographicCamera());
  renderer.setRenderTarget(held);
  brush.geometry.dispose();
  brush.material.dispose();
  return canvas;
}

/** Scene position to a place on the canvas, for whatever reads it. */
export const ON_CANVAS = /* glsl */ `
vec2 onCanvas(vec2 p){
  return vec2((p.x - ${CANVAS.west.toFixed(1)}) / ${(CANVAS.east - CANVAS.west).toFixed(1)},
              (p.y - ${CANVAS.far.toFixed(1)}) / ${(CANVAS.near - CANVAS.far).toFixed(1)});
}
`;

export type Canvas = { value: Texture | null };

const STROKE_VERTEX = /* glsl */ `
uniform vec4 uCanvas;
attribute vec4 aLay;
attribute vec2 aSize;
attribute vec4 aMix;
varying vec2 vQ;
varying vec4 vMix;
varying float vSeed;
void main(){
  vQ = position.xy;
  vMix = aMix;
  vSeed = aLay.w * 61.0;
  vec2 p = position.xy * aSize;
  float c = cos(aLay.z), s = sin(aLay.z);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + aLay.xy;
  gl_Position = vec4((p - uCanvas.xy) * uCanvas.zw, 0.0, 1.0);
}
`;

const STROKE_FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vMix;
varying float vSeed;
void main(){
  // A flat brush: square where it is put down, in hairs where it is taken up.
  float hair = sin(vQ.y * 7.0 + vSeed) * 0.5 + sin(vQ.y * 17.0 + vSeed * 1.7) * 0.35;
  float u = vQ.x;
  float edge = max(abs(vQ.y) + 0.06 * sin(u * 5.0 + vSeed), u > 0.0 ? u + 0.22 * hair * u : -u + 0.05 * hair);
  if (edge > 0.94) discard;
  vec3 c = vMix.rgb * (1.0 + 0.20 * hair * (0.4 + 0.6 * smoothstep(-1.0, 1.0, u)));
  // Kept as its root: eight bits are not enough for the dark end otherwise.
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), vMix.a);
}
`;
