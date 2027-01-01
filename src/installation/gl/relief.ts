/**
 * The light on the map, worked out once: who stands in whose shadow, and how much of the
 * sky each place sees. First everything is drawn from straight above as its height; then
 * from every point of that picture one walks towards the lamp and looks around. It is done
 * in strips, one a frame, so that no frame has to wait for it.
 */

import {
  ClampToEdgeWrapping,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';

const STRIPS = 20;

export interface Relief {
  /** Whatever stands on the map goes in here a second time, drawn as nothing but height. */
  heights: Scene;
  /** r how much of the lamp comes there, g how much of the sky. */
  light: Texture;
  /** Does a part of the work; false when there is none left. */
  step: (gl: WebGLRenderer) => boolean;
  /** The card has lost what was on it: all of it again. */
  again: () => void;
  dispose: () => void;
}

export function buildRelief(half: Vector3, key: Vector3, width: number, photo: Texture): Relief {
  const height = Math.round((width * half.y) / half.x);
  const high = new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  const lit = new WebGLRenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
  });
  lit.texture.anisotropy = 8;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const walk = new ShaderMaterial({
    uniforms: {
      uHigh: { value: high.texture },
      uKey: { value: key },
      uHalf: { value: half },
      uTexel: { value: new Vector2(1 / width, 1 / height) },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHigh;
      uniform vec3 uKey, uHalf;
      varying vec2 vUv;
      float at(vec2 q){ vec2 u = q / (2.0 * uHalf.xy) + 0.5; return texture2D(uHigh, clamp(u, 0.0, 1.0)).r; }
      void main(){
        vec2 q = (vUv - 0.5) * 2.0 * uHalf.xy;
        float y = at(q);
        float dice = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        // Towards the lamp. What stands far off throws a softer shadow.
        vec2 way = normalize(uKey.xz);
        float rise = uKey.y / length(uKey.xz);
        float lamp = 1.0, t = 0.07 * (1.0 + 0.15 * dice);
        for (int i = 0; i < 40; i++) {
          float over = at(q + way * t) - (y + 0.03 + t * rise);
          lamp = min(lamp, 1.0 - clamp(over / (0.05 + t * 0.12) + 0.35, 0.0, 1.0));
          t *= 1.16;
        }
        // And round about: how high the horizon stands on each side.
        float open = 0.0;
        for (int k = 0; k < 8; k++) {
          float a = (float(k) + dice) * 0.7853982;
          vec2 o = vec2(cos(a), sin(a));
          float s = 0.16, steep = 0.0;
          for (int i = 0; i < 6; i++) { steep = max(steep, (at(q + o * s) - y - 0.02) / s); s *= 1.9; }
          open += 1.0 - steep / sqrt(1.0 + steep * steep);
        }
        gl_FragColor = vec4(lamp, open / 8.0, 0.0, 1.0);
      }`,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), walk);
  quad.frustumCulled = false;
  const page = new Scene();
  page.add(quad);

  const heights = new Scene();
  let strip = -1;
  let built: boolean | null = null;
  const step = (gl: WebGLRenderer) => {
    if (strip >= STRIPS) return false;
    if (built === null) {
      // The programs are made beside the picture, not in the middle of it.
      built = false;
      const ready = () => {
        built = true;
      };
      Promise.all([heights, page].map(s => gl.compileAsync(s, camera))).then(ready, ready);
    }
    if (!built) return true;
    const before = gl.getRenderTarget();
    const { autoClear } = gl;
    gl.autoClear = false;
    if (strip < 0) {
      gl.initTexture(photo);
      gl.setRenderTarget(high);
      gl.clear();
      gl.render(heights, camera);
    } else {
      const from = Math.floor((strip * height) / STRIPS);
      const to = Math.floor(((strip + 1) * height) / STRIPS);
      if (strip === STRIPS - 1) lit.texture.generateMipmaps = true;
      lit.scissorTest = true;
      lit.scissor.set(0, from, width, to - from);
      gl.setRenderTarget(lit);
      gl.render(page, camera);
      // The heights have done their work.
      if (strip === STRIPS - 1) high.dispose();
    }
    gl.setRenderTarget(before);
    gl.autoClear = autoClear;
    strip += 1;
    return strip < STRIPS;
  };
  return {
    heights,
    light: lit.texture,
    step,
    again() {
      strip = -1;
    },
    dispose() {
      high.dispose();
      lit.dispose();
      walk.dispose();
      quad.geometry.dispose();
    },
  };
}
