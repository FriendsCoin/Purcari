/**
 * Château Purcari, modelled from photographs.
 *
 * Built in metres — x along the façade, z toward the pond — and scaled into the
 * scene once. It is a likeness, not a survey: proportions are read off pictures,
 * and what makes the place recognisable is kept — the square tower under its
 * flared tile roof, the round window, the stepped gable, the long crenellated
 * wall, the brick dome, the stair down to the water, the thatched arbour.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

/** Scene units per metre on the estate stage. */
export const ESTATE_SCALE = 0.62;
const FLOOR = 6;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const shoreline = (x: number) => 47 + 4 * Math.sin(x * 0.045) + 2.4 * Math.sin(x * 0.13 + 1);

/** Ground height in metres. Water level is zero. */
export function estateGround(x: number, z: number): number {
  const shore = shoreline(x);
  const lawn = FLOOR * (1 - smooth(7, shore, z));
  const bank = z > shore - 3 ? -1.4 * smooth(shore - 3, shore + 5, z) : 0;
  const swell = 0.35 * Math.sin(x * 0.11 + z * 0.07) * smooth(8, 22, z) * (1 - smooth(34, 44, z));
  const hill = smooth(-24, -190, z) * (30 + 9 * Math.sin(x * 0.017 + 0.8) + 4 * Math.sin(x * 0.05));
  const shoulder = smooth(62, 170, Math.abs(x)) * 5 * (1 - smooth(20, 60, z));
  return lawn + bank + swell + hill + shoulder;
}

type V = [number, number, number];

class Mason {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private c = new Color();
  private seed = 11;

  private rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  tri(a: V, b: V, c: V, hex: string, shade = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.c.set(hex).multiplyScalar(shade);
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: V, b: V, c: V, d: V, hex: string, shade = 1) {
    this.tri(a, b, c, hex, shade);
    this.tri(a, c, d, hex, shade);
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    hex: string,
    vary = 0
  ) {
    const s = 1 + (this.rnd() - 0.5) * vary;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex, s);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], hex, s);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex, s);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], hex, s);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], hex, s);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex, s * 0.6);
  }

  /** Coursed stone facing on a front (z) or side (x) plane. */
  courses(
    axis: 'x' | 'z',
    from: number,
    to: number,
    y0: number,
    y1: number,
    plane: number,
    out: number
  ) {
    const h = 0.46;
    for (let y = y0, row = 0; y < y1 - 0.05; y += h, row += 1) {
      let u = from - (row % 2) * 0.4;
      while (u < to) {
        const w = 0.7 + this.rnd() * 0.75;
        const a = Math.max(from, u) + 0.02;
        const b = Math.min(to, u + w) - 0.02;
        if (b > a) {
          const d = plane + out * (0.05 + this.rnd() * 0.07);
          const top = Math.min(y1, y + h - 0.03);
          if (axis === 'z')
            this.box(a, y, Math.min(plane, d), b, top, Math.max(plane, d), '#bfa77f', 0.42);
          else this.box(Math.min(plane, d), y, a, Math.max(plane, d), top, b, '#bfa77f', 0.42);
        }
        u += w;
      }
    }
  }

  /** Square roof from stacked rings, tiled in alternating rows. */
  flaredRoof(cx: number, cz: number, profile: Array<[number, number]>) {
    for (let i = 0; i + 1 < profile.length; i += 1) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      const rows = Math.max(2, Math.round((y1 - y0) / 0.42));
      for (let k = 0; k < rows; k += 1) {
        const a = k / rows;
        const b = (k + 1) / rows;
        const ra = r0 + (r1 - r0) * a + 0.07;
        const rb = r0 + (r1 - r0) * b;
        const ya = y0 + (y1 - y0) * a;
        const yb = y0 + (y1 - y0) * b;
        const corner = (r: number, y: number, q: number): V => [
          cx + (q === 0 || q === 3 ? -r : r),
          y,
          cz + (q < 2 ? r : -r),
        ];
        for (let q = 0; q < 4; q += 1) {
          this.quad(
            corner(ra, ya, q),
            corner(ra, ya, (q + 1) % 4),
            corner(rb, yb, (q + 1) % 4),
            corner(rb, yb, q),
            '#9c4a33',
            0.82 + this.rnd() * 0.3
          );
        }
      }
    }
  }

  /** Two-slope tiled roof with its ridge along x or z. */
  gableRoof(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    rise: number,
    ridge: 'x' | 'z'
  ) {
    const rows = Math.max(4, Math.round(rise / 0.4));
    for (let k = 0; k < rows; k += 1) {
      const a = k / rows;
      const b = (k + 1) / rows;
      const ya = y + rise * a;
      const yb = y + rise * b;
      const s = 0.8 + this.rnd() * 0.32;
      if (ridge === 'x') {
        const m = (z0 + z1) / 2;
        this.quad(
          [x0, ya, z1 + (m - z1) * a],
          [x1, ya, z1 + (m - z1) * a],
          [x1, yb, z1 + (m - z1) * b],
          [x0, yb, z1 + (m - z1) * b],
          '#a04c34',
          s
        );
        this.quad(
          [x1, ya, z0 + (m - z0) * a],
          [x0, ya, z0 + (m - z0) * a],
          [x0, yb, z0 + (m - z0) * b],
          [x1, yb, z0 + (m - z0) * b],
          '#a04c34',
          s
        );
      } else {
        const m = (x0 + x1) / 2;
        this.quad(
          [x0 + (m - x0) * a, ya, z0],
          [x0 + (m - x0) * a, ya, z1],
          [x0 + (m - x0) * b, yb, z1],
          [x0 + (m - x0) * b, yb, z0],
          '#a04c34',
          s
        );
        this.quad(
          [x1 + (m - x1) * a, ya, z1],
          [x1 + (m - x1) * a, ya, z0],
          [x1 + (m - x1) * b, yb, z0],
          [x1 + (m - x1) * b, yb, z1],
          '#a04c34',
          s
        );
      }
    }
  }

  dome(cx: number, cy: number, cz: number, r: number, hex: string) {
    const U = 28;
    const W = 9;
    const p = (u: number, w: number): V => {
      const a = (u / U) * Math.PI * 2;
      const e = (w / W) * (Math.PI / 2);
      return [
        cx + Math.cos(a) * Math.cos(e) * r,
        cy + Math.sin(e) * r * 0.86,
        cz + Math.sin(a) * Math.cos(e) * r,
      ];
    };
    for (let w = 0; w < W; w += 1) {
      for (let u = 0; u < U; u += 1) {
        this.quad(
          p(u + 1, w),
          p(u, w),
          p(u, w + 1),
          p(u + 1, w + 1),
          hex,
          0.86 + this.rnd() * 0.26
        );
      }
    }
  }

  cone(cx: number, y: number, cz: number, r: number, h: number, hex: string, sides = 18) {
    for (let k = 0; k < sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const b = ((k + 1) / sides) * Math.PI * 2;
      this.tri(
        [cx + Math.cos(b) * r, y, cz + Math.sin(b) * r],
        [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r],
        [cx, y + h, cz],
        hex,
        0.84 + this.rnd() * 0.3
      );
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    return g;
  }
}

const LIME = '#ece5d8';
const COPING = '#c4ae88';
const WOOD = '#4a3226';

/** An arched pane on a z-plane, with its stone surround sitting proud of the wall. */
function arch(
  stone: Mason,
  glass: Mason,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  warm = 1
) {
  const R = w / 2;
  const straight = h - R;
  const outline = (grow: number): V[] => {
    const pts: V[] = [
      [x - R - grow, y - grow, 0],
      [x + R + grow, y - grow, 0],
    ];
    for (let i = 0; i <= 10; i += 1) {
      const a = (i / 10) * Math.PI;
      pts.push([x + Math.cos(a) * (R + grow), y + straight + Math.sin(a) * (R + grow), 0]);
    }
    return pts;
  };
  const fan = (m: Mason, pts: V[], depth: number, hex: string, shade: number) => {
    const c: V = [x, y + h * 0.45, z + depth];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      m.tri(c, [p[0], p[1], z + depth], [q[0], q[1], z + depth], hex, shade);
    });
  };
  fan(stone, outline(0.3), 0.06, COPING, 1);
  fan(glass, outline(0), 0.1, '#ffb45e', warm);
}

function rose(
  stone: Mason,
  glass: Mason,
  x: number,
  y: number,
  z: number,
  r: number,
  warm: number
) {
  for (let i = 0; i < 22; i += 1) {
    const a = (i / 22) * Math.PI * 2;
    const b = ((i + 1) / 22) * Math.PI * 2;
    const at = (t: number, q: number, d: number): V => [
      x + Math.cos(t) * q,
      y + Math.sin(t) * q,
      z + d,
    ];
    stone.quad(
      at(a, r, 0.12),
      at(a, r * 1.32, 0.12),
      at(b, r * 1.32, 0.12),
      at(b, r, 0.12),
      COPING,
      i % 2 ? 1 : 0.86
    );
    glass.tri([x, y, z + 0.08], at(a, r, 0.08), at(b, r, 0.08), '#ffb45e', warm);
  }
}

export interface EstateModel {
  /** Masonry, roofs and timber, vertex-coloured. */
  solid: BufferGeometry;
  /** Lit panes. */
  glass: BufferGeometry;
}

export function buildChateau(): EstateModel {
  const m = new Mason();
  const g = new Mason();
  const F = FLOOR;

  // Tower.
  m.box(-18, F, -8, -10, F + 17, 0, LIME);
  m.courses('z', -18, -10, F, F + 6.4, 0, 1);
  m.courses('x', -8, 0, F, F + 6.4, -18, -1);
  for (const [z0, z1] of [
    [-2.6, 0.5],
    [-8, -5.6],
  ]) {
    m.quad(
      [-22.6, F - 1, z1],
      [-18, F - 1, z1],
      [-18, F + 7.4, z1],
      [-18.5, F + 7.4, z1],
      '#bfa77f',
      0.95
    );
    m.quad(
      [-22.6, F - 1, z0],
      [-22.6, F - 1, z1],
      [-18.5, F + 7.4, z1],
      [-18.5, F + 7.4, z0],
      '#bfa77f',
      1.05
    );
  }
  m.box(-19.9, F + 16.7, -9.9, -8.1, F + 17, 1.9, WOOD);
  for (let k = 0; k < 6; k += 1) {
    const u = -17.4 + k * 1.36;
    m.quad(
      [u, F + 15, 0.02],
      [u + 0.26, F + 15, 0.02],
      [u + 0.26, F + 16.7, 1.6],
      [u, F + 16.7, 1.6],
      WOOD
    );
    const v = -7.4 + k * 1.36;
    m.quad(
      [-18.02, F + 15, v],
      [-18.02, F + 15, v + 0.26],
      [-19.6, F + 16.7, v + 0.26],
      [-19.6, F + 16.7, v],
      WOOD
    );
  }
  m.flaredRoof(-14, -4, [
    [6.1, F + 16.9],
    [4.7, F + 18.1],
    [3.5, F + 19.9],
    [2, F + 22.7],
    [0.05, F + 25.8],
  ]);
  for (const x of [-15.7, -12.3]) {
    m.box(x - 0.8, F + 11.8, 0, x + 0.8, F + 14.9, 0.07, COPING);
    g.quad(
      [x - 0.55, F + 12, 0.1],
      [x + 0.55, F + 12, 0.1],
      [x + 0.55, F + 14.6, 0.1],
      [x - 0.55, F + 14.6, 0.1],
      '#ffb45e',
      0.32
    );
    arch(m, g, x, F + 6.7, 0.02, 1.05, 2.1, 0.95);
  }
  rose(m, g, -14, F + 10.2, 0.02, 1.2, 0.5);
  arch(m, g, -14, F + 0.1, 0.14, 2.9, 3.9, 1.15);

  // Gabled wing.
  m.box(-10, F, -14, 2, F + 8.4, -0.8, LIME);
  m.courses('z', -10, 2, F, F + 4.9, -0.8, 1);
  const STEPS = 6;
  for (let k = 0; k < STEPS; k += 1) {
    const inset = (k * 6) / STEPS;
    const y0 = F + 8.4 + k * 0.95;
    m.box(-10 + inset, y0, -1.5, 2 - inset, y0 + 0.95, -0.8, LIME);
    m.box(-10 + inset - 0.1, y0 + 0.95, -1.6, -10 + inset + 1.05, y0 + 1.15, -0.7, COPING);
    m.box(2 - inset - 1.05, y0 + 0.95, -1.6, 2 - inset + 0.1, y0 + 1.15, -0.7, COPING);
  }
  m.gableRoof(-9.6, 1.6, -14, -1.5, F + 8.3, 5.2, 'z');
  for (const x of [-6.7, -4, -1.3]) arch(m, g, x, F + 5.5, -0.76, 1.35, 2.5, 1);
  arch(m, g, -4, F + 9.2, -0.76, 1.3, 3, 0.7);
  for (const x of [-6, -2]) arch(m, g, x, F + 9.1, -0.76, 1.1, 1.6, 0.6);
  m.gableRoof(-6.6, -1.4, -0.8, 2.2, F + 3.3, 1.7, 'z');
  arch(m, g, -4, F, -0.7, 2.3, 3.2, 1.2);

  // The long wall, gently bowed.
  const bow = (x: number) => -2.2 - 0.0016 * (x - 30) ** 2;
  for (let x = 2; x < 60; x += 2) {
    const z = bow(x + 1);
    m.box(x, F, z - 1, x + 2, F + 6.2, z, LIME, 0.03);
    m.box(x, F, z, x + 2, F + 1.7, z + 0.22, '#bfa77f', 0.16);
    m.box(x, F + 6.2, z - 1.15, x + 2, F + 6.6, z + 0.15, COPING, 0.1);
    m.box(x + 0.35, F + 6.6, z - 1.1, x + 1.55, F + 7.5, z + 0.1, COPING, 0.14);
  }
  m.box(59, F, bow(60) - 3, 62, F + 5.4, bow(60) + 0.6, LIME);

  // Behind the wall: tiled ranges and the brick dome.
  m.box(4, F, -19, 20, F + 5.6, -8, LIME);
  m.gableRoof(3.2, 20.8, -19.8, -7.2, F + 5.6, 4.6, 'x');
  m.dome(29, F + 4.2, -14, 6.4, '#a8623f');
  m.box(-46, F, -21, -18, F + 4.4, -9, LIME);
  m.gableRoof(-47, -17.4, -22, -8, F + 4.4, 5.2, 'x');
  for (let k = 0; k < 5; k += 1) {
    const x = -43 + k * 5.4;
    m.box(x, F + 5.6, -11.4, x + 1.9, F + 7.2, -9.2, LIME);
    m.gableRoof(x - 0.3, x + 2.2, -12.4, -8.9, F + 7.2, 1.1, 'z');
    g.quad(
      [x + 0.4, F + 5.9, -9.15],
      [x + 1.5, F + 5.9, -9.15],
      [x + 1.5, F + 6.9, -9.15],
      [x + 0.4, F + 6.9, -9.15],
      '#ffb45e',
      0.8
    );
    arch(m, g, x + 1, F + 0.9, -8.96, 1.4, 2.4, 0.9);
  }

  // Terrace edge, stair to the water, retaining wall.
  m.box(-26, F - 0.6, 3.6, 62, F + 0.12, 6.4, '#a98f6b', 0.05);
  for (let k = 0; k < 40; k += 1) {
    const z = 6.6 + k;
    const y = estateGround(15, z);
    if (z > shoreline(15) - 2) break;
    m.box(13.2, y - 0.4, z, 17, y + 0.2, z + 0.94, '#cdbb98', 0.12);
  }
  for (let x = -58; x < 70; x += 1.6) {
    if (x > 11 && x < 18) continue;
    const y = estateGround(x, 27);
    m.box(x, y - 0.3, 26.7, x + 1.56, y + 0.7, 27.3, '#b59d76', 0.3);
  }

  // Thatched arbour on stilts, and its walkway.
  const AX = 20;
  const AZ = 60;
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2;
    const x = AX + Math.cos(a) * 3.9;
    const z = AZ + Math.sin(a) * 3.9;
    m.box(x - 0.13, -1.5, z - 0.13, x + 0.13, 5.4, z + 0.13, WOOD);
    const b = ((k + 1) / 8) * Math.PI * 2;
    m.quad(
      [x, 3.1, z],
      [AX + Math.cos(b) * 3.9, 3.1, AZ + Math.sin(b) * 3.9],
      [AX + Math.cos(b) * 3.9, 3.35, AZ + Math.sin(b) * 3.9],
      [x, 3.35, z],
      WOOD
    );
  }
  m.box(AX - 4.2, 2, AZ - 4.2, AX + 4.2, 2.25, AZ + 4.2, '#6a4a36');
  m.box(AX - 0.9, 1.7, 44, AX + 0.9, 1.95, AZ - 4, '#6a4a36');
  m.cone(AX, 5.1, AZ, 5.9, 3.6, '#7d5b40', 22);

  return { solid: m.build(), glass: g.build() };
}

// ------------------------------------------------------------------- planting

export interface Tree {
  x: number;
  z: number;
  /** Crown radius and height, metres. */
  r: number;
  h: number;
  /** Clear trunk under the crown. */
  lift: number;
  tint: string;
  kind: 'round' | 'cypress' | 'willow' | 'forest' | 'reed';
}

export function estatePlanting(rnd: () => number): Tree[] {
  const trees: Tree[] = [];
  const greens = ['#6f8a45', '#7f9a4a', '#566f3a', '#8ea557', '#4f6638'];
  const pick = () => greens[Math.floor(rnd() * greens.length)];

  // Clipped globes scattered over the lawn, clear of the stair and the door.
  for (let k = 0; k < 40; k += 1) {
    const x = -62 + rnd() * 132;
    const z = 12 + rnd() * 30;
    // Nothing tall in front of the tower, or between the pond and the door.
    if (Math.abs(x - 15) < 7 || Math.abs(x + 7) < 10 || z > shoreline(x) - 4) continue;
    const r = 1.3 + rnd() * 1.9;
    trees.push({
      x,
      z,
      r,
      h: r * 1.55,
      lift: 0.3,
      tint: rnd() < 0.12 ? '#7a4a44' : pick(),
      kind: 'round',
    });
  }
  for (const z of [9, 14, 19.5, 25, 31]) {
    for (const x of [11.6, 18.6]) {
      trees.push({ x, z, r: 0.85, h: 6.2, lift: 0.1, tint: '#41562f', kind: 'cypress' });
    }
  }
  // Umbrella mulberries under the wall.
  for (let x = 21; x < 58; x += 6.5) {
    trees.push({ x, z: 2.2, r: 1.9, h: 1.7, lift: 2, tint: '#5f7d3c', kind: 'round' });
  }
  for (const [x, z, r] of [
    [-54, 38, 5.5],
    [-44, 44, 4.2],
    [58, 38, 6],
    [71, 30, 6.5],
    [46, 43, 3.6],
    [-70, 28, 7],
  ]) {
    trees.push({ x, z, r, h: r * 1.7, lift: 1.4, tint: '#8b9a4a', kind: 'willow' });
  }
  for (const [x, z, r] of [
    [-30, 6, 4.4],
    [-37, 3, 5.2],
    [-52, 0, 6.4],
    [68, -2, 6.2],
    [79, 6, 7],
  ]) {
    trees.push({ x, z, r, h: r * 1.5, lift: 2, tint: '#4f6638', kind: 'forest' });
  }
  // The wooded hill.
  for (let k = 0; k < 360; k += 1) {
    const z = -30 - Math.pow(rnd(), 0.8) * 160;
    const x = (rnd() * 2 - 1) * (95 - z * 0.75);
    const r = 4.2 + rnd() * 3.4;
    trees.push({ x, z, r, h: r * 1.5, lift: 1, tint: pick(), kind: 'forest' });
  }
  for (let k = 0; k < 190; k += 1) {
    const x = -95 + rnd() * 190;
    if (Math.abs(x - 15) < 4 || Math.abs(x - 20) < 2) continue;
    trees.push({
      x,
      z: shoreline(x) - 0.6 + rnd() * 2.6,
      r: 0.9,
      h: 1.9 + rnd() * 1.1,
      lift: 0,
      tint: '#8d8a4c',
      kind: 'reed',
    });
  }
  return trees;
}
