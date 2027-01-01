/**
 * «Мера»: an old vine held out over the lake, with the sun coming up behind it. Every
 * station has its bunch, every species recorded there is a berry: golden if it was mostly
 * heard, red if it was mostly photographed. A berry is drawn as what it is, a ball of
 * clear pulp in a skin: the dawn is seen through it upside down, its seeds are shadows in
 * it, and it stands in the light and the way of the berries next to it.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { CORDON, armAt } from '../bunches';
import type { Archive } from '../data';
import { BARE, harvest, mulberry32, type Berry, type Bunch } from '../layouts';
import { LAKE_MOON, type World } from '../world';
import { Choice } from './choice';
import { OUTSIDE } from './crystal';
import { hazeUniforms } from './haze';
import { leafBlade, sweep, waver, type Mould } from './vine';

const TAU = Math.PI * 2;
/** Where the sun is when one comes to the vine: what stands in its way is worked out once. */
const SUNWARD = new Vector3(0.17, 0.035, -0.985).normalize();
/** Square of a hanging bunch's own frequency, rad/s. */
const SWING = 7;

/** Everything that hangs leans with its bunch, which turns about the point it hangs by. */
const hangs = (row: number) => /* glsl */ `
  uniform vec4 uHang[${row}]; // how far a bunch leans, to the side and towards us
  vec3 hung(vec3 from, float bunch){
    vec2 lean = uHang[int(bunch + 0.5)].xy;
    from.xz -= lean * from.y;
    from.y *= 1.0 - 0.5 * dot(lean, lean);
    return from;
  }
`;
/** The vine comes into leaf and fruit from the near end to the far one. */
const RIPE = /* glsl */ `
  float ripe(float along, float seed){ return smoothstep(0.0, 0.3, uAmount * 1.72 - 0.9 * along - 0.5 * seed); }
`;
/** Air between the eye and a thing on the lake: the far end of the row is in the mist. */
const AIRY = /* glsl */ `
  vec3 airy(vec3 c, vec3 look){
    float far = length(look);
    return mix(c, haze(look / far) * 1.05, 0.62 * smoothstep(70.0, 290.0, far));
  }
  /** What the sun gives, in its own colour. */
  vec3 fireOf(){ return uGlow / max(max(uGlow.r, uGlow.g), 0.001) * daybreak(); }
`;

interface Wood {
  out: Mould;
  /** For what hangs: the point it hangs by, and the number of its bunch. */
  hang: number[];
}
const mould = (): Mould => ({ position: [], normal: [], carve: [], index: [] });
function cast({ out, hang }: Wood): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out.position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(out.normal), 3));
  g.setAttribute('aCarve', new BufferAttribute(new Float32Array(out.carve), 4));
  if (hang.length) g.setAttribute('aHang', new BufferAttribute(new Float32Array(hang), 4));
  g.setIndex(out.index);
  return g;
}

const NOWHERE = new Vector3(0, 1e4, 0);
const arm = (t: number) => new Vector3(...armAt(t));

/** The trunk out of the water, the arm along the wire, the posts it is tied to. */
function growWood(row: Bunch[], fine: boolean): { wood: BufferGeometry; canes: Vector3[][] } {
  const rnd = mulberry32(1827);
  const out = mould();
  const foot = arm(-0.3);
  const line = [
    new Vector3(foot.x + 2.6, -3, foot.z + 1.5),
    new Vector3(foot.x + 1.7, 6, foot.z + 0.6),
    new Vector3(foot.x + 2.9, 15, foot.z + 1.2),
    new Vector3(foot.x + 1.8, 24, foot.z + 0.2),
    new Vector3(foot.x + 1.2, 32, foot.z - 0.6),
  ];
  for (let i = 0; i <= 60; i += 1) {
    const t = -0.24 + (1.3 * i) / 60;
    // An arm is never straight: it has gone its own way from one tie to the next.
    line.push(
      arm(t).add(
        new Vector3(0, 0.34 * waver(i * 0.9), 0.4 * waver(i * 0.7 + 5)).multiplyScalar(
          Math.min(1, i / 4)
        )
      )
    );
  }
  const curve = new CatmullRomCurve3(line, false, 'centripetal');
  const rings = fine ? 620 : 300;
  const spine = curve.getSpacedPoints(rings);
  const spurs = row.map(m => m.x);
  sweep(
    out,
    spine,
    fine ? 20 : 10,
    i => {
      const s = i / rings;
      // Every year's pruning has left it thicker where a bunch hangs.
      const knot = spurs.reduce((n, x) => n + Math.exp(-(((spine[i].x - x) / 1.5) ** 2)), 0);
      return (1.25 - 0.85 * s) * (1 + 0.34 * Math.min(1, knot) + 0.1 * waver(i * 0.11));
    },
    i => Math.max(0, (36 - spine[i].x) / 142),
    () => 1.15,
    NOWHERE
  );
  // Posts grey from the weather, standing in the lake as they stood in the vineyard.
  for (const t of [0.168, 0.5, 0.835]) {
    const at = arm(t);
    const lean = (rnd() - 0.5) * 1.4;
    sweep(
      out,
      Array.from(
        { length: 9 },
        (_, k) => new Vector3(at.x + lean * (1 - k / 8), -2 + ((at.y + 5.4) * k) / 8, at.z - 1.15)
      ),
      fine ? 10 : 6,
      k => (k === 8 ? 0.3 : 0.52 - 0.012 * k),
      () => -1,
      () => 0.3,
      NOWHERE
    );
  }
  // Wires, tied from post to post.
  for (const [up, back] of [
    [3.1, -0.7],
    [-13.5, -0.7],
  ]) {
    const wire = Array.from({ length: 42 }, (_, k) => {
      const t = -0.3 + (1.45 * k) / 41;
      const [x, , z] = armAt(t);
      return new Vector3(x, CORDON.height + up - 0.25 * Math.sin(t * 9.4) ** 2, z + back);
    });
    sweep(
      out,
      wire,
      4,
      () => 0.055,
      () => -1,
      () => 0,
      NOWHERE
    );
  }
  // This summer's shoots go up from it and bend over under their leaves.
  const canes: Vector3[][] = [];
  const shoots = fine ? 9 : 6;
  for (let i = 0; i < shoots; i += 1) {
    const t = 0.05 + (0.93 * (i + 0.35 * rnd())) / shoots;
    const from = arm(t);
    // Close by they are kept low: the words of the menu go over them.
    const [way, tall] = [rnd() < 0.5 ? -1 : 1, (4.5 + rnd() * 3.5) * Math.min(1, 0.45 + 1.4 * t)];
    const cane = Array.from({ length: 12 }, (_, k) => {
      const s = k / 11;
      return from
        .clone()
        .add(
          new Vector3(
            way * (tall * 0.95 * s * s + 0.5 * Math.sin(s * 5)),
            tall * Math.sin(s * 2.1) ** 0.9,
            1.6 * (rnd() * 0.06 + Math.sin(s * 2 + i)) * s
          )
        );
    });
    canes.push(cane);
    sweep(
      out,
      cane,
      5,
      k => 0.17 * (1 - 0.72 * (k / 11)),
      () => t + 0.02,
      () => 0.2,
      NOWHERE
    );
  }
  // What a vine holds on by.
  const curls = fine ? 11 : 6;
  for (let i = 0; i < curls; i += 1) {
    const t = 0.02 + (0.96 * (i + 0.5 * rnd())) / curls;
    const from = arm(t);
    const [size, turns, way] = [1.5 + rnd(), 1.6 + rnd() * 1.3, rnd() < 0.5 ? -1 : 1];
    const steps = fine ? 44 : 24;
    const curl = Array.from({ length: steps }, (_, k) => {
      const s = k / (steps - 1);
      const a = s * turns * TAU;
      const r = size * 0.42 * (1 - 0.8 * s) * Math.min(1, s * 3);
      return from
        .clone()
        .add(
          new Vector3(
            way * (Math.sin(a) * r + size * 0.5 * s),
            -size * 2.1 * s - 0.5 + Math.cos(a) * r * 0.6,
            0.9 + Math.cos(a) * r * 0.5
          )
        );
    });
    sweep(
      out,
      curl,
      4,
      k => 0.075 * (1 - 0.6 * (k / steps)),
      () => t + 0.03,
      () => 0,
      NOWHERE
    );
  }
  return { wood: cast({ out, hang: [] }), canes };
}

/** What the berries hang on, and what is left of it where there are none. */
function growStalks(row: Bunch[], fine: boolean): BufferGeometry {
  const rnd = mulberry32(77);
  const green: Wood = { out: mould(), hang: [] };
  const draw = (m: number, line: Vector3[], around: number, girth: (k: number) => number) => {
    const { x, y, z } = row[m];
    const before = green.out.position.length / 3;
    sweep(
      green.out,
      line,
      around,
      girth,
      () => m / (row.length - 1),
      () => 0,
      NOWHERE
    );
    for (let i = before; i < green.out.position.length / 3; i += 1) green.hang.push(x, y, z, m);
  };
  row.forEach((m, k) => {
    const long = m.berries.length ? (m.y - m.tip) * 0.78 : BARE;
    const wind = (s: number) =>
      new Vector3(0.24 * Math.sin(s * 7 + k), -long * s, 0.2 * Math.sin(s * 5 + 2 * k));
    const steps = 14;
    draw(
      k,
      Array.from({ length: steps }, (_, i) => wind(i / (steps - 1))),
      fine ? 8 : 5,
      i => 0.24 - 0.16 * (i / steps) + 0.1 * Math.exp(-i * 1.2)
    );
    for (const b of m.berries) {
      const at = new Vector3(b.at[0] - m.x, b.at[1] - m.y, b.at[2] - m.z);
      const from = wind(Math.min(0.97, Math.max(0.1, (-at.y - b.r * 0.4) / long)));
      const to = at.clone().add(
        from
          .clone()
          .sub(at)
          .normalize()
          .multiplyScalar(b.r * 0.97)
      );
      const mid = from
        .clone()
        .lerp(to, 0.5)
        .add(new Vector3(0, 0.3, 0));
      draw(k, [from, mid, to], 4, i => (i === 2 ? 0.17 : 0.085));
    }
    if (m.berries.length) return;
    // The comb a bunch leaves behind when its berries are gone.
    const twigs = fine ? 15 : 10;
    for (let i = 0; i < twigs; i += 1) {
      const s = 0.2 + (0.78 * i) / (twigs - 1);
      const from = wind(s);
      const a = i * 2.39996 + k;
      const reach = (1.05 - 0.75 * s) * (1.5 + rnd() * 0.9);
      const to = from
        .clone()
        .add(new Vector3(Math.cos(a) * reach, -0.5 - 0.35 * reach, Math.sin(a) * reach));
      const mid = from
        .clone()
        .lerp(to, 0.55)
        .add(new Vector3(0, 0.28, 0));
      draw(k, [from, mid, to], 4, j => [0.1, 0.075, 0.13][j]);
    }
  });
  return cast(green);
}

/** Leaves: on the arm over the bunches, along the shoots, and never in front of the fruit. */
function growLeaves(row: Bunch[], canes: Vector3[][], fine: boolean): InstancedBufferGeometry {
  const rnd = mulberry32(3);
  const root: number[] = [];
  const rib: number[] = [];
  const cross: number[] = [];
  const leaf: number[] = [];
  const grow = (from: Vector3, size: number, along: number, way: number) => {
    // A leaf turns its face to the light and lets its tip hang.
    const m = new Vector3(way * (0.35 + rnd() * 0.75), -0.15 - rnd() * 0.85, (rnd() - 0.5) * 0.6);
    if (rnd() < 0.3) m.y = 0.35 + rnd() * 0.5;
    m.normalize();
    const n = new Vector3((rnd() - 0.5) * 1.5, (rnd() - 0.4) * 1.1, rnd() < 0.5 ? 1 : -1);
    const x = m.clone().cross(n).normalize();
    root.push(from.x, from.y, from.z, size);
    rib.push(m.x, m.y, m.z, along);
    cross.push(x.x, x.y, x.z, rnd());
    leaf.push(rnd(), 0.6 + rnd() * 0.8);
  };
  const each = fine ? 8 : 5;
  row.forEach((_, k) => {
    for (let i = 0; i < each; i += 1) {
      const t = (k + ((i + rnd()) / each - 0.5) * 0.94) / (row.length - 1);
      const from = arm(Math.max(-0.04, t)).add(
        new Vector3(0, 0.5 + rnd() * 2.6, (rnd() - 0.55) * 2.6)
      );
      grow(from, 2.5 + rnd() * 1.9, Math.max(0, t), rnd() < 0.5 ? -1 : 1);
    }
  });
  canes.forEach((cane, i) => {
    for (let k = 2; k < cane.length; k += fine ? 2 : 3)
      grow(
        cane[k].clone().add(new Vector3(0, 0.1, 0.25)),
        2.7 - 0.14 * k + rnd() * 0.5,
        (i + 0.5) / canes.length,
        k % 4 ? 1 : -1
      );
  });
  const g = leafBlade(fine, 0.72);
  g.setAttribute('aRoot', new InstancedBufferAttribute(new Float32Array(root), 4));
  g.setAttribute('aRib', new InstancedBufferAttribute(new Float32Array(rib), 4));
  g.setAttribute('aCross', new InstancedBufferAttribute(new Float32Array(cross), 4));
  g.setAttribute('aLeaf', new InstancedBufferAttribute(new Float32Array(leaf), 2));
  g.instanceCount = leaf.length / 2;
  return g;
}

/** Neighbours a berry is drawn with: what shades it and what is seen through it. */
const NEXT = 4;
/** Ways to look from a berry, spread evenly. */
const DIRECTIONS = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 48;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
});

/** How much of a ray from `at` goes through the other berries, in their own depths. */
function through(at: number[], dir: ArrayLike<number>, others: Berry[], own: number): number {
  let sum = 0;
  others.forEach((b, j) => {
    if (j === own) return;
    const to = [b.at[0] - at[0], b.at[1] - at[1], b.at[2] - at[2]];
    const along = to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2];
    if (along < 0) return;
    const off = to[0] ** 2 + to[1] ** 2 + to[2] ** 2 - along * along;
    if (off < b.r * b.r) sum += 2 * Math.sqrt(b.r * b.r - off);
  });
  return sum;
}

function growBerries(row: Bunch[], fine: boolean): InstancedBufferGeometry {
  const rnd = mulberry32(41);
  const spot: number[] = [];
  const hang: number[] = [];
  const berry: number[] = [];
  const open: number[] = [];
  const tip: number[] = [];
  const next: number[][] = Array.from({ length: NEXT }, () => []);
  const sun = SUNWARD.toArray();
  row.forEach((m, k) => {
    m.berries.forEach((b, i) => {
      const at = [b.at[0] - m.x, b.at[1] - m.y, b.at[2] - m.z];
      spot.push(...at, b.r);
      hang.push(m.x, m.y, m.z, k);
      // Light that came through a berry or two is still light, only deeper in colour.
      const seed = rnd();
      berry.push(
        b.species.id,
        b.seen / b.count,
        seed,
        Math.exp(-through(b.at, sun, m.berries, i) * 0.16)
      );
      // Which way out of the bunch is, and how much of the world is there.
      let clear = 0;
      const way = [0, 0, 0];
      for (const d of DIRECTIONS) {
        const free = Math.exp(-through(b.at, d, m.berries, i) * 0.55);
        clear += free / DIRECTIONS.length;
        for (let a = 0; a < 3; a += 1) way[a] += (d[a] * free * 2) / DIRECTIONS.length;
      }
      open.push(...way, clear);
      // The end of it that the flower was on, away from the stalk.
      const out = new Vector3(at[0], -0.45 * b.r - 0.35 * Math.hypot(at[0], at[2]), at[2]);
      out
        .add(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.9 * b.r))
        .normalize();
      tip.push(out.x, out.y, out.z);
      const near = m.berries
        .map((o, j) => ({ o, j, d: Math.hypot(...o.at.map((v, a) => v - b.at[a])) - o.r - b.r }))
        .filter(o => o.j !== i)
        .sort((p, q) => p.d - q.d)
        .slice(0, NEXT);
      for (let q = 0; q < NEXT; q += 1) {
        const o = near[q]?.o;
        next[q].push(
          ...(o ? o.at.map((v, a) => (v - b.at[a]) / b.r) : [0, 99, 0]),
          o ? o.r / b.r : 0.01
        );
      }
    });
  });
  const ball = new SphereGeometry(1, fine ? 36 : 22, fine ? 24 : 14);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', ball.getAttribute('position'));
  g.setIndex(ball.getIndex());
  g.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(spot), 4));
  g.setAttribute('aHang', new InstancedBufferAttribute(new Float32Array(hang), 4));
  g.setAttribute('aBerry', new InstancedBufferAttribute(new Float32Array(berry), 4));
  g.setAttribute('aOpen', new InstancedBufferAttribute(new Float32Array(open), 4));
  g.setAttribute('aTip', new InstancedBufferAttribute(new Float32Array(tip), 3));
  next.forEach((list, q) =>
    g.setAttribute(`aNext${q}`, new InstancedBufferAttribute(new Float32Array(list), 4))
  );
  g.instanceCount = berry.length / 4;
  return g;
}

/** Drops that can be falling at once. */
const DEW = 8;

export function buildGrapes(archive: Archive, world: World, fine: boolean) {
  const group = new Group();
  const row = harvest(archive);
  const lean = row.map(() => new Vector4());
  const uniforms = {
    ...hazeUniforms(world),
    uZenith: { value: world.sky.zenith },
    uMid: { value: world.sky.mid },
    uMoon: { value: LAKE_MOON },
    uHang: { value: lean },
    /** The species in hand, or −1, and how far that has taken hold. */
    uOnly: { value: new Choice() },
    /** The berry under the hand: its bunch and its species. */
    uOver: { value: new Vector3(-1, -1, 0) },
    /** Where the berry that is lit hangs in each bunch, from its point; radius, 0 if it has none. */
    uLamp: { value: row.map(() => new Vector4()) },
    uLampOn: { value: 0 },
    /** Who was heard last, and when. */
    uVoice: { value: new Vector2(-1, -1e3) },
    uAmount: { value: 0 },
    uTime: { value: 0 },
  };
  const { wood, canes } = growWood(row, fine);
  const HANGS = hangs(row.length);

  const bark = (hanging: boolean) =>
    new ShaderMaterial({
      uniforms,
      defines: { SUNLIT: '' },
      vertexShader: /* glsl */ `
        attribute vec4 aCarve; // relief, length along, place along the vine or −1, –
        ${hanging ? 'attribute vec4 aHang;' : ''}
        uniform float uAmount;
        varying vec3 vN, vW;
        varying vec3 vCarve;
        ${HANGS}
        ${RIPE}
        void main(){
          vec3 p = position;
          float grown = aCarve.z < 0.0 ? 1.0 : ripe(aCarve.z, 0.0);
          ${hanging ? 'p = aHang.xyz + hung(p * (0.25 + 0.75 * grown), aHang.w);' : ''}
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          vN = mat3(modelMatrix) * normal;
          vCarve = vec3(aCarve.x, aCarve.y, grown);
          gl_Position = uAmount < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOnly;
        uniform float uAmount, uTime;
        varying vec3 vN, vW, vCarve;
        ${OUTSIDE}
        ${AIRY}
        void main(){
          // It comes out of the mist as the vine comes into leaf.
          if (vCarve.z < 0.02) discard;
          vec3 n = normalize(vN);
          vec3 look = vW - cameraPosition;
          vec3 d = normalize(look);
          float edge = 1.0 - max(dot(n, -d), 0.0);
          ${
            hanging
              ? 'vec3 skin = vec3(0.4, 0.33, 0.1); float open = 1.0;'
              : `float ridge = smoothstep(0.3, 0.95, vCarve.x);
          vec3 skin = mix(vec3(0.07, 0.042, 0.03), vec3(0.36, 0.25, 0.17), ridge);
          float open = 0.2 + 0.8 * ridge;`
          }
          // Against the sun wood is dark, and lit only by the sky and by what the lake throws up.
          vec3 sky = mix(uHorizon, uMid, 0.5 + 0.5 * n.y) * (0.55 + 0.45 * n.y);
          vec3 c = skin * (sky * 1.25 + haze(d) * 0.3) * open;
          float wave = sin(vW.x * 1.7 + uTime * 1.1 + sin(vW.z * 1.3 - uTime * 0.6) * 1.5);
          c += skin * haze(reflect(d, n)) * max(-n.y, 0.0) * (0.5 + 0.5 * wave * wave);
          // The sun comes round its edges.
          float rim = pow(edge, 3.0) * (0.25 + 0.75 * pow(max(dot(d, uSun), 0.0), 6.0));
          c += fireOf() * mix(skin, vec3(0.8), 0.35) * rim * 1.5 * open;
          c += skin * fireOf() * max(dot(n, uSun), 0.0) * 1.6 * open;
          c *= mix(1.0, 0.72, uOnly.y);
          gl_FragColor = vec4(airy(c, look), 1.0);
        }`,
    });
  const limbs = new Mesh(wood, bark(false));
  const stalks = new Mesh(growStalks(row, fine), bark(true));

  const leaves = new Mesh(
    growLeaves(row, canes, fine),
    new ShaderMaterial({
      side: DoubleSide,
      uniforms,
      defines: { SUNLIT: '' },
      vertexShader: /* glsl */ `
        attribute vec2 aBlade; // from the stalk to the edge, angle from the midrib
        attribute vec4 aRoot; // where the blade begins, its size
        attribute vec4 aRib; // the midrib, place along the vine
        attribute vec4 aCross; // across the blade, how old it is
        attribute vec2 aLeaf; // seed, how it hangs in the air
        uniform float uTime, uAmount;
        varying vec3 vN, vW;
        varying vec4 vBlade;
        varying vec2 vLeaf;
        ${RIPE}
        void main(){
          float open = ripe(aRib.w, aLeaf.x * 0.5);
          float phase = aLeaf.x * 6.283;
          // A breath of air goes down the row.
          float gust = 0.5 + 0.5 * sin(uTime * 0.45 - aRib.w * 5.0);
          float sway = aLeaf.y * (0.05 + 0.09 * gust) * sin(uTime * (1.1 + 0.7 * aLeaf.x) + phase);
          sway += aLeaf.y * 0.035 * gust * sin(uTime * 4.3 + phase * 2.3);
          vec3 m = aRib.xyz, x = aCross.xyz, z = cross(x, m);
          float nod = sway + (1.0 - open) * 1.3;
          vec3 m2 = m * cos(nod) + z * sin(nod);
          vec3 z2 = cross(x, m2);
          float roll = sway * 1.5;
          vec3 x2 = x * cos(roll) + z2 * sin(roll);
          z2 = cross(x2, m2);
          // Folded a little along the midrib, and its edge wavy.
          vec3 q = position;
          q.z += 0.16 * abs(q.x) + 0.03 * sin(aBlade.y * 5.0 + phase) * aBlade.x;
          vec4 w = modelMatrix * vec4(aRoot.xyz + (x2 * q.x + m2 * q.y + z2 * q.z) * aRoot.w * (0.1 + 0.9 * open), 1.0);
          vW = w.xyz;
          vec3 bent = normalize(normal + vec3(-0.16 * sign(position.x), 0.0, 0.0));
          vN = mat3(modelMatrix) * (x2 * bent.x + m2 * bent.y + z2 * bent.z);
          vBlade = vec4(position.xy, aBlade);
          vLeaf = vec2(aLeaf.x, aCross.w);
          gl_Position = open < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOnly;
        uniform float uTime;
        varying vec3 vN, vW;
        varying vec4 vBlade;
        varying vec2 vLeaf;
        ${OUTSIDE}
        ${AIRY}
        void main(){
          vec3 n = normalize(vN);
          vec3 look = vW - cameraPosition;
          vec3 d = normalize(look);
          if (dot(n, d) > 0.0) n = -n;
          // Veins: one down each lobe, and the finer ones that leave it.
          vec2 b = vec2(abs(vBlade.x), vBlade.y);
          float r = length(b), a = atan(b.x, b.y);
          float lobe = a < 0.46 ? 0.0 : a < 1.42 ? 0.92 : 1.92;
          float off = r * abs(sin(a - lobe)), down = r * cos(a - lobe);
          float px = fwidth(r) + 0.0004;
          float near = 1.0 - smoothstep(0.012, 0.05, px);
          float midrib = 1.0 - smoothstep(0.0, px * 1.5 + 0.006, off - 0.014 * (1.15 - r));
          float rung = abs(fract((down - off * 0.75) * 6.5) - 0.5) / 6.5;
          float side = (1.0 - smoothstep(0.0, px * 1.5 + 0.004, rung - 0.003)) * smoothstep(0.1, 0.2, down) * near;
          // Late summer: green at the veins, going to gold and then to rust from the edge.
          float age = vLeaf.y;
          float patchy = 0.5 + 0.5 * sin(vBlade.x * 9.0 + vLeaf.x * 30.0) * sin(vBlade.y * 8.0 + vLeaf.x * 50.0);
          float turn = smoothstep(0.35, 1.05, vBlade.z * (0.45 + 0.75 * age) + 0.18 * patchy - 0.2 * midrib);
          vec3 green = mix(vec3(0.17, 0.36, 0.045), vec3(0.36, 0.47, 0.06), age);
          vec3 tint = mix(green, vec3(0.9, 0.56, 0.08), turn * (0.35 + 0.65 * age));
          tint = mix(tint, vec3(0.62, 0.15, 0.035), smoothstep(0.75, 1.1, turn * age + 0.25 * patchy * age));
          vec3 sky = mix(uHorizon, uMid, 0.5 + 0.5 * n.y);
          // The sun is behind the blade, and the blade is thin enough for it to come through.
          float lit = max(dot(-n, uSun), 0.0);
          float ahead = pow(max(dot(d, uSun), 0.0), 8.0);
          vec3 c = tint * tint * sky * (0.5 + 0.3 * n.y) * 1.6;
          vec3 glow = tint * (0.35 + 1.1 * tint) * fireOf() * (lit * (0.75 + 1.5 * ahead) + 0.1);
          // Veins let less of it through, the blade between them quilts it.
          glow *= (1.0 - 0.42 * midrib) * (1.0 - 0.3 * side) * (0.82 + 0.25 * smoothstep(0.0, 0.07, off));
          // Leaves stand in each other's light.
          glow *= 0.45 + 0.75 * fract(vLeaf.x * 7.31);
          c += glow;
          float edge = pow(max(1.0 - max(dot(n, -d), 0.0), 0.0), 4.0);
          c += scene(reflect(d, n)) * (0.025 + 0.2 * edge) + fireOf() * edge * 0.12;
          c *= mix(1.0, 0.62, uOnly.y);
          gl_FragColor = vec4(airy(min(c, vec3(2.2)), look), 1.0);
        }`,
    })
  );

  const berries = new Mesh(
    growBerries(row, fine),
    new ShaderMaterial({
      uniforms,
      defines: { SUNLIT: '' },
      vertexShader: /* glsl */ `
        attribute vec4 aSpot; // from the point its bunch hangs by, radius
        attribute vec4 aHang; // that point, number of the bunch
        attribute vec4 aBerry; // species, share of it photographed, seed, sunlight that gets to it
        attribute vec4 aOpen; // the way out of the bunch, how much of the world is there
        attribute vec3 aTip;
        attribute vec4 aNext0, aNext1, aNext2, aNext3; // those next to it, in its own radii
        uniform vec3 uOver;
        uniform vec2 uOnly, uVoice;
        uniform float uTime, uAmount;
        varying vec3 vP, vW;
        flat varying vec4 vBerry, vOpen, vNext0, vNext1, vNext2, vNext3;
        flat varying vec3 vTip;
        flat varying vec2 vLit;
        flat varying vec4 vLamp;
        uniform vec4 uLamp[${row.length}];
        uniform float uLampOn;
        ${HANGS}
        ${RIPE}
        void main(){
          float full = ripe(aHang.w / ${(row.length - 1).toFixed(1)}, aBerry.z);
          float held = step(abs(aBerry.x - uOnly.x), 0.5) * uOnly.y;
          // Under the hand one berry swells, and its kind lights up wherever else it grew.
          float kin = step(abs(aBerry.x - uOver.y), 0.5) * uOver.z;
          float over = kin * step(abs(aHang.w - uOver.x), 0.5);
          float age = uTime - uVoice.y;
          float voice = step(abs(aBerry.x - uVoice.x), 0.5) * step(0.0, age) * exp(-age * 0.9) * smoothstep(0.0, 0.12, age);
          vLit = vec2(mix(1.0, mix(0.34, 1.0, held), uOnly.y) * (1.0 - 0.3 * (uOver.z * step(0.0, uOver.y) - kin)), 0.5 * held + 0.6 * kin + voice);
          float r = aSpot.w * (0.05 + 0.95 * full) * (1.0 + 0.05 * over + 0.04 * voice * sin(uTime * 19.0));
          vec4 w = modelMatrix * vec4(aHang.xyz + hung(aSpot.xyz * (0.3 + 0.7 * full), aHang.w) + position * r, 1.0);
          vec4 lamp = uLamp[int(aHang.w + 0.5)];
          vLamp = vec4((modelMatrix * vec4(aHang.xyz + hung(lamp.xyz, aHang.w), 1.0)).xyz, lamp.w * (1.0 - max(held, kin)));
          vP = position;
          vW = w.xyz;
          vBerry = aBerry;
          vOpen = aOpen;
          vTip = aTip;
          vNext0 = aNext0; vNext1 = aNext1; vNext2 = aNext2; vNext3 = aNext3;
          gl_Position = full < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vP, vW;
        flat varying vec4 vBerry, vOpen, vNext0, vNext1, vNext2, vNext3;
        flat varying vec3 vTip;
        flat varying vec2 vLit;
        flat varying vec4 vLamp;
        uniform float uLampOn;
        ${OUTSIDE}
        ${AIRY}
        const float DENSE = 1.3;
        /** How much of a point's sky the berry next to it takes up. */
        float beside(vec3 n, vec4 o){
          vec3 to = o.xyz - n;
          float far = dot(to, to);
          return 1.0 - min(max(dot(n, to), 0.0) * inversesqrt(far) * o.w * o.w / far, 0.9);
        }
        /** Whether a ray leaving a point goes into it. */
        float into(vec3 at, vec3 way, vec4 o){
          vec3 to = o.xyz - at;
          float along = dot(to, way);
          float off = sqrt(max(dot(to, to) - along * along, 0.0));
          return step(0.0, along) * smoothstep(o.w * 1.06, o.w * 0.8, off);
        }
        float blocked(vec3 at, vec3 way){
          return max(max(into(at, way, vNext0), into(at, way, vNext1)), max(into(at, way, vNext2), into(at, way, vNext3)));
        }
        float clear(vec3 way){ return clamp(vOpen.w + dot(vOpen.xyz, way), 0.0, 1.0); }
        /** Shadow of a seed: how near a ray inside goes by it. */
        float seed(vec3 at, vec3 way, vec3 where, vec3 axis){
          vec3 p = at - where, w = way;
          p -= axis * dot(p, axis) * 0.5;
          w -= axis * dot(w, axis) * 0.5;
          float along = -dot(p, w) / dot(w, w);
          return smoothstep(0.27, 0.07, length(p + w * along));
        }
        float speck(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float dust(vec3 p){
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(speck(p), speck(p + vec3(1, 0, 0)), f.x), mix(speck(p + vec3(0, 1, 0)), speck(p + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(speck(p + vec3(0, 0, 1)), speck(p + vec3(1, 0, 1)), f.x), mix(speck(p + vec3(0, 1, 1)), speck(p + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        void main(){
          vec3 n = normalize(vP);
          vec3 look = vW - cameraPosition;
          vec3 d = normalize(look);
          float nv = clamp(dot(n, -d), 0.0, 1.0);
          float red = smoothstep(0.42, 0.58, vBerry.y);
          // What a depth of pulp takes out of the light, and the skin on top of it.
          vec3 takes = mix(vec3(0.13, 0.15, 0.95), vec3(0.16, 2.1, 1.5), red);
          takes *= 0.85 + 0.4 * vBerry.z;
          vec3 flesh = mix(mix(vec3(1.0, 0.79, 0.17), vec3(0.8, 0.9, 0.24), vBerry.z * vBerry.z * 0.9), vec3(0.9, 0.055, 0.1), red);

          float shade = beside(n, vNext0) * beside(n, vNext1) * beside(n, vNext2) * beside(n, vNext3);
          // Through it: in at the front, bent, and out at the back.
          vec3 in1 = refract(d, n, 1.0 / DENSE);
          float deep = -2.0 * dot(in1, n);
          vec3 back = n + in1 * deep;
          vec3 out1 = refract(in1, -back, DENSE);
          vec3 left = exp(-takes * deep);
          float hit = blocked(back, out1);
          float open = clear(out1) * (1.0 - hit);
          float sunny = vBerry.w;
          vec3 fire = fireOf();
          vec3 dawn = scene(out1) * open + flesh * fire * 0.1 * hit * (0.3 + sunny);
          dawn += sunIn(out1) * sunny * (1.0 - hit) * 0.8;
          // And the light that has lost its way in the pulp: most of it where the sun comes in.
          float sunside = 0.5 + 0.5 * dot(back, uSun);
          vec3 sky = mix(uHorizon, uMid, 0.5 + 0.5 * n.y);
          // By this red a light the green of a grape would be lost: it is given some of its own day.
          vec3 day = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))) * vec3(1.15, 1.25, 1.0), 0.75 * (1.0 - red));
          vec3 pulp = flesh * (fire * sunny * (0.16 + 0.8 * sunside * sunside * sunside) + day * 0.95 * (0.35 + 0.65 * clear(n)));
          pulp *= mix(left, vec3(1.0), 0.55);
          vec3 side = normalize(cross(vTip, vec3(0.31, 0.2, 0.93)));
          float pips = max(seed(n, in1, side * 0.2, vTip), seed(n, in1, side * -0.2, vTip));
          vec3 c = (dawn * left * 0.55 + pulp * mix(1.05, 0.8, red)) * (1.0 - 0.38 * pips * (1.0 - 0.5 * red));
          // The skin is thin at the edge, and lit from behind it burns there.
          float edge = 1.0 - nv;
          float halo = pow(edge, 2.6) * (0.3 + 0.7 * pow(max(dot(d, uSun), 0.0), 5.0));
          c += mix(flesh, vec3(1.0, 0.86, 0.5), 0.45 * (1.0 - red)) * fire * halo * (0.25 + 0.95 * sunny) * 0.9;
          c *= 0.38 + 0.62 * shade;
          // Bloom: the grey dust a berry wears, rubbed off here and there.
          vec3 grain = n * 2.3 + vBerry.z * 31.0;
          float worn = smoothstep(0.35, 0.75, dust(grain) * 0.65 + dust(grain * 2.7) * 0.35);
          vec3 wax = mix(vec3(0.95, 0.9, 0.8), vec3(0.78, 0.66, 0.86), red) * sky * (0.45 + 0.3 * n.y);
          c = mix(c, wax * shade, (0.05 + 0.15 * worn) * clear(n) * (0.35 + 0.65 * nv));
          // The mark of the flower, opposite the stalk.
          float mark = length(n - vTip);
          c *= 1.0 - 0.72 * smoothstep(0.085, 0.05, mark);
          c = mix(c, flesh * sky * 0.8, 0.35 * smoothstep(0.045, 0.0, abs(mark - 0.11)));
          // What its skin gives back.
          vec3 refl = reflect(d, n);
          float fresnel = 0.03 + 0.97 * pow(edge, 5.0);
          float bare = (1.0 - 0.45 * worn) * (1.0 - blocked(n * 1.001, refl));
          c += (shine(refl) * fresnel + vec3(0.9, 0.95, 1.0) * uMid * 1.1 * smoothstep(0.965, 0.995, dot(refl, normalize(vec3(-0.42, 0.62, 0.66))))) * bare * clear(refl);
          // In hand, under the hand, or singing, it is lit from inside.
          float lamp = vLit.y * (0.45 + 0.9 * nv * nv);
          c = c * vLit.x + flesh * (0.6 + 0.5 * flesh) * lamp * (1.0 - 0.3 * pips);
          // One that is lit on the far side is seen through those in front of it, a little bent by each.
          if (vLamp.w * uLampOn > 0.0) {
            vec3 to = vLamp.xyz - vW, way = normalize(mix(d, out1, 0.1));
            float off = length(to - way * dot(to, way)) / vLamp.w;
            float behind = smoothstep(0.0, vLamp.w, dot(to, d));
            float core = smoothstep(1.15, 0.55, off), spill = exp(-off * off * 0.55);
            c += mix(flesh * flesh, vec3(1.0, 0.5, 0.08), 0.5 * (1.0 - red)) * uLampOn * behind * (0.62 * core + 0.3 * spill) * (0.35 + 0.65 * nv) * (1.0 - 0.45 * pips);
          }
          // Too bright to show, it pales. Cut off channel by channel gold goes lime.
          float most = max(c.r, max(c.g, c.b)) / 1.25;
          if (most > 1.0) c = mix(c / most, vec3(2.4, 1.7, 0.85), smoothstep(1.2, 9.0, most));
          gl_FragColor = vec4(airy(c, look), 1.0);
        }`,
    })
  );

  // Light that has been through a berry lies on the water on the near side of the vine.
  const spots = new InstancedBufferGeometry();
  const flat = new PlaneGeometry(2, 2);
  spots.setAttribute('position', flat.getAttribute('position'));
  spots.setIndex(flat.getIndex());
  for (const name of ['aSpot', 'aHang', 'aBerry'])
    spots.setAttribute(name, berries.geometry.getAttribute(name));
  spots.instanceCount = berries.geometry.instanceCount;
  const pools = new Mesh(
    spots,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms,
      defines: { SUNLIT: '' },
      vertexShader: /* glsl */ `
        attribute vec4 aSpot, aHang, aBerry;
        uniform vec3 uSun;
        uniform vec2 uOnly;
        uniform float uTime, uAmount;
        varying vec2 vAt;
        varying vec3 vW, vTone;
        ${HANGS}
        ${RIPE}
        void main(){
          vec3 at = aHang.xyz + hung(aSpot.xyz, aHang.w);
          vec2 away = normalize(vec2(1e-5) - uSun.xz);
          vec2 across = vec2(away.y, -away.x);
          // A sun this low would lay them out for miles; they are kept near enough to be seen.
          float lies = (at.y - 4.0) * 1.35;
          // Swell under them: what is further off wanders more.
          float drift = sin(at.x * 0.7 + lies * 0.21 - uTime * 0.9) * 0.02 * lies;
          vec3 w = vec3(at.x, 0.05, at.z);
          w.xz += away * lies + across * drift;
          w.xz += away * position.y * aSpot.w * 3.1 + across * position.x * aSpot.w * 1.25;
          float held = step(abs(aBerry.x - uOnly.x), 0.5);
          float red = step(0.5, aBerry.y);
          vTone = mix(vec3(1.0, 0.5, 0.1), vec3(0.95, 0.035, 0.07), red);
          vTone *= (0.35 + 0.65 * aBerry.w) * mix(1.0, mix(0.15, 1.6, held), uOnly.y);
          vTone *= smoothstep(-0.03, 0.02, uSun.y) * ripe(aHang.w / ${(row.length - 1).toFixed(1)}, aBerry.z);
          vAt = position.xy;
          vW = w;
          // Not in the mirror: what the water carries it does not reflect.
          gl_Position = cameraPosition.y < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vAt;
        varying vec3 vW, vTone;
        void main(){
          vec2 p = vAt;
          p.x += (sin(vW.z * 1.3 + uTime * 1.3 + vW.x * 0.4) * 0.5 + sin(vW.z * 2.7 - uTime * 2.1 + vW.x) * 0.3) * 0.22;
          float r = length(p);
          // A ball gathers light to a point, with a fold round it.
          float spot = exp(-r * r * 9.0) + 0.34 * exp(-(r - 0.62) * (r - 0.62) * 60.0) + 0.16 * smoothstep(1.0, 0.3, r);
          // The ripples that break it up, only where they are wider than a pixel.
          float wave = vW.z * 2.3 + sin(vW.x * 0.9 + uTime * 0.8) * 1.9 + sin(vW.x * 0.31 + vW.z * 0.4) * 2.0 - uTime * 1.6;
          float grain = 0.72 + 0.28 * sin(wave) * smoothstep(2.4, 0.6, fwidth(wave));
          gl_FragColor = vec4(vTone * (0.45 + vTone) * spot * smoothstep(1.0, 0.86, r) * grain * 0.34, 1.0);
        }`,
    })
  );
  pools.renderOrder = 3;

  // Dew: it gathers at the lowest berry, lets go, and rings the water.
  const dew = Array.from({ length: DEW }, () => ({
    at: new Vector3(0, -9, 0),
    fall: 0,
    late: 0,
    on: false,
  }));
  const bead = new InstancedBufferGeometry();
  const small = new SphereGeometry(1, 12, 8);
  bead.setAttribute('position', small.getAttribute('position'));
  bead.setIndex(small.getIndex());
  const falling = new InstancedBufferAttribute(new Float32Array(DEW * 4), 4);
  bead.setAttribute('aDrop', falling);
  bead.instanceCount = DEW;
  const drops = new Mesh(
    bead,
    new ShaderMaterial({
      uniforms,
      defines: { SUNLIT: '' },
      vertexShader: /* glsl */ `
        attribute vec4 aDrop; // where it is, how far it is drawn out
        varying vec3 vP, vW;
        void main(){
          vP = position;
          vec4 w = vec4(aDrop.xyz + position * vec3(0.2, 0.2 + aDrop.w, 0.2), 1.0);
          vW = w.xyz;
          gl_Position = aDrop.y < -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vW;
        ${OUTSIDE}
        ${AIRY}
        void main(){
          vec3 n = normalize(vP), d = normalize(vW - cameraPosition);
          vec3 c = scene(refract(d, n, 0.75)) * 0.9 + shine(reflect(d, n)) * (0.05 + 0.9 * pow(max(1.0 - max(dot(n, -d), 0.0), 0.0), 4.0));
          gl_FragColor = vec4(c + fireOf() * 0.5 * pow(max(dot(refract(d, n, 0.6), uSun), 0.0), 20.0), 1.0);
        }`,
    })
  );

  for (const part of [limbs, stalks, leaves, berries, pools, drops]) {
    part.frustumCulled = false;
    group.add(part);
  }

  const speed = row.map(() => new Vector2());
  const sway = row.map(() => new Vector2());
  const rnd = Math.random;
  let wait = 2.5;
  const shed = (k: number, n: number) => {
    const m = row[k];
    for (let i = 0; i < n; i += 1) {
      const free = dew.find(o => !o.on);
      if (!free) return;
      // From the lowest berry, or from any on its underside.
      const from = m.berries.length
        ? i === 0
          ? m.berries.reduce((a, b) => (b.at[1] - b.r < a.at[1] - a.r ? b : a))
          : m.berries[Math.floor(rnd() * m.berries.length)]
        : null;
      if (from) free.at.set(from.at[0], from.at[1] - from.r, from.at[2]);
      else free.at.set(m.x, m.tip, m.z);
      // In the order they were shaken off.
      free.late = i * 0.22;
      free.fall = 0;
      free.on = true;
    }
  };
  let lit = -1;
  /** Finds the berry of a species in every bunch. */
  const light = () => {
    const [over, only] = [uniforms.uOver.value, uniforms.uOnly.value];
    const near = over.y >= 0 && over.z > 0.02;
    uniforms.uLampOn.value = near ? over.z : only.y;
    const wanted = near ? over.y : only.x;
    if (wanted === lit) return;
    lit = wanted;
    row.forEach((m, k) => {
      const b = m.berries.find(o => o.species.id === lit);
      if (b) uniforms.uLamp.value[k].set(b.at[0] - m.x, b.at[1] - m.y, b.at[2] - m.z, b.r);
      else uniforms.uLamp.value[k].set(0, 0, 0, 0);
    });
  };
  return {
    group,
    uniforms,
    /** How far each bunch leans, and the station it belongs to. */
    lean,
    row,
    /** A hand has touched one: it swings away from the visitor and lets go of its dew. */
    knock(k: number, aside = 0) {
      speed[k].x += aside;
      speed[k].y -= 0.34;
      shed(k, 3);
    },
    /** Lets everything swing, and the dew fall; `splash` is told where it lands. */
    step(delta: number, push: number, splash: (x: number, z: number) => void) {
      const dt = Math.min(delta, 0.05);
      const now = uniforms.uTime.value;
      light();
      row.forEach((m, k) => {
        // A small bunch is light, and swings further.
        const weight = 1 / (0.55 + 0.02 * m.berries.length);
        const gust = 0.5 + 0.5 * Math.sin(now * 0.45 - (k / row.length) * 5);
        speed[k].x +=
          push * 0.5 * weight + gust * dt * 0.05 * weight * Math.sin(now * 1.7 + k * 1.9);
        speed[k].addScaledVector(sway[k], -SWING * dt).multiplyScalar(Math.exp(-dt * 0.55));
        sway[k].addScaledVector(speed[k], dt).clampLength(0, 0.2);
        lean[k].set(sway[k].x, sway[k].y, m.x, m.z);
      });
      wait -= dt;
      if (wait < 0 && uniforms.uAmount.value > 0.9) {
        wait = 1.6 + rnd() * 3.4;
        shed(Math.floor(rnd() * rnd() * row.length), 1);
      }
      dew.forEach((o, i) => {
        if (o.on) {
          if (o.late > 0) o.late -= dt;
          else {
            o.fall += 26 * dt;
            o.at.y -= o.fall * dt;
          }
          if (o.at.y < 0) {
            splash(o.at.x, o.at.z);
            o.on = false;
            o.at.y = -9;
          }
        }
        const falls = o.on && o.late <= 0;
        falling.setXYZW(i, o.at.x, falls ? o.at.y : -9, o.at.z, Math.min(0.5, o.fall * 0.012));
      });
      falling.needsUpdate = true;
    },
    dispose() {
      flat.dispose();
      small.dispose();
    },
  };
}
