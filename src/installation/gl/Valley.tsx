/**
 * The real valley: Sentinel-2 ground colour over the terrain model, with the
 * vines, woods, houses and river drawn back in at the scale ten-metre pixels
 * cannot hold.
 */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  ImageLoader,
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  RGBADepthPacking,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import valleyUrl from '../assets/valley.jpg';
import type { Archive, GeoShape, Landscape } from '../data';
import { MODEL, mulberry32 } from '../layouts';
import type { Projection } from '../projection';
import { underSky, type World } from '../world';
import { country, door, insist } from '../arrive';
import { UNIT, shapes, wearPictures } from './baked';
import { CALLED, LANTERN_LIT, callUniforms } from './calls';
import { COVER, buildClouds, coverUniforms } from './clouds';
import { AERIAL, HAZE, MIST, beyond, dusk, hazeUniforms, hazed, lanes, pool } from './haze';
import { Grove, KIND, lightGrove } from './grove';
import { REACH, loadHorizon, type Horizon } from './horizon';
import { inRiver, riverOf } from './river';
import { valleyLeft } from './routes';

/** The château stands several times life size here, the way a landmark does on a map. */
const LANDMARK = 0.15;

type P2 = [number, number];

const ring = (p: Projection, s: GeoShape): P2[] => s.pts.map(([lat, lng]) => p.project(lat, lng));

function inside(poly: P2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

function bounds(poly: P2[]) {
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const [x, z] of poly) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return { x0, x1, z0, z1 };
}

/** Direction of a parcel's long side — which is the way its rows were planted. */
function longAxis(poly: P2[]): { cx: number; cz: number; angle: number } {
  const n = poly.length;
  const cx = poly.reduce((a, p) => a + p[0], 0) / n;
  const cz = poly.reduce((a, p) => a + p[1], 0) / n;
  let xx = 0,
    zz = 0,
    xz = 0;
  for (const [x, z] of poly) {
    xx += (x - cx) ** 2;
    zz += (z - cz) ** 2;
    xz += (x - cx) * (z - cz);
  }
  return { cx, cz, angle: 0.5 * Math.atan2(2 * xz, xx - zz) };
}

/** Segments where parallel lines at `spacing` cross a parcel. */
function rows(poly: P2[], spacing: number): Array<[number, number, number, number]> {
  const { cx, cz, angle } = longAxis(poly);
  const ux = Math.cos(angle),
    uz = Math.sin(angle);
  const local = poly.map(
    ([x, z]): P2 => [(x - cx) * ux + (z - cz) * uz, -(x - cx) * uz + (z - cz) * ux]
  );
  const { z0, z1 } = bounds(local);
  const out: Array<[number, number, number, number]> = [];
  for (let v = z0 + spacing / 2; v < z1; v += spacing) {
    const cuts: number[] = [];
    for (let i = 0, j = local.length - 1; i < local.length; j = i, i += 1) {
      const [a, va] = local[i];
      const [b, vb] = local[j];
      if (va > v !== vb > v) cuts.push(a + ((v - va) / (vb - va)) * (b - a));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const at = (u: number): P2 => [cx + u * ux - v * uz, cz + u * uz + v * ux];
      out.push([...at(cuts[k]), ...at(cuts[k + 1])]);
    }
  }
  return out;
}

/** How wide a slope the water has to rise and fall on: metres either way, and in how many steps. */
const BANK = { river: 20, pond: 9, steps: 12 };

function paintGround(p: Projection, land: Landscape, done: (x: CanvasRenderingContext2D) => void) {
  const W = 1520;
  const H = 2080;
  const { width, depth } = p.extent;
  const px = (x: number) => (x / width + 0.5) * W;
  const pz = (z: number) => (z / depth + 0.5) * H;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false;

  const trace = (x: CanvasRenderingContext2D, poly: P2[]) => {
    x.beginPath();
    poly.forEach(([a, b], i) => (i ? x.lineTo(px(a), pz(b)) : x.moveTo(px(a), pz(b))));
  };

  const paint = (image: HTMLImageElement) => {
    const x = canvas.getContext('2d');
    if (!x) return;
    x.drawImage(image, 0, 0, W, H);
    x.lineCap = 'round';
    for (const parcel of land.vineyards) {
      for (const [a, b, c, d] of rows(ring(p, parcel), p.metresToUnits(9))) {
        x.beginPath();
        x.moveTo(px(a), pz(b));
        x.lineTo(px(c), pz(d));
        x.strokeStyle = 'rgba(34,48,18,0.42)';
        x.lineWidth = 1.7;
        x.stroke();
      }
    }
    for (const road of land.roads) {
      const major = ['primary', 'secondary', 'tertiary'].includes(road.kind ?? '');
      trace(x, ring(p, road));
      x.strokeStyle = major ? 'rgba(206,190,160,0.75)' : 'rgba(180,160,128,0.3)';
      x.lineWidth = major ? 3.4 : 1.5;
      x.stroke();
    }
    map.needsUpdate = true;
    done(x);
  };
  door
    .passed()
    .then(() => insist(() => new ImageLoader().loadAsync(valleyUrl)))
    .then(paint, () => undefined);

  // Where the water is, for the shader to turn to sky.
  const mask = document.createElement('canvas');
  mask.width = W / 2;
  mask.height = H / 2;
  const m = mask.getContext('2d');
  if (m) {
    m.scale(0.5, 0.5);
    m.fillStyle = '#000';
    m.fillRect(0, 0, W, H);
    m.fillStyle = '#fff';
    m.strokeStyle = '#fff';
    m.lineCap = 'round';
    m.lineJoin = 'round';
    // Not a line but a slope: it goes from dry to wet over the width of a bank, and where
    // exactly the water stands on it is for the shader to say.
    const metre = (p.metresToUnits(1) / width) * W;
    for (let k = 1; k <= BANK.steps; k += 1) {
      const dry = 1 - k / BANK.steps;
      m.strokeStyle = m.fillStyle = `rgb(${Array(3).fill(Math.round(255 * (1 - dry)))})`;
      for (const body of land.water) {
        trace(m, [...ring(p, body), ring(p, body)[0]]);
        m.lineWidth = BANK.pond * 2 * dry * metre;
        m.stroke();
        if (!dry) m.fill();
      }
      for (const run of riverOf(p, land))
        run.slice(1).forEach((to, i) => {
          const from = run[i];
          trace(m, [
            [from.x, from.z],
            [to.x, to.z],
          ]);
          m.lineWidth =
            ((from.half + to.half) / width) * W + BANK.river * 2 * (2 * dry - 1) * metre;
          m.stroke();
        });
    }
  }
  const water = new CanvasTexture(mask);
  water.flipY = false;
  return { map, water };
}

function buildTerrain(p: Projection, land: Landscape): BufferGeometry | null {
  const grid = land.terrain;
  if (!grid) return null;
  const { bbox } = p;
  const pos = new Float32Array(grid.w * grid.h * 3);
  const uv = new Float32Array(grid.w * grid.h * 2);
  const index: number[] = [];
  for (let j = 0; j < grid.h; j += 1) {
    const lat = bbox.lat1 - ((bbox.lat1 - bbox.lat0) * j) / (grid.h - 1);
    for (let i = 0; i < grid.w; i += 1) {
      const lng = bbox.lng0 + ((bbox.lng1 - bbox.lng0) * i) / (grid.w - 1);
      const k = j * grid.w + i;
      const [x, z] = p.project(lat, lng);
      pos.set([x, p.ground(lat, lng), z], k * 3);
      uv.set([i / (grid.w - 1), j / (grid.h - 1)], k * 2);
      if (i < grid.w - 1 && j < grid.h - 1) {
        index.push(k, k + grid.w, k + 1, k + 1, k + grid.w, k + grid.w + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Everything beyond this circle is left out while the valley is a model on a stand. */
type Disc = { value: Vector3 };

function terrainMaterial(
  world: World,
  p: Projection,
  map: Texture,
  water: Texture,
  disc: Disc,
  /** The country beyond, once it has come in; `outer` draws that country itself. */
  far: {
    uFarMap: { value: Texture | null };
    uFarWater: { value: Texture | null };
    uFarBox: { value: Vector4 };
  },
  outer = false
) {
  const material = new MeshLambertMaterial({ map });
  if (outer) Object.assign(material, { defines: { OUTER: '' } });
  const uniforms = {
    ...hazeUniforms(world),
    ...coverUniforms,
    ...callUniforms,
    ...far,
    uWater: { value: water },
    uHalf: { value: new Vector2(p.extent.width / 2, p.extent.depth / 2) },
    uMid: { value: world.sky.mid },
    uTime: { value: 0 },
    uDisc: disc,
    /** Where the whole stage stands: offset and scale. */
    uPlace: { value: new Vector4(0, 0, 0, 1) },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vW;
        uniform sampler2D uWater;
        uniform vec2 uHalf;
        uniform vec3 uMid, uDisc;
        uniform vec4 uPlace;
        uniform float uTime;
        uniform sampler2D uFarMap, uFarWater;
        uniform vec4 uFarBox;
        ${HAZE}
        ${MIST}
        ${AERIAL}
        ${COVER}
        ${CALLED}
        // The eye in the valley's own units, whatever size the valley is shown at.
        #define EYE ((cameraPosition - uPlace.xyz) / uPlace.w)
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        // Value noise with its slope: xy gradient, z height.
        vec3 noised(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          vec2 du = 6.0 * f * (1.0 - f);
          float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
          float k = a - b - c + d;
          return vec3(du * (vec2(b - a, c - a) + k * u.yx), a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y);
        }
        vec3 soil = vec3(0.0);
        float wetness = 0.0;`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        vec2 q = abs(vW.xz) / uHalf;
        float rim = max(q.x, q.y);
        #ifdef OUTER
          if (rim < 0.93) discard;
        #else
          if (distance(vW.xz, uDisc.xy) > uDisc.z) discard;
          // The fine picture gives way to the coarse one before it ends.
          vec2 out2 = (vW.xz - uFarBox.xy) * uFarBox.zw;
          float give = smoothstep(0.86, 0.99, rim) * step(0.001, uFar);
          if (give > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uFarMap, out2).rgb, give);
        #endif
        // The mosaic is exposed for maps; open it up to sunlight.
        vec3 g = diffuseColor.rgb;
        float l = dot(g, vec3(0.3, 0.6, 0.1));
        // What ten-metre pixels leave out: tussocks, trails and bare patches, finer
        // the nearer the eye, gone before they could shimmer.
        float eye = distance(EYE, vW);
        vec3 k0 = noised(vW.xz * 1.3), k1 = noised(vW.xz * 4.7 + 11.0), k2 = noised(vW.zx * 13.0 + 5.0), k3 = noised(vW.xz * 34.0);
        float near = 1.0 - smoothstep(24.0, 95.0, eye), close = 1.0 - smoothstep(14.0, 48.0, eye);
        soil = k0 * 0.25 + k1 * 0.5 + (k2 * 0.6) * near + (k3 * 0.55) * close;
        float tone = (k0.z - 0.5) * 0.35 + (k1.z - 0.5) * 0.4 + (k2.z - 0.5) * 0.55 * near + (k3.z - 0.5) * 0.7 * close;
        vec3 paint = max(mix(vec3(l), g, 1.15), 0.0) * vec3(7.3, 5.5, 2.6);
        paint = mix(paint, paint * vec3(1.18, 1.02, 0.72), smoothstep(0.45, 0.75, k1.z * 0.6 + k0.z * 0.4));
        // The satellite sees shade as blue; from down here a thicket is olive.
        paint.b = min(paint.b, paint.g * 0.42);
        paint.r = max(paint.r, paint.g * 0.62);
        // A lamp close by burns dry grass out sooner than the sun does.
        paint *= mix(vec3(0.74, 0.88, 0.74), vec3(1.0), uBound);
        diffuseColor.rgb = paint * max(1.0 + tone * 0.85, 0.25);
        // Bays and spits by the same noise as the ground, down to the last tussock in the water.
        float shore = texture2D(uWater, vMapUv).r;
        if (shore > 0.0 && shore < 1.0)
          shore += (k0.z - 0.5) * 0.34 + (k1.z - 0.5) * 0.3 + (k2.z - 0.5) * 0.13 * near + (k3.z - 0.5) * 0.06 * close;
        float soft = max(fwidth(shore), 0.03);
        float wet = smoothstep(0.5 - soft, 0.5 + soft, shore);
        // Mud where it has just been, and the green of reeds above that.
        float mud = smoothstep(0.24, 0.46, shore) * (1.0 - wet);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.37, 0.34), mud);
        #ifndef OUTER
          // The coarse water is a blot: it is let in only where the two grounds meet.
          float far = smoothstep(0.94, 0.995, rim) * step(0.001, uFar);
          if (far > 0.0) wet = mix(wet, smoothstep(0.35, 0.65, texture2D(uFarWater, out2).r), far);
        #endif
        wetness = wet;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.02, 0.022), wet);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        // The same roughness catches a low sun.
        normal = normalize(normal - (viewMatrix * vec4(soil.x, 0.0, soil.y, 0.0)).xyz * 0.34 * (1.0 - wetness));`
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        // Cloud takes the sun away and leaves the sky.
        outgoingLight = mix(reflectedLight.indirectDiffuse, outgoingLight, shade(vW.xz));
        // By a flame grass is straw, not green.
        vec3 lamplit = mix(diffuseColor.rgb, vec3(1.15, 0.94, 0.62) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), 0.6);
        outgoingLight += (lamplit * 0.85 + wetness * 0.03) * called(vW.xz);
        vec3 toEye = normalize(EYE - vW);
        // Far off the ripples are finer than a pixel and only widen the glint.
        float calm = 1.0 - smoothstep(35.0, 120.0, eye);
        vec3 wave = vec3(0.0, 1.0, 0.0);
        if (wetness > 0.01 && calm > 0.0) {
          // Waves at odd angles to one another, each let go of before it is finer than a
          // pixel, and gusts that ruffle the river here and leave it smooth there.
          float grain = eye * fwidth(toEye.y) / max(toEye.y, 0.04);
          vec2 chop = vec2(0.0);
          vec2 warp = noised(vW.xz * 0.9 + uTime * 0.05).xy * 0.35;
          float way = 0.6, fine = 1.6, tall = 1.0;
          for (int i = 0; i < 7; i++) {
            vec2 to = vec2(cos(way), sin(way));
            float ride = dot(vW.xz + warp, to) * fine + uTime * sqrt(fine) * 0.62 + float(i) * 2.4;
            chop += to * cos(ride) * tall * (1.0 - smoothstep(0.9, 2.6, fine * grain));
            way += 2.13; fine *= 1.47; tall *= 0.84;
          }
          float gust = smoothstep(0.25, 0.75, noised(vW.xz * 0.16 + uTime * 0.03).z);
          chop *= 0.022 * (0.25 + gust) * calm;
          wave = normalize(vec3(chop.x, 1.0, chop.y));
        }
        vec3 r = reflect(-toEye, wave);
        vec3 skyward = mix(haze(r), uMid, smoothstep(0.0, 0.5, r.y));
        float glint = pow(max(dot(r, uSun), 0.0), mix(26.0, 90.0, calm)) * step(-0.02, uSun.y);
        outgoingLight += wet * (skyward * 0.8 + uGlow * glint * 3.0);
        #include <opaque_fragment>`
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        vec3 look = vW - EYE;
        float d = length(look) * uPlace.w * uAir;
        gl_FragColor.rgb = mix(dusky(gl_FragColor.rgb), litAir(look), aerial(vW, EYE, d));
        #ifdef OUTER
          float edge = max(1.0 - uFar, smoothstep(${(REACH * 0.74).toFixed(1)}, ${(REACH * 0.985).toFixed(1)}, length(vW.xz)));
        #else
          float edge = smoothstep(0.74, 0.985, rim) * uBound * (1.0 - uFar);
        #endif
        if (edge > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, mist(look), edge);`
      );
  };
  // Hills outside the circle must not shade it either.
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = shader => {
    shader.uniforms.uDisc = disc;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = transformed.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nuniform vec3 uDisc;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif (distance(vAt, uDisc.xy) > uDisc.z) discard;'
      );
  };
  return { material, uniforms, depth };
}

/** The cut through the ground under the model: topsoil, loess, clay, limestone. */
const BEDS: Array<[depth: number, tone: string]> = [
  [0.4, '#3a2b1c'],
  [0.75, '#6d4f33'],
  [2.0, '#a9834f'],
  [2.5, '#7a4f33'],
  [3.9, '#bf9a5f'],
  [4.6, '#8d5c3b'],
  [6.0, '#b3a27f'],
  [6.6, '#7c6f58'],
  [99, '#c9bd9c'],
];

/**
 * A wall round the edge of whatever ground is left. It is two rings of points; the
 * beds are found in the shader from how far below the turf a pixel is.
 */
function cutaway(world: World, p: Projection) {
  const N = 420;
  const pos = new Float32Array((N + 1) * 6);
  const nor = new Float32Array((N + 1) * 6);
  const top = new Float32Array((N + 1) * 2);
  const index: number[] = [];
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    for (const k of [0, 3]) nor.set([Math.cos(a), 0, Math.sin(a)], i * 6 + k);
    if (i < N) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry();
  const at = new BufferAttribute(pos, 3);
  const turf = new BufferAttribute(top, 1);
  g.setAttribute('position', at);
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('aTop', turf);
  g.setIndex(index);
  const material = new MeshLambertMaterial({ side: DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uBeds = { value: BEDS.map(([, tone]) => new Color(tone)) };
    shader.uniforms.uHalf = { value: new Vector2(p.extent.width / 2, p.extent.depth / 2) };
    shader.uniforms.uDepths = { value: BEDS.map(([depth]) => depth) };
    Object.assign(shader.uniforms, hazeUniforms(world));
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aTop;\nvarying float vTop;\nvarying vec3 vRaw, vAt;'
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvTop = aTop;\nvRaw = position;\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uBeds[${BEDS.length}];
        uniform float uDepths[${BEDS.length}];
        uniform vec2 uHalf;
        varying float vTop;
        varying vec3 vRaw, vAt;
        ${HAZE}
        ${MIST}
        uniform float uFar;
        vec3 slope = vec3(0.0);
        float bedNoise(vec2 q){ return mistNoise(q) * 0.55 + mistNoise(q * 2.3 + 4.0) * 0.28 + mistNoise(q * 5.1 + 9.0) * 0.17; }
        float gritAt(vec2 q){ return mistNoise(q * vec2(9.0, 12.0)); }
        float seamAt(vec2 q, float d, float bed){ return mistNoise(vec2(q.x * 0.8, d * 9.0 + bed * 7.0)); }
        // Pebbles in the gravel beds.
        float stoneAt(vec2 q, float bed){ return smoothstep(0.74, 0.8, mistNoise(q * vec2(3.1, 5.0) + bed)) * step(1.5, bed) * (0.4 + 0.6 * step(4.5, bed)); }
        float reliefAt(vec2 q, float d, float bed){ return gritAt(q) * 0.5 + seamAt(q, d, bed) * 0.7 + stoneAt(q, bed) * 0.9; }`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        vec3 from = vRaw - vec3(${MODEL.x.toFixed(1)}, 0.0, ${MODEL.z.toFixed(1)});
        // Arc length, measured from the back so the seam is never in view.
        float along = atan(from.x, from.z) * ${MODEL.radius.toFixed(1)};
        float deep = vTop - vRaw.y;
        float ease = min(1.0, deep * 1.2);
        // Beds pinch and swell, and dip a little toward the river.
        float d = deep + ease * ((bedNoise(vec2(along * 0.16, vRaw.y * 0.35)) - 0.5) * 1.5 + 0.25 * sin(along * 0.06 + 1.0));
        vec3 bed = uBeds[${BEDS.length - 1}];
        float inBed = 0.0;
        for (int i = ${BEDS.length - 1}; i >= 0; i--) {
          float w = fwidth(d) + 0.012;
          float over = 1.0 - smoothstep(uDepths[i] - w, uDepths[i] + w, d);
          bed = mix(bed, uBeds[i], over);
          inBed = mix(inBed, float(i), over);
        }
        // Detail finer than a pixel is left out, or it crawls.
        float fine = 1.0 - smoothstep(0.2, 0.7, max(fwidth(along) * 9.0, fwidth(vRaw.y) * 12.0));
        vec2 q = vec2(along, vRaw.y);
        float grit = mix(0.5, gritAt(q), fine);
        float seam = seamAt(q, d, inBed);
        float stone = stoneAt(q, inBed);
        // Roots in the topsoil.
        float roots = smoothstep(0.62, 0.7, mistNoise(vec2(along * 6.0 + d * 2.0, d * 1.6))) * (1.0 - smoothstep(0.2, 1.3, d));
        {
          // Taken a step to the side and a step up: the difference between two neighbouring
          // pixels is one number for four of them, and the wall would be built of squares.
          float e = max(0.03, fwidth(vRaw.y));
          float here = reliefAt(q, d, inBed);
          vec3 side = normalize(vec3(from.z, 0.0, -from.x));
          slope = (side * (reliefAt(q + vec2(e, 0.0), d, inBed) - here) + vec3(0.0, 1.0, 0.0) * (reliefAt(q + vec2(0.0, e), d - e, inBed) - here)) / e;
          slope *= min(1.0, 6.0 / max(length(slope), 1e-4)) * 0.09 * (0.15 + 0.85 * fine);
        }
        bed *= 0.62 + 0.34 * seam + 0.24 * grit;
        bed = mix(bed, vec3(0.62, 0.57, 0.46), stone * 0.55);
        bed = mix(bed, vec3(0.11, 0.075, 0.045), roots * 0.7);
        // The lip of turf hangs over a little and keeps the light off.
        bed *= 0.45 + 0.55 * smoothstep(0.0, 0.55, deep);
        bed = mix(vec3(0.13, 0.17, 0.06), bed, smoothstep(0.06, 0.2, deep + (grit - 0.5) * 0.12));
        diffuseColor.rgb = bed;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal - (viewMatrix * vec4(slope, 0.0)).xyz);`
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        // Where the land itself runs out there is nothing to cut.
        vec2 rim = abs(vRaw.xz) / uHalf;
        float brink = max(rim.x, rim.y);
        if (brink > 0.985) discard;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mist(vAt - cameraPosition), smoothstep(0.74, 0.985, brink) * uBound * (1.0 - uFar));`
      );
  };
  const wall = new Mesh(g, material);
  wall.frustumCulled = false;
  wall.visible = false;
  let drawn = -1;
  return {
    wall,
    /** Follows the edge in as the ground is cut down to size. */
    fit(radius: number) {
      if (Math.abs(radius - drawn) < 1e-3) return;
      drawn = radius;
      for (let i = 0; i <= N; i += 1) {
        const a = (i / N) * Math.PI * 2;
        const x = MODEL.x + Math.cos(a) * radius;
        const z = MODEL.z + Math.sin(a) * radius;
        const y = p.groundAt(x, z);
        pos.set([x, y, z, x, MODEL.floor, z], i * 6);
        top.fill(y, i * 2, i * 2 + 2);
      }
      at.needsUpdate = true;
      turf.needsUpdate = true;
    },
  };
}

/** Thins planting and houses out before the ground dissolves under them. */
function onStage(p: Projection, x: number, z: number, dice: number, from = 0.96, over = 0.04) {
  const q = Math.max(Math.abs(x) / (p.extent.width / 2), Math.abs(z) / (p.extent.depth / 2));
  return dice > (q - from) / over;
}

const pickFrom = (cells: number[], dice: number) => cells[Math.floor(dice * cells.length)];

/** Leaf colour as a multiplier on the sheet: a little cooler, drier or darker, never uniform. */
function leafTint(c: Color, rnd: () => number, dry = 0.2) {
  const v = 0.72 + rnd() * 0.55;
  const w = (rnd() - 0.5) * 0.3 + (rnd() < dry ? 0.35 : 0);
  return c.setRGB(v * (0.86 + w * 0.8), v * (1.04 + w * 0.15), v * (0.84 - w * 0.4));
}

/** Whether something planted at a place would stand in the river or in a backwater of it. */
function afloat(p: Projection, land: Landscape) {
  const river = inRiver(riverOf(p, land));
  const pools = land.water.map(w => {
    const poly = ring(p, w);
    return { poly, b: bounds(poly) };
  });
  return (x: number, z: number) =>
    river(x, z) ||
    pools.some(({ poly, b }) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inside(poly, x, z));
}

/** Woods, windbreaks, village gardens and vine rows, from the map. */
function buildPlanting(p: Projection, land: Landscape, grove: Grove) {
  const rnd = mulberry32(361);
  const c = new Color();
  const wet = afloat(p, land);
  const stand = (
    x: number,
    z: number,
    kinds: number[],
    size: number,
    dry?: number,
    tall?: number
  ) => {
    if (!onStage(p, x, z, rnd()) || wet(x, z)) return;
    grove.add(
      x,
      p.groundAt(x, z) - 0.02,
      z,
      size,
      pickFrom(kinds, rnd()),
      leafTint(c, rnd, dry),
      tall
    );
  };
  const fill = (shape: GeoShape, density: number, each: (x: number, z: number) => void) => {
    const poly = ring(p, shape);
    const b = bounds(poly);
    const count = Math.min(9000, Math.round((b.x1 - b.x0) * (b.z1 - b.z0) * density));
    for (let i = 0; i < count; i += 1) {
      const x = b.x0 + rnd() * (b.x1 - b.x0);
      const z = b.z0 + rnd() * (b.z1 - b.z0);
      if (inside(poly, x, z)) each(x, z);
    }
  };
  for (const w of land.wood)
    fill(w, 24, (x, z) =>
      stand(
        x,
        z,
        rnd() < 0.08 ? KIND.poplar : rnd() < 0.1 ? KIND.pine : KIND.wood,
        0.4 + rnd() * 0.3
      )
    );
  for (const w of land.scrub)
    fill(w, 15, (x, z) =>
      rnd() < 0.3
        ? stand(x, z, KIND.wood, 0.28 + rnd() * 0.22)
        : stand(x, z, KIND.shrub, 0.16 + rnd() * 0.2, 0.4)
    );
  for (const b of land.buildings) {
    if (b.pts.length < 4) continue;
    const { cx, cz } = longAxis(ring(p, b));
    for (let k = 0; k < 2; k += 1) {
      const a = rnd() * 6.283;
      const r = 0.28 + rnd() * 0.3;
      if (rnd() < 0.75)
        stand(cx + Math.cos(a) * r, cz + Math.sin(a) * r, KIND.wood, 0.26 + rnd() * 0.18);
    }
  }
  // Walnuts and poplars beside the roads, the way they are planted in Moldova.
  for (const road of land.roads) {
    const major = ['primary', 'secondary', 'tertiary'].includes(road.kind ?? '');
    const line = ring(p, road);
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [x0, z0] = line[i];
      const [x1, z1] = line[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const nx = -(z1 - z0) / (len || 1);
      const nz = (x1 - x0) / (len || 1);
      for (let u = rnd() * 0.5; u < len; u += major ? 0.42 : 0.9) {
        const side = rnd() < 0.5 ? -1 : 1;
        if (rnd() < (major ? 0.25 : 0.55)) continue;
        const t = u / len;
        stand(
          x0 + (x1 - x0) * t + nx * side * 0.24,
          z0 + (z1 - z0) * t + nz * side * 0.24,
          major && rnd() < 0.4 ? KIND.poplar : KIND.wood,
          0.26 + rnd() * 0.16
        );
      }
    }
  }
  // Willows along both banks, in clumps, with gaps to come down to the water by.
  for (const run of riverOf(p, land))
    run.forEach(({ x, z, half, nx, nz }, i) => {
      for (const side of [-1, 1]) {
        const thick = 0.5 + 0.5 * Math.sin(i * 0.31 + side * 2) * Math.sin(i * 0.113 + side);
        for (let k = 0; k < 3; k += 1) {
          if (rnd() > thick * 0.8) continue;
          const out = half * (1.16 + rnd() * rnd() * 0.9);
          const along = (rnd() - 0.5) * half;
          stand(
            x + nx * side * out - nz * along,
            z + nz * side * out + nx * along,
            KIND.willow,
            0.24 + rnd() * 0.3,
            0.1
          );
        }
      }
    });
  for (const parcel of land.vineyards) {
    const { angle } = longAxis(ring(p, parcel));
    const dir: [number, number] = [Math.cos(angle), Math.sin(angle)];
    // Each parcel is one variety, pruned by one crew: a shade of its own.
    const shade = 0.8 + rnd() * 0.4;
    const gold = rnd() * 0.35;
    for (const [a, b, x1, z1] of rows(ring(p, parcel), p.metresToUnits(ROW))) {
      const len = Math.hypot(x1 - a, z1 - b);
      const steps = Math.floor(len / 0.2);
      for (let k = 0; k <= steps; k += 1) {
        const t = (k + rnd() * 0.3) / Math.max(steps, 1);
        const x = a + (x1 - a) * t;
        const z = b + (z1 - b) * t;
        if (rnd() < 0.03 || !onStage(p, x, z, rnd())) continue;
        const v = shade * (0.8 + rnd() * 0.4);
        c.setRGB(v * (0.98 + gold), v * (0.84 + gold * 0.2), v * 0.62);
        grove.add(x, p.groundAt(x, z) - 0.015, z, 0.25, pickFrom(KIND.vine, rnd()), c, 0.9, dir);
      }
    }
  }
}

/** Vine rows are drawn twice life spacing, or they are a haze from up here. */
const ROW = 17;

/**
 * Open ground: thorn bushes where the satellite saw green, dry grass where it saw
 * straw, thinning out by chance rather than on a grid.
 */
function buildMeadow(
  p: Projection,
  land: Landscape,
  x: CanvasRenderingContext2D,
  count: number,
  grove: Grove
) {
  const { width: W, height: H } = x.canvas;
  const { data } = x.getImageData(0, 0, W, H);
  const { width, depth } = p.extent;
  const bare = [...land.water, ...land.vineyards, ...land.farmland].map(r => ring(p, r));
  const pools = bare.map(poly => ({ poly, b: bounds(poly) }));
  const wet = inRiver(riverOf(p, land));
  const rnd = mulberry32(2016);
  const c = new Color();
  for (let i = 0; i < count; i += 1) {
    const u = rnd();
    const v = rnd();
    const px = (u - 0.5) * width;
    const pz = (v - 0.5) * depth;
    if (!onStage(p, px, pz, rnd())) continue;
    if (
      pools.some(
        ({ poly, b }) => px > b.x0 && px < b.x1 && pz > b.z0 && pz < b.z1 && inside(poly, px, pz)
      )
    )
      continue;
    if (wet(px, pz)) continue;
    const k = (Math.floor(v * H) * W + Math.floor(u * W)) * 4;
    const green = data[k + 1] / (data[k] + 1);
    const dark = 1 - (data[k] + data[k + 1]) / 300;
    const y = p.groundAt(px, pz) - 0.012;
    // Thickets: shrubs keep company, with clearings between.
    const thick =
      0.5 +
      0.5 *
        Math.sin(px * 0.9 + 2.1 * Math.sin(pz * 0.37)) *
        Math.sin(pz * 1.15 + 1.7 * Math.sin(px * 0.53 + 2));
    const lush =
      (Math.max(0, green - 0.95) * 1.7 + Math.max(0, dark - 0.15) * 0.8) *
      (0.15 + 1.7 * thick * thick);
    if (rnd() < lush) {
      leafTint(c, rnd, 0.35);
      const tree = rnd() < 0.08 + lush * 0.55;
      const size = tree ? 0.22 + rnd() * rnd() * 0.36 : 0.1 + rnd() * rnd() * 0.26;
      grove.add(
        px,
        y - (tree ? size * 0.13 : 0),
        pz,
        size,
        pickFrom(tree ? KIND.wood : KIND.shrub, rnd()),
        c,
        0.82 + rnd() * 0.45
      );
    } else {
      const t = 0.7 + rnd() * 0.6;
      c.setRGB(t * 1.05, t * (0.86 + green * 0.12), t * 0.62);
      grove.add(px, y, pz, 0.09 + rnd() * 0.1, pickFrom(KIND.grass, rnd()), c, 0.8);
    }
  }
}

/** The cut only starts to show inside this radius. */
const EDGE = 62;

/** Reach of a window's glow, scene units. */
const LAMP = 0.34;

function houseGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const glass: number[] = [];
  const c = new Color();
  const pane = '#3a4048';
  const face = (hex: string, n: [number, number, number], ...v: number[][]) => {
    c.set(hex);
    for (const i of v.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      pos.push(...v[i]);
      nor.push(...n);
      col.push(c.r, c.g, c.b);
      glass.push(hex === pane ? 1 : 0);
    }
  };
  const wall = '#e6dccb';
  const roof = '#c78a72';
  face(wall, [0, 0, 1], [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0.6, 0.5], [-0.5, 0.6, 0.5]);
  face(wall, [0, 0, -1], [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 0.6, -0.5], [0.5, 0.6, -0.5]);
  face(wall, [1, 0, 0], [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 0.6, -0.5], [0.5, 0.6, 0.5]);
  face(wall, [-1, 0, 0], [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 0.6, 0.5], [-0.5, 0.6, -0.5]);
  face(
    roof,
    [0, 0.8, 0.6],
    [-0.55, 0.58, 0.58],
    [0.55, 0.58, 0.58],
    [0.55, 1.05, 0],
    [-0.55, 1.05, 0]
  );
  face(
    roof,
    [0, 0.8, -0.6],
    [0.55, 0.58, -0.58],
    [-0.55, 0.58, -0.58],
    [-0.55, 1.05, 0],
    [0.55, 1.05, 0]
  );
  for (const x of [-0.28, 0.04, 0.3])
    for (const z of [0.505, -0.505]) {
      const s = Math.sign(z);
      face(
        pane,
        [0, 0, s],
        [x - 0.06 * s, 0.2, z],
        [x + 0.06 * s, 0.2, z],
        [x + 0.06 * s, 0.44, z],
        [x - 0.06 * s, 0.44, z]
      );
    }
  face(wall, [1, 0, 0], [0.5, 0.6, 0.5], [0.5, 0.6, -0.5], [0.5, 1.02, 0]);
  face(wall, [-1, 0, 0], [-0.5, 0.6, -0.5], [-0.5, 0.6, 0.5], [-0.5, 1.02, 0]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('aGlass', new BufferAttribute(new Float32Array(glass), 1));
  return g;
}

function buildVillages(
  world: World,
  p: Projection,
  land: Landscape,
  evening: { value: number },
  disc: Disc
) {
  const rnd = mulberry32(77);
  const homes = land.buildings.filter(b => {
    if (b.pts.length < 4) return false;
    const { cx, cz } = longAxis(ring(p, b));
    // Houses do not melt into the mist, so they stop short of it.
    return onStage(p, cx, cz, rnd(), 0.7, 0.16);
  });
  const mesh = new InstancedMesh(
    houseGeometry(),
    hazed(new MeshLambertMaterial({ vertexColors: true }), world, {
      uniforms: { ...callUniforms, uEvening: evening, uDisc: disc },
      vertex: 'attribute float aGlass; varying float vGlass; uniform vec3 uDisc;',
      // Two houses in three have somebody home, and nobody's lamp is the same.
      body: /* glsl */ `
        float home = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);
        vGlass = aGlass * step(0.36, home) * (0.5 + fract(home * 17.0));
        if (distance(instanceMatrix[3].xz, uDisc.xy) > uDisc.z) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`,
      fragment: `uniform float uEvening; varying float vGlass; ${CALLED}`,
      glow: `totalEmissiveRadiance += vec3(1.0, 0.56, 0.22) * vGlass * uEvening * 1.7; ${LANTERN_LIT}`,
    }),
    homes.length
  );
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const lamps: number[] = [];
  const shade = new Color();
  homes.forEach((b, i) => {
    const poly = ring(p, b);
    const { cx, cz, angle } = longAxis(poly);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const e = bounds(
      poly.map(([x, z]): P2 => [(x - cx) * cos + (z - cz) * sin, -(x - cx) * sin + (z - cz) * cos])
    );
    // Half again life size, or a village is dust.
    const w = Math.max(0.16, (e.x1 - e.x0) * 1.5);
    const d = Math.max(0.13, (e.z1 - e.z0) * 1.5);
    const y = p.groundAt(cx, cz);
    m.compose(
      new Vector3(cx, y, cz),
      q.setFromAxisAngle(up, -angle),
      new Vector3(w, 0.2 + Math.min(w, d) * 0.35, d)
    );
    mesh.setMatrixAt(i, m);
    // Old tile, new tile, and the grey fibre-cement every village has.
    const kind = rnd();
    const worn = 0.85 + rnd() * 0.35;
    if (kind < 0.45) shade.setRGB(worn, worn * 0.96, worn * 0.9);
    else if (kind < 0.65) shade.setRGB(worn * 0.95, worn * 0.78, worn * 0.7);
    else shade.setRGB(worn * 0.78, worn * 1.02, worn * 1.12);
    mesh.setColorAt(i, shade);
    if (rnd() < 0.55) lamps.push(cx + (rnd() - 0.5) * 0.2, y + 0.16, cz + (rnd() - 0.5) * 0.2);
  });
  mesh.castShadow = true;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(lamps), 3));
  const glow = new PointsMaterial({
    color: '#ffb066',
    size: LAMP,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    map: softDot(),
  });
  glow.onBeforeCompile = shader => {
    shader.uniforms.uDisc = disc;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uDisc;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (distance(transformed.xz, uDisc.xy) > uDisc.z) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`
      );
  };
  const lights = new Points(g, glow);
  return { mesh, lights };
}

let dot: CanvasTexture | null = null;
function softDot() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    const r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r;
    x.fillRect(0, 0, 64, 64);
  }
  dot = new CanvasTexture(c);
  return dot;
}

export function Valley({
  archive,
  world,
  tufts,
  detail,
  soft,
}: {
  archive: Archive;
  world: World;
  tufts: number;
  detail: number;
  /** Multisampling is on, so leaf edges can use it. */
  soft: boolean;
}) {
  const set = useMemo(() => {
    const land = archive.landscape;
    const p = archive.projection;
    const terrain = land && buildTerrain(p, land);
    if (!land || !terrain) return null;
    const root = new Group();
    const half = new Vector2(p.extent.width / 2, p.extent.depth / 2);
    const disc: Disc = { value: new Vector3(MODEL.x, MODEL.z, 1e9) };
    // By name: the grass waits for the satellite picture, so it may come last or not yet.
    const plants: Partial<Record<'grass' | 'trees' | 'outskirts', ReturnType<Grove['build']>>> = {};
    const grow = (name: keyof typeof plants, grove: Grove) => {
      const mesh = grove.build(world, half, soft, disc);
      plants[name] = mesh;
      root.add(mesh);
    };
    const { map, water } = paintGround(p, land, x => {
      const meadow = new Grove();
      buildMeadow(p, land, x, tufts, meadow);
      grow('grass', meadow);
    });
    const far = {
      uFarMap: { value: null as Texture | null },
      uFarWater: { value: null as Texture | null },
      uFarBox: { value: new Vector4() },
    };
    const { material, uniforms, depth } = terrainMaterial(world, p, map, water, disc, far);
    lanes.bed.value = water;
    lanes.half.value.set(p.extent.width / 2, p.extent.depth / 2);
    const ground = new Mesh(terrain, material);
    ground.customDepthMaterial = depth;
    ground.castShadow = true;
    ground.receiveShadow = true;
    const planting = new Grove();
    buildPlanting(p, land, planting);
    grow('trees', planting);
    const evening = { value: 0 };
    const { mesh: village, lights } = buildVillages(world, p, land, evening, disc);
    const cut = cutaway(world, p);
    root.add(ground, village, lights, cut.wall);
    const clouds = buildClouds(world, detail);

    let lamps: MeshLambertMaterial | null = null;
    let undress: () => void = () => undefined;
    if (land.chateau) {
      const landmark = new Group();
      const [x, z] = p.project(land.chateau.lat, land.chateau.lng);
      landmark.position.set(
        x,
        p.ground(land.chateau.lat, land.chateau.lng) - 6 * LANDMARK + 0.1,
        z
      );
      landmark.scale.setScalar(LANDMARK);
      landmark.rotation.y = -0.45;
      const stone = hazed(new MeshLambertMaterial(), world, {
        uniforms: callUniforms,
        fragment: CALLED,
        glow: LANTERN_LIT,
      });
      const body = new Mesh(new BufferGeometry(), stone);
      body.visible = false;
      shapes().then(
        ({ facade }) => {
          facade.computeVertexNormals();
          body.geometry = facade;
          body.visible = true;
        },
        () => undefined
      );
      body.scale.setScalar(UNIT);
      body.castShadow = true;
      // The skylight exposure stands in for paint; lamplight comes on as emission.
      undress = wearPictures(detail, t => {
        // Another picture on the same stone needs no new program.
        if (!stone.map) stone.needsUpdate = true;
        stone.map = t.facadeSky;
        // It was lit by a blue dusk; take the blue back out.
        stone.color.setRGB(4.6, 3.9, 2.3);
        stone.emissiveMap = t.facadeLamps;
        stone.emissive.set('#ffffff');
      });
      lamps = stone;
      landmark.add(body);
      root.add(landmark);
    }
    const faraway: { mesh: Mesh | null; uniforms: typeof uniforms | null; shown: number } = {
      mesh: null,
      uniforms: null,
      shown: 0,
    };
    const open = (h: Horizon) => {
      far.uFarMap.value = h.map;
      far.uFarWater.value = h.water;
      far.uFarBox.value.set(...h.box);
      lanes.map.value = h.water;
      lanes.box.value.set(...h.box);
      const outer = terrainMaterial(world, p, h.map, h.water, disc, far, true);
      faraway.uniforms = outer.uniforms;
      // The two share the place they stand in.
      outer.uniforms.uPlace = uniforms.uPlace;
      faraway.mesh = new Mesh(h.geometry, outer.material);
      faraway.mesh.frustumCulled = false;
      root.add(faraway.mesh);
      const outskirts = new Grove();
      h.plant(outskirts, tufts);
      grow('outskirts', outskirts);
    };
    loadHorizon(p, land.terrain?.min ?? 0, detail > 0.5)
      .then(open, () => undefined)
      .then(country.open);
    for (const top of [root, clouds.group]) top.userData.lit = true;
    return { root, plants, lights, lamps, uniforms, evening, disc, cut, clouds, faraway, undress };
  }, [archive, world, tufts, detail, soft]);

  useEffect(
    () => () => {
      set?.undress();
      for (const top of set ? [set.root, set.clouds.group] : [])
        top.traverse(o => {
          const m = o as Mesh;
          m.geometry?.dispose();
          (m.material as MeshLambertMaterial | undefined)?.dispose?.();
        });
    },
    [set]
  );

  useFrame((_, delta) => {
    if (!set) return;
    const model = world.stage === 'model';
    const on = model || world.stage === 'valley';
    set.root.visible = on;
    if (!on) {
      set.clouds.group.visible = false;
      return;
    }
    const k = model ? MODEL.scale : 1;
    if (model) {
      set.root.position.set(-MODEL.x * k, -MODEL.level * k - world.sunk, -MODEL.z * k);
      set.disc.value.z = world.disc;
      set.cut.fit(world.disc);
      // Further out the ground ends in mist, and there is nothing to cut.
      set.cut.wall.visible = world.disc < EDGE;
    } else {
      set.root.position.set(0, 0, 0);
      // Whole, unless the scale model is taking its place from the edges in.
      set.disc.value.z = world.chart > 0 ? valleyLeft(world) : 1e9;
      set.cut.wall.visible = false;
    }
    set.root.scale.setScalar(k);
    const at = set.root.position;
    set.uniforms.uPlace.value.set(at.x, at.y, at.z, k);
    (set.lights.material as PointsMaterial).size = LAMP * k;
    // Tufts of grass are smaller than a pixel at this size.
    const bare = model ? MathUtils.smoothstep(world.disc, 40, 70) : 1;
    const { grass, trees } = set.plants;
    if (grass) {
      grass.visible = bare > 0.02;
      grass.material.uniforms.uStature.value = bare;
    }
    const under = underSky(world);
    for (const grove of Object.values(set.plants)) {
      // By dusk there is little but the sky to see leaves by; the eye opens to it.
      const fill = under.fill * (1 + 0.55 * dusk.value);
      lightGrove(grove, world, 1.1 * under.key * (model ? 1 - 0.4 * world.aloft : 1), fill);
      grove.material.uniforms.uShaded.value = 1;
    }
    // Trees on a model are never to scale, or nobody would see them.
    if (trees) trees.material.uniforms.uStature.value = model ? 1 + 0.85 * world.aloft : 1;
    set.clouds.step();
    const e = world.sky.elevation;
    set.uniforms.uTime.value = world.time;
    // Night air pools over the flood plain and burns off with the sun.
    dusk.value =
      (1 - MathUtils.smoothstep(e, -6, 1)) * MathUtils.lerp(0.5, 0.2, model ? world.aloft : 0);
    pool.value = e < 0 ? 0.45 : Math.max(0.03, 1 - Math.abs(e - 3) * 0.07);
    const { faraway } = set;
    if (faraway.mesh) {
      faraway.shown = Math.min(1, faraway.shown + delta * 0.8);
      if (faraway.uniforms) faraway.uniforms.uTime.value = world.time;
    }
    const reach = model ? world.disc : valleyLeft(world);
    beyond.value = faraway.shown * MathUtils.smoothstep(reach, 72, 132);
    if (faraway.mesh) faraway.mesh.visible = beyond.value > 0.001;
    // Lamps come on as the sun goes, not once it is dark.
    const lit = MathUtils.smoothstep(-e, -2, 4);
    set.evening.value = lit;
    (set.lights.material as PointsMaterial).opacity = lit * (0.4 + 0.55 * world.night);
    if (set.lamps) set.lamps.emissiveIntensity = lit * (0.7 + 0.9 * world.night);
  });

  return set ? (
    <>
      <primitive object={set.root} />
      <primitive object={set.clouds.group} />
    </>
  ) : null;
}
