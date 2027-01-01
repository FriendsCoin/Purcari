/**
 * The sun in the room of the map: it comes in low, late in the afternoon, through a window
 * that a vine has grown over. The window is drawn once, as the light it lets through, and
 * everything on the table is lit by that one drawing: whatever stands higher meets its rays
 * sooner, so the bars and the leaves climb over the hills.
 */

import { CanvasTexture, LinearMipmapLinearFilter, Vector3, type Texture } from 'three';
import { mulberry32 } from '../layouts';
import { PLINTH } from '../zones';
import { leafEdge } from './vine';

/** Towards the sun: low over the table from the west. */
export const SUNWARD = new Vector3(-0.8, 0.46, 0.12).normalize();

/** Side of the square of table the drawing covers, and its middle, scene units. */
const REACH = 380;
const MIDDLE: [number, number] = [-40, 0];

type P2 = [number, number];

/** One leaf of the vine as a path, its stalk at the origin. */
function leaf(x: CanvasRenderingContext2D, at: P2, long: number, turn: number, squash: number) {
  x.save();
  x.translate(...at);
  x.rotate(turn);
  x.scale(long, long * squash);
  x.beginPath();
  for (let i = 0; i <= 72; i += 1) {
    const a = (i / 72) * Math.PI * 2 - Math.PI;
    const r = leafEdge(a);
    x.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  x.fill();
  x.restore();
}

/** Red: the panes. Green and blue: two sprays of the vine, which sway each on its own. */
export function drawWindow(size: number, way: P2): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const x = canvas.getContext('2d');
  if (x) {
    const k = size / REACH;
    x.fillStyle = '#000';
    x.fillRect(0, 0, size, size);
    x.setTransform(k, 0, 0, k, size / 2 - MIDDLE[0] * k, size / 2 - MIDDLE[1] * k);
    x.globalCompositeOperation = 'lighter';
    const lean = way[1] / way[0];
    // Two lights of three panes each. What is left of the wall stays in the dusk, and so
    // does the corner where the words are.
    x.fillStyle = '#f00';
    const rows: P2[] = [
      [-92, -31],
      [-25, 60],
    ];
    const lights: P2[] = [
      [-262, -152],
      [-146, -64],
      [-57.5, 24],
      [30, 128],
    ];
    rows.forEach(([top, foot], row) =>
      lights.forEach(([from, to]) => {
        const at = (px: number, pz: number): P2 => [px, pz + px * lean];
        // The lower light is cut off by the sill, further out the nearer it is to the window.
        const low = (px: number) => (row ? foot - Math.max(0, -46 - px) * 0.62 : foot);
        if (row && low(to) < top) return;
        x.beginPath();
        x.moveTo(...at(from, top));
        x.lineTo(...at(to, top));
        x.lineTo(...at(to, low(to)));
        x.lineTo(...at(from, Math.max(top, low(from))));
        x.fill();
      })
    );
    // A curtain of linen is drawn a little way over the lower light: the words stand in
    // its shade.
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = 'rgba(0,0,0,0.9)';
    x.beginPath();
    x.moveTo(-262, -22);
    x.bezierCurveTo(-190, -26, -150, -14, -112, 3);
    x.bezierCurveTo(-84, 15, -66, 34, -38, 54);
    x.lineTo(-38, 190);
    x.lineTo(-262, 190);
    x.fill();
    x.globalCompositeOperation = 'lighter';
    const rnd = mulberry32(77);
    // The vine hangs in from above, and leaves the glass and the model free.
    const spray = (fill: string, n: number, where: () => P2, big: number) => {
      x.fillStyle = fill;
      for (let i = 0; i < n; i += 1)
        leaf(x, where(), big * (0.65 + rnd() * 0.6), rnd() * 6.28, 0.5 + rnd() * 0.5);
    };
    const down = () => rnd() * rnd();
    spray('#0f0', 34, () => [-140 + rnd() * 120, -100 + down() * 62], 13);
    spray('#0f0', 9, () => [-20 + rnd() * 130, -100 + rnd() * 26], 12);
    spray('#00f', 17, () => [-120 + rnd() * 100, -92 + down() * 70], 11);
    spray('#00f', 7, () => [40 + rnd() * 80, -84 + rnd() * 30], 11);
  }
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return map;
}

/** How much of the sun comes to a place: for the table, the model and all that is on it. */
export const SUNLIGHT = /* glsl */ `
  uniform sampler2D uPanes;
  /** Where the ray that meets a place would have met the table. */
  vec2 castOf(vec3 at){ return at.xz - uKey.xz / uKey.y * (at.y + ${PLINTH.toFixed(2)}); }
  float sunAt(vec3 at){
    vec2 q = castOf(at);
    vec2 u = (q - vec2(${MIDDLE[0].toFixed(1)}, ${MIDDLE[1].toFixed(1)})) / ${REACH.toFixed(1)} + 0.5;
    // The bars stand far off, and the leaves further: nothing here has a hard edge.
    float pane = textureLod(uPanes, u, 1.6).r;
    float gust = 0.6 + 0.4 * sin(uTime * 0.23);
    vec2 a = vec2(sin(uTime * 0.7 + q.x * 0.03), cos(uTime * 0.53 + q.y * 0.04)) * 0.0038 * gust;
    vec2 b = vec2(cos(uTime * 0.61 + q.y * 0.05), sin(uTime * 0.83 + q.x * 0.04)) * 0.0055 * gust;
    float leaves = max(textureLod(uPanes, u + a, 1.4).g, textureLod(uPanes, u + b, 2.6).b * 0.8);
    return pane * (1.0 - 0.86 * leaves);
  }`;

/** What the sun and the sky in the window are worth in here. */
export const DAY = /* glsl */ `
  const vec3 SUN = vec3(1.0, 0.77, 0.5) * 3.3;
  const vec3 DUSK = vec3(0.15, 0.15, 0.2);`;
