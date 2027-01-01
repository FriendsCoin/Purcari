import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  type Vector2,
  type Vector3,
  type WebGLRenderer,
} from 'three';
import { EASING } from '../engine/glsl';
import type { EstateUniforms } from './estateLight';

/**
 * The circles: the one kind of thing on the map that can be touched.
 *
 * A circle is a cameo hung by the spot it belongs to, on a needle that says
 * where that is. By a camera there is a little evening in it, for the animal to
 * stand in; by a way into another chapter, the sign of that chapter. They are as
 * large on the screen wherever they stand, because they are for fingers. The one
 * round the château is not among them: it lies on the lawn, see `Ground`.
 */
export const Mark = { Place: 0, Camera: 1, Gate: 2, House: 3 } as const;

export interface MarkSpec {
  kind: number;
  /** Which sign is in it, for a gate. */
  sign: number;
  /** How much was seen here, 0..1. */
  weight: number;
}

/** Radii in the marks' own unit, which is a pixel on a panel 720 high. */
export const RADIUS = { place: 26, gate: 20 } as const;
/** What a circle has round it: the dial of hours, for a camera. */
export const DIAL = 9;
export const radius = (kind: number): number => (kind === Mark.Gate ? RADIUS.gate : RADIUS.place);

export class Marks {
  readonly points: Points;
  private readonly at: BufferAttribute;
  private readonly shown: BufferAttribute;
  private readonly off: BufferAttribute;

  constructor(uniforms: EstateUniforms, marks: MarkSpec[]) {
    const geometry = new BufferGeometry();
    this.at = new BufferAttribute(new Float32Array(marks.length * 3), 3);
    this.shown = new BufferAttribute(new Float32Array(marks.length).fill(1), 1);
    geometry.setAttribute('position', this.at);
    this.off = new BufferAttribute(new Float32Array(marks.length * 2), 2);
    geometry.setAttribute('aShown', this.shown);
    geometry.setAttribute('aOff', this.off);
    geometry.setAttribute(
      'aMark',
      new BufferAttribute(
        Float32Array.from(marks.flatMap((m, i) => [m.kind, m.sign, m.weight, i])),
        4
      )
    );
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        uniforms,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        depthTest: false,
        depthWrite: false,
        // Among the solid things, before the animals that stand in them.
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      })
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 0;
    // The cameos hang in front of the land, and so does whoever is in them.
    this.points.onAfterRender = (renderer: WebGLRenderer) => {
      if (uniforms.uStage.value > 0.5 || uniforms.uPostStrength.value > 0.5) return;
      renderer.state.buffers.depth.setMask(true);
      renderer.clearDepth();
    };
  }

  /**
   * Where the spot of one is, how far the circle hangs from it in the marks' own
   * unit, and how much of it may be seen there.
   */
  set(index: number, spot: Vector3, off: Vector2, shown: number): void {
    this.at.setXYZ(index, spot.x, spot.y, spot.z);
    this.off.setXY(index, off.x, off.y);
    this.shown.setX(index, shown);
    this.at.needsUpdate = true;
    this.off.needsUpdate = true;
    this.shown.needsUpdate = true;
  }
}

const VERTEX = /* glsl */ `
uniform float uReveal;
uniform float uStage;
uniform float uPostStrength;
uniform float uPicked;
uniform float uFocusStrength;
uniform float uUnit;
uniform vec2 uFrame;
attribute vec4 aMark;
attribute float aShown;
attribute vec2 aOff;
varying vec4 vMark;
varying float vPicked;
varying float vAlpha;
varying float vSize;
varying float vRadius;
varying vec2 vOff;
${EASING}
void main(){
  vMark = aMark;
  vPicked = uPicked < -0.5 ? 0.0 : step(abs(uPicked - aMark.w), 0.5);
  float others = mix(1.0, vPicked, uFocusStrength);
  vPicked *= uFocusStrength;
  float grow = easeOutQuart(clamp(uReveal * 2.2 - 0.5 - aMark.w * 0.05, 0.0, 1.0));
  vAlpha = grow * others * aShown * (1.0 - uStage) * (1.0 - uPostStrength);
  float r = mix(${RADIUS.place.toFixed(1)}, ${RADIUS.gate.toFixed(1)}, step(1.5, aMark.x));
  vRadius = r;
  vOff = aOff;
  // Room round the circle for its dial, its light and its needle.
  vSize = max(r * 1.75, length(aOff) + 5.0);
  gl_PointSize = vSize * 2.0 * uUnit * (0.6 + 0.4 * grow);
  vec4 clip = projectionMatrix * viewMatrix * vec4(position, 1.0);
  clip.xy += aOff * uUnit * 2.0 / uFrame * clip.w;
  gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uGold;
uniform vec3 uBone;
uniform vec3 uEmber;
varying vec4 vMark;
varying float vPicked;
varying float vAlpha;
varying float vSize;
varying float vRadius;
varying vec2 vOff;

float seg(vec2 p, vec2 a, vec2 b){
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0));
}
float oval(vec2 p, vec2 r){ float k = length(p / r); return k * (k - 1.0) / max(1e-3, length(p / (r * r))); }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

/** The signs, one a chapter. A distance: under zero is ink. */
float sign_(float which, vec2 p){
  if (which < 0.5) {
    // The day round the clock: a sun.
    float a = atan(p.y, p.x);
    float k = (floor(a / 0.7853982) + 0.5) * 0.7853982;
    vec2 q = turn(k) * p;
    return min(abs(length(p) - 0.36) - 0.06, seg(q, vec2(0.62, 0.0), vec2(0.90, 0.0)) - 0.065);
  }
  if (which < 1.5) {
    // Who lives here: a leaf.
    vec2 q = turn(0.72) * p;
    float leaf = max(length(q - vec2(0.0, 0.62)) - 1.02, length(q + vec2(0.0, 0.62)) - 1.02);
    float vein = seg(q, vec2(-1.02, 0.0), vec2(0.58, 0.0)) - 0.035;
    for (int i = 0; i < 3; i++) {
      float x = -0.42 + float(i) * 0.36;
      vein = min(vein, seg(vec2(q.x, abs(q.y)), vec2(x, 0.0), vec2(x + 0.18, 0.22)) - 0.03);
    }
    return min(max(leaf, -vein), seg(q, vec2(-1.05, 0.0), vec2(-0.7, 0.0)) - 0.05);
  }
  if (which < 2.5) {
    // The river: a boat.
    float hull = max(length(p - vec2(0.0, 0.42)) - 1.0, p.y + 0.14);
    float mast = seg(p, vec2(-0.06, -0.14), vec2(-0.06, 0.86)) - 0.04;
    vec2 s = p - vec2(0.06, 0.0);
    float sail = max(max(-s.x, -s.y), dot(s, normalize(vec2(0.82, 0.60))) - 0.50);
    vec2 t = vec2(-0.18 - p.x, p.y - 0.0);
    float jib = max(max(-t.x, -t.y), dot(t, normalize(vec2(0.82, 0.50))) - 0.32);
    return min(min(hull, mast), min(sail, jib));
  }
  if (which < 3.5) {
    // Who meets whom: two circles, and what they share.
    float a = length(p - vec2(-0.32, 0.0)) - 0.56;
    float b = length(p - vec2(0.32, 0.0)) - 0.56;
    return min(min(abs(a), abs(b)) - 0.055, max(a, b) + 0.14);
  }
  if (which < 4.5) {
    // Who went by: a paw.
    float d = oval(p - vec2(0.0, -0.34), vec2(0.46, 0.38));
    vec2 q = vec2(abs(p.x), p.y);
    d = min(d, oval(turn(-0.25) * (q - vec2(0.24, 0.44)), vec2(0.17, 0.27)));
    return min(d, oval(turn(-0.6) * (q - vec2(0.64, 0.10)), vec2(0.16, 0.25)));
  }
  if (which < 5.5) {
    // The Red Book.
    vec2 q = vec2(abs(p.x), p.y);
    float top = 0.50 + 0.16 * sin(q.x * 3.3);
    float foot = -0.62 + 0.16 * sin(q.x * 3.3);
    float page = max(max(q.x - 0.88, 0.06 - q.x), max(q.y - top, foot - q.y));
    for (int i = 0; i < 3; i++) {
      float y = 0.28 - float(i) * 0.28;
      page = max(page, 0.04 - max(abs(q.y - y - 0.15 * sin(q.x * 3.3)), (abs(q.x - 0.46) - 0.28) * 0.5));
    }
    return page;
  }
  // The call: a bird with its beak open.
  float d = oval(turn(-0.5) * (p - vec2(-0.08, -0.14)), vec2(0.58, 0.34));
  d = min(d, length(p - vec2(0.30, 0.34)) - 0.24);
  d = min(d, seg(p, vec2(0.48, 0.42), vec2(0.78, 0.58)) - 0.055);
  d = min(d, seg(p, vec2(0.48, 0.32), vec2(0.78, 0.26)) - 0.045);
  d = min(d, seg(p, vec2(-0.48, -0.36), vec2(-0.92, -0.62)) - 0.09);
  d = min(d, seg(p, vec2(0.02, -0.4), vec2(0.06, -0.82)) - 0.04);
  d = max(d, 0.05 - length(p - vec2(0.34, 0.38)));
  float wave = length(p - vec2(0.62, 0.42));
  float cone = step(abs(atan(p.y - 0.42, p.x - 0.62)), 0.6);
  return min(d, mix(1.0, abs(wave - 0.38) - 0.045, cone));
}

/** Lays one colour over another, both already multiplied by their cover. */
void over(inout vec4 c, vec3 tone, float a){ c = vec4(tone * a + c.rgb * (1.0 - a), a + c.a * (1.0 - a)); }

void main(){
  vec2 p = (gl_PointCoord - 0.5) * 2.0 * vSize;
  p.y = -p.y;
  float gate = step(1.5, vMark.x);
  float R = vRadius;
  float d = length(p);
  float a = atan(p.y, p.x);
  float px = max(fwidth(d), 0.02);
  float in_ = smoothstep(R + px, R - px, d);
  vec4 c = vec4(0.0);

  // Its own small dark, so that it is read on wheat as well as on a wood.
  over(c, vec3(0.008, 0.006, 0.012), exp(-max(0.0, d - R) / (R * 0.22)) * 0.62);
  // The needle, from the rim to the spot, and the spot.
  vec2 spot = -vOff;
  float far = length(spot);
  vec2 way = spot / far;
  float gone = clamp((dot(p, way) - R) / max(1.0, far - R), 0.0, 1.0);
  float aside = length(p - way * clamp(dot(p, way), R - 1.0, far));
  float needle = smoothstep(px, -px, aside - mix(4.2, 0.8, sqrt(gone)));
  needle = max(needle, smoothstep(px, -px, length(p - spot) - 2.4));
  over(c, vec3(0.0), smoothstep(3.5, 0.0, aside - 2.0) * 0.4 * (1.0 - in_));
  over(c, mix(uGold, uBone, 0.5) * 0.62, needle * (1.0 - in_));

  if (gate > 0.5) {
    vec3 glass = mix(vec3(0.010, 0.006, 0.013), vec3(0.060, 0.026, 0.022), smoothstep(R, -R, p.y));
    over(c, glass, in_ * 0.97);
    float ink = sign_(vMark.y, p / (R * 0.66));
    float soft = px / (R * 0.66);
    over(c, mix(uGold, uBone, 0.55 + 0.35 * p.y / R) * 0.72, smoothstep(soft, -soft, ink) * in_);
  } else {
    // An evening: plum above, amber where the sun went, and ground to stand on.
    float y = p.y / R;
    vec3 sky = mix(vec3(0.200, 0.068, 0.038), vec3(0.022, 0.014, 0.036), smoothstep(-0.42, 0.55, y));
    sky += vec3(0.30, 0.13, 0.035) * exp(-dot(vec2(p.x / R - 0.25, y + 0.28), vec2(p.x / R - 0.25, y + 0.28)) * 5.0);
    float hill = -0.42 + 0.05 * sin(p.x / R * 4.0 + vMark.w * 2.0);
    vec3 earth = mix(vec3(0.020, 0.014, 0.014), vec3(0.085, 0.060, 0.022), smoothstep(-1.0, hill, y));
    over(c, mix(earth, sky, smoothstep(hill - 0.03, hill + 0.03, y)), in_ * 0.97);
  }

  // The rim, and a light that runs round it.
  float w = 1.5;
  float rim = smoothstep(w + px, w - px, abs(d - R));
  float runner = pow(0.5 + 0.5 * cos(a + uTime * (0.7 + 0.2 * vMark.z) + vMark.w * 2.0), 10.0);
  vec3 metal = mix(uGold, uBone, mix(0.15, 0.6, gate)) * (mix(0.52, 0.40, gate) + 0.18 * p.y / R) + uGold * runner * 0.5;
  over(c, metal, rim);

  // Round a camera, a dial of twenty-four hours: ember for the eye, and gold for
  // the half of it a microphone kept.
  if (gate < 0.5) {
    float t = a + uTime * 0.10;
    float stroke = smoothstep(0.55, 0.85, cos(t * 24.0));
    float band = smoothstep(px, -px, abs(d - R - 5.6) - 1.9);
    float heard = 1.0 - step(0.5, vMark.x);
    vec3 tone = mix(uEmber, uGold, smoothstep(-0.2, 0.2, sin(t)) * heard);
    over(c, tone * 0.62, stroke * band * 0.95);
  }
  // It breathes, so that it is seen to be something to touch.
  float beat = fract(uTime * 0.26 + vMark.w * 0.37);
  float ring = smoothstep(1.6, 0.2, abs(d - R - beat * R * 0.62)) * (1.0 - beat) * (1.0 - beat);
  over(c, mix(uGold, uBone, gate), ring * 0.34);
  over(c, uBone, rim * vPicked * 0.6);

  c *= vAlpha;
  if (c.a < 0.004) discard;
  gl_FragColor = c;
}
`;
