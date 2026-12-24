/**
 * The country round the valley, some twenty kilometres of it: the plateau the
 * vines stand on, the flood plain it falls away to, the Dniester's loops and the
 * long water of Kuchurhan beyond. Coarse, because only the morning air is close.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  SRGBColorSpace,
  Texture,
} from 'three';
import groundUrl from '../assets/horizon.jpg';
import reliefUrl from '../assets/horizon.png';
import { mulberry32 } from '../layouts';
import { VERTICAL_EXAGGERATION, type Projection } from '../projection';
import { KIND, type Grove } from './grove';

/** Mirrored in scripts/fetch-horizon.mjs. */
const BOX = { lat0: 46.3235, lat1: 46.7195, lng0: 29.588, lng1: 30.162 };
/** Metres the red channel is raised by, to hold what lies below the sea. */
const RAISED = 20;
/** Where it is all air, valley units. */
export const REACH = 455;

export interface Horizon {
  geometry: BufferGeometry;
  map: Texture;
  water: Texture;
  /** x and z of the picture's north-west corner, and one over its size. */
  box: [number, number, number, number];
  /** Plants what the satellite saw growing just outside the valley. */
  plant(grove: Grove, count: number): void;
}

const picture = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('horizon'));
    image.src = url;
  });

function pixels(image: HTMLImageElement, size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const x = canvas.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('horizon');
  x.drawImage(image, 0, 0, size, size);
  return x.getImageData(0, 0, size, size).data;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export async function loadHorizon(p: Projection, base: number, fine: boolean): Promise<Horizon> {
  const [ground, relief] = await Promise.all([picture(groundUrl), picture(reliefUrl)]);
  const N = relief.width;
  const raw = pixels(relief, N);
  const [x0, z0] = p.project(BOX.lat1, BOX.lng0);
  const [x1, z1] = p.project(BOX.lat0, BOX.lng1);
  const [halfX, halfZ] = [p.extent.width / 2, p.extent.depth / 2];

  // Whole metres make terraces of a plain; a little blur makes it a plain again.
  let height = new Float32Array(N * N);
  for (let i = 0; i < N * N; i += 1) height[i] = raw[i * 4];
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(N * N);
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        let sum = 0;
        for (let b = -1; b <= 1; b += 1) {
          for (let a = -1; a <= 1; a += 1) {
            const w = (2 - Math.abs(a)) * (2 - Math.abs(b));
            const y = Math.min(N - 1, Math.max(0, j + b));
            sum += height[y * N + Math.min(N - 1, Math.max(0, i + a))] * w;
          }
        }
        next[j * N + i] = sum / 16;
      }
    }
    height = next;
  }
  const at = (x: number, z: number) => {
    const u = Math.min(N - 1.001, Math.max(0, ((x - x0) / (x1 - x0)) * N - 0.5));
    const v = Math.min(N - 1.001, Math.max(0, ((z - z0) / (z1 - z0)) * N - 0.5));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const top = height[j * N + i] * (1 - a) + height[j * N + i + 1] * a;
    const low = height[(j + 1) * N + i] * (1 - a) + height[(j + 1) * N + i + 1] * a;
    return (top * (1 - b) + low * b - RAISED - base) * p.scale * VERTICAL_EXAGGERATION;
  };
  /** How far out of the surveyed rectangle: 1 on its edge. */
  const beyond = (x: number, z: number) => Math.max(Math.abs(x) / halfX, Math.abs(z) / halfZ);
  // The fine survey runs under the coarse one a little way, then hands over.
  const level = (x: number, z: number) => {
    const q = beyond(x, z);
    const far = smooth(1, 1.3, q);
    const edge = q > 1 ? 1 / q : 1;
    const near = far < 1 ? p.groundAt(x * edge, z * edge) : 0;
    return near * (1 - far) + at(x, z) * far - 0.16 * (1 - smooth(1, 1.12, q));
  };

  const RINGS = fine ? 150 : 90;
  const AROUND = fine ? 420 : 240;
  const pos = new Float32Array((RINGS + 1) * (AROUND + 1) * 3);
  const uv = new Float32Array((RINGS + 1) * (AROUND + 1) * 2);
  const index: number[] = [];
  const inner = Math.min(halfX, halfZ) * 0.9;
  for (let j = 0; j <= RINGS; j += 1) {
    const r = inner * (REACH / inner) ** (j / RINGS);
    for (let i = 0; i <= AROUND; i += 1) {
      const a = (i / AROUND) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const k = j * (AROUND + 1) + i;
      pos.set([x, level(x, z), z], k * 3);
      uv.set([(x - x0) / (x1 - x0), (z - z0) / (z1 - z0)], k * 2);
      if (j < RINGS && i < AROUND) {
        // Nothing is drawn where the survey already is.
        if (beyond(x, z) < 0.86 && beyond(x * 1.03, z * 1.03) < 0.86) continue;
        index.push(k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const map = new Texture(ground);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false;
  map.needsUpdate = true;
  const wet = new Uint8Array(N * N);
  // Only the valley's own water: a village pond at this grain is a blot.
  for (let i = 0; i < N * N; i += 1) wet[i] = raw[i * 4] - RAISED < 30 ? raw[i * 4 + 1] : 0;
  const water = new DataTexture(wet, N, N, RedFormat);
  water.minFilter = LinearMipmapLinearFilter;
  water.magFilter = LinearFilter;
  water.generateMipmaps = true;
  water.anisotropy = 8;
  water.needsUpdate = true;

  return {
    geometry,
    map,
    water,
    box: [x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)],
    plant(grove, count) {
      const S = 1024;
      const seen = pixels(ground, S);
      const rnd = mulberry32(1992);
      const c = new Color();
      for (let i = 0; i < count; i += 1) {
        // Most of them close by, where one can still tell a tree.
        const x = (rnd() * 2 - 1) * halfX * (1 + rnd() * 1.6);
        const z = (rnd() * 2 - 1) * halfZ * (1 + rnd() * 1.1);
        if (beyond(x, z) < 0.98) continue;
        const k =
          (Math.floor(((z - z0) / (z1 - z0)) * S) * S + Math.floor(((x - x0) / (x1 - x0)) * S)) * 4;
        // Dark on the picture may be a wood or may be the river.
        const bed =
          Math.floor(((z - z0) / (z1 - z0)) * N) * N + Math.floor(((x - x0) / (x1 - x0)) * N);
        if (wet[bed] > 40) continue;
        const [red, green] = [seen[k], seen[k + 1]];
        const lush = Math.max(0, green / (red + 1) - 1) * 1.4 + Math.max(0, 0.36 - green / 255) * 2;
        if (rnd() > 0.05 + lush) continue;
        const v = 0.7 + rnd() * 0.5;
        c.setRGB(v * 0.88, v * 1.02, v * 0.8);
        const size = 0.26 + rnd() * rnd() * 0.42;
        const kind = rnd() < 0.08 ? KIND.poplar : KIND.wood;
        grove.add(
          x,
          level(x, z) - 0.03,
          z,
          size,
          kind[Math.floor(rnd() * kind.length)],
          c,
          0.85 + rnd() * 0.4
        );
      }
    },
  };
}
