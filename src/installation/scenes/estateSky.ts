import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { SKY_NOISE, UNDER_TYPE } from './callSky';
import type { EstateUniforms } from './estateLight';

/**
 * The strip of sky over the plateau: the same air, clouds, sun and moon as the
 * opening has, seen from a good deal higher.
 */
export function createSky(uniforms: EstateUniforms): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vScreen;
        void main(){ vScreen = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }
      `,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uNarrow;
uniform float uNight;
uniform float uStage;
uniform float uPostStrength;
uniform vec3 uAhead;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uHalf[2];
uniform vec3 uHigh[2];
uniform vec3 uLow[2];
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uMoon;
varying vec2 vScreen;

${UNDER_TYPE}
${SKY_NOISE}

void main(){
  vec3 dir = normalize(uAhead + uRight * vScreen.x * uHalf[0] + uUp * vScreen.y * uHalf[1]);
  float az = atan(dir.x, -dir.z);
  float el = asin(clamp(dir.y, -1.0, 1.0));
  float side = smoothstep(-0.62, 0.62, az);
  vec3 low = mix(uLow[0], uLow[1], side);
  vec3 high = mix(uHigh[0], uHigh[1], side);
  float toSun = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  float drift = uTime * 0.045;

  float up = clamp((el + 0.06) * 2.1, 0.0, 1.0);
  vec3 c = mix(low, high, up);
  float stroke = ring(vec2(az * 11.0 + 40.0, el * 34.0 + 20.0), 512.0) * 0.6
               + ring(vec2(az * 31.0 + 90.0, el * 120.0 + 40.0), 512.0) * 0.4;
  c *= 0.80 + 0.42 * stroke;
  float cloud = ring(vec2(az * 4.6 + 60.0 + drift, el * 21.0 + 9.0), 512.0) * 0.55
              + ring(vec2(az * 11.5 + 130.0 + drift * 2.0, el * 52.0 + 13.0), 512.0) * 0.30
              + ring(vec2(az * 27.0 + 210.0 + drift * 2.6, el * 120.0 + 30.0), 512.0) * 0.15;
  cloud = smoothstep(0.48, 0.72, cloud) * smoothstep(-0.02, 0.08, el);
  vec3 under = low * 0.95 + uSunLight * exp(-toSun * 2.6) * 0.55;
  c = mix(c, mix(c * 0.72, under, smoothstep(0.62, 0.05, el)), cloud * 0.68);

  float low_ = mix(0.35, 1.0, smoothstep(0.55, 0.05, uSun.y));
  c += uSunLight * (exp(-toSun * 7.5) * 0.30 + exp(-toSun * 1.9) * 0.10) * low_;
  c += uSunLight * vec3(1.0, 0.86, 0.60) * smoothstep(0.050, 0.044, toSun) * 0.85;
  if (uNight > 0.004) {
    float far = acos(clamp(dot(dir, uMoon), -1.0, 1.0));
    c += vec3(0.46, 0.55, 0.80) * exp(-far * 9.0) * 0.15 * uNight;
    c = mix(c, vec3(0.88, 0.84, 0.70) * (0.60 + 0.3 * stroke), smoothstep(0.036, 0.033, far) * uNight);
    vec3 q = dir * 74.0;
    vec3 cell = floor(q);
    float h = hash21(cell.xy + cell.z * 17.3);
    vec3 off = fract(q) - 0.5 - (vec3(hash21(cell.yz), hash21(cell.zx + 3.1), h) - 0.5) * 0.5;
    float star = step(0.90, h) * smoothstep(0.13, 0.02, length(off));
    star *= 0.55 + 0.45 * sin(uTime * (0.8 + h * 2.0) + h * 80.0);
    c += vec3(0.62, 0.70, 0.95) * star * uNight * (1.0 - cloud) * 0.7 * (0.35 + h);
  }

  // Hills a day's ride beyond the plateau.
  vec3 mist = low * 0.62 + uSunLight * exp(-toSun * 3.0) * 0.16;
  float px = fwidth(el) * 0.9 + 0.0004;
  float ridge = -0.045 + 0.016 * sin(az * 3.1 + 1.0) + 0.008 * sin(az * 7.3 + 0.4)
              + ring(vec2(az * 42.0 + 200.0, 1.0), 512.0) * 0.004;
  c = mix(c, mix(vec3(0.014, 0.018, 0.034), mist, 0.58) * (0.85 + 0.25 * stroke), smoothstep(ridge + px, ridge - px, el));

  // Between amber and rose, where a mixture of the two would go to khaki.
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.30, 0.59, 0.11))), c, 1.16)) * vec3(1.08, 0.94, 1.02);
  float top = max(c.r, max(c.g, c.b));
  c *= top > 0.6 ? (0.6 + 0.3 * (1.0 - exp((0.6 - top) / 0.3))) / top : 1.0;
  c *= underType(vScreen, uNarrow) * (1.0 - uStage * 0.92) * (1.0 - 0.8 * uPostStrength);
  gl_FragColor = vec4(c * uReveal, 1.0);
}
`;
