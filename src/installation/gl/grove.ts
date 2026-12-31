/**
 * The valley's planting: tens of thousands of trees, shrubs and vines, each one a
 * card carrying colour and surface normals rendered from a full model
 * (scripts/bake/impostors.py), lit live by the hour and throwing real shadows.
 */

import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NoColorSpace,
  SRGBColorSpace,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import sheetUrl from '../assets/trees.webp';
import normalUrl from '../assets/trees-normal.webp';
import type { World } from '../world';
import { CALLED, callUniforms } from './calls';
import { COVER, coverUniforms } from './clouds';
import { AERIAL, HAZE, MIST, hazeUniforms } from './haze';
import { door } from '../arrive';
import { loadPicture } from './picture';

/** Cells on the sheet, by what they are for. */
export const KIND = {
  wood: [0, 1, 2, 3],
  poplar: [4],
  pine: [5],
  willow: [6],
  vine: [8, 9],
  reed: [10],
  shrub: [12, 13, 7],
  grass: [14, 15],
};

let sheet: ReturnType<typeof loadSheet> | null = null;
function loadSheet() {
  const color = loadPicture(sheetUrl, door.passed());
  color.colorSpace = SRGBColorSpace;
  const normal = loadPicture(normalUrl, door.passed());
  normal.colorSpace = NoColorSpace;
  color.anisotropy = 4;
  return { color, normal };
}

const PLACE = /* glsl */ `
  attribute vec4 aAt;
  attribute vec4 aKind; // cell, height over width, row direction (0,0 for a free tree)
  attribute vec3 aTint;
  uniform float uTime;
  uniform vec3 uDisc;
  uniform float uStature;
  varying vec2 vUv, vPlot;
  vec3 place(vec3 right, vec3 up){
    vec2 cell = vec2(mod(aKind.x, 4.0), floor(aKind.x / 4.0));
    vUv = vec2((cell.x + 0.008 + uv.x * 0.984) * 0.25, 1.0 - (cell.y + 1.0 - uv.y * 0.984 - 0.008) * 0.25);
    vPlot = aAt.xz;
    vec3 foot = (modelMatrix * vec4(aAt.xyz, 1.0)).xyz;
    // A vine leans along its wire; seen down the row it narrows to one plant.
    float along = length(aKind.zw);
    vec3 row = vec3(aKind.z, 0.0, aKind.w);
    float facing = dot(row, right);
    vec3 across = mix(right, row * sign(facing + 1e-4) + right * (0.45 * (1.0 - abs(facing))), step(0.5, along));
    float stir = sin(uTime * 1.3 + aAt.x * 1.7 + aAt.z) * 0.02 * uv.y * uv.y;
    // Cut to the model's round edge, plant by plant.
    float size = aAt.w * length(modelMatrix[0].xyz) * step(distance(aAt.xz, uDisc.xy), uDisc.z) * mix(uStature, 1.0 + (uStature - 1.0) * 0.3, step(0.5, along));
    return foot + (across * (position.x + stir) + up * position.y * aKind.y) * size;
  }
`;

export class Grove {
  private at: number[] = [];
  private kind: number[] = [];
  private tint: number[] = [];

  get count() {
    return this.at.length / 4;
  }

  /** `size` is the card's width in scene units; the plant's foot is at (x, y, z). */
  add(
    x: number,
    y: number,
    z: number,
    size: number,
    cell: number,
    tint: Color,
    tall = 1,
    row: [number, number] = [0, 0]
  ) {
    this.at.push(x, y, z, size);
    this.kind.push(cell, tall, row[0], row[1]);
    this.tint.push(tint.r, tint.g, tint.b);
  }

  build(
    world: World,
    half: Vector2,
    soft: boolean,
    disc = { value: new Vector3(0, 0, 1e9) }
  ): Mesh<InstancedBufferGeometry, ShaderMaterial> {
    sheet ??= loadSheet();
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3)
    );
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(this.at), 4));
    g.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(this.kind), 4));
    g.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(this.tint), 3));
    g.instanceCount = this.count;
    const uniforms = {
      uSheet: { value: sheet.color },
      uNormal: { value: sheet.normal },
      uKey: { value: world.key },
      uLight: { value: world.sky.light },
      uMid: { value: world.sky.mid },
      uPower: { value: 1 },
      uAmbient: { value: 1 },
      uTime: { value: 0 },
      uHalf: { value: half },
      uDisc: disc,
      /** Grown size, as a share of the full one; over 1 on the model, as models have it. */
      uStature: { value: 1 },
      uFogRange: { value: new Vector3(70, 190, 0.72) },
      ...hazeUniforms(world),
      ...coverUniforms,
      ...callUniforms,
      uShaded: { value: 0 },
    };
    const material = new ShaderMaterial({
      uniforms,
      defines: soft ? { SOFT: '' } : {},
      alphaToCoverage: soft,
      shadowSide: DoubleSide,
      vertexShader: /* glsl */ `
        ${PLACE}
        ${CALLED}
        varying vec3 vTint, vW, vRight, vUp, vOut, vCalled, vCalledFrom;
        varying float vRise;
        void main(){
          vCalled = called(aAt.xz);
          vCalledFrom = calledFrom(aAt.xz);
          vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vOut = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vW = place(vRight, vUp);
          vTint = aTint;
          vRise = uv.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSheet, uNormal;
        uniform vec3 uKey, uLight, uMid, uFogRange;
        uniform float uPower, uAmbient;
        uniform vec2 uHalf;
        uniform float uShaded;
        ${HAZE}
        ${MIST}
        ${AERIAL}
        ${COVER}
        varying vec2 vUv, vPlot;
        varying vec3 vTint, vW, vRight, vUp, vOut, vCalled, vCalledFrom;
        varying float vRise;
        void main(){
          vec4 t = texture2D(uSheet, vUv);
          // Small in the frame a crown averages out to thin air; give it its body back.
          vec2 texel = vUv * vec2(textureSize(uSheet, 0));
          float lod = 0.5 * log2(max(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))), 1.0));
          t.a *= 1.0 + lod * 0.24;
          #ifdef SOFT
            float a = clamp((t.a - 0.42) / max(fwidth(t.a), 1e-3) + 0.5, 0.0, 1.0);
          #else
            float a = step(0.42, t.a);
          #endif
          vec2 q = abs(vPlot) / uHalf;
          float beyondIt = max(q.x, q.y);
          // Whoever stands on the country beyond goes with it.
          if (beyondIt > 1.0) a *= mix(1.0, smoothstep(0.0, 0.6, uFar), uBound);
          if (a < 0.02) discard;
          vec3 m = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
          vec3 n = normalize(vRight * m.x + vUp * m.y + vOut * m.z);
          float lam = max(dot(n, uKey) * 0.68 + 0.32, 0.0);
          vec3 look = vW - cameraPosition;
          float d = length(look);
          // Leaves pass light: a low sun behind a crown sets its rim on fire.
          float rim = pow(max(dot(look / d, uKey), 0.0), 4.0) * (0.55 - 0.35 * max(m.z, 0.0)) * smoothstep(0.35, 0.9, vRise) * 0.5;
          float sunny = mix(1.0, shade(vPlot), uShaded);
          vec3 light = uLight * uPower * sunny * (lam * lam * 1.9 + rim) + (uMid * 0.7 + uHorizon * 0.3) * uAmbient * (0.68 + 0.32 * n.y) * 3.3;
          vec3 leaf = t.rgb * vTint;
          float low = mix(0.7, 1.0, smoothstep(0.0, 0.4, vRise));
          // Lanterns light a crown from their own side, and leave the other to the dusk.
          float toward = max(dot(n, vCalledFrom) * 0.5 + 0.5, 0.0);
          // By a flame green goes to gold.
          vec3 gold = mix(leaf, vec3(dot(leaf, vec3(0.3, 0.6, 0.1))), 0.4);
          vec3 c = leaf * light * low + gold * vCalled * low * (toward * toward * toward * 4.2 + 0.12);
          if (uShaded > 0.5) {
            vec3 at = (vW - uStand.xyz) / uStand.w;
            c = mix(dusky(c), litAir(look), aerial(at, (cameraPosition - uStand.xyz) / uStand.w, d * uAir));
          } else c = mix(c, haze(look), smoothstep(uFogRange.x, uFogRange.y, d * uAir) * uFogRange.z);
          // The model ends here; its trees dissolve with the ground they stand on.
          float edge = smoothstep(0.74, 0.985, beyondIt) * uBound * (1.0 - uFar);
          if (edge > 0.0) c = mix(c, mist(look), edge);
          gl_FragColor = vec4(c, a);
        }`,
    });
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    // Seen from the sun, a card turns to face the sun.
    mesh.customDepthMaterial = new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uKey;
        ${PLACE}
        void main(){
          vec3 right = normalize(vec3(uKey.z, 0.0, -uKey.x));
          gl_Position = projectionMatrix * viewMatrix * vec4(place(right, vec3(0.0, 1.0, 0.0)), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D uSheet;
        varying vec2 vUv;
        void main(){
          if (texture2D(uSheet, vUv).a < 0.4) discard;
          gl_FragColor = packDepthToRGBA(gl_FragCoord.z);
        }`,
    });
    return mesh;
  }
}

/** The valley is lit for legibility: a stop and a half over the sky's own exposure. */
export function lightGrove(
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>,
  world: World,
  power = 1.1,
  ambient = 1
) {
  const u = mesh.material.uniforms;
  u.uPower.value = world.sky.power * power;
  u.uAmbient.value = world.sky.ambient * ambient;
  u.uTime.value = world.time;
}
