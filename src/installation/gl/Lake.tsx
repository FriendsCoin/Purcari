/**
 * The lake: still water inside a ring of moonlit woods. Four charts stand in it,
 * so everything counted there is counted twice, once in the mirror.
 */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  ShaderMaterial,
  Vector2,
  type Vector4,
} from 'three';
import type { ActKey } from '../acts';
import { ISLES, ISLETS } from '../herd';
import { MODEL, mulberry32 } from '../layouts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAKE_MOON, moonlight, type World } from '../world';
import { Grove, KIND, lightGrove } from './grove';
import { HAZE, hazeUniforms } from './haze';
import { buildLake } from './pond';
import { drop } from './ripples';
import { crest, rise, shoreAt } from './shore';

const TAU = Math.PI * 2;
/** Where the air before the woods begins and is thickest, and how thick that is. */
const WOODS_AIR = [40, 300, 0.75] as const;
function shore(world: World) {
  const AROUND = 1300;
  const STEPS = [0, 2, 5, 12, 26, 48, 80, 119, 120];
  const pos = new Float32Array((AROUND + 1) * STEPS.length * 3);
  const index: number[] = [];
  for (let i = 0; i <= AROUND; i += 1) {
    const a = (i / AROUND) * TAU;
    STEPS.forEach((out, j) => {
      const r = shoreAt(a) + out;
      const k = i * STEPS.length + j;
      const top = j === STEPS.length - 1 ? crest(a) : 0;
      pos.set([Math.cos(a) * r, rise(a, out) + top, Math.sin(a) * r], k * 3);
      if (i < AROUND && j < STEPS.length - 1)
        index.push(k, k + 1, k + STEPS.length, k + 1, k + STEPS.length + 1, k + STEPS.length);
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  const mesh = new Mesh(
    g,
    new ShaderMaterial({
      side: 2,
      uniforms: { ...hazeUniforms(world), uVeil: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main(){
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${HAZE}
        uniform float uVeil;
        varying vec3 vW;
        void main(){
          vec3 look = vW - cameraPosition;
          vec3 air = haze(look);
          // Behind the trees, so with more air before it than they have, never less.
          float clear = (1.0 - smoothstep(2.0, 26.0, vW.y) * 0.45) * (1.0 - smoothstep(${WOODS_AIR[0].toFixed(1)}, ${WOODS_AIR[1].toFixed(1)}, length(look)) * ${WOODS_AIR[2].toFixed(2)}) * 0.94;
          gl_FragColor = vec4(mix(air, air * vec3(0.16, 0.2, 0.17), clear), uVeil);
        }`,
    })
  );
  mesh.frustumCulled = false;
  return mesh;
}

function woods(world: World, soft: boolean) {
  const grove = new Grove();
  const rnd = mulberry32(314);
  const c = new Color();
  const pick = (cells: number[]) => cells[Math.floor(rnd() * cells.length)];
  for (let i = 0; i < 1500; i += 1) {
    const a = rnd() * TAU;
    // Woods gather into stands, with gaps you can see the hills through.
    const stand =
      0.5 +
      0.5 * Math.sin(a * 5 + 1.7 * Math.sin(a * 3)) * Math.sin(a * 11 + 0.6 + Math.sin(a * 2));
    const out = 1.5 + rnd() * rnd() * 70;
    if (rnd() > 0.35 + stand) continue;
    const r = shoreAt(a) + out;
    const tall = rnd();
    const cells =
      tall < 0.12 ? KIND.poplar : tall < 0.2 ? KIND.pine : tall < 0.34 ? KIND.willow : KIND.wood;
    const v = 0.55 + rnd() * 0.5;
    c.setRGB(v * 0.95, v * 0.82, v * 1.05);
    grove.add(
      Math.cos(a) * r,
      rise(a, out) - 0.5,
      Math.sin(a) * r,
      8 + rnd() * 9 + stand * 4,
      pick(cells),
      c,
      0.95 + rnd() * 0.3
    );
  }
  for (let i = 0; i < 900; i += 1) {
    const a = rnd() * TAU;
    const out = rnd() * 3 - 1.5;
    const r = shoreAt(a) + out;
    const v = 0.5 + rnd() * 0.4;
    c.setRGB(v, v * 0.84, v * 0.8);
    grove.add(Math.cos(a) * r, -0.3, Math.sin(a) * r, 2.6 + rnd() * 3, pick(KIND.reed), c);
  }
  return grove.build(world, new Vector2(1e4, 1e4), soft);
}

/** Reed beds in the foreground of the choir, where the animals sit and listen. */
function reeds(world: World, soft: boolean) {
  const grove = new Grove();
  const rnd = mulberry32(2718);
  const c = new Color();
  for (const [x, z, r] of ISLETS) {
    const n = Math.round(r * r * 9);
    for (let i = 0; i < n; i += 1) {
      const a = rnd() * TAU;
      const d = Math.sqrt(rnd()) * r;
      const v = 0.3 + rnd() * 0.35;
      c.setRGB(v * 1.0, v * 0.78, v * 0.8);
      const [px, pz] = [x + Math.cos(a) * d * 1.5, z + Math.sin(a) * d * 0.6];
      // Where somebody sits it is trodden down, and nothing stands before them.
      const trod = ISLES.some(
        ({ at, size }) => Math.abs(px - at.x) < 0.5 * size && pz > at.z - 0.16 * size
      );
      const reed = rnd() < 0.72 && !trod;
      grove.add(
        px,
        -0.12,
        pz,
        (trod ? 0.3 : reed ? 1.5 : 1) * (0.7 + rnd() * 0.6) * (1.2 - (0.5 * d) / r),
        reed ? KIND.reed[0] : KIND.grass[Math.floor(rnd() * 2)],
        c,
        reed ? 1.5 : 1
      );
    }
  }
  return grove.build(world, new Vector2(1e4, 1e4), soft);
}

/**
 * Night air standing in front of the far shore: a few sheets of it, one behind
 * another, each let down to nothing at the water so none of them draws a line there.
 */
const SHEETS = [58, 44, 31, 19, 10];

function bank(world: World) {
  // They follow the shoreline and keep clear of it: a crown reaching through a sheet
  // would be misty on one side of a straight line and dark on the other.
  const sheets = SHEETS.map(clear => {
    const sheet = new CylinderGeometry(1, 1, 20, 220, 1, true);
    sheet.translate(0, 9.8, 0);
    const p = sheet.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const r = shoreAt(Math.atan2(p.getZ(i), p.getX(i))) - clear;
      p.setXYZ(i, p.getX(i) * r, p.getY(i), p.getZ(i) * r);
    }
    sheet.setAttribute('aClear', new BufferAttribute(new Float32Array(p.count).fill(clear), 1));
    return sheet;
  });
  const g = mergeGeometries(sheets);
  sheets.forEach(sheet => sheet.dispose());
  const mesh = new Mesh(
    g,
    new ShaderMaterial({
      side: BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...hazeUniforms(world),
        uTime: { value: 0 },
        uMoon: { value: LAKE_MOON },
        uMoonlight: { value: 1 },
        uVeil: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aClear;
        varying vec2 vUv;
        varying float vClear;
        varying vec3 vW;
        void main(){
          vUv = uv;
          vClear = aClear;
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uVeil, uMoonlight;
        uniform vec3 uMoon;
        ${HAZE}
        varying vec2 vUv;
        varying float vClear;
        varying vec3 vW;
        float hash(vec3 p){ vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
        float noise(vec3 p){
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec2 o = vec2(0.0, 1.0);
          return mix(
            mix(mix(hash(i), hash(i + o.yxx), f.x), mix(hash(i + o.xyx), hash(i + o.yyx), f.x), f.y),
            mix(mix(hash(i + o.xxy), hash(i + o.yxy), f.x), mix(hash(i + o.xyy), hash(i + o.yyy), f.x), f.y),
            f.z);
        }
        void main(){
          float far = length(vW.xz);
          // Its pattern hangs on a plain ring around the lake, where the eye's ray meets it.
          // On the sheet itself every bay of the shore would squeeze it into dark stripes.
          vec2 way = normalize(vW.xz - cameraPosition.xz + vec2(1e-4, 0.0));
          float along = dot(cameraPosition.xz, way);
          float ring = 190.0 - vClear;
          float reach = sqrt(max(along * along - dot(cameraPosition.xz, cameraPosition.xz) + ring * ring, 1.0)) - along;
          vec3 at = vec3((cameraPosition.xz + way * reach) * 0.03, vClear * 3.1).xzy;
          float n = noise(at + vec3(uTime * 0.05, vW.y * 0.5 - uTime * 0.03, 0.0)) * 0.62
                  + noise(at * vec3(2.6, 1.0, 2.6) + vec3(9.0 - uTime * 0.07, vW.y * 1.1, 0.0)) * 0.38;
          float out1 = smoothstep(84.0, 142.0, far);
          float a = smoothstep(0.3 - 0.2 * out1, 1.05, n + 0.45 * (1.0 - vUv.y)) * pow(max(1.0 - vUv.y, 0.0), 2.6 - 1.2 * out1);
          a *= smoothstep(-0.1, 2.2 + 2.0 * n, vW.y) * (0.22 + 0.4 * out1);
          // Moonlight stays in it, most of all under the moon.
          vec3 look = normalize(vW - cameraPosition);
          float under = pow(max(dot(normalize(look.xz), normalize(uMoon.xz)), 0.0), 14.0);
          vec3 c = haze(look) * 1.5 + vec3(0.02, 0.028, 0.045) + vec3(0.075, 0.085, 0.11) * under * uMoonlight;
          gl_FragColor = vec4(c, a * uVeil);
        }`,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

export function Lake({
  world,
  act,
  mirror,
  soft,
  ripples,
}: {
  world: World;
  act: ActKey;
  mirror: number;
  /** Multisampling is on, so leaf edges can use it. */
  soft: boolean;
  ripples: React.MutableRefObject<Vector4[]>;
}) {
  const set = useMemo(() => {
    const root = new Group();
    const trees = woods(world, soft);
    const beds = reeds(world, soft);
    const air = bank(world);
    const water = buildLake(mirror, world);
    const land = shore(world);
    root.add(land, trees, beds, air, water);
    return { root, land, trees, beds, air, water, grown: 0, sunk: 0, next: 0 };
  }, [world, mirror, soft]);

  useEffect(
    () => () => {
      set.root.traverse(o => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as ShaderMaterial | undefined)?.dispose?.();
      });
      set.water.dispose();
    },
    [set]
  );

  useFrame((_, delta) => {
    const veil = world.stage === 'lake' ? 1 : world.flood;
    set.root.visible = veil > 0;
    if (!veil) return;
    // It rises round the model: the water first, then the woods along it.
    const seen = MathUtils.smoothstep(veil, 0, 0.45);
    set.water.position.y = -2.6 * (1 - MathUtils.smoothstep(veil, 0.25, 1));
    // What goes under troubles the surface.
    const { sunk } = world;
    if (world.flood > 0.6 && sunk > 0.1 && sunk !== set.sunk && world.time > set.next) {
      const a = world.time * 2.4;
      const r = MODEL.radius * MODEL.scale * Math.sqrt(Math.max(0.05, 1 - sunk / 6.5));
      drop(ripples.current, Math.cos(a) * r, Math.sin(a) * r, world.time, 1.1);
      set.next = world.time + 0.32;
    }
    set.sunk = sunk;
    for (const part of [set.land, set.water]) {
      const m = part.material as ShaderMaterial;
      m.transparent = veil < 1;
      m.uniforms.uVeil.value = seen;
    }
    set.air.material.uniforms.uVeil.value = veil;
    set.trees.material.uniforms.uStature.value = veil * veil * (3 - 2 * veil);
    lightGrove(set.trees, world, 0.9, 0.5);
    lightGrove(set.beds, world, 0.8, 0.55);
    set.trees.material.uniforms.uFogRange.value.set(...WOODS_AIR);
    // The beds rise when the choir assembles: at dusk, and out of water that hides them.
    const dusk = world.stage === 'lake' && world.sky.elevation < 2;
    const rising = act === 'choir' && dusk ? 1 : 0;
    set.grown += (rising - set.grown) * (1 - Math.exp(-delta * 1.6));
    set.beds.visible = set.grown > 0.02;
    set.beds.position.y = (set.grown - 1) * 3.4;
    set.air.material.uniforms.uTime.value = world.time;
    set.air.material.uniforms.uMoonlight.value = Math.min(1, moonlight(world));
    const u = (set.water.material as ShaderMaterial).uniforms;
    u.uTime.value = world.time;
    // Its road on the water is as bright as the moon is full.
    u.uMoonlight.value = world.night * seen * moonlight(world) ** 1.4;
    u.uRipples.value = ripples.current;
  });

  return <primitive object={set.root} />;
}
