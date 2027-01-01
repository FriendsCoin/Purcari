import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  RGFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { RIPPLE_UNIFORMS, TOUCH_UNIFORMS } from '../engine/glsl';
import { SKY_NOISE } from './callSky';
import { LIE, LIT, type EstateUniforms } from './estateLight';
import type { Tree } from './estateGrove';
import type { Block } from './estateHamlet';
import { CANVAS, paintGround } from './estatePaint';
import { LAND, relief, reliefGrid, type Tract } from './estateRelief';

/** The map the shade is worked out on: a cell is seven metres. */
const SURVEY = { wide: 1024, deep: 785 };

/**
 * The land itself: one sheet, with the painting on it and the day going over it.
 *
 * It draws two things for itself before it is drawn, in its own `onBeforeRender`:
 * the painting, once; and where the shade lies, again each time the sun has
 * moved far enough for anybody to see.
 */
export class Ground {
  readonly mesh: Mesh;

  private readonly uniforms: EstateUniforms & { tCanvas: { value: Texture | null } };
  private canvas: WebGLRenderTarget | null = null;
  private readonly shade: WebGLRenderTarget;
  private readonly studio = new Scene();
  private readonly lens = new OrthographicCamera();
  private readonly lit = new Vector3();

  constructor(uniforms: EstateUniforms, tract: Tract, trees: Tree[], blocks: Block[]) {
    this.uniforms = { ...uniforms, tCanvas: { value: null } };
    const fine =
      typeof window === 'undefined' || Math.min(window.innerWidth, window.innerHeight) > 620;
    this.shade = new WebGLRenderTarget(fine ? 1024 : 512, fine ? 785 : 392, {
      depthBuffer: false,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    });
    uniforms.tShade.value = this.shade.texture;

    const sheet = new BufferGeometry();
    sheet.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
    );
    const caster = new Mesh(
      sheet,
      new ShaderMaterial({
        uniforms: { uLamp: uniforms.uLamp, tSurface: { value: survey(trees, blocks) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
        `,
        fragmentShader: SHADE_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      })
    );
    caster.frustumCulled = false;
    this.studio.add(caster);

    this.mesh = new Mesh(
      landGeometry(),
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: LAND_VERTEX,
        fragmentShader: LAND_FRAGMENT,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -4;
    this.mesh.onBeforeRender = (renderer: WebGLRenderer) => {
      if (!this.canvas) {
        this.canvas = paintGround(renderer, tract, fine ? 4096 : 2048);
        this.uniforms.tCanvas.value = this.canvas.texture;
      }
      if (this.lit.distanceToSquared(uniforms.uLamp.value) > 6e-5) {
        this.lit.copy(uniforms.uLamp.value);
        const held = renderer.getRenderTarget();
        renderer.setRenderTarget(this.shade);
        renderer.render(this.studio, this.lens);
        renderer.setRenderTarget(held);
      }
    };
  }
}

function landGeometry(): BufferGeometry {
  const { cols, rows, heights } = reliefGrid;
  const position = new Float32Array(cols * rows * 3);
  const normal = new Float32Array(cols * rows * 3);
  const up = new Vector3();
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1) {
      const x = LAND.west + ((LAND.east - LAND.west) * c) / (cols - 1);
      const z = LAND.far + ((LAND.near - LAND.far) * r) / (rows - 1);
      const at = (r * cols + c) * 3;
      position.set([x, heights[r * cols + c], z], at);
      up.set(
        relief(x - 1, z) - relief(x + 1, z),
        2,
        relief(x, z - 1) - relief(x, z + 1)
      ).normalize();
      normal.set([up.x, up.y, up.z], at);
    }
  const index: number[] = [];
  for (let r = rows - 2; r >= 0; r -= 1)
    for (let c = 0; c < cols - 1; c += 1) {
      const a = r * cols + c;
      index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

/** The height of the bare ground and of whatever stands on it, as a picture. */
function survey(trees: Tree[], blocks: Block[]): DataTexture {
  const { wide, deep } = SURVEY;
  const tops = new Float32Array(wide * deep);
  const sx = wide / (CANVAS.east - CANVAS.west);
  const sz = deep / (CANVAS.near - CANVAS.far);
  const raise = (x: number, z: number, reach: number, tall: number): void => {
    const cx = (x - CANVAS.west) * sx;
    const cz = (z - CANVAS.far) * sz;
    const r = Math.max(1, reach * sx);
    for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(deep - 1, cz + r); j += 1)
      for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(wide - 1, cx + r); i += 1) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / r;
        if (d < 1)
          tops[j * wide + i] = Math.max(tops[j * wide + i], tall * Math.sqrt(1 - d * d * 0.7));
      }
  };
  for (const tree of trees)
    raise(tree.x, tree.z, tree.tall * (tree.crown === 2 ? 0.24 : 0.46), tree.tall);
  for (const block of blocks) raise(block.x, block.z, block.half, block.tall);

  const data = new Uint16Array(wide * deep * 2);
  for (let j = 0; j < deep; j += 1) {
    const z = CANVAS.far + (j + 0.5) / sz;
    for (let i = 0; i < wide; i += 1) {
      const y = relief(CANVAS.west + (i + 0.5) / sx, z);
      const at = (j * wide + i) * 2;
      data[at] = DataUtils.toHalfFloat(y);
      data[at + 1] = DataUtils.toHalfFloat(y + tops[j * wide + i]);
    }
  }
  const texture = new DataTexture(data, wide, deep, RGFormat, HalfFloatType);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const SPAN = `vec2(${(CANVAS.east - CANVAS.west).toFixed(1)}, ${(CANVAS.near - CANVAS.far).toFixed(1)})`;

const SHADE_FRAGMENT = /* glsl */ `
uniform sampler2D tSurface;
uniform vec3 uLamp;
varying vec2 vUv;
void main(){
  vec2 here = texture2D(tSurface, vUv).rg;
  vec2 way = uLamp.xz / max(1e-3, length(uLamp.xz));
  float slope = uLamp.y / max(1e-3, length(uLamp.xz));
  float low = 0.0;
  float high = 0.0;
  float t = 0.22;
  for (int i = 0; i < 26; i++) {
    float top = texture2D(tSurface, vUv + way * t / ${SPAN}).g;
    float soft = 0.10 + t * 0.07;
    low = max(low, smoothstep(0.0, soft, top - (here.r + 0.04 + t * slope)));
    high = max(high, smoothstep(0.0, soft * 2.0, top - (here.r + 1.25 + t * slope)));
    t *= 1.17;
    t += 0.07;
  }
  // Under leaves there is less of the sky as well.
  vec2 round_ = textureLod(tSurface, vUv, 2.0).rg;
  float shut = clamp((round_.g - round_.r) * 0.75, 0.0, 1.0);
  gl_FragColor = vec4(1.0 - low, 1.0 - high, 1.0 - 0.72 * shut, 1.0);
}
`;

const LAND_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying vec2 vTouched;
${LIE}
${TOUCH_UNIFORMS}
${RIPPLE_UNIFORMS}
void main(){
  vec3 at = vec3(position.x, lie(position.xz, position.y), position.z);
  vAt = at;
  vNormal = mix(normal, vec3(0.0, 1.0, 0.0), uFlat * smoothstep(11.0, 5.5, distance(at.xz, uStageAt.xz)));
  // Rings and glows are wider than the sheet's mesh, so they are worked out on it.
  vTouched = vec2(rippleField(at, 9.0, 2.6, 1.5), touchGlow(at, 5.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;

const LAND_FRAGMENT = /* glsl */ `
uniform sampler2D tCanvas;
uniform sampler2D tShade;
uniform float uTime;
uniform float uFlat;
uniform vec3 uHigh[2];
uniform vec3 uLow[2];
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uHouseAt;
uniform float uHouseRing;
varying vec3 vAt;
varying vec3 vNormal;
varying vec2 vTouched;
${SKY_NOISE}
${LIT}

void main(){
  vec2 uv = onCanvas(vAt.xz);
  vec4 paint = texture2D(tCanvas, uv);
  vec3 c = paint.rgb * paint.rgb;
  float wet = smoothstep(0.35, 0.65, paint.a);

  // The paint is thick, and light from the side finds the edge of every stroke.
  // How steep it is there is read off the neighbours on the screen: to ask the
  // canvas twice more for it was a third of what this whole sheet costs.
  float here = dot(paint.rgb, vec3(0.5));
  vec2 texel = 1.6 / vec2(textureSize(tCanvas, 0));
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec2 rise = vec2(dFdx(here), dFdy(here));
  float turn = ux.x * uy.y - ux.y * uy.x;
  vec2 ridge = vec2(rise.x * uy.y - rise.y * ux.y, rise.y * ux.x - rise.x * uy.x)
             * texel / (abs(turn) < 1e-12 ? 1e-12 : turn);
  ridge = clamp(ridge, -0.4, 0.4);
  vec3 n = normalize(vNormal - vec3(ridge.x, 0.0, ridge.y) * 1.5);

  vec3 shade = texture2D(tShade, uv).rgb;
  shade = mix(shade, vec3(1.0), uFlat * smoothstep(8.0, 5.0, distance(vAt.xz, uStageAt.xz)));

  // Close to, the canvas runs out of strokes, and there are smaller ones.
  float near = uFlat * (1.0 - wet);
  if (near > 0.0) {
    vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * vAt.xz;
    float stroke = ring(vec2(q.x * 5.0 + 300.0, q.y * 21.0 + 300.0), 1024.0) * 0.55
                 + ring(vec2(q.x * 12.0 + 90.0, q.y * 43.0 + 700.0), 1024.0) * 0.45 - 0.5;
    c *= 1.0 + near * stroke * 1.0;
    c += vec3(0.10, 0.078, 0.030) * near * smoothstep(0.12, 0.42, stroke);
  }

  vec3 lit = c * lightOn(n, shade.r, shade.b) * 1.45;

  if (wet > 0.01) {
    vec3 look = normalize(vAt - cameraPosition);
    float swell = ring(vec2(vAt.x * 1.7 + uTime * 0.22 + 200.0, vAt.z * 5.2 + 300.0), 1024.0);
    float fine = ring(vec2(vAt.x * 5.0 - uTime * 0.3 + 90.0, vAt.z * 15.0 + 70.0), 1024.0);
    vec3 up = normalize(vec3((swell - 0.5) * 0.16, 1.0, (fine - 0.5) * 0.22));
    vec3 back = reflect(look, up);
    float side = smoothstep(-0.62, 0.62, atan(back.x, -back.z));
    vec3 sky = mix(mix(uLow[0], uLow[1], side), mix(uHigh[0], uHigh[1], side), clamp(back.y * 1.25, 0.0, 1.0));
    float glance = 0.22 + 0.78 * pow(1.0 - max(0.0, dot(-look, up)), 3.0);
    vec3 water = c * (uSkyLight * 1.5 + uLampLight * 0.5) + sky * glance * 1.5;
    water += uSunLight * pow(max(0.0, dot(back, uSun)), 40.0) * 1.6 * smoothstep(0.35, 0.8, fine);
    water *= 0.72 + 0.56 * swell;
    // On a stage the estate has gone to night, and so has what a pond looks at.
    vec3 dark = vec3(0.020, 0.034, 0.062) * (0.7 + 2.2 * glance * swell)
              + uGold * 0.22 * smoothstep(0.66, 0.86, fine) * swell;
    water = mix(water, dark, uStage);
    lit = mix(lit, water * mix(0.55, 1.0, shade.r), wet);
  }

  if (uHouseRing > 0.004) {
    // The circle round the house lies on the lawn: it is the one that has
    // something standing in it already.
    vec2 off = vAt.xz - uHouseAt.xz;
    float d = length(off);
    float px = fwidth(d);
    float ring_ = smoothstep(0.10 + px, 0.05, abs(d - 7.2));
    float a = atan(off.y, off.x) + uTime * 0.05;
    float stroke = smoothstep(0.5, 0.8, cos(a * 60.0)) * smoothstep(0.28 + px, 0.22, abs(d - 7.85));
    float runner = pow(0.5 + 0.5 * cos(a * 1.0 - uTime * 0.75), 12.0);
    float beat = fract(uTime * 0.22);
    float wave = smoothstep(0.30, 0.0, abs(d - 7.2 - beat * 3.0)) * (1.0 - beat) * (1.0 - beat);
    lit += uGold * (ring_ * (0.34 + 0.9 * runner) + stroke * 0.26 + wave * 0.22) * uHouseRing;
  }

  lit += (uGold * vTouched.x * 0.12 + uBone * vTouched.y * 0.07) * (1.0 - uStage);
  gl_FragColor = vec4(finish(lit, vAt), 1.0);
}
`;
