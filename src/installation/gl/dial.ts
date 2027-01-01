/**
 * The day as an instrument: the real hill in the middle, the sky of 4 August as a
 * ring around it, and one hand that carries the sun.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
} from 'three';
import { skyOf, type Archive } from '../data';
import { DIAL, MODEL, hourAngle } from '../layouts';
import { INK } from '../theme';
import { skyAt, solarAt } from '../world';
import { buildCorolla } from './corolla';
import { Lines, circle } from './lines';

const R0 = DIAL.inner + 3.2;
const R1 = DIAL.outer - 2.4;
/** The sun goes round just above the band. */
const ORBIT = (R0 + R1) / 2;

function skyRing() {
  const N = 288;
  const ACROSS = 6;
  const pos: number[] = [];
  const col: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const c = new Color();
  for (let i = 0; i <= N; i += 1) {
    const minute = (i / N) * 1440;
    const sky = skyAt(minute / 60);
    const a = hourAngle(minute);
    for (let j = 0; j <= ACROSS; j += 1) {
      const t = j / ACROSS;
      const r = R0 + (R1 - R0) * t;
      // A shallow bowl, zenith on the inside, horizon on the lip.
      pos.push(Math.cos(a) * r, 0.9 * (2 * t - 1) ** 2 - 0.9, Math.sin(a) * r);
      if (t < 0.55) c.copy(sky.zenith).lerp(sky.mid, t / 0.55);
      else c.copy(sky.mid).lerp(sky.horizon, (t - 0.55) / 0.45);
      c.lerp(sky.glow, Math.max(0, t - 0.4) * 0.9);
      col.push(c.r, c.g, c.b);
      at.push(minute, t);
      if (i < N && j < ACROSS) {
        const k = i * (ACROSS + 1) + j;
        index.push(k, k + 1, k + ACROSS + 1, k + 1, k + ACROSS + 2, k + ACROSS + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aSky', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 2));
  g.setIndex(index);
  return new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      uniforms: {
        uLevel: { value: 0 },
        uMinute: { value: new Vector2(-1, 0) },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSky;
        attribute vec2 aAt;
        varying vec3 vSky;
        varying vec2 vAt;
        varying vec3 vP;
        void main(){
          vSky = aSky; vAt = aAt; vP = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uMinute;
        uniform float uLevel, uTime;
        varying vec3 vSky;
        varying vec2 vAt;
        varying vec3 vP;
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float hash3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float noise(vec3 p){
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        /** Cloud over a stretch of the ring. It runs the way the day does, so it has no seam,
            and is drawn out along it: high up into combed wisps, by the horizon into heaps. */
        float cloud(vec2 way, float t){
          vec3 p = vec3(way * mix(3.2, 7.5, t), t * mix(9.0, 5.0, t));
          p += (noise(p * 1.3 + 7.0) - 0.5) * vec3(0.5, 0.5, 1.5);
          float f = noise(p) * 0.5 + noise(p * 2.13 + 3.1) * 0.26 + noise(p * 4.37 + 8.7) * 0.14 + noise(p * 8.9 + 1.3) * 0.07;
          return f / 0.97;
        }
        void main(){
          float gap = abs(vAt.x - uMinute.x);
          gap = min(gap, 1440.0 - gap);
          float now = uMinute.y * exp(-gap * gap / 9000.0);
          // Stars by night, combed cloud by day: a sky, not a swatch.
          float bright = dot(vSky, vec3(0.3, 0.5, 0.2));
          float night = smoothstep(0.09, 0.02, bright);
          vec2 cell = floor(vP.xz * 5.0);
          float size = hash(cell + 40.0);
          float star = step(0.9, hash(cell)) * smoothstep(0.12 + 0.34 * size * size, 0.0, length(fract(vP.xz * 5.0) - 0.5)) * (0.6 + 0.4 * sin(uTime * 2.0 + cell.x));
          float a = atan(vP.z, vP.x) + uTime * 0.0016;
          vec2 way = vec2(cos(a), sin(a));
          float t = vAt.y;
          float body = cloud(way, t);
          // Some hours are clearer than others.
          float rare = noise(vec3(way * 1.7, 4.0)) * 0.6 + noise(vec3(way * 3.9, 9.0)) * 0.4;
          float bar = mix(0.44, 0.66, rare) - 0.1 * smoothstep(0.45, 0.9, t) + 0.12 * night;
          float cover = smoothstep(bar, bar + mix(0.26, 0.1, t), body);
          // Light comes from the horizon's side, and cloud nearer to it takes it first.
          float lee = clamp((cloud(way, min(t + 0.07, 1.0)) - body) * 3.2 + 0.42, 0.0, 1.0);
          float sky = max(max(vSky.r, vSky.g), vSky.b);
          vec3 lit = mix(vec3(sky), vSky, 0.45) * 1.5 + 0.03, dim = vSky * mix(0.62, 0.9, night);
          vec3 c = mix(vSky * 0.94, mix(lit, dim, lee), cover * mix(0.8, 0.95, t)) * (0.52 + 0.9 * now);
          c += vec3(0.7, 0.8, 1.0) * star * night * (1.0 - cover) * 0.7 + vec3(0.02, 0.03, 0.075) * night;
          float edge = smoothstep(0.0, 0.05, vAt.y) * smoothstep(1.0, 0.95, vAt.y);
          gl_FragColor = vec4(c, uLevel * (0.55 + 0.45 * edge));
        }`,
    })
  );
}

/** A lit ball in a soft halo; the sun and the moon differ only in colour. */
function lantern(radius: number, colour: string, halo: string, spread: number) {
  const g = new Group();
  const ball = new Mesh(
    new SphereGeometry(radius, 32, 24),
    new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(1.6), transparent: true })
  );
  const air = new Mesh(
    new SphereGeometry(radius * spread, 32, 24),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uColor: { value: new Color(halo) }, uLevel: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vN, vE;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uLevel;
        varying vec3 vN, vE;
        void main(){
          float k = max(dot(normalize(vN), normalize(vE)), 0.0);
          gl_FragColor = vec4(uColor * pow(k, 5.0) * uLevel, 1.0);
        }`,
    })
  );
  g.add(ball, air);
  return { group: g, ball: ball.material, air: air.material };
}

export function buildDial(archive: Archive) {
  const group = new Group();
  const ring = skyRing();
  group.add(ring);

  const lines = new Lines();
  const rim = MODEL.radius * MODEL.scale;
  for (let m = 0; m < 1440; m += 20) {
    const a = hourAngle(m);
    const hour = m % 60 === 0;
    const long = m % 180 === 0;
    const r = rim + 0.55 + (long ? 0.95 : hour ? 0.6 : 0.3);
    lines.add(
      [Math.cos(a) * (rim + 0.55), 0, Math.sin(a) * (rim + 0.55)],
      [Math.cos(a) * r, 0, Math.sin(a) * r],
      INK.lime,
      long ? 0.95 : hour ? 0.5 : 0.22
    );
  }
  const [rise, set] = skyOf(archive);
  for (const m of [rise, set]) {
    const a = hourAngle(m);
    lines.add(
      [Math.cos(a) * (R0 - 0.6), 0.03, Math.sin(a) * (R0 - 0.6)],
      [Math.cos(a) * 29.6, 0.03, Math.sin(a) * 29.6],
      INK.amber,
      1
    );
  }
  lines.path(circle(rim + 0.55), 200, INK.lime, 0.35);
  lines.path(circle(R0, 0), 200, INK.lime, 0.2);
  lines.path(circle(R1, 0), 200, INK.lime, 0.2);
  group.add(lines.build());

  const hand = new Group();
  const needle = new Lines();
  needle.add([rim + 0.6, 0.05, 0], [R0, 0.05, 0], INK.lime, 0.8);
  needle.add([R1, 0.05, 0], [30.2, 0.05, 0], INK.lime, 0.8);
  hand.add(needle.build());
  const sun = lantern(0.95, '#ffe9bd', '#ff9d45', 3.6);
  const moon = lantern(0.62, '#cfd9ef', '#5f7bb8', 2.8);
  // The sun stands off the ring by its height; a thread ties it to its minute.
  const mast = new Lines();
  mast.add([0, 0, 0], [0, 1, 0], INK.amber, 0.9);
  const thread = mast.build();
  const corolla = buildCorolla(archive);
  group.add(hand, sun.group, moon.group, thread, corolla.group);

  return {
    group,
    corolla,
    /** Puts the hand, the sun and the moon where they belong at `minute`. */
    set(minute: number, level: number, time: number, pointed: number, delta: number) {
      const flower = corolla.uniforms;
      const now = flower.uNow.value.follow(minute, delta, true);
      // The light goes out where it stands.
      const shown = level * now.y;
      flower.uLevel.value = level;
      flower.uTime.value = time;
      flower.uPoint.value.follow(pointed, delta);
      const ringed = ring.material.uniforms;
      ringed.uLevel.value = level;
      ringed.uMinute.value.copy(now);
      ringed.uTime.value = time;
      const m = Math.max(0, now.x);
      const a = hourAngle(m);
      hand.visible = shown > 0.004;
      hand.rotation.y = -a;
      const place = (g: Group, angle: number, lift: number) => {
        const e = (lift * Math.PI) / 180;
        g.position.set(
          Math.cos(angle) * Math.cos(e) * ORBIT,
          Math.sin(e) * ORBIT,
          Math.sin(angle) * Math.cos(e) * ORBIT
        );
      };
      const { elevation } = solarAt(m / 60);
      const day = Math.min(1, Math.max(0, (elevation + 5) / 7));
      place(sun.group, a, Math.max(elevation, -4));
      place(moon.group, a + Math.PI, 30 - day * 26);
      thread.position.set(sun.group.position.x, 0, sun.group.position.z);
      thread.scale.y = Math.max(0.001, sun.group.position.y);
      thread.visible = shown > 0.004 && elevation > 1;
      sun.group.visible = shown > 0.004 && day > 0.01;
      moon.group.visible = shown > 0.004 && day < 0.99;
      sun.ball.opacity = shown * day;
      sun.air.uniforms.uLevel.value = shown * day * 0.9;
      // Whichever of the two is up lights the petals.
      const lamp = day > 0.5 ? sun.group.position : moon.group.position;
      flower.uLamp.value.set(lamp.x, lamp.y + 1, lamp.z, day);
      moon.ball.opacity = shown * (1 - day);
      moon.air.uniforms.uLevel.value = shown * (1 - day) * 0.5;
    },
  };
}
