import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  type IUniform,
  Mesh,
  ShaderMaterial,
  type Texture,
} from 'three';
import { basemap, loadLayerTexture, lonLatToScene, lonLatToUv } from '../data/basemap';

/** Mesh subdivision. Enough for the Mercator UVs to stay true across 5 km. */
const COLS = 32;
const ROWS = 40;

let textures: { uMap: IUniform<Texture>; uDetail: IUniform<Texture> } | null = null;

interface GroundOptions {
  /** The chapter's own uniforms. `uReveal` and `uNarrow` (1 on a phone) are required. */
  uniforms: Record<string, IUniform>;
  /** GLSL declarations `light` depends on. */
  pars?: string;
  /**
   * GLSL run after the land is painted. May change `ground` (linear colour) and
   * read `vWorld` and `border`, which is 0 at the edge of the imagery.
   */
  light?: string;
}

/**
 * The estate, painted.
 *
 * Both chapters that stand on the ground stand on this one: the real aerial
 * imagery, repainted in one hand. It used to be two — a map crushed until the
 * vines disappeared, and the same land in orange under a hatch — and a visitor
 * had no way to know they were looking at one place twice.
 */
export function createGround({ uniforms, pars = '', light = '' }: GroundOptions): Mesh {
  textures ??= {
    uMap: { value: loadLayerTexture(basemap.context) },
    uDetail: { value: loadLayerTexture(basemap.detail) },
  };

  const { bounds } = basemap.context;
  const position: number[] = [];
  const uv: number[] = [];
  const detailUv: number[] = [];
  const index: number[] = [];

  // Each vertex is placed by projecting its coordinate the same way the rest of
  // the scene does, and carries the Mercator texture coordinate for its own
  // position, so imagery and data agree exactly.
  for (let row = 0; row <= ROWS; row += 1) {
    const lat = bounds.north + (row / ROWS) * (bounds.south - bounds.north);
    for (let col = 0; col <= COLS; col += 1) {
      const lon = bounds.west + (col / COLS) * (bounds.east - bounds.west);
      const p = lonLatToScene(lon, lat);
      const c = lonLatToUv(basemap.context, lon, lat);
      const d = lonLatToUv(basemap.detail, lon, lat);
      position.push(p.x, 0, p.z);
      uv.push(c.u, c.v);
      detailUv.push(d.u, d.v);
      if (row === ROWS || col === COLS) continue;
      const a = row * (COLS + 1) + col;
      const b = a + COLS + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uv), 2));
  geometry.setAttribute('aDetailUv', new BufferAttribute(Float32Array.from(detailUv), 2));
  geometry.setIndex(index);

  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: { ...uniforms, ...textures },
      vertexShader: VERTEX,
      fragmentShader: fragment(pars, light),
      side: DoubleSide,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return mesh;
}

const VERTEX = /* glsl */ `
attribute vec2 aDetailUv;
varying vec2 vUv;
varying vec2 vDetailUv;
varying vec3 vWorld;
varying vec3 vScreen;

void main(){
  vUv = uv;
  vDetailUv = aDetailUv;
  vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vScreen = gl_Position.xyw;
}
`;

const fragment = (pars: string, light: string): string => /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uDetail;
uniform float uReveal;
uniform float uNarrow;
varying vec2 vUv;
varying vec2 vDetailUv;
varying vec3 vWorld;
varying vec3 vScreen;

${pars}

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

/**
 * The repaint. The samples arrive in linear light already — the textures are
 * tagged sRGB, so the GPU decodes them, and decoding them here a second time is
 * what used to sink the whole estate into black.
 *
 * The photograph is dark and close-toned: nearly everything that
 * makes it this estate — the vine rows, the lanes between blocks, the ponds —
 * lives in two stops near black. So it is read in stops rather than in light,
 * and split in two: the broad tone of a place picks its colour, and the fine
 * difference from its surroundings is drawn back on top, stronger. Nothing here
 * can fall below the darkest colour or rise past the brightest one.
 */
vec3 paintGround(vec3 photo, vec3 around){
  float l = dot(photo, LUMA);
  float m = dot(around, LUMA);
  float broad = clamp((log2(m + 0.003) + 5.6) / 3.5, 0.0, 1.0);
  float fine = clamp(log2((l + 0.004) / (m + 0.004)), -1.4, 1.5);
  float t = clamp(broad * 0.80 + fine * 0.30, 0.0, 1.0);

  vec3 c = mix(vec3(0.008, 0.009, 0.018), vec3(0.046, 0.030, 0.040), smoothstep(0.0, 0.28, t));
  c = mix(c, vec3(0.170, 0.096, 0.062), smoothstep(0.24, 0.58, t));
  c = mix(c, vec3(0.40, 0.270, 0.125), smoothstep(0.54, 0.86, t));
  c = mix(c, vec3(0.47, 0.375, 0.26), smoothstep(0.86, 1.0, t));

  // What grows keeps a memory of green, so wood and field are two things and
  // not two greys.
  // Judged on the neighbourhood, not the pixel: up close the imagery's own
  // colour is mostly compression.
  vec3 hue = mix(photo / (l + 0.004), around / (m + 0.004), 0.75);
  float green = smoothstep(0.06, 0.42, hue.g - max(hue.r, hue.b) * 0.92);
  c = mix(c, c * vec3(0.50, 0.98, 0.70), green * 0.72);
  // The wood's own shade is bottle green, not black.
  c = mix(c, vec3(0.007, 0.024, 0.025) * (0.6 + t * 3.0), green * smoothstep(0.42, 0.05, t) * 0.75);
  return c;
}

void main(){
  // Two levels of the same imagery. The sharp one only covers the station
  // corridor, so it is laid over the wide one and feathered out at its own
  // edges.
  vec2 e = min(vDetailUv, 1.0 - vDetailUv);
  float inDetail = smoothstep(0.0, 0.012, min(e.x, e.y));
  vec2 d = clamp(vDetailUv, 0.0, 1.0);
  vec3 photo = mix(texture2D(uMap, vUv).rgb, texture2D(uDetail, d).rgb, inDetail);
  vec3 around = mix(texture2D(uMap, vUv, 4.0).rgb, texture2D(uDetail, d, 5.0).rgb, inDetail);

  vec3 ground = paintGround(photo, around);

  vec2 outer = min(vUv, 1.0 - vUv);
  float border = smoothstep(0.0, 0.02, min(outer.x, outer.y));
  ${light}

  // The type is set on the land itself, so the land steps back under it: the
  // two sides of a wall, the lower half of a phone.
  vec2 screen = vScreen.xy / vScreen.z;
  float wall = max(smoothstep(0.42, 0.74, screen.x), smoothstep(-0.18, -0.72, screen.x) * smoothstep(0.55, -0.25, screen.y));
  ground *= 1.0 - 0.68 * mix(wall, smoothstep(0.02, -0.42, screen.y), uNarrow);
  gl_FragColor = vec4(ground * border * uReveal, 1.0);
}
`;
