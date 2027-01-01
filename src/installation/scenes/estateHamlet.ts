import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import { CELLARS, chart, Ground, HOUSE, TURBINES, WAYS } from '../data/estate';
import { SKY_NOISE } from './callSky';
import { LIE, LIT, type EstateUniforms } from './estateLight';
import { seeded } from './estatePaint';
import { relief, type Tract, walk } from './estateRelief';

/**
 * Everything on the estate that was built: the villages, house by house along
 * their streets, the cellars, the wind turbines on the crest, and the château.
 *
 * The villages are where they are and as long as they are. The château is not
 * to scale: it is the one the other chapters know, with the tower on its left,
 * and it is as large as the eye makes it on the day one visits.
 */

/** What a face is made of, for the one brush that paints them all. */
const Face = { Plaster: 0, Tile: 1, Pane: 2, Stone: 3, Solar: 4 } as const;
type FaceKind = (typeof Face)[keyof typeof Face];
type Point = [x: number, y: number, z: number];
type Tone = [number, number, number];

/** Lays faces. Everything it is told is in the frame it was last set down in. */
class Mason {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly tone: number[] = [];
  private readonly face: number[] = [];
  private readonly foot: number[] = [];

  private x = 0;
  private z = 0;
  private c = 1;
  private s = 0;
  private scale = 1;
  private ground = 0;
  private seed = 0;

  /** Stands at a place, facing a way: 0 looks toward the visitor. */
  stand(
    x: number,
    z: number,
    turn: number,
    scale: number,
    seed: number,
    ground = relief(x, z)
  ): void {
    this.x = x;
    this.z = z;
    this.c = Math.cos(turn);
    this.s = Math.sin(turn);
    this.scale = scale;
    this.ground = ground;
    this.seed = seed;
  }

  /** Corners anticlockwise as seen from outside. `u` and `v` run along the first two sides, in the frame's own units. */
  quad(a: Point, b: Point, c: Point, d: Point, kind: FaceKind, tone: Tone): void {
    const u = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const v = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.tri(a, b, c, kind, tone, [0, 0, u, 0, u, v]);
    this.tri(a, c, d, kind, tone, [0, 0, u, v, 0, v]);
  }

  tri(a: Point, b: Point, c: Point, kind: FaceKind, tone: Tone, uv?: number[]): void {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    const along = Math.hypot(e[0], e[1], e[2]);
    const flat = uv ?? [
      0,
      0,
      along,
      0,
      (e[0] * f[0] + e[1] * f[1] + e[2] * f[2]) / (along || 1),
      length / (along || 1),
    ];
    [a, b, c].forEach((p, i) => {
      this.at.push(
        this.x + (p[0] * this.c + p[2] * this.s) * this.scale,
        p[1] * this.scale,
        this.z + (p[2] * this.c - p[0] * this.s) * this.scale
      );
      this.normal.push(
        (n[0] * this.c + n[2] * this.s) / length,
        n[1] / length,
        (n[2] * this.c - n[0] * this.s) / length
      );
      this.tone.push(...tone);
      this.face.push(flat[i * 2], flat[i * 2 + 1], kind, this.seed);
      this.foot.push(this.x, this.ground, this.z);
    });
  }

  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    kind: FaceKind,
    tone: Tone,
    lid?: [FaceKind, Tone]
  ): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], kind, tone);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], kind, tone);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], kind, tone);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], kind, tone);
    const [k, t] = lid ?? [kind, tone];
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k, t);
  }

  /** A roof with its ridge along x. `hip` is how far the ridge stops short of each end. */
  roof(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    hip: number,
    tone: Tone,
    gable: Tone
  ): void {
    const m = (z0 + z1) / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1 - hip, y1, m], [x0 + hip, y1, m], Face.Tile, tone);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0 + hip, y1, m], [x1 - hip, y1, m], Face.Tile, tone);
    const end = hip > 0 ? Face.Tile : Face.Stone;
    this.tri([x0, y0, z0], [x0, y0, z1], [x0 + hip, y1, m], end, hip > 0 ? tone : gable);
    this.tri([x1, y0, z1], [x1, y0, z0], [x1 - hip, y1, m], end, hip > 0 ? tone : gable);
  }

  /** A round thing of `sides`, from one radius to another. */
  drum(
    x: number,
    z: number,
    y0: number,
    y1: number,
    r0: number,
    r1: number,
    sides: number,
    kind: FaceKind,
    tone: Tone
  ): void {
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      const p = (angle: number, r: number, y: number): Point => [
        x + Math.cos(angle) * r,
        y,
        z - Math.sin(angle) * r,
      ];
      if (r1 > 0.001) this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), kind, tone);
      else this.tri(p(a, r0, y0), p(b, r0, y0), [x, y1, z], kind, tone);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(this.at), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normal), 3));
    geometry.setAttribute('aTone', new BufferAttribute(Float32Array.from(this.tone), 3));
    geometry.setAttribute('aFace', new BufferAttribute(Float32Array.from(this.face), 4));
    geometry.setAttribute('aFoot', new BufferAttribute(Float32Array.from(this.foot), 3));
    return geometry;
  }
}

const PLASTER: Tone[] = [
  [0.72, 0.6, 0.42],
  [0.78, 0.7, 0.56],
  [0.62, 0.5, 0.34],
  [0.42, 0.55, 0.6],
  [0.74, 0.5, 0.34],
];
const TILE: Tone[] = [
  [0.3, 0.085, 0.045],
  [0.36, 0.13, 0.06],
  [0.24, 0.1, 0.07],
  [0.2, 0.17, 0.16],
];
const WALL: Tone = [0.84, 0.69, 0.46];
const TRIM: Tone = [0.96, 0.86, 0.66];
const SLATE: Tone = [0.36, 0.1, 0.06];
const LAMP: Tone = [1, 0.62, 0.2];
const DOOR: Tone = [0.16, 0.07, 0.04];

/** How much larger than life the château is drawn, and the way it looks. */
export const CHATEAU_SCALE = 4.2;
const CHATEAU_TURN = -0.16;

/** The houses, and where they are, for the shade they throw. */
export interface Block {
  x: number;
  z: number;
  half: number;
  tall: number;
}

export class Hamlet {
  readonly mesh: Mesh;
  readonly mills: Mesh;
  readonly blocks: Block[] = [];

  constructor(uniforms: EstateUniforms, tract: Tract) {
    const mason = new Mason();
    this.streets(mason, tract);
    this.cellars(mason);
    this.chateau(mason);

    this.mesh = new Mesh(
      mason.geometry(),
      new ShaderMaterial({
        uniforms,
        vertexShader: HOUSE_VERTEX,
        fragmentShader: HOUSE_FRAGMENT,
        side: DoubleSide,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -7;

    const sails = new InstancedBufferGeometry();
    sails.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)
    );
    sails.setIndex([0, 1, 2, 0, 2, 3]);
    const at: number[] = [];
    const part: number[] = [];
    TURBINES.forEach(([px, py], i) => {
      const x = chart.x(px);
      const z = chart.z(py);
      for (let k = 0; k < 5; k += 1) {
        at.push(x, relief(x, z), z);
        part.push(k, seeded(i * 7.1));
      }
    });
    sails.setAttribute('aAt', new InstancedBufferAttribute(Float32Array.from(at), 3));
    sails.setAttribute('aPart', new InstancedBufferAttribute(Float32Array.from(part), 2));
    sails.instanceCount = part.length / 2;
    this.mills = new Mesh(
      sails,
      new ShaderMaterial({
        uniforms,
        vertexShader: MILL_VERTEX,
        fragmentShader: MILL_FRAGMENT,
        side: DoubleSide,
      })
    );
    this.mills.frustumCulled = false;
    this.mills.renderOrder = -5;
  }

  private streets(mason: Mason, tract: Tract): void {
    for (const way of WAYS) {
      if (!way.houses) continue;
      for (const side of [-1, 1])
        walk(way.line, way.houses, (px, py, dx, dy, gone) => {
          const h = seeded(gone * 0.913 + way.width * 3 + side * 17);
          if (h < 0.16) return;
          const off = way.width * 0.5 + 11 + seeded(h * 61) * 7;
          const hx = px - dy * off * side;
          const hy = py + dx * off * side;
          const kind = tract.kindAt(hx, hy);
          if (kind === Ground.Road || kind === Ground.Water || kind === Ground.Yard) return;
          const x = chart.x(hx);
          const z = chart.z(hy);
          const turn = -Math.atan2(dy, dx) + (h > 0.62 ? Math.PI / 2 : 0);
          const long = 0.34 + 0.16 * seeded(h * 17);
          const deep = 0.22 + 0.06 * seeded(h * 23);
          const tall = 0.2 + 0.06 * seeded(h * 29);
          const wall = PLASTER[Math.floor(seeded(h * 7) * PLASTER.length)];
          const roof = TILE[Math.floor(seeded(h * 11) * TILE.length)];
          mason.stand(x, z, turn, 1, h);
          mason.box(-long, long, -0.25, tall, -deep, deep, Face.Plaster, wall);
          mason.roof(
            -long - 0.05,
            long + 0.05,
            tall,
            tall + 0.24,
            -deep - 0.05,
            deep + 0.05,
            h > 0.8 ? 0.16 : 0,
            roof,
            wall
          );
          this.blocks.push({ x, z, half: 0.36, tall: tall + 0.2 });
        });
    }
  }

  private cellars(mason: Mason): void {
    CELLARS.forEach((hall, i) => {
      const x = chart.x(hall.at[0]);
      const z = chart.z(hall.at[1]);
      const long = hall.half[0] * chart.unit;
      const deep = hall.half[1] * chart.unit;
      mason.stand(x, z, -hall.along, 1, 0.3 + i * 0.07);
      const old = i < 3;
      mason.box(-long, long, -0.4, 0.34, -deep, deep, Face.Plaster, old ? WALL : [0.7, 0.64, 0.54]);
      if (old)
        mason.roof(
          -long - 0.05,
          long + 0.05,
          0.34,
          0.72,
          -deep - 0.05,
          deep + 0.05,
          0.2,
          SLATE,
          WALL
        );
      else
        mason.quad(
          [-long, 0.34, deep],
          [long, 0.34, deep],
          [long, 0.46, -deep],
          [-long, 0.46, -deep],
          Face.Solar,
          [0.05, 0.08, 0.16]
        );
      this.blocks.push({ x, z, half: Math.max(long, deep) * 0.8, tall: 0.5 });
    });
  }

  /**
   * The house with the tower. Its outline is the one on the ridge in the
   * opening and on the table in the pop-up chapter, and has to stay so.
   */
  private chateau(m: Mason): void {
    const x = chart.x(HOUSE.at[0]);
    const z = chart.z(HOUSE.at[1]);
    m.stand(x, z, CHATEAU_TURN, CHATEAU_SCALE, 0.5);
    this.blocks.push({ x: x + 0.3, z, half: 3.3, tall: 3 });
    this.blocks.push({ x: x - 2.6, z: z + 0.5, half: 0.9, tall: 6.5 });

    const D = 0.24;
    const window = (
      cx: number,
      cy: number,
      w: number,
      h: number,
      zz: number,
      arch = false
    ): void => {
      m.quad(
        [cx - w - 0.012, cy - h - 0.012, zz + 0.006],
        [cx + w + 0.012, cy - h - 0.012, zz + 0.006],
        [cx + w + 0.012, cy + h + 0.014, zz + 0.006],
        [cx - w - 0.012, cy + h + 0.014, zz + 0.006],
        Face.Stone,
        TRIM
      );
      m.quad(
        [cx - w, cy - h, zz + 0.01],
        [cx + w, cy - h, zz + 0.01],
        [cx + w, cy + h, zz + 0.01],
        [cx - w, cy + h, zz + 0.01],
        Face.Pane,
        LAMP
      );
      m.box(
        cx - w - 0.02,
        cx + w + 0.02,
        cy - h - 0.024,
        cy - h - 0.01,
        zz,
        zz + 0.02,
        Face.Stone,
        TRIM
      );
      if (arch)
        m.tri(
          [cx - w - 0.014, cy + h + 0.014, zz + 0.012],
          [cx + w + 0.014, cy + h + 0.014, zz + 0.012],
          [cx, cy + h + 0.05, zz + 0.012],
          Face.Stone,
          TRIM
        );
    };

    // The terrace it stands on, and the steps down from it.
    m.box(
      -1.08,
      1.72,
      -0.5,
      0.03,
      -0.42,
      0.52,
      Face.Stone,
      [0.66, 0.54, 0.38],
      [Face.Stone, [0.6, 0.5, 0.36]]
    );
    for (let i = 0; i < 4; i += 1)
      m.box(
        -0.13 - i * 0.02,
        0.27 + i * 0.02,
        -0.3,
        0.024 - i * 0.022,
        0.5,
        0.56 + i * 0.035,
        Face.Stone,
        TRIM
      );
    for (let i = 0; i < 15; i += 1) {
      const bx = -1.06 + i * 0.197;
      if (bx > -0.16 && bx < 0.3) continue;
      m.box(bx - 0.012, bx + 0.012, 0.03, 0.085, 0.49, 0.514, Face.Stone, TRIM);
    }
    m.box(-1.08, -0.15, 0.085, 0.1, 0.484, 0.52, Face.Stone, TRIM);
    m.box(0.29, 1.72, 0.085, 0.1, 0.484, 0.52, Face.Stone, TRIM);

    // The long house.
    m.box(-0.87, 0.97, 0, 0.56, -D, D, Face.Plaster, WALL);
    m.box(-0.88, 0.98, 0, 0.05, -D - 0.01, D + 0.012, Face.Stone, [0.58, 0.46, 0.32]);
    m.box(-0.88, 0.98, 0.3, 0.318, -D - 0.006, D + 0.012, Face.Stone, TRIM);
    m.box(-0.91, 1.01, 0.535, 0.57, -D - 0.03, D + 0.035, Face.Stone, TRIM);
    m.roof(-0.92, 1.02, 0.57, 0.92, -D - 0.04, D + 0.04, 0.3, SLATE, WALL);
    for (const cx of [-0.34, -0.12, 0.27, 0.5, 0.73, 0.885]) {
      window(cx, 0.17, 0.042, 0.075, D);
      window(cx, 0.425, 0.042, 0.075, D, true);
    }
    // Dormers.
    for (const cx of [-0.3, 0.42, 0.68]) {
      m.box(cx - 0.055, cx + 0.055, 0.6, 0.73, 0.08, 0.235, Face.Plaster, WALL);
      m.quad(
        [cx - 0.032, 0.625, 0.24],
        [cx + 0.032, 0.625, 0.24],
        [cx + 0.032, 0.715, 0.24],
        [cx - 0.032, 0.715, 0.24],
        Face.Pane,
        LAMP
      );
      m.tri([cx - 0.075, 0.73, 0.25], [cx + 0.075, 0.73, 0.25], [cx, 0.81, 0.25], Face.Stone, TRIM);
      m.quad(
        [cx, 0.81, 0.25],
        [cx + 0.075, 0.73, 0.25],
        [cx + 0.075, 0.73, 0.04],
        [cx, 0.81, 0.04],
        Face.Tile,
        SLATE
      );
      m.quad(
        [cx - 0.075, 0.73, 0.25],
        [cx, 0.81, 0.25],
        [cx, 0.81, 0.04],
        [cx - 0.075, 0.73, 0.04],
        Face.Tile,
        SLATE
      );
    }
    // The middle bay comes forward, with the door in it and a gable over.
    m.box(-0.06, 0.2, 0, 0.6, D, D + 0.07, Face.Plaster, TRIM);
    for (const cx of [-0.05, 0.19])
      m.box(cx - 0.018, cx + 0.018, 0, 0.6, D + 0.07, D + 0.088, Face.Stone, TRIM);
    m.tri([-0.1, 0.6, D + 0.09], [0.24, 0.6, D + 0.09], [0.07, 0.76, D + 0.09], Face.Stone, TRIM);
    m.quad(
      [0.07, 0.76, D + 0.09],
      [0.24, 0.6, D + 0.09],
      [0.24, 0.6, 0.1],
      [0.07, 0.76, 0.1],
      Face.Tile,
      SLATE
    );
    m.quad(
      [-0.1, 0.6, D + 0.09],
      [0.07, 0.76, D + 0.09],
      [0.07, 0.76, 0.1],
      [-0.1, 0.6, 0.1],
      Face.Tile,
      SLATE
    );
    m.quad(
      [0.015, 0.03, D + 0.075],
      [0.125, 0.03, D + 0.075],
      [0.125, 0.24, D + 0.075],
      [0.015, 0.24, D + 0.075],
      Face.Stone,
      DOOR
    );
    m.quad(
      [0.025, 0.2, D + 0.078],
      [0.115, 0.2, D + 0.078],
      [0.115, 0.235, D + 0.078],
      [0.025, 0.235, D + 0.078],
      Face.Pane,
      LAMP
    );
    window(0.07, 0.43, 0.05, 0.085, D + 0.07, true);

    // The tower on its left, and its hat.
    const tx = -0.62;
    const tz = 0.13;
    m.drum(tx, tz, 0, 1.12, 0.215, 0.2, 14, Face.Plaster, [0.88, 0.73, 0.5]);
    m.drum(tx, tz, 0, 0.06, 0.235, 0.235, 14, Face.Stone, [0.58, 0.46, 0.32]);
    for (const y of [0.56, 0.85]) m.drum(tx, tz, y, y + 0.022, 0.222, 0.222, 14, Face.Stone, TRIM);
    m.drum(tx, tz, 1.07, 1.13, 0.205, 0.25, 14, Face.Stone, TRIM);
    m.drum(tx, tz, 1.13, 1.2, 0.262, 0.2, 14, Face.Tile, SLATE);
    m.drum(tx, tz, 1.2, 1.78, 0.2, 0, 14, Face.Tile, SLATE);
    m.drum(tx, tz, 1.76, 1.9, 0.008, 0.004, 5, Face.Stone, [0.9, 0.66, 0.24]);
    for (const [cy, h] of [
      [0.24, 0.07],
      [0.45, 0.06],
      [0.7, 0.07],
      [0.98, 0.055],
    ])
      window(tx, cy, 0.036, h, tz + 0.208);

    // The low wing on its right, with the arches the barrels go in by.
    m.box(0.92, 1.52, 0, 0.38, -0.2, 0.2, Face.Plaster, [0.8, 0.64, 0.42]);
    m.box(0.92, 1.54, 0.36, 0.385, -0.22, 0.224, Face.Stone, TRIM);
    m.roof(0.9, 1.56, 0.385, 0.6, -0.24, 0.24, 0.12, SLATE, WALL);
    for (const cx of [1.06, 1.24, 1.42]) {
      m.quad(
        [cx - 0.062, 0.03, 0.205],
        [cx + 0.062, 0.03, 0.205],
        [cx + 0.062, 0.25, 0.205],
        [cx - 0.062, 0.25, 0.205],
        Face.Stone,
        TRIM
      );
      m.quad(
        [cx - 0.048, 0.03, 0.21],
        [cx + 0.048, 0.03, 0.21],
        [cx + 0.048, 0.23, 0.21],
        [cx - 0.048, 0.23, 0.21],
        Face.Pane,
        [0.8, 0.4, 0.12]
      );
    }

    for (const cx of [-0.12, 0.42]) {
      m.box(cx - 0.045, cx + 0.045, 0.7, 1.06, -0.1, 0, Face.Stone, [0.56, 0.34, 0.22]);
      m.box(cx - 0.058, cx + 0.058, 1.04, 1.07, -0.113, 0.013, Face.Stone, TRIM);
    }
  }
}

const HOUSE_VERTEX = /* glsl */ `
attribute vec3 aTone;
attribute vec4 aFace;
attribute vec3 aFoot;
varying vec3 vNormal;
varying vec3 vTone;
varying vec4 vFace;
varying vec3 vAt;
varying vec3 vFoot;
varying float vHigh;
${LIE}
void main(){
  float keep = stays(aFoot.xz, 5.0);
  vec3 at = vec3(mix(aFoot.x, position.x, keep), lie(aFoot.xz, aFoot.y) + position.y * keep, mix(aFoot.z, position.z, keep));
  vNormal = normal;
  vTone = aTone;
  vFace = aFace;
  vAt = at;
  vFoot = aFoot;
  vHigh = position.y;
  gl_Position = keep < 0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;

const HOUSE_FRAGMENT = /* glsl */ `
uniform sampler2D tShade;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vTone;
varying vec4 vFace;
varying vec3 vAt;
varying vec3 vFoot;
varying float vHigh;
${SKY_NOISE}
${LIT}
void main(){
  vec3 n = normalize(vNormal);
  float kind = vFace.z;
  bool great = abs(vFace.w - 0.5) < 0.001;
  // The château is some three times the size of everything else, and is built in
  // units of its own.
  vec2 uv = vFace.xy * (great ? 6.0 : 2.4);
  float fine = clamp(1.4 - max(fwidth(uv.x), fwidth(uv.y)) * 5.0, 0.0, 1.0);
  float coarse = ring(uv * vec2(3.0, 5.0) + 20.0, 512.0) * 0.6 + ring(uv * vec2(9.0, 13.0) + 70.0, 512.0) * 0.4;
  vec3 c = vTone;
  float glow = 0.0;
  vec3 lamp = vec3(1.0, 0.60, 0.20);
  float hot = 1.0;

  if (kind < 0.5) {
    c *= mix(1.0, 0.72 + 0.5 * coarse, 0.4 + 0.6 * fine);
    if (!great) {
      // A village house has two windows and a door, and they are all one brush.
      vec2 cell = vec2(vFace.x / 0.17, vFace.y / 0.45);
      vec2 w = abs(fract(vec2(cell.x, 0.0)) - 0.5);
      float pane = step(w.x, 0.20) * step(0.66, cell.y) * step(cell.y, 0.90);
      float on = step(0.42, hash21(vec2(floor(cell.x), vFace.w * 91.0)));
      c = mix(c, vec3(0.06, 0.07, 0.09), pane * 0.85);
      glow = pane * on * 0.9;
    } else {
      // Lime wash put on with a wide brush, a few summers ago: it has run under
      // the eaves and worn at the foot, and there is a vine up the corner.
      float wash = ring(vec2(vAt.x * 3.1 + vAt.z * 2.3 + 40.0, vHigh * 9.0 + 10.0), 512.0) * 0.55
                 + ring(vec2(vAt.x * 9.0 + vAt.z * 7.0 + 90.0, vHigh * 2.6 + 30.0), 512.0) * 0.45;
      c *= 0.70 + 0.52 * wash;
      c = mix(c, c * vec3(0.80, 0.60, 0.44), smoothstep(0.62, 0.95, wash) * 0.5);
      c *= 1.0 - 0.34 * smoothstep(0.55, 0.0, vHigh);
      float local = vHigh / 4.2;
      c *= 1.0 - 0.45 * smoothstep(0.45, 0.535, local) * step(local, 0.56);
      float leafy = ring(vec2(vAt.x * 4.0 + 7.0, vHigh * 4.0), 512.0) * 0.5 + ring(vec2(vAt.x * 11.0 + 3.0, vHigh * 11.0), 512.0) * 0.5;
      float climbs = smoothstep(2.9, 0.4, vHigh + abs(vAt.x - vFoot.x - 3.65) * 2.6) * step(0.3, n.z);
      float ivy = smoothstep(0.52, 0.60, leafy * 0.8 + climbs * 0.55 - 0.16) * step(0.05, climbs);
      c = mix(c, mix(vec3(0.030, 0.075, 0.026), vec3(0.24, 0.10, 0.03), smoothstep(0.45, 0.8, leafy)) * (0.5 + leafy), ivy);
    }
  } else if (kind < 1.5) {
    float course = fract(vFace.y * (great ? 34.0 : 15.0));
    c *= mix(1.0, 0.66 + 0.55 * course, fine) * (0.72 + 0.56 * coarse);
  } else if (kind < 2.5) {
    // Small panes, and somebody's lamp behind them.
    glow = 1.15 * (0.75 + 0.35 * coarse);
    // Near to, a lit window is a room and not a lamp: darker toward its ceiling,
    // and the light in some of them comes and goes, as somebody passes.
    float room = hash21(floor(vec2(vAt.x * 1.3, vHigh * 0.8)) + 3.0);
    float passing = smoothstep(0.86, 1.0, sin(uTime * (0.16 + 0.2 * room) + room * 40.0));
    float close = great ? smoothstep(62.0, 26.0, distance(cameraPosition, vAt)) : 0.0;
    hot = mix(1.0, (0.42 + 0.24 * room) * (1.0 - 0.45 * passing), close);
    lamp = mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.80, 0.46), coarse);
    vec2 pane = abs(fract(vec2(vFace.x / 0.042, vFace.y / 0.05)) - 0.5);
    float lead = max(smoothstep(0.40, 0.47, pane.x), smoothstep(0.42, 0.48, pane.y)) * fine;
    glow *= 1.0 - 0.75 * lead;
    c = vec3(0.05, 0.065, 0.085) + uSkyLight * 0.3;
  } else if (kind < 3.5) {
    c *= mix(1.0, 0.78 + 0.4 * coarse, fine);
  } else {
    vec2 cell = abs(fract(vFace.xy * vec2(7.0, 5.0)) - 0.5);
    c = c * 0.5 + uSkyLight * 0.35 + vec3(0.5) * step(0.45, max(cell.x, cell.y)) * 0.06;
  }

  float sun = great ? 1.0 : mix(0.5, 1.0, texture2D(tShade, onCanvas(vFoot.xz)).g);
  vec3 light = lightOn(n, sun, 0.6 + 0.4 * smoothstep(0.0, 0.3, vHigh));
  // What the lawn and the village throw back at a wall the sun is behind.
  light += uLampLight * vec3(0.34, 0.29, 0.20) * (0.75 - 0.25 * n.y);
  vec3 lit = c * light * (great ? 0.74 : 0.95);

  // The stones keep a little warmth of their own lamps.
  if (great) lit += c * vec3(1.0, 0.55, 0.22) * uLamps * (0.10 + 0.22 * exp(-vHigh * 0.9)) * (kind < 2.5 && kind > 1.5 ? 0.0 : 1.0);
  lit = mix(lit, lamp * (0.28 + 1.05 * uLamps) * hot, glow * (0.30 + 0.70 * uLamps));
  gl_FragColor = vec4(finish(lit, vAt), 1.0);
}
`;

const MILL_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec2 uFrame;
attribute vec3 aAt;
attribute vec2 aPart;
varying vec3 vAt;
varying float vShade;
${LIE}
void main(){
  float keep = stays(aAt.xz, 7.0);
  vec3 foot = vec3(aAt.x, lie(aAt.xz, aAt.y), aAt.z);
  float tall = 5.6 * keep;
  vec3 hub = foot + vec3(0.0, tall, 0.0);
  float reach = distance(cameraPosition, hub);
  float pixel = reach * 2.0 / (projectionMatrix[1][1] * uFrame.y);
  vec3 p;
  if (aPart.x < 0.5) {
    float w = max(mix(0.10, 0.055, position.y), pixel * 0.55);
    p = foot + vec3(position.x * w, position.y * tall, 0.0);
    vShade = 0.75 + 0.25 * position.x;
  } else if (aPart.x < 1.5) {
    float w = max(0.12, pixel * 0.7);
    p = hub + vec3(position.x * w, (position.y - 0.5) * 2.0 * w, 0.1);
    vShade = 0.9;
  } else {
    float turn = uTime * (0.75 + aPart.y * 0.3) + aPart.y * 6.0 + aPart.x * 2.0943951;
    vec2 along = vec2(cos(turn), sin(turn));
    float w = max(0.085 * (1.0 - position.y * 0.75), pixel * 0.45);
    vec2 q = along * position.y * 3.0 * keep + vec2(-along.y, along.x) * position.x * w;
    p = hub + vec3(q.x * 0.94, q.y, 0.16 + q.x * 0.34);
    vShade = 0.95;
  }
  vAt = foot;
  gl_Position = keep < 0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const MILL_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying float vShade;
${LIT}
void main(){
  vec3 light = lightOn(normalize(vec3(0.0, 0.4, 1.0)), 0.8, 1.0) + uLampLight * 0.25;
  gl_FragColor = vec4(finish(vec3(0.86, 0.84, 0.80) * light * 1.2 * vShade + uMist * 0.15, vAt), 1.0);
}
`;
