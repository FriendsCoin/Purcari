import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { HASH } from '../engine/glsl';
import { pitchAt, type Song } from '../engine/songs';

/**
 * A song on its way from the beak to the microphone: the score itself, note for
 * note as it is played, drawn the way a spectrogram has it — time along, pitch up.
 * It leaves the bird as it is sung and goes out in the foam of the microphone.
 *
 * And the two small lamps of the instruments, which are drawn with the same dots.
 */

/** Seconds from the beak to the microphone. */
export const FLIGHT = 1.35;

const MOST = 1500;
/** Dots to a second of song. */
const DENSE = 150;

/** 0 is the recorder's lamp, 1 the camera's glass. */
const LAMPS = 2;

export class Songline {
  readonly object = new Group();
  private readonly notes = new BufferGeometry();
  private readonly note = new BufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly lamps = new BufferGeometry();
  private readonly lampAt = new BufferAttribute(new Float32Array(LAMPS * 3), 3);
  private readonly lamp = new BufferAttribute(new Float32Array(LAMPS * 4), 4);
  private readonly uniforms = {
    uFrom: { value: new Vector3() },
    uTo: { value: new Vector3() },
    /** Seconds since the first note. */
    uNow: { value: -1 },
    /** Of the whole band of sound, in the glade's units. */
    uTall: { value: 0.7 },
    uShown: { value: 0 },
    uHalfHeight: { value: 540 },
  };

  constructor() {
    this.notes.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3));
    this.notes.setAttribute('aNote', this.note);
    this.notes.setDrawRange(0, 0);
    this.lamps.setAttribute('position', this.lampAt);
    this.lamps.setAttribute('aLamp', this.lamp);
    for (const [geometry, vertexShader, fragmentShader, order] of [
      [this.notes, NOTE, NOTES, 5],
      [this.lamps, LAMP, LAMPLIGHT, 7],
    ] as const) {
      const points = new Points(
        geometry,
        new ShaderMaterial({
          uniforms: this.uniforms,
          vertexShader,
          fragmentShader,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          ...ADDITIVE,
        })
      );
      points.frustumCulled = false;
      points.renderOrder = order;
      this.object.add(points);
    }
  }

  /** Writes a score out. Low is below and high above, over the range of this one song. */
  score(song: Song): void {
    let low = Infinity;
    let high = 0;
    for (const note of song.notes)
      for (const hz of note.hz) {
        low = Math.min(low, hz);
        high = Math.max(high, hz);
      }
    const span = Math.max(Math.log(high / low), 0.5);
    let n = 0;
    for (const note of song.notes) {
      const dots = Math.max(5, Math.round(note.for * DENSE));
      for (let k = 0; k < dots && n < MOST; k += 1) {
        const t = k / (dots - 1);
        const swell = Math.min(1, t * 7) * Math.min(1, (1 - t) * 4 + 0.25);
        const pulse = note.beat > 0 ? 0.45 + 0.55 * Math.cos(t * note.for * note.beat * 6.283) : 1;
        const rough = (Math.random() - 0.5) * (0.02 + note.air * 0.28);
        this.note.setXYZW(
          n,
          note.at + t * note.for,
          Math.log(pitchAt(note, t) / low) / span - 0.5 + rough,
          note.level * swell * Math.max(0.12, pulse),
          Math.random()
        );
        n += 1;
      }
    }
    this.note.needsUpdate = true;
    this.notes.setDrawRange(0, n);
  }

  update(from: Vector3, to: Vector3, now: number, tall: number, shown: number, half: number): void {
    const u = this.uniforms;
    u.uFrom.value.copy(from);
    u.uTo.value.copy(to);
    u.uNow.value = now;
    u.uTall.value = tall;
    u.uShown.value = shown;
    u.uHalfHeight.value = half;
  }

  shine(which: number, at: Vector3, tone: Color, size: number): void {
    this.lampAt.setXYZ(which, at.x, at.y, at.z);
    this.lamp.setXYZW(which, tone.r, tone.g, tone.b, size);
    this.lampAt.needsUpdate = true;
    this.lamp.needsUpdate = true;
  }
}

const NOTE = /* glsl */ `
uniform vec3 uFrom;
uniform vec3 uTo;
uniform float uNow;
uniform float uTall;
uniform float uShown;
uniform float uHalfHeight;
attribute vec4 aNote;
varying vec3 vTone;
${HASH}
void main(){
  float u = (uNow - aNote.x) / ${FLIGHT.toFixed(2)};
  vec3 p = mix(uFrom, uTo, u);
  float open = pow(max(0.0, sin(3.14159 * clamp(u, 0.0, 1.0))), 0.62);
  p.y += open * (0.16 * uTall + aNote.y * uTall);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float here = step(0.0, u) * step(u, 1.0) * uShown * aNote.z;
  vTone = mix(vec3(1.0, 0.50, 0.14), vec3(1.0, 0.90, 0.60), clamp(aNote.y + 0.5, 0.0, 1.0))
        * here * (0.75 + 0.5 * aNote.w) * smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.93, u);
  gl_PointSize = clamp(0.085 * uTall * (0.7 + 0.6 * aNote.z) * projectionMatrix[1][1] * uHalfHeight / -mv.z, 1.5, 60.0);
  gl_Position = projectionMatrix * mv;
  if (here < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const NOTES = /* glsl */ `
varying vec3 vTone;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 7.0) * 0.16 + exp(-d * d * 46.0) * 0.52;
  gl_FragColor = vec4(vTone * a * smoothstep(1.0, 0.75, d), 1.0);
}
`;

const LAMP = /* glsl */ `
uniform float uHalfHeight;
attribute vec4 aLamp;
varying vec3 vTone;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vTone = aLamp.rgb;
  gl_PointSize = clamp(aLamp.w * 2.0 * projectionMatrix[1][1] * uHalfHeight / -mv.z, 2.0, 900.0);
  gl_Position = projectionMatrix * mv;
  if (dot(aLamp.rgb, vec3(1.0)) < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const LAMPLIGHT = /* glsl */ `
varying vec3 vTone;
void main(){
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float d = length(q);
  float a = exp(-d * d * 260.0) * 1.4 + exp(-d * 7.0) * 0.34;
  // The six blades of an iris, very faintly.
  float turn = atan(q.y, q.x);
  a += pow(abs(cos(turn * 3.0)), 26.0) * exp(-d * 4.2) * 0.10;
  gl_FragColor = vec4(vTone * a * smoothstep(1.0, 0.6, d), 1.0);
}
`;
