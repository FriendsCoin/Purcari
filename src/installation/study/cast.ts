/** Everyone and everything a play can call on: animals, birds, what they eat, what helps them. */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Species } from '../data';
import { beast, type BeastName } from './beasts';
import type { Glow } from './coat';
import { fowl, spreadWings, type Fowl, type Wing } from './fowl';
import {
  barkMaterial,
  box,
  chances,
  hedge,
  leafMaterial,
  leafShape,
  lump,
  stonePile,
  type Living,
  type Plot,
  type PlotPlan,
} from './plot';
import { poseBeast, poseBird, perch, stand, type BeastPose, type BirdPose } from './poses';
import { buildRig, type Finish, type Rig } from './rig';
import { sculpt, type P3, type Piece } from './sculpt';
import { ink, mottle, over, step } from './ink';

export interface Shot {
  /** What is in the middle, m. */
  at: P3;
  /** How much has to be seen across, m. */
  wide: number;
  turn: number;
  rise: number;
}

export interface Beast {
  rig: Rig;
  root: Group;
  /** The shot that shows it whole when it stands at a place, a long tail left out. */
  whole(x: number, y: number, z: number, room?: number): Shot;
  pose(p: BeastPose): void;
}
export interface Bird {
  rig: Rig;
  fowl: Fowl;
  root: Group;
  /** From the bill to the tail, the longest tails cut short, and to the top of the head, m. */
  long: number;
  top: number;
  /** The shot that shows it whole when it stands at a place. */
  whole(x: number, y: number, z: number, room?: number): Shot;
  pose(p: BirdPose): void;
}
export interface Flyer {
  rig: Rig;
  fowl: Fowl;
  root: Group;
  wings: [Wing, Wing];
}

/** Bits thrown up: they fly, fall and lie. */
export class Spray {
  readonly mesh: InstancedMesh;
  private readonly seeds: number[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  constructor(
    private readonly many: number,
    colour: string,
    private readonly size: number,
    private readonly floor: (x: number, z: number) => number
  ) {
    const r = chances(many);
    this.seeds = Array.from({ length: many * 6 }, r);
    this.mesh = new InstancedMesh(
      lump(2, 0.5),
      new MeshStandardMaterial({ color: colour, roughness: 1 }),
      many
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.set(-1, [0, 0, 0], [0, 0, 0]);
  }
  /** Where they are `t` seconds after leaving `from` along `way`; each leaves a little later, over `over_` seconds. */
  set(t: number, from: P3, way: P3, wide = 0.6, over_ = 0.5) {
    const { m, q, p, s } = this;
    for (let i = 0; i < this.many; i += 1) {
      const [a, b, c, d, e, f] = this.seeds.slice(i * 6, i * 6 + 6);
      const age = t - d * over_;
      if (age < 0 || age > 6) {
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        continue;
      }
      const speed = 0.55 + 0.75 * e;
      const vx = way[0] * speed + (a - 0.5) * wide;
      const vy = way[1] * speed + b * wide * 0.5;
      const vz = way[2] * speed + (c - 0.5) * wide;
      p.set(from[0] + vx * age, from[1] + vy * age - 4.9 * age * age, from[2] + vz * age);
      const low = this.floor(p.x, p.z) + this.size * 0.3;
      if (p.y < low && vy - 9.8 * age < 0) {
        // Where it came down.
        const h = from[1] - low;
        const land = (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * h))) / 9.8;
        p.set(from[0] + vx * land, low, from[2] + vz * land);
        p.y = this.floor(p.x, p.z) + this.size * 0.3;
        q.identity();
      } else q.setFromAxisAngle(s.set(a - 0.5, b, c - 0.5).normalize(), age * 14);
      const big = this.size * (0.4 + f) * step(6, 4.5, age);
      this.mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(big)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Lights in the air: dust, sparks, midges. */
export class Motes {
  readonly points: Points;
  readonly at: Float32Array;
  readonly power: Float32Array;
  constructor(many: number, size: number, colour: string, glow = true) {
    const g = new BufferGeometry();
    this.at = new Float32Array(many * 3);
    this.power = new Float32Array(many).fill(1);
    g.setAttribute('position', new BufferAttribute(this.at, 3));
    g.setAttribute('aPower', new BufferAttribute(this.power, 1));
    this.points = new Points(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        ...(glow ? { blending: AdditiveBlending } : {}),
        uniforms: {
          uSize: { value: size },
          uHue: { value: new Color(colour) },
          uHigh: { value: 900 },
        },
        vertexShader: `attribute float aPower; uniform float uSize, uHigh; varying float vPower;
          void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v;
            float px = uSize * projectionMatrix[1][1] * uHigh * 0.5 / max(-v.z, 0.01);
            vPower = aPower * min(1.0, px * px / 2.5); gl_PointSize = aPower > 0.001 ? max(px, 1.5) : 0.0; }`,
        fragmentShader: `uniform vec3 uHue; varying float vPower;
          void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d) * vPower; if (a < 0.004) discard; gl_FragColor = vec4(uHue, a); }`,
      })
    );
    this.points.frustumCulled = false;
  }
  update() {
    this.points.geometry.getAttribute('position').needsUpdate = true;
    this.points.geometry.getAttribute('aPower').needsUpdate = true;
  }
}

const tube = (
  points: P3[],
  r: (t: number) => number,
  colour: (t: number, up: number) => string,
  rough = 0.5
): Mesh => {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  const [S, K] = [40, 10];
  const g = new TubeGeometry(curve, S, 1, K);
  const at = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const hue = new Float32Array(at.count * 3);
  const c = new Color();
  for (let i = 0; i < at.count; i += 1) {
    const t = Math.floor(i / (K + 1)) / S;
    const w = r(t);
    at.setXYZ(
      i,
      at.getX(i) + n.getX(i) * (w - 1),
      at.getY(i) + n.getY(i) * (w - 1),
      at.getZ(i) + n.getZ(i) * (w - 1)
    );
    c.set(colour(t, n.getY(i))).toArray(hue, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(hue, 3));
  g.computeVertexNormals();
  const mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: rough }));
  mesh.castShadow = true;
  return mesh;
};
const round = (t: number, tip = 0.12) =>
  Math.sqrt(Math.max(0, 1 - ((2 * t - 1) ** 2) ** 3)) * (1 - tip) + 0.02;

/** A chafer's grub, curled like a letter C. */
export function grub(size = 0.03): Mesh {
  const line = Array.from({ length: 9 }, (_, i): P3 => {
    const a = 0.6 + (i / 8) * 4.1;
    return [Math.cos(a) * size * 0.5, Math.sin(a) * size * 0.5, 0];
  });
  return tube(
    line,
    t => size * 0.24 * round(t) * (1 + 0.07 * Math.sin(t * 60)) * (0.8 + 0.4 * t),
    t => (t < 0.1 ? '#8a4a1c' : t > 0.8 ? '#8d8a80' : '#efe6cf'),
    0.35
  );
}
export function worm(long = 0.12): Mesh {
  const line = Array.from(
    { length: 8 },
    (_, i): P3 => [
      (i / 7 - 0.5) * long,
      Math.sin(i * 1.5) * long * 0.1,
      Math.cos(i * 1.2) * long * 0.05,
    ]
  );
  return tube(
    line,
    t => long * 0.026 * round(t, 0) * (1 + 0.06 * Math.sin(t * 190)),
    t => (t > 0.28 && t < 0.38 ? '#c98672' : '#a85f52'),
    0.25
  );
}

/** A caterpillar that goes by arching its back. */
export function caterpillar(size = 0.028) {
  const group = new Group();
  const green = new MeshStandardMaterial({ color: '#a9c24a', roughness: 0.45 });
  const pale = new MeshStandardMaterial({ color: '#d8dd8a', roughness: 0.45 });
  const brown = new MeshStandardMaterial({ color: '#6d3c18', roughness: 0.35 });
  const ball = new SphereGeometry(1, 14, 10);
  const beads = Array.from({ length: 10 }, (_, i) => {
    const m = new Mesh(ball, i === 9 ? brown : i % 2 ? green : pale);
    m.scale
      .set(size * 0.085, size * 0.085, size * 0.085)
      .multiplyScalar(i === 9 ? 0.95 : 1 + 0.12 * Math.sin((i / 9) * Math.PI));
    m.castShadow = true;
    group.add(m);
    return m;
  });
  return {
    group,
    /** `arch` 0 stretched, 1 a loop. */
    step(arch: number) {
      beads.forEach((b, i) => {
        const t = i / 9;
        b.position.set(
          (t - 0.5) * size * (1 - 0.35 * arch),
          Math.sin(t * Math.PI) * size * 0.42 * arch + size * 0.08,
          0
        );
      });
    },
  };
}

/** What a vineyard can give them. */
export type Aid =
  | 'box'
  | 'perch'
  | 'stones'
  | 'flowers'
  | 'hedge'
  | 'guards'
  | 'fence'
  | 'water'
  | 'sward'
  | 'snag'
  | 'reeds'
  | 'none';
/** Where each stands when a play does not say. */
const SPOT: Record<Aid, [number, number]> = {
  box: [0.1, -0.55],
  perch: [0.1, -0.55],
  stones: [-0.1, -0.75],
  flowers: [0.05, -0.5],
  sward: [0.05, -0.5],
  hedge: [0.05, -0.92],
  guards: [0.5, 0.3],
  fence: [0, 0.34],
  water: [0.05, 0.12],
  snag: [0.1, -0.6],
  reeds: [0.3, -0.85],
  none: [0, 0],
};

/** An old dead stem, left standing. */
export function snag(
  x: number,
  z: number,
  tall: number,
  foot: number,
  glow: Glow
): { mesh: Mesh; side(y: number): number } {
  const r = chances(11);
  const pieces: Piece[] = [];
  let p: P3 = [x, foot - 0.1, z];
  for (let i = 0; i < 6; i += 1) {
    const q: P3 = [x + (r() - 0.5) * 0.05, foot + (tall * (i + 1)) / 6, z + (r() - 0.5) * 0.04];
    pieces.push({ bone: 0, a: p, b: q, ra: 0.092 - 0.006 * i, rb: 0.086 - 0.006 * i, part: 0 });
    p = q;
  }
  pieces.push({
    bone: 0,
    a: [x + 0.02, foot + tall * 0.72, z],
    b: [x + 0.3, foot + tall * 0.94, z - 0.05],
    ra: 0.036,
    rb: 0.018,
    part: 0,
  });
  const [dark, pale] = [ink('#33281f'), ink('#94806a')];
  const clay = sculpt(pieces, 0.014, 0.05, (s, o) => {
    const plate =
      mottle(s.x * 34, s.y * 7, s.z * 34) * 0.55 + mottle(s.x * 80, s.y * 20, s.z * 80) * 0.45;
    [o.r, o.g, o.b] = [dark.r, dark.g, dark.b];
    over(o, pale, step(-0.25, 0.5, plate));
  });
  const mesh = new Mesh(clay.geometry, barkMaterial(glow));
  const skin = clay.geometry.getAttribute('position');
  /** Where its left side is at a height. */
  const side = (y: number) => {
    let left = x;
    for (let i = 0; i < skin.count; i += 1)
      if (Math.abs(skin.getY(i) - y) < 0.02 && Math.abs(skin.getZ(i) - z) < 0.03)
        left = Math.min(left, skin.getX(i));
    return left;
  };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, side };
}

export class Cast {
  readonly tools: Array<{ dispose(): void }> = [];
  /** How much of what helps is out of the ground, 0–1. */
  readonly show = { value: 0 };
  constructor(
    readonly scene: Scene,
    readonly plot: Plot,
    readonly plan: PlotPlan,
    readonly live: Living,
    readonly glow: Glow,
    readonly finish: Finish,
    private readonly helps: Aid = 'none'
  ) {}
  height = (x: number, z: number) => this.plot.height(x, z);

  beast(name: BeastName, finish = this.finish): Beast {
    const rig = buildRig(name, beast(name), this.glow, finish);
    this.tools.push(rig);
    const root = new Group();
    root.add(rig.group);
    this.scene.add(root);
    const { front, top } = rig.reach;
    const back = Math.max(rig.reach.back, -front * 1.3);
    const me: Beast = {
      rig,
      root,
      pose: p => poseBeast(rig, p),
      whole: (x, y, z, room = 1) => ({
        at: [x + (front + back) / 2, y + top * 0.5, z],
        wide: Math.max((front - back) * 1.12, top * 1.95) * room,
        turn: 0.42,
        rise: 0.1,
      }),
    };
    me.pose(stand());
    return me;
  }
  bird(species: Pick<Species, 'sci'>, scale = 1): Bird {
    const f = fowl(species, false);
    const rig = buildRig(species.sci, f.plan, this.glow, {
      ...this.finish,
      shells: Math.ceil(this.finish.shells * 0.6),
    });
    this.tools.push(rig);
    const root = new Group();
    root.add(rig.group);
    root.scale.setScalar(scale);
    this.scene.add(root);
    const front = Math.max(rig.reach.front, f.bill[0]);
    const back = Math.max(rig.reach.back, -f.girth * 4.6);
    const [long, top] = [
      (front - back) * scale,
      Math.max(rig.reach.top, f.head[1] + f.headR) * scale,
    ];
    const me: Bird = {
      rig,
      fowl: f,
      root,
      long,
      top,
      pose: p => poseBird(rig, p),
      whole: (x, y, z, room = 1) => ({
        at: [x + ((front + back) / 2) * scale, y + top * 0.5, z],
        wide: Math.max(long * 1.3, top * 2.05) * room,
        turn: 0.42,
        rise: 0.1,
      }),
    };
    me.pose(perch());
    return me;
  }
  flyer(species: Pick<Species, 'sci'>): Flyer {
    const f = fowl(species, true);
    const rig = buildRig(`${species.sci}/f`, f.plan, this.glow, {
      ...this.finish,
      shells: Math.ceil(this.finish.shells * 0.5),
    });
    const { wings, dispose } = spreadWings(f);
    wings.forEach((w, k) => {
      w.arm.position.set(f.girth * 0.85, f.girth * 0.42, (k ? -1 : 1) * f.girth * 0.5);
      rig.bones[0].add(w.arm);
    });
    this.tools.push(rig, { dispose });
    const root = new Group();
    root.add(rig.group);
    this.scene.add(root);
    return { rig, fowl: f, root, wings };
  }
  spray(many: number, colour: string, size: number): Spray {
    const s = new Spray(many, colour, size, this.height);
    this.scene.add(s.mesh);
    return s;
  }
  motes(many: number, size: number, colour: string, glowing = true): Motes {
    const m = new Motes(many, size, colour, glowing);
    this.scene.add(m.points);
    return m;
  }
  /** A twig to sit on, from one place to another. */
  twig(from: P3, to: P3, r = 0.006): CatmullRomCurve3 {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const mid = a
      .clone()
      .lerp(b, 0.5)
      .add(new Vector3(0, -0.012, 0.004));
    const curve = new CatmullRomCurve3([a, mid, b]);
    const mesh = new Mesh(
      new TubeGeometry(curve, 30, r, 8),
      new MeshStandardMaterial({ color: '#7a5532', roughness: 0.8 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return curve;
  }
  /** A leaf near enough to read: it can be eaten into. */
  leaf(at: P3, size: number, turn: P3, eaten: { value: number }, stem?: P3): Mesh {
    const mesh = new Mesh(leafShape(9), leafMaterial(this.live, this.glow, { uEaten: eaten }));
    mesh.position.set(...at);
    mesh.scale.setScalar(size);
    mesh.rotation.set(...turn);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (stem) {
      // Its stalk, from the twig to where the ribs meet.
      const foot = new Vector3(...stem);
      const seat = mesh.position.clone();
      const mid = foot
        .clone()
        .lerp(seat, 0.5)
        .add(new Vector3(0, 0.18 * foot.distanceTo(seat), 0.004));
      const g = new TubeGeometry(
        new CatmullRomCurve3([foot, mid, seat]),
        16,
        Math.max(0.0011, size * 0.022),
        7
      );
      const stalk = new Mesh(g, new MeshStandardMaterial({ color: '#8f7a3c', roughness: 0.6 }));
      stalk.castShadow = true;
      this.scene.add(stalk);
    }
    return mesh;
  }

  /** What helps this one: `x` and `z` move only what stands on one foot. */
  help(x?: number, z?: number) {
    const [sx, sz] = SPOT[this.helps];
    const slim = this.helps === 'box' || this.helps === 'perch' || this.helps === 'snag';
    return this.aid(this.helps, slim ? (x ?? sx) : sx, slim ? (z ?? sz) : sz);
  }

  /** It waits under the ground until it is shown. */
  aid(kind: Aid, x: number, z: number): { group: Group; grow(k: number): void } {
    const group = new Group();
    const y = this.height(x, z);
    const solid = (g: BufferGeometry, colour: string, rough = 0.9) => {
      const m = new Mesh(g, new MeshStandardMaterial({ color: colour, roughness: rough }));
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    if (kind === 'box' || kind === 'perch') {
      const tall = kind === 'perch' ? 2.35 : 1.85;
      solid(new CylinderGeometry(0.022, 0.026, tall, 10), '#7a6850').position.set(
        x,
        y + tall / 2,
        z
      );
      if (kind === 'perch') {
        const bar = solid(new CylinderGeometry(0.018, 0.018, 0.5, 10), '#7a6850');
        bar.rotation.z = Math.PI / 2;
        bar.position.set(x, y + tall, z);
      } else {
        const b = box(0.2, 0.3, 0.18, '#8a6a48');
        b.position.set(x, y + tall - 0.06, z + 0.09);
        const roof = box(0.26, 0.022, 0.27, '#5f4630');
        roof.position.set(x, y + tall + 0.11, z + 0.11);
        roof.rotation.x = 0.16;
        const hole = solid(new CylinderGeometry(0.03, 0.03, 0.01, 24), '#080605', 1);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(x, y + tall - 0.01, z + 0.182);
        group.add(b, roof);
      }
    } else if (kind === 'snag') group.add(snag(x, z, 2.0, y, this.glow).mesh);
    else if (kind === 'stones') group.add(stonePile(x, z, this.plan.lie, 0.8));
    else if (kind === 'hedge')
      group.add(hedge(this.plan, this.live, this.glow, x - 1, x + 1, z, 1.0));
    else if (kind === 'guards') {
      solid(new CylinderGeometry(0.006, 0.008, 0.7, 8), '#7a5532').position.set(x, y + 0.35, z);
      const sleeve = solid(new CylinderGeometry(0.055, 0.055, 0.55, 20, 1, true), '#cfe0c4', 0.35);
      sleeve.castShadow = false;
      Object.assign(sleeve.material, { transparent: true, opacity: 0.42, side: DoubleSide });
      sleeve.position.set(x, y + 0.27, z);
      const green = leafMaterial(this.live, this.glow);
      const shape = leafShape(3);
      for (let i = 0; i < 9; i += 1) {
        const l = new Mesh(shape, green);
        l.position.set(x + 0.02 * Math.sin(i * 2), y + 0.5 + i * 0.026, z + 0.02);
        l.rotation.set(-0.5, i * 1.9, i % 2 ? 2 : -2);
        l.scale.setScalar(0.06);
        l.castShadow = true;
        group.add(l);
      }
    } else if (kind === 'fence') {
      // Two wires, too low for a man to mind and just right for a snout.
      for (let i = 0; i < 6; i += 1) {
        const px = x - 2.1 + i * 0.84;
        const py = this.height(px, z);
        solid(new CylinderGeometry(0.008, 0.008, 0.62, 8), '#e8e4d8', 0.6).position.set(
          px,
          py + 0.31,
          z
        );
        for (const h of [0.25, 0.5])
          solid(new CylinderGeometry(0.014, 0.014, 0.03, 10), '#20242a', 0.4).position.set(
            px,
            py + h,
            z + 0.004
          );
      }
      for (const h of [0.25, 0.5]) {
        const line = Array.from(
          { length: 6 },
          (_, i) =>
            new Vector3(x - 2.1 + i * 0.84, this.height(x - 2.1 + i * 0.84, z) + h, z + 0.012)
        );
        const wire = solid(
          new TubeGeometry(new CatmullRomCurve3(line), 60, 0.0028, 6),
          '#f0b030',
          0.5
        );
        wire.castShadow = false;
      }
    } else if (kind === 'water') {
      // A puddle in clay.
      const mud = solid(lump(5, 0.12), '#5a3d26', 0.7);
      mud.scale.set(0.46, 0.05, 0.27);
      mud.position.set(x, y - 0.006, z);
      const pool = solid(new CylinderGeometry(1, 1, 1, 40), '#22323a', 0.04);
      pool.scale.set(0.35, 0.004, 0.19);
      pool.position.set(x, y + 0.038, z);
    } else if (kind !== 'none') {
      // Flowers, grass nobody has mown, reeds: stalks, and what they carry.
      const r = chances(kind.length);
      const looks = {
        flowers: {
          many: 170,
          tall: [0.2, 0.28],
          wide: 0.4,
          stem: '#5a7a2c',
          heads: ['#4a6fd0', '#f2ead8', '#d8402c', '#f0c234', '#b06ac0'],
          size: [0.011, 0.0055, 0.011],
          thick: 1,
        },
        sward: {
          many: 420,
          tall: [0.3, 0.34],
          wide: 0.5,
          stem: '#8a8a40',
          heads: ['#c9a354', '#d8c07c', '#a98a48', '#b8a05a'],
          size: [0.0038, 0.03, 0.0038],
          thick: 0.9,
        },
        reeds: {
          many: 170,
          tall: [1.0, 0.7],
          wide: 0.42,
          stem: '#7f8a48',
          heads: ['#4a2c18', '#5a3820'],
          size: [0.011, 0.07, 0.011],
          thick: 2.4,
        },
      }[kind];
      const n = Math.round(looks.many * Math.min(1, this.plan.sparse));
      const head = new InstancedMesh(
        new IcosahedronGeometry(1, 1),
        new MeshStandardMaterial({ roughness: 0.75 }),
        n
      );
      const stem = new InstancedMesh(
        new CylinderGeometry(0.0011, 0.0018, 1, 5),
        new MeshStandardMaterial({ color: looks.stem, roughness: 0.8 }),
        n
      );
      const [m, q, s, c, up] = [
        new Matrix4(),
        new Quaternion(),
        new Vector3(),
        new Color(),
        new Vector3(),
      ];
      for (let i = 0; i < n; i += 1) {
        const [fx, fz] = [x + (r() - 0.5) * 2.1, z + (r() - 0.5) * looks.wide];
        const h = looks.tall[0] + looks.tall[1] * r();
        const low = this.height(fx, fz);
        q.setFromAxisAngle(s.set(r() - 0.5, 0, r() - 0.5).normalize(), 0.16 * r());
        up.set(0, 1, 0).applyQuaternion(q);
        stem.setMatrixAt(
          i,
          m.compose(
            new Vector3(fx, low, fz).addScaledVector(up, h / 2),
            q,
            s.set(looks.thick, h, looks.thick)
          )
        );
        const w = 0.7 + 0.6 * r();
        head.setMatrixAt(
          i,
          m.compose(
            new Vector3(fx, low, fz).addScaledVector(up, h),
            q,
            s.set(...(looks.size as P3)).multiplyScalar(w)
          )
        );
        head.setColorAt(i, c.set(looks.heads[Math.floor(r() * looks.heads.length)]));
      }
      head.castShadow = true;
      stem.castShadow = true;
      head.frustumCulled = false;
      stem.frustumCulled = false;
      group.add(head, stem);
    }
    this.scene.add(group);
    const seat = new Vector3(x, y, z);
    return {
      group,
      grow: k => {
        group.visible = k > 0.002;
        const s = Math.max(1e-3, k);
        group.scale.set(0.6 + 0.4 * s, s, 0.6 + 0.4 * s);
        group.position.set(
          seat.x * (1 - group.scale.x),
          seat.y * (1 - s),
          seat.z * (1 - group.scale.z)
        );
      },
    };
  }
}
