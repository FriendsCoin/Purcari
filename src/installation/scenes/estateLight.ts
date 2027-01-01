import { Color, type IUniform, type Texture, Vector2, Vector3 } from 'three';
import { clamp } from './ChapterBase';
import { UNDER_TYPE } from './callSky';
import { aim, createLandUniforms, gild, lend, setHour } from './chorusLand';
import { ON_CANVAS } from './estatePaint';

/**
 * The hour over the estate, and what it does to everything that stands on it.
 *
 * One lamp: the sun while there is one, and the moon after. The ground, the
 * vines, the trees and the houses are all lit by the few lines in `LIT`, which
 * is what makes them one painting.
 */
export function createEstateUniforms(shared: Record<string, IUniform>) {
  return {
    ...createLandUniforms(),
    /** Toward the lamp, and what it gives. */
    uLamp: { value: new Vector3(0, 1, 0) },
    uLampLight: { value: new Color() },
    /** What comes down from the sky itself, overhead and from the sides. */
    uSkyLight: { value: new Color() },
    uSideLight: { value: new Color() },
    uMist: { value: new Color() },
    /** 1 once the lamps in the houses are lit. */
    uLamps: { value: 0 },
    /** The ground height that is the scene's own zero: see `LIE`. */
    uDatum: { value: 0 },
    /** How flat the ground is where the visitor has come down, 0..1. */
    uFlat: { value: 0 },
    /** The frame, in device pixels. */
    uFrame: { value: new Vector2(1280, 720) },
    /** The house: where it stands, and how far the ring round it reaches. */
    uHouseAt: { value: new Vector3() },
    /** How much of that ring there is, 0..1. */
    uHouseRing: { value: 0 },
    tShade: { value: null as Texture | null },
    ...shared,
  };
}

export type EstateUniforms = ReturnType<typeof createEstateUniforms> & Record<string, IUniform>;

const MOON = new Color().setRGB(0.16, 0.21, 0.4);
const SKY_DAY = new Color();
const probe = new Color();

/** Turns the estate to an hour of the day. */
export function light(u: EstateUniforms, hour: number): void {
  setHour(u, hour);
  gild(u, hour);
  const sun = u.uSun.value;
  const [highL, highR] = u.uHigh.value;
  const [lowL, lowR] = u.uLow.value;

  // The sun goes down in the middle of the frame, where it is wanted; the light
  // of it is brought round to the side, where it draws the slopes and the rows.
  const bearing = Math.atan2(sun.x, -sun.z) * 3.6;
  const up = Math.max(0.17, Math.asin(clamp(sun.y, -1, 1)));
  const day = clamp(u.uSunLight.value.r, 0, 1);
  if (day > 0.02)
    u.uLamp.value.set(
      Math.sin(bearing) * Math.cos(up),
      Math.sin(up),
      -Math.cos(bearing) * Math.cos(up)
    );
  else u.uLamp.value.set(-0.46, 0.62, -0.64).normalize();

  // What is red in the sky is only gold by the time it has come down here.
  u.uLampLight.value
    .copy(u.uSunLight.value)
    .lerp(probe.setRGB(1, 0.71, 0.48).multiplyScalar(day), 0.42)
    // At noon there is enough of it: the names are written over all this.
    .multiplyScalar(1.6 - 0.55 * clamp((sun.y - 0.3) / 0.4, 0, 1));
  probe.copy(MOON).multiplyScalar(u.uNight.value * (1 - day));
  u.uLampLight.value.add(probe);

  SKY_DAY.copy(highL).lerp(highR, 0.5);
  u.uSkyLight.value
    .copy(SKY_DAY)
    .multiplyScalar(1.15 - 0.3 * clamp((sun.y - 0.3) / 0.4, 0, 1))
    .add(probe.setRGB(0.05, 0.085, 0.13))
    .lerp(probe.copy(lowL).lerp(lowR, 0.5), 0.14);
  u.uSideLight.value.copy(lowL).lerp(lowR, 0.5).multiplyScalar(0.5);
  lend(u, probe, u.uMist.value);
  u.uMist.value.lerp(SKY_DAY, 0.1);
  u.uLamps.value = Math.max(u.uNight.value, 1 - clamp((sun.y - 0.02) / 0.2, 0, 1));
}

export { aim };

/**
 * Where a thing on the ground is. The land goes down with the visitor: whoever
 * comes to stand at one place finds the ground there flat, and at zero, which is
 * what the animals and their shadows expect of it; and whatever grew there steps
 * aside.
 */
export const LIE = /* glsl */ `
uniform float uDatum;
uniform float uFlat;
uniform vec3 uStageAt;
float lie(vec2 p, float y){
  return mix(y - uDatum, 0.0, uFlat * smoothstep(11.0, 5.5, distance(p, uStageAt.xz)));
}
/** 0 for what has to make room, 1 for what may stay. */
float stays(vec2 p, float near){
  return 1.0 - uFlat * smoothstep(near + 1.4, near - 0.4, distance(p, uStageAt.xz));
}
`;

/** Everything that is lit, is lit by this. */
export const LIT = /* glsl */ `
uniform vec3 uLamp;
uniform vec3 uLampLight;
uniform vec3 uSkyLight;
uniform vec3 uSideLight;
uniform vec3 uMist;
uniform float uLamps;
uniform float uNight;
uniform float uStage;
uniform vec3 uStageAt;
uniform float uPostStrength;
uniform float uReveal;
uniform float uNarrow;
uniform vec2 uFrame;
uniform vec3 uGold;
uniform vec3 uBone;

${UNDER_TYPE}
${ON_CANVAS}

/** The light on a surface: \`sun\` is how much of the lamp reaches it, \`open\` how much of the sky. */
vec3 lightOn(vec3 n, float sun, float open){
  float facing = clamp((dot(n, uLamp) + 0.16) / 0.74, 0.0, 1.0);
  vec3 c = uLampLight * facing * sun
         + uSkyLight * (0.55 + 0.45 * n.y) * open
         + uSideLight * (0.6 - 0.4 * n.y) * (0.3 + 0.7 * open);
  // Somebody who has come down brings a lamp of their own.
  return mix(c, vec3(0.74, 0.62, 0.46) * (0.55 + 0.45 * n.y) * (0.4 + 0.6 * open), uStage);
}

/** Air, and the type: the last thing done to every colour. */
vec3 finish(vec3 c, vec3 at){
  // Richer than it was, and deeper in the shade: paint, not film. What is
  // brightest keeps its colour rather than going to white.
  float value = dot(c, vec3(0.30, 0.59, 0.11));
  vec3 rich = max(vec3(0.0), mix(vec3(value), c, 1.10)) * mix(0.74, 1.06, smoothstep(0.0, 0.16, value));
  float top = max(rich.r, max(rich.g, rich.b));
  rich *= top > 0.46 ? (0.46 + 0.28 * (1.0 - exp((0.46 - top) / 0.28))) / top : 1.0;
  c = mix(rich, c, uStage);

  float reach = distance(at, cameraPosition);
  float air = 1.0 - exp(-max(0.0, reach - 46.0) * 0.0032);
  c = mix(c, uMist, air * (1.0 - uStage));

  // On a stage the estate goes to night but for the clearing.
  float away = distance(at.xz, uStageAt.xz);
  float pool = exp(-away * away / 15.0);
  vec3 lit = c * (0.06 + 1.1 * pool);
  lit *= 1.0 - smoothstep(7.0, 24.0, away) * 0.85;
  c = mix(c, lit, uStage);
  // In a listening post the ground is only there to be stood on.
  c *= 1.0 - 0.8 * uPostStrength;

  c *= pow(underType(gl_FragCoord.xy / uFrame * 2.0 - 1.0, uNarrow), 1.4 + 0.9 * uStage);
  return c * uReveal;
}
`;
