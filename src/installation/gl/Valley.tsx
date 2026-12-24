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
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import valleyUrl from '../assets/valley.jpg';
import type { Archive, GeoShape, Landscape } from '../data';
import { buildChateau } from '../estateModel';
import { mulberry32 } from '../layouts';
import type { Projection } from '../projection';
import type { World } from '../world';
import { HAZE, hazeUniforms } from './haze';
import { LeafCloud, lightLeaves } from './foliage';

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

  const image = new Image();
  image.onload = () => {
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
  image.src = valleyUrl;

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
    for (const body of land.water) {
      trace(m, ring(p, body));
      m.fill();
    }
    for (const river of land.rivers) {
      if (river.kind !== 'river') continue;
      trace(m, ring(p, river));
      m.lineWidth = (p.metresToUnits(88) / width) * W;
      m.stroke();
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

function terrainMaterial(world: World, p: Projection, map: CanvasTexture, water: CanvasTexture) {
  const material = new MeshLambertMaterial({ map });
  const uniforms = {
    ...hazeUniforms(world),
    uWater: { value: water },
    uHalf: { value: new Vector2(p.extent.width / 2, p.extent.depth / 2) },
    uMid: { value: world.sky.mid },
    uTime: { value: 0 },
    uMist: { value: 0 },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vW;
        uniform sampler2D uWater;
        uniform vec2 uHalf;
        uniform vec3 uMid;
        uniform float uTime, uMist;
        ${HAZE}
        float n2(vec2 p){ return sin(p.x) * sin(p.y); }`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        // The mosaic is exposed for maps; open it up to sunlight.
        vec3 g = diffuseColor.rgb;
        float l = dot(g, vec3(0.3, 0.6, 0.1));
        float grit = n2(vW.xz * 7.3 + n2(vW.zx * 3.1) * 2.0) * n2(vW.zx * 17.9 + 1.7);
        diffuseColor.rgb = max(mix(vec3(l), g, 1.15), 0.0) * vec3(6.7, 5.6, 3.1) * (1.0 + grit * 0.3);
        float wet = smoothstep(0.35, 0.65, texture2D(uWater, vMapUv).r);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.02, 0.022), wet);`
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 toEye = normalize(cameraPosition - vW);
        vec3 wave = normalize(vec3(n2(vW.xz * 5.0 + uTime * 0.7) * 0.05, 1.0, n2(vW.zx * 6.1 - uTime * 0.6) * 0.05));
        vec3 r = reflect(-toEye, wave);
        vec3 skyward = mix(haze(r), uMid, smoothstep(0.0, 0.5, r.y));
        float glint = pow(max(dot(r, uSun), 0.0), 90.0) * step(-0.02, uSun.y);
        outgoingLight += wet * (skyward * 0.8 + uGlow * glint * 3.0);
        #include <opaque_fragment>`
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        vec3 look = vW - cameraPosition;
        vec3 air = haze(look);
        float d = length(look);
        float far = smoothstep(70.0, 190.0, d) * 0.72;
        // Night air pools over the flood plain and burns off with the sun.
        float drift = 0.5 + 0.5 * n2(vW.xz * 0.11 + vec2(uTime * 0.05, uTime * 0.03)) * n2(vW.zx * 0.23 - uTime * 0.04);
        float low = exp(-max(vW.y - 0.3, 0.0) * 1.7) * uMist * (0.12 + 0.88 * drift * drift);
        vec2 q = abs(vW.xz) / uHalf;
        float edge = smoothstep(0.74, 0.985, max(q.x, q.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, air, max(max(far, low), edge));`
      );
  };
  return { material, uniforms };
}

/** Thins planting and houses out before the ground dissolves under them. */
function onStage(p: Projection, x: number, z: number, dice: number) {
  const q = Math.max(Math.abs(x) / (p.extent.width / 2), Math.abs(z) / (p.extent.depth / 2));
  return dice > (q - 0.7) / 0.16;
}

function buildVegetation(world: World, p: Projection, land: Landscape): Points {
  const rnd = mulberry32(361);
  const cloud = new LeafCloud();
  const c = new Color();
  const up: [number, number, number] = [0, 1, 0];
  const woods = land.wood.map(w => ring(p, w));
  for (const poly of woods) {
    const b = bounds(poly);
    const count = Math.min(5200, Math.round((b.x1 - b.x0) * (b.z1 - b.z0) * 5));
    for (let i = 0; i < count; i += 1) {
      const x = b.x0 + rnd() * (b.x1 - b.x0);
      const z = b.z0 + rnd() * (b.z1 - b.z0);
      if (!inside(poly, x, z) || !onStage(p, x, z, rnd())) continue;
      const y = p.groundAt(x, z);
      const h = 0.34 + rnd() * 0.3;
      const tint = rnd() < 0.5 ? '#4f6a34' : '#5f7a3c';
      for (let k = 0; k < 5; k += 1) {
        const a = rnd() * 6.283;
        const e = rnd() * 1.2 - 0.2;
        const n: [number, number, number] = [
          Math.cos(a) * Math.cos(e),
          Math.sin(e),
          Math.sin(a) * Math.cos(e),
        ];
        c.set(tint).multiplyScalar(0.55 + 0.5 * Math.max(n[1], 0) + rnd() * 0.25);
        cloud.leaf(x + n[0] * 0.15, y + h * 0.5 + n[1] * h * 0.5, z + n[2] * 0.15, n, c, 0.17);
      }
    }
  }
  for (const parcel of land.vineyards) {
    for (const [a, b, x1, z1] of rows(ring(p, parcel), p.metresToUnits(20))) {
      const len = Math.hypot(x1 - a, z1 - b);
      const steps = Math.floor(len / 0.2);
      for (let k = 0; k <= steps; k += 1) {
        const t = (k + rnd() * 0.4) / Math.max(steps, 1);
        const x = a + (x1 - a) * t;
        const z = b + (z1 - b) * t;
        if (!onStage(p, x, z, rnd())) continue;
        c.set(rnd() < 0.8 ? '#7f9c48' : '#b0a552').multiplyScalar(0.55 + rnd() * 0.5);
        cloud.leaf(x, p.groundAt(x, z) + 0.06, z, up, c, 0.105);
      }
    }
  }
  return cloud.build(world);
}

/**
 * Grass and stubble in the satellite's own colours. A ten-metre pixel is a blur
 * from this height; the same pixel as a handful of tufts is a field.
 */
function buildMeadow(
  world: World,
  p: Projection,
  land: Landscape,
  x: CanvasRenderingContext2D,
  count: number
): Points {
  const { width: W, height: H } = x.canvas;
  const { data } = x.getImageData(0, 0, W, H);
  const { width, depth } = p.extent;
  // Bare where there is water, and where the vines have rows of their own.
  const bare = [...land.water, ...land.vineyards].map(r => ring(p, r));
  const pools = bare.map(poly => ({ poly, b: bounds(poly) }));
  const rnd = mulberry32(2016);
  const cloud = new LeafCloud();
  const c = new Color();
  const up: [number, number, number] = [0, 1, 0];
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
    const k = (Math.floor(v * H) * W + Math.floor(u * W)) * 4;
    c.setRGB(data[k] / 255, data[k + 1] / 255, data[k + 2] / 255, SRGBColorSpace);
    const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
    c.setRGB(l + (c.r - l) * 1.2, l + (c.g - l) * 1.2, Math.max(0, l + (c.b - l) * 1.2));
    const tone = 0.62 + rnd() * 0.75;
    c.setRGB(c.r * 5.8 * tone, c.g * 4.9 * tone, c.b * 2.5 * tone);
    cloud.leaf(px, p.groundAt(px, pz) + 0.035, pz, up, c, 0.07 + rnd() * 0.1);
  }
  return cloud.build(world);
}

function houseGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const face = (hex: string, n: [number, number, number], ...v: number[][]) => {
    c.set(hex);
    for (const i of v.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      pos.push(...v[i]);
      nor.push(...n);
      col.push(c.r, c.g, c.b);
    }
  };
  const wall = '#e6dccb';
  const roof = '#9a5742';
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
  face(wall, [1, 0, 0], [0.5, 0.6, 0.5], [0.5, 0.6, -0.5], [0.5, 1.02, 0]);
  face(wall, [-1, 0, 0], [-0.5, 0.6, -0.5], [-0.5, 0.6, 0.5], [-0.5, 1.02, 0]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}

function buildVillages(p: Projection, land: Landscape) {
  const rnd = mulberry32(77);
  const homes = land.buildings.filter(b => {
    if (b.pts.length < 4) return false;
    const { cx, cz } = longAxis(ring(p, b));
    return onStage(p, cx, cz, rnd());
  });
  const mesh = new InstancedMesh(
    houseGeometry(),
    new MeshLambertMaterial({ vertexColors: true }),
    homes.length
  );
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const lamps: number[] = [];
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
    if (rnd() < 0.55) lamps.push(cx + (rnd() - 0.5) * 0.2, y + 0.16, cz + (rnd() - 0.5) * 0.2);
  });
  mesh.castShadow = true;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(lamps), 3));
  const lights = new Points(
    g,
    new PointsMaterial({
      color: '#ffb066',
      size: 0.34,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      map: softDot(),
    })
  );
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
}: {
  archive: Archive;
  world: World;
  tufts: number;
}) {
  const set = useMemo(() => {
    const land = archive.landscape;
    const p = archive.projection;
    const terrain = land && buildTerrain(p, land);
    if (!land || !terrain) return null;
    const root = new Group();
    const plants: Points[] = [];
    const grow = (cloud: Points) => {
      plants.push(cloud);
      root.add(cloud);
    };
    const { map, water } = paintGround(p, land, x => grow(buildMeadow(world, p, land, x, tufts)));
    const { material, uniforms } = terrainMaterial(world, p, map, water);
    const ground = new Mesh(terrain, material);
    ground.castShadow = true;
    ground.receiveShadow = true;
    grow(buildVegetation(world, p, land));
    const { mesh: village, lights } = buildVillages(p, land);
    root.add(ground, village, lights);

    let glass: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
    if (land.chateau) {
      const { solid, glass: panes } = buildChateau();
      const landmark = new Group();
      const [x, z] = p.project(land.chateau.lat, land.chateau.lng);
      landmark.position.set(
        x,
        p.ground(land.chateau.lat, land.chateau.lng) - 6 * LANDMARK + 0.1,
        z
      );
      landmark.scale.setScalar(LANDMARK);
      landmark.rotation.y = -0.45;
      const body = new Mesh(solid, new MeshLambertMaterial({ vertexColors: true }));
      body.castShadow = true;
      glass = new Mesh(panes, new MeshBasicMaterial({ vertexColors: true }));
      landmark.add(body, glass);
      root.add(landmark);
    }
    return { root, plants, lights, glass, uniforms };
  }, [archive, world, tufts]);

  useEffect(
    () => () => {
      set?.root.traverse(o => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as MeshLambertMaterial | undefined)?.dispose?.();
      });
    },
    [set]
  );

  const fog = useMemo(() => new Vector3(70, 190, 0.72), []);

  useFrame(() => {
    if (!set) return;
    const on = world.stage === 'valley';
    set.root.visible = on;
    if (!on) return;
    for (const cloud of set.plants) lightLeaves(cloud, world, fog);
    const e = world.sky.elevation;
    set.uniforms.uTime.value = world.time;
    set.uniforms.uMist.value = e < 0 ? 0.5 : Math.max(0.05, 0.78 - Math.abs(e - 4) * 0.05);
    (set.lights.material as PointsMaterial).opacity = world.night * 0.95;
    if (set.glass) {
      const lit = 0.1 + world.night * 2.2;
      set.glass.material.color.setRGB(lit, lit * 0.9, lit * 0.75);
    }
  });

  return set ? <primitive object={set.root} /> : null;
}
