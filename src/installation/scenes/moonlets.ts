import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
  type Vector3,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { SKY_NOISE } from './callSky';
import { EYE } from './road';

/**
 * The lights that go along with the animals: a small moon for every midnight,
 * each with the face the real one had, and what they throw on the ground. The
 * flash of the camera is one of them, with no moon in it.
 */

/** As many as can be on the road at once, and a few for the flash. */
const MOST = 64;

/** The halo, in radii of the moon. */
const HALO = 5;

export interface Light {
  /** Its height is the light's; what it throws lies straight under it. */
  place: Vector3;
  radius: number;
  /** Radians through the month; without one there is no moon, only light. */
  phase?: number;
  /** 0..1, how much of it is here. */
  shown: number;
  /** How bright the air is round it, and the ground below. */
  glow: number;
  pool: number;
}

export class Moonlets {
  readonly object = new Group();
  readonly uniforms: {
    uTime: { value: number };
    uHalfHeight: { value: number };
    uDaylight: { value: number };
  };

  private readonly geometry = new BufferGeometry();
  private readonly spot = attribute(3);
  private readonly face = attribute(4);
  private readonly light = attribute(2);
  private used = 0;

  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uHalfHeight: { value: 540 },
      uDaylight: { value: 0 },
    };
    this.geometry.setAttribute('position', this.spot);
    this.geometry.setAttribute('aFace', this.face);
    this.geometry.setAttribute('aLight', this.light);

    const pools = new Points(
      this.geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: POOL_VERTEX,
        fragmentShader: POOL_FRAGMENT,
        // Laid on the ground before anything stands on it, which in this
        // renderer is a thing only an opaque material is allowed.
        transparent: false,
        depthTest: false,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    pools.renderOrder = -4;
    const moons = new Points(
      this.geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: MOON_VERTEX,
        fragmentShader: MOON_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      })
    );
    moons.renderOrder = 3;
    pools.frustumCulled = false;
    moons.frustumCulled = false;
    this.object.add(pools, moons);
  }

  begin(): void {
    this.used = 0;
  }

  /** Farthest first: they are laid over one another in this order. */
  add(light: Light): void {
    if (this.used >= MOST) return;
    const i = this.used;
    this.used += 1;
    this.spot.setXYZ(i, light.place.x, light.place.y, light.place.z);
    this.face.setXYZW(
      i,
      light.phase ?? 0,
      light.phase === undefined ? 0 : 1,
      light.radius,
      light.shown
    );
    this.light.setXY(i, light.glow, light.pool);
  }

  end(): void {
    this.geometry.setDrawRange(0, this.used);
    for (const each of [this.spot, this.face, this.light]) each.needsUpdate = true;
  }
}

function attribute(size: number): BufferAttribute {
  const made = new BufferAttribute(new Float32Array(MOST * size), size);
  made.setUsage(DynamicDrawUsage);
  return made;
}

/** The four corners a camera puts round what it has seen. */
export function createFrame(): {
  object: Mesh;
  uniforms: {
    uAt: { value: Vector2 };
    uHalf: { value: Vector2 };
    uPixel: { value: Vector2 };
    uShown: { value: number };
    uTone: { value: Color };
  };
} {
  const uniforms = {
    /** Middle and half size, in clip space. */
    uAt: { value: new Vector2() },
    uHalf: { value: new Vector2(0.2, 0.2) },
    /** One design pixel in clip space, across and up. */
    uPixel: { value: new Vector2(0.001, 0.002) },
    uShown: { value: 0 },
    uTone: { value: new Color(1, 0.94, 0.82) },
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]),
      3
    )
  );
  const object = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: FRAME_VERTEX,
      fragmentShader: FRAME_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      ...ADDITIVE,
    })
  );
  object.frustumCulled = false;
  object.renderOrder = 6;
  return { object, uniforms };
}

const SPOT = /* glsl */ `
uniform float uHalfHeight;
attribute vec4 aFace;
attribute vec2 aLight;
float spot(float size, float z){
  return min(size * projectionMatrix[1][1] * uHalfHeight / max(-z, 0.05), 1000.0);
}
`;

const POOL_VERTEX = /* glsl */ `
${SPOT}
varying float vPool;
varying float vFlat;
void main(){
  vec4 mv = modelViewMatrix * vec4(position.x, 0.0, position.z, 1.0);
  vPool = aLight.y * aFace.w;
  // A round of light on the ground, seen from where the visitor stands.
  vFlat = clamp(${EYE.toFixed(2)} / length(position.xz), 0.05, 1.0);
  gl_PointSize = spot(4.6, mv.z);
  gl_Position = projectionMatrix * mv;
  if (vPool < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const POOL_FRAGMENT = /* glsl */ `
uniform float uDaylight;
varying float vPool;
varying float vFlat;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  q.y /= vFlat;
  float d = length(q);
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.0) * vPool * (1.0 - 0.85 * uDaylight);
  gl_FragColor = vec4(vec3(0.30, 0.27, 0.22) * a, 1.0);
}
`;

const MOON_VERTEX = /* glsl */ `
${SPOT}
varying vec4 vFace;
varying float vGlow;
varying float vPixel;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFace = aFace;
  vGlow = aLight.x;
  float size = spot(aFace.z * 2.0 * ${HALO.toFixed(1)}, mv.z);
  vPixel = ${(HALO * 2).toFixed(1)} / size;
  gl_PointSize = size;
  gl_Position = projectionMatrix * mv;
  if (aFace.w < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const MOON_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uDaylight;
varying vec4 vFace;
varying float vGlow;
varying float vPixel;

${SKY_NOISE}

void main(){
  vec2 q = (gl_PointCoord - 0.5) * ${(HALO * 2).toFixed(1)};
  q.y = -q.y;
  float r = length(q);
  // Tipped the way it hangs over a summer horizon.
  vec2 t = mat2(0.94, 0.34, -0.34, 0.94) * q;
  float full = 0.5 - 0.5 * cos(vFace.x);
  float bright = mix(1.0, 0.22 + 0.78 * full, vFace.y);

  float disc = smoothstep(1.0 + vPixel, 1.0 - vPixel, r) * vFace.y;
  vec3 n = vec3(t, sqrt(max(0.0, 1.0 - r * r)));
  float sun = n.x * sin(vFace.x) - n.z * cos(vFace.x);
  float lit = smoothstep(-0.03, 0.16, sun);
  float seas = ring(n.xy * 2.6 + 20.0, 64.0) * 0.6 + ring(n.xy * 6.5 + 40.0, 64.0) * 0.4;
  vec3 stone = vec3(1.0, 0.93, 0.76) * (0.50 + 0.62 * smoothstep(0.25, 0.75, seas));
  // The dark of the moon is not black: the earth is shining on it.
  vec3 face = stone * mix(0.055, 0.92, lit) + vec3(0.02, 0.03, 0.07) * (1.0 - lit);
  face *= (0.82 + 0.18 * n.z) * mix(0.72, 0.95, uDaylight);

  float halo = exp(-max(0.0, r - 0.9) * 1.7) * 0.15 + exp(-max(0.0, r - 0.9) * 0.62) * 0.035;
  halo *= smoothstep(${HALO.toFixed(1)}, ${(HALO * 0.55).toFixed(2)}, r) * bright * vGlow;
  halo *= 1.0 - 0.7 * uDaylight;
  vec3 air = vec3(0.96, 0.86, 0.62) * halo * (1.0 - disc);
  float solid = disc * mix(1.0, mix(0.25, 0.9, lit), uDaylight);
  gl_FragColor = vec4(face * solid + air, solid) * vFace.w;
}
`;

const FRAME_VERTEX = /* glsl */ `
uniform vec2 uAt;
uniform vec2 uHalf;
uniform vec2 uPixel;
varying vec2 vPx;
varying vec2 vRoom;
void main(){
  vec2 room = uHalf + uPixel * 4.0;
  vPx = position.xy * room / uPixel;
  vRoom = uHalf / uPixel;
  gl_Position = vec4(uAt + position.xy * room, 0.0, 1.0);
}
`;

const FRAME_FRAGMENT = /* glsl */ `
uniform float uShown;
uniform vec3 uTone;
varying vec2 vPx;
varying vec2 vRoom;
void main(){
  vec2 in_ = vRoom - abs(vPx);
  float arm = clamp(min(vRoom.x, vRoom.y) * 0.24, 12.0, 34.0);
  float line = 1.1;
  float side = smoothstep(line + 0.7, line - 0.4, abs(in_.x)) * step(in_.y, arm) * step(-line, in_.y);
  float cap = smoothstep(line + 0.7, line - 0.4, abs(in_.y)) * step(in_.x, arm) * step(-line, in_.x);
  float a = max(side, cap) * uShown;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uTone * a, 1.0);
}
`;
