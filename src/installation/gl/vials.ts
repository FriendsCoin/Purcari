/**
 * The glass tubes of the map, one at every station, on feet of brass. What is in them are
 * the records themselves (`ParticleField`); here are only the glass and what it does to
 * the sun: a shadow with bright edges, and a line of light down the middle of it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  AddEquation,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import type { Archive } from '../data';
import { VIAL, filledBy } from '../layouts';
import { STATIONS, zoneAt } from '../zones';
import type { Uniforms } from './ground';
import { DAY, SUNLIGHT } from './window';

/** How far a tube is lifted along with its zone, scene units. */
export const RAISED = 1.5;

/** The outline of the foot, and of the glass with its lip: radius, height, and the part. */
type Turn = [r: number, y: number];
const FOOT: Turn[] = [
  [0, -0.5],
  [1.34, -0.5],
  [1.34, 0.1],
  [1.27, 0.17],
  [1.12, 0.19],
  [1.1, 0.5],
  [1.04, 0.56],
  [0.98, 0.5],
  [0.94, VIAL.foot],
  [0, VIAL.foot],
];
const { glass: R, tall: H } = VIAL;
const GLASS: Turn[] = [
  [R, VIAL.foot + 0.1],
  [R, H - 0.24],
  [R + 0.02, H - 0.14],
  [R + 0.1, H - 0.05],
  [R + 0.1, H + 0.03],
  [R + 0.02, H + 0.06],
  [R - 0.05, H],
];

/** Both turned about the upright axis, flat from ring to ring and round about it. */
function turned(around: number): InstancedBufferGeometry {
  const [p, n, index]: number[][] = [[], [], []];
  const side: number[] = [];
  [FOOT, GLASS].forEach((line, part) => {
    for (let k = 1; k < line.length; k += 1) {
      const [[r0, y0], [r1, y1]] = [line[k - 1], line[k]];
      const long = Math.hypot(r1 - r0, y1 - y0) || 1;
      const [out, up] = [(y1 - y0) / long, (r0 - r1) / long];
      const first = p.length / 3;
      for (let i = 0; i <= around; i += 1) {
        const a = (i / around) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        for (const [r, y] of [line[k - 1], line[k]]) {
          p.push(c * r, y, s * r);
          n.push(c * out, up, s * out);
          side.push(part);
        }
        if (i) {
          const q = first + i * 2;
          index.push(q - 2, q - 1, q, q, q - 1, q + 1);
        }
      }
    }
  });
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(side), 1));
  g.setIndex(index);
  return g;
}

export function buildVials(archive: Archive, uniforms: Uniforms) {
  const { projection: p } = archive;
  const stations = archive.stations.slice(0, STATIONS);
  const zones = stations.map(s => Math.max(0, zoneAt(archive, ...p.project(s.lat, s.lng))));
  const geometry = turned(40);
  const which = stations.flatMap((_s, i) => [i, zones[i]]);
  geometry.setAttribute('aWhich', new InstancedBufferAttribute(new Float32Array(which), 2));
  geometry.instanceCount = stations.length;
  const material = new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    defines: { STATIONS },
    vertexShader: /* glsl */ `
      attribute vec2 aWhich;
      attribute float aPart;
      uniform float uLift[6];
      uniform vec4 uStands[STATIONS];
      varying vec3 vAt, vN;
      varying float vPart, vHigh, vCome;
      void main(){
        vN = normal; vPart = aPart; vHigh = position.y;
        vec4 stand = uStands[int(aWhich.x + 0.1)];
        vCome = stand.w;
        vec3 q = position + stand.xyz;
        q.y += uLift[int(aWhich.y + 0.1)] * ${RAISED.toFixed(2)} + (1.0 - vCome) * (1.0 - vCome) * 7.0;
        vAt = q;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uKey;
      uniform float uTime;
      varying vec3 vAt, vN;
      varying float vPart, vHigh, vCome;
      ${DAY}
      ${SUNLIGHT}
      void main(){
        vec3 eye = normalize(cameraPosition - vAt), n = normalize(vN);
        if (dot(n, eye) < 0.0) n = -n;
        float sun = sunAt(vAt);
        vec3 half1 = normalize(uKey + eye), back = reflect(-eye, n);
        // The window stands in everything that shines: bright, with a bar across.
        float pane = smoothstep(0.86, 0.95, dot(back, uKey)) * (1.0 - 0.8 * smoothstep(0.05, 0.02, abs(back.y - uKey.y - 0.02)));
        if (vPart < 0.5) {
          vec3 brass = vec3(0.62, 0.38, 0.13);
          vec3 c = brass * (SUN * max(dot(n, uKey), 0.0) * sun * 0.5 + DUSK * 0.9 + vec3(0.1, 0.07, 0.04));
          c += brass * (pow(max(dot(n, half1), 0.0), 40.0) * SUN * (0.15 + 0.85 * sun) * 0.9);
          c += brass * mix(vec3(0.05, 0.035, 0.03), vec3(0.28, 0.3, 0.36), smoothstep(-0.1, 0.8, back.y)) * 0.8;
          gl_FragColor = vec4(c, 1.0) * vCome;
          return;
        }
        // Seen along its wall glass is thick: there it gathers light at the one side and
        // keeps it back at the other.
        float thin = abs(dot(normalize(n.xz + 1e-5), normalize(eye.xz)));
        float lip = smoothstep(${(H - 0.2).toFixed(2)}, ${(H - 0.1).toFixed(2)}, vHigh);
        float wall = pow(max(1.0 - thin, 0.0), 2.6) * (1.0 - lip) + lip * (0.35 + 0.4 * pow(max(1.0 - abs(dot(n, eye)), 0.0), 2.0));
        float lit = 0.5 + 0.5 * dot(normalize(n.xz + 1e-5), normalize(uKey.xz));
        vec3 c = wall * mix(vec3(0.3, 0.34, 0.42), SUN * 0.34, lit * (0.25 + 0.75 * sun));
        float streak = pow(max(dot(normalize(n.xz + 1e-5), normalize(half1.xz)), 0.0), 70.0) * (1.0 - lip);
        c += SUN * streak * (0.16 + 0.5 * sun) * smoothstep(${(VIAL.foot + 0.1).toFixed(2)}, 2.0, vHigh);
        c += SUN * pane * 0.35 * lip + vec3(0.02, 0.024, 0.032);
        gl_FragColor = vec4(c, 0.1 + 0.5 * wall) * vCome;
      }`,
  });
  const mesh = new Mesh<BufferGeometry, ShaderMaterial>(geometry, material);
  mesh.frustumCulled = false;
  // After the beads they hold.
  mesh.renderOrder = 6;
  // How full each is, for the shadow it throws.
  const full = stations.map(s => filledBy(s.total));
  return { mesh, zones, full };
}

/** What a tube and its beads leave of the sun at a place: a factor, above one in the glass's own light. */
export const SHADED = /* glsl */ `
  uniform float uFull[${STATIONS}];
  uniform vec4 uStands[${STATIONS}];
  vec3 pastVials(vec3 at){
    vec2 way = uKey.xz / uKey.y;
    float per = dot(way, way);
    vec3 left = vec3(1.0);
    for (int i = 0; i < ${STATIONS}; i++) {
      vec4 s = uStands[i];
      if (s.w < 0.02) continue;
      vec2 to = s.xz - at.xz;
      // How far up the ray it passes the axis, and how near.
      float up = dot(to, way) / per;
      float high = at.y + up - s.y;
      if (up < -0.9 || high > ${(H + 1).toFixed(1)}) continue;
      float off = abs(dot(to, vec2(-way.y, way.x)) / sqrt(per));
      if (off > 1.8) continue;
      float soft = 0.05 + 0.03 * max(up, 0.0);
      float within = smoothstep(${R.toFixed(2)} + soft, ${R.toFixed(2)} - soft, off) * smoothstep(-0.9, -0.3, up) * smoothstep(${H.toFixed(1)} + soft * 2.0, ${H.toFixed(1)} - soft * 2.0, high);
      float beads = smoothstep(uFull[i] + ${VIAL.foot.toFixed(2)} + soft * 2.0, uFull[i] + ${VIAL.foot.toFixed(2)} - soft * 2.0, high);
      float rim = smoothstep(${(R - 0.35).toFixed(2)}, ${(R - 0.02).toFixed(2)}, off);
      vec3 clear = vec3(0.72 - 0.45 * rim) + vec3(1.0, 0.86, 0.62) * exp(-off * off * 14.0) * 1.1;
      left *= mix(vec3(1.0), mix(clear, vec3(0.16, 0.1, 0.07), beads), within * s.w);
    }
    return left;
  }`;
