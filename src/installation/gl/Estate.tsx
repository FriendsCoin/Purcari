/**
 * The château across its pond — the piece opens and closes here.
 */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  CanvasTexture,
  Color,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  SRGBColorSpace,
  ShaderMaterial,
  Vector3,
  type Vector4,
} from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  ESTATE_SCALE,
  buildChateau,
  estateGround,
  estatePlanting,
  shoreline,
} from '../estateModel';
import { mulberry32 } from '../layouts';
import type { World } from '../world';
import { LeafCloud, lightLeaves } from './foliage';
import { RIPPLES, makeRipples } from './ripples';

const WATER = {
  name: 'PondShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new Color('#04080a') },
    uRipples: { value: makeRipples() },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv4;
    varying vec3 vW;
    void main(){
      vUv4 = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uDeep;
    uniform float uTime;
    uniform vec4 uRipples[${RIPPLES}];
    varying vec4 vUv4;
    varying vec3 vW;
    float wave(vec2 p, vec2 dir, float f, float s){ return sin(dot(p, dir) * f + uTime * s); }
    void main(){
      vec2 p = vW.xz;
      float calm = 0.55 + 0.45 * sin(p.x * 0.05 + sin(p.y * 0.11 + uTime * 0.05) * 1.7);
      vec2 n = vec2(
        wave(p, vec2(0.9, 0.4), 2.3, 1.1) + 0.6 * wave(p, vec2(-0.5, 1.0), 4.1, 1.7) + 0.35 * wave(p, vec2(1.0, -0.3), 9.0, 2.6),
        wave(p, vec2(-0.3, 1.0), 2.9, 1.3) + 0.6 * wave(p, vec2(0.8, 0.7), 5.3, 1.9) + 0.35 * wave(p, vec2(0.2, 1.0), 10.0, 2.3)
      ) * 0.0035 * calm;
      // Rings where the visitor's hand passes over the pond.
      for (int i = 0; i < ${RIPPLES}; i++){
        vec4 r = uRipples[i];
        float age = uTime - r.z;
        if (age < 0.0 || age > 5.0) continue;
        vec2 away = p - r.xy;
        float d = length(away);
        float front = d - age * 3.2;
        float ring = sin(front * 3.4) * exp(-front * front * 0.35) * exp(-age * 0.9) * r.w;
        n += normalize(away + 1e-4) * ring * 0.02;
      }
      vec4 uv = vUv4;
      uv.xy += n * uv.w * vec2(1.0, 2.4);
      vec3 mirror = texture2DProj(tDiffuse, uv).rgb;
      vec3 v = normalize(cameraPosition - vW);
      float f = 0.34 + 0.66 * pow(1.0 - max(v.y, 0.0), 3.0);
      gl_FragColor = vec4(mix(uDeep + mirror * 0.12, mirror * 0.94, f), 1.0);
    }`,
};

function buildGround() {
  const NX = 150;
  const NZ = 130;
  const g = new PlaneGeometry(1, 1, NX, NZ);
  const pos = g.getAttribute('position') as BufferAttribute;
  const color = new Float32Array(pos.count * 3);
  const c = new Color();
  const grass = [new Color('#6e7a3c'), new Color('#8c8447'), new Color('#7a6a3a')];
  for (let i = 0; i < pos.count; i += 1) {
    const u = pos.getX(i) + 0.5;
    const v = pos.getY(i) + 0.5;
    const x = (u - 0.5) * 420;
    // Finer toward the water, where the camera is.
    const z = 58 - Math.pow(v, 1.7) * 270;
    pos.setXYZ(i, x, estateGround(x, z), z);
    const k = 0.5 + 0.5 * Math.sin(x * 0.09 + Math.sin(z * 0.13) * 2);
    c.copy(grass[0])
      .lerp(grass[1], k)
      .lerp(grass[2], 0.4 * Math.max(0, Math.sin(x * 0.21 - z * 0.17)));
    if (z > shoreline(x) - 2.4) c.set('#5f5a48');
    if (z < 4 && z > -9 && x > -30 && x < 64) c.set('#a08a68');
    c.toArray(color, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

function buildPlanting(world: World): Points {
  const rnd = mulberry32(1945);
  const cloud = new LeafCloud();
  const up: [number, number, number] = [0, 1, 0];
  const c = new Color();
  for (const t of estatePlanting(rnd)) {
    const y = estateGround(t.x, t.z);
    if (t.kind === 'reed') {
      for (let k = 0; k < 7; k += 1) {
        const a = k / 6;
        c.set(t.tint).multiplyScalar(0.5 + a * 0.6);
        cloud.leaf(
          t.x + (rnd() - 0.5) * 0.5,
          Math.max(y, -0.2) + a * t.h,
          t.z + (rnd() - 0.5) * 0.4,
          up,
          c,
          0.2
        );
      }
      continue;
    }
    const far = t.z < -24;
    const leaves = far ? 80 : Math.round(70 + t.r * t.r * 46);
    cloud.crown(
      rnd,
      [t.x, y + t.lift, t.z],
      t.r,
      t.h,
      t.tint,
      Math.min(leaves, 900),
      far ? 1.5 : 0.26 + t.r * 0.055
    );
    if (t.lift > 1 && !far) {
      c.set('#4a3a2c');
      for (let k = 0; k < 14; k += 1) cloud.leaf(t.x, y + (k / 13) * t.lift, t.z, up, c, 0.24);
    }
  }
  // Grass.
  for (let k = 0; k < 15000; k += 1) {
    const x = -80 + rnd() * 170;
    const z = 8 + Math.pow(rnd(), 0.7) * 38;
    if (z > shoreline(x) - 1 || (x > 12.6 && x < 17.6)) continue;
    c.set(rnd() < 0.5 ? '#7c8a44' : '#968d4e').multiplyScalar(0.7 + rnd() * 0.5);
    cloud.leaf(x, estateGround(x, z) + 0.1 + rnd() * 0.18, z, up, c, 0.2);
  }
  return cloud.build(world);
}

/** The estate's name on the long wall, as it is lit at night. */
function buildSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const draw = () => {
    const x = canvas.getContext('2d');
    if (!x) return;
    x.clearRect(0, 0, 768, 256);
    x.font = 'italic 190px "Old Standard TT", serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    x.fillText('Purcari', 384, 128);
    texture.needsUpdate = true;
  };
  draw();
  document.fonts?.load('italic 190px "Old Standard TT"').then(draw, () => undefined);
  const mesh = new Mesh(
    new PlaneGeometry(8.6, 2.87),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  mesh.position.set(7.4, 9.7, -1.72);
  return mesh;
}

export function Estate({
  world,
  mirror,
  ripples,
}: {
  world: World;
  /** Reflection resolution; 0 drops the mirror pass altogether. */
  mirror: number;
  ripples: React.MutableRefObject<Vector4[]>;
}) {
  const set = useMemo(() => {
    const root = new Group();
    root.scale.setScalar(ESTATE_SCALE);
    const model = buildChateau();
    const ground = new Mesh(buildGround(), new MeshLambertMaterial({ vertexColors: true }));
    ground.receiveShadow = true;
    const solid = new Mesh(model.solid, new MeshLambertMaterial({ vertexColors: true }));
    solid.castShadow = true;
    solid.receiveShadow = true;
    const glass = new Mesh(model.glass, new MeshBasicMaterial({ vertexColors: true }));
    const planting = buildPlanting(world);
    const sign = buildSign();
    root.add(ground, solid, glass, planting, sign);

    const lamps: PointLight[] = [];
    for (const [x, y, z, reach] of [
      [-14, 8.5, 4, 22],
      [-4, 8, 4, 18],
      [14, 7, 3, 20],
      [32, 7, 3, 22],
      [49, 7, 3, 20],
      [20, 6, 60, 16],
    ]) {
      const lamp = new PointLight('#ff9d4d', 0, reach * ESTATE_SCALE, 1.6);
      lamp.position.set(x, y, z);
      lamps.push(lamp);
      root.add(lamp as never);
    }

    const pond = new Reflector(new PlaneGeometry(460, 170), {
      shader: WATER,
      textureWidth: Math.max(mirror, 64),
      textureHeight: Math.max(Math.round(mirror * 0.6), 64),
      multisample: 0,
      clipBias: 0.002,
    });
    pond.getRenderTarget().texture.type = HalfFloatType;
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(0, 0, 127);
    root.add(pond);
    return { root, solid, ground, glass, planting, sign, lamps, pond };
  }, [world, mirror]);

  useEffect(
    () => () => {
      set.root.traverse(o => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as MeshBasicMaterial | undefined)?.dispose?.();
      });
      set.pond.dispose();
    },
    [set]
  );

  const fog = useMemo(() => new Vector3(70, 210, 0.62), []);

  useFrame(() => {
    const on = world.stage === 'estate';
    set.root.visible = on;
    for (const l of set.lamps) l.intensity = on ? world.night * 26 : 0;
    if (!on) return;
    lightLeaves(set.planting, world, fog);
    const lit = 0.12 + world.night * 1.9;
    set.glass.material.color.setRGB(lit, lit * 0.92, lit * 0.78);
    const sign = 0.25 + world.night * 1.5;
    set.sign.material.color.setRGB(sign, sign * 0.86, sign * 0.66);
    const u = (set.pond.material as ShaderMaterial).uniforms;
    u.uTime.value = world.time;
    u.uRipples.value = ripples.current;
  });

  return <primitive object={set.root} />;
}
