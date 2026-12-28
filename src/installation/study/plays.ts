/**
 * What each of them does in a vineyard, played out on the piece of it. The drawings
 * these come from are the partner's field notes: voles under the roots and a fox over
 * them, the badger's sett, the boar's furrow. A play runs once from its first moment to
 * its last; at rest its hero just lives.
 */

import { CatmullRomCurve3, Vector3, type Mesh } from 'three';
import type { Species } from '../data';
import { BEAST_OF, type BeastName } from './beasts';
import {
  grub,
  snag,
  worm,
  caterpillar,
  type Beast,
  type Bird,
  type Cast,
  type Flyer,
  type Shot,
} from './cast';
import { step as smooth } from './ink';
import { PLOT, rowOf, type Bore, type PlotPlan } from './plot';
import {
  bowTo,
  ease,
  flap,
  head,
  pace,
  perch,
  stand,
  step,
  type BeastPose,
  type BirdPose,
  type Gait,
} from './poses';
import type { P3 } from './sculpt';
import type { Role } from './roles';

export interface Play {
  length: number;
  /** The moment to be photographed at. */
  still?: number;
  /** When each of its three lines comes. */
  beats: [number, number, number];
  /** `t` seconds into it, 0 for at rest; `clock` runs always. */
  at(t: number, clock: number, dt: number): void;
  who: Shot;
  act(t: number): Shot;
  help: Shot;
}
export interface Scenario {
  plan: PlotPlan;
  play(c: Cast): Generator<void, Play>;
}

const k = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
const hump = (t: number, a: number, b: number, c: number, d: number) =>
  k(t, a, b) * (1 - k(t, c, d));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: Shot, b: Shot, t: number): Shot => ({
  at: [0, 1, 2].map(i => mix(a.at[i], b.at[i], t)) as P3,
  wide: mix(a.wide, b.wide, t),
  turn: mix(a.turn, b.turn, t),
  rise: mix(a.rise, b.rise, t),
});
/** From one shot to the next at the times given. */
const cuts =
  (first: Shot, ...rest: Array<[number, number, Shot]>) =>
  (t: number): Shot =>
    rest.reduce((shot, [a, b, to]) => between(shot, to, k(t, a, b)), first);

/** Breathing, a flick of an ear, a look round: what a body does when it does nothing. */
function idle(p: BeastPose, clock: number, size = 1): BeastPose {
  p.lift += 0.0025 * size * Math.sin(clock * 1.9);
  p.neck += 0.03 * Math.sin(clock * 0.7);
  p.look += 0.42 * Math.sin(clock * 0.43) * Math.sin(clock * 0.19 + 1);
  p.ears +=
    0.35 * Math.max(0, Math.sin(clock * 0.9)) ** 12 +
    0.4 * Math.max(0, Math.sin(clock * 0.61 + 2)) ** 20;
  p.wag += 0.16 * Math.sin(clock * 0.8);
  return p;
}
function idleBird(p: BirdPose, clock: number, seed = 0): BirdPose {
  const beat = (n: number) => Math.sin(clock * n + seed);
  // Birds turn their heads all at once, and hold them.
  const turn = (s: number) => {
    const i = Math.floor(clock * 0.75 + s);
    const f = clock * 0.75 + s - i;
    const at = (n: number) => Math.sin(n * 12.9898 + seed * 3.1) * 0.9;
    return mix(at(i - 1), at(i), smooth(0, 0.14, f));
  };
  p.look += turn(0) * 0.85;
  p.tilt += turn(5.3) * 0.28;
  p.lift += 0.004 * beat(2.1) * 0.05;
  p.tail += 0.12 * Math.max(0, beat(1.3)) ** 16;
  return p;
}

/** Walks a body along the row, its feet where they come down. */
function walk(
  b: Beast,
  p: BeastPose,
  from: number,
  gone: number,
  gait: Gait,
  stride: number,
  high: number,
  share: number,
  z: number,
  c: Cast,
  lean = 0
) {
  const x = from + gone;
  step(p, gait, gone / pace(gait, stride), stride, high, share);
  b.root.position.set(x, c.height(x, z) * 0.6, z);
  b.root.rotation.y = lean;
}
const tread = (c: Cast, i: number, x: number, z: number, r: number, much = 1) =>
  c.live.tread.value[i].set(x, z, r, much);

const VOLES: Bore[] = [
  { from: [0.42, 0.05], to: [0.52, -0.12], r: 0.03 },
  { from: [0.52, -0.12], to: [0.72, -0.24], r: 0.031 },
  { from: [0.72, -0.24], to: [1.02, -0.27], r: 0.033 },
  { from: [1.02, -0.27], to: [1.3, -0.19], r: 0.03 },
  { from: [1.3, -0.19], to: [1.72, -0.3], r: 0.029 },
  { from: [1.72, -0.3], to: [2.05, -0.24], r: 0.028 },
  { from: [0.72, -0.24], to: [0.6, -0.42], r: 0.028 },
  { from: [0.57, -0.44], to: [0.65, -0.45], r: 0.068 },
];
const along = (line: Array<[number, number]>, t: number): [number, number, number] => {
  const f = Math.min(line.length - 1.001, Math.max(0, t * (line.length - 1)));
  const i = Math.floor(f);
  const [a, b] = [line[i], line[i + 1]];
  return [mix(a[0], b[0], f - i), mix(a[1], b[1], f - i), Math.atan2(b[1] - a[1], b[0] - a[0])];
};

/** Voles in their runs: they gnaw until somebody comes. */
function* voles(c: Cast) {
  const [one, two] = [
    c.beast('VOLE', { shells: 6, strands: 0, coarse: 1.2 }),
    c.beast('VOLE', { shells: 6, strands: 0, coarse: 1.2 }),
  ];
  yield;
  const z = PLOT.front + 0.012;
  const run: Array<[number, number]> = [
    [0.92, -0.285],
    [1.02, -0.29],
    [1.3, -0.21],
    [1.72, -0.318],
    [2.05, -0.26],
  ];
  const back: Array<[number, number]> = [
    [1.36, -0.225],
    [1.5, -0.255],
    [1.72, -0.318],
    [2.05, -0.26],
  ];
  return (clock: number, flee: number) => {
    [[one, run, 0] as const, [two, back, 0.35] as const].forEach(([v, line, late], i) => {
      const f = Math.min(1, Math.max(0, flee * 1.35 - late));
      const [x, y, a] = along(line, f);
      v.root.position.set(x, y - 0.004, z);
      v.root.rotation.set(0, 0, f > 0 ? a : i ? 0.35 : 0.05);
      v.root.scale.setScalar(1.05 * (1 - k(f, 0.9, 1)));
      v.root.visible = f < 1;
      const p = stand();
      if (f > 0) step(p, 'bound', flee * 9, 0.03, 0.006);
      else {
        // Teeth at the root, quick and small.
        p.head += 0.12 + 0.1 * Math.sin(clock * 21 + i);
        p.neck += 0.06 * Math.sin(clock * 21 + i);
        p.look += 0.2 * Math.sin(clock * 0.9 + i * 2);
      }
      v.pose(p);
    });
  };
}

// ------------------------------------------------------------------ who hunts voles
function mouser(name: BeastName): Scenario {
  const cat = name === 'WILDCAT' || name === 'HOUSECAT';
  const small = name === 'MARTEN';
  return {
    plan: {
      lie: 'root',
      bores: VOLES,
      sward: 0.12,
      stones: cat ? [-1.75, -0.35] : undefined,
      sparse: 1,
    },
    *play(c) {
      const hero = c.beast(name);
      yield;
      const mice = yield* voles(c);
      const crumbs = c.spray(70, '#3a2616', 0.011);
      const aid = c.help();
      const long = small ? 0.62 : cat ? 0.8 : 1;
      const z = 0.12;
      const start = small ? -0.35 : -0.55;
      const goes = (small ? 0.2 : 0.42) - 0;
      const jump = 0.86 - 0.42 * long - start - goes;
      const high = name === 'FOX' ? 0.36 : small ? 0.2 : 0.17;
      const roots: Shot = { at: [0.95, -0.1, 0.5], wide: 1.15, turn: 0.1, rise: 0.12 };
      const whole: Shot = { at: [0.3, 0.12, 0.3], wide: 2.3, turn: 0.12, rise: 0.12 };
      // Room over its head for the leap.
      const leap: Shot = { ...whole, at: [0.3, 0.14 + high * 0.62, 0.3], wide: 2.3 + high * 1.7 };
      return {
        length: 15,
        beats: [0.4, 4.6, 9.6],
        still: 7.88,
        who: hero.whole(start, c.height(start, z), z),
        act: cuts(
          whole,
          [0.2, 2.2, roots],
          [3.8, 5.6, whole],
          [6.2, 7.2, leap],
          [8.4, 9.4, whole],
          [9.4, 12, { at: [0.72, 0.1, 0.4], wide: 1.9, turn: -0.12, rise: 0.1 }]
        ),
        help: { at: [0.3, 0.9, -0.1], wide: 3.9, turn: 0.32, rise: 0.12 },
        at(t, clock) {
          const p = idle(stand(), clock);
          // It comes on slowly and listens to the ground.
          const gone = goes * k(t, 4.2, 6.4);
          const stalk = hump(t, 4, 4.5, 6.2, 6.6);
          const crouch = hump(t, 4.2, 5.2, 7.5, 7.62);
          const hark = hump(t, 5.6, 6.3, 7.1, 7.4);
          const air = Math.min(1, Math.max(0, (t - 7.55) / 0.62));
          const down = hump(t, 7.95, 8.17, 9, 9.7);
          const x = start + gone + jump * air;
          step(p, 'walk', gone / pace('walk', 0.2 * long), 0.2 * long, 0.035, stalk);
          p.lift -= 0.055 * long * crouch * (cat ? 1.25 : 1);
          p.neck -= (cat ? 0.32 : 0.2) * crouch;
          p.head += 0.1 * crouch - 0.22 * hark;
          p.tilt += 0.55 * hark * Math.sin((t - 5.6) * 3.4);
          p.look *= 1 - Math.max(crouch, down);
          p.look += 0.55 * hark * Math.sin((t - 5.6) * 1.9);
          p.ears -= 0.35 * crouch;
          p.tail += 0.25 * crouch + 0.5 * Math.sin(air * Math.PI);
          if (cat) p.wag += 0.5 * crouch * Math.sin(clock * 5);
          if (air > 0 && air < 1) {
            // Up steeply, over, and down on its forefeet with the nose between them.
            const turn = mix(0.75, -0.95, ease(air)) * (high / 0.36) ** 0.6;
            p.pitch += turn * Math.sin(Math.PI * Math.min(1, air * 1.02)) ** 0.35;
            p.lift += 4 * high * air * (1 - air);
            p.arch += 0.25 * Math.sin(air * Math.PI * 2);
            p.paws.forEach((paw, i) => {
              const fore = i < 2;
              paw.y +=
                4 * high * air * (1 - air) + (fore ? 0.13 : 0.02) * long * Math.sin(air * Math.PI);
              paw.x += (fore ? 0.1 : -0.13) * long * Math.sin(air * Math.PI);
              paw.roll += (fore ? -0.7 : -0.9) * Math.sin(air * Math.PI);
            });
          }
          p.pitch -= 0.3 * down;
          p.lift -= 0.035 * long * down;
          p.neck -= 0.72 * down;
          p.head -= 0.12 * down - 0.1 * down * Math.sin(clock * 13);
          p.look += 0.5 * k(t, 10, 11);
          hero.root.position.set(x, c.height(x, z) * 0.6, z);
          hero.pose(p);
          tread(c, 0, x, z, 0.36 * long + 0.08);
          crumbs.set(t - 8.12, [x + 0.42 * long, 0.03, z + 0.05], [0.25, 1.5, 0.5], 1.5, 0.35);
          mice(clock, t > 8 ? (t - 8) / 1.5 : 0);
          c.live.hurt.value = t === 0 ? 0.35 : k(t, 0.3, 1.6) * (1 - k(t, 8.6, 10.6));
          c.live.thrive.value = k(t, 9.6, 12);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ the badger
function* digsSett(c: Cast): Generator<void, Play> {
  const hero = c.beast('BADGER');
  yield;
  const crumbs = c.spray(120, '#4a301c', 0.014);
  const rest = c.spray(60, '#4a301c', 0.02);
  const worms = [0.14, 0.11, 0.13].map((l, i) => {
    const w = worm(l);
    w.position.set([-1.5, -1.05, 0.55][i], [-0.12, -0.19, -0.1][i], PLOT.front + 0.004);
    w.rotation.z = i * 0.8;
    c.scene.add(w);
    return w;
  });
  const prey = grub(0.034);
  prey.position.set(-0.42, -0.1, PLOT.front + 0.006);
  c.scene.add(prey);
  const aid = c.help();
  const z = 0.2;
  const start = -1.05;
  const whole: Shot = { at: [0.15, -0.06, 0.4], wide: 2.7, turn: 0.1, rise: 0.12 };
  return {
    length: 15,
    beats: [0.4, 5, 10],
    who: hero.whole(start, c.height(start, z), z),
    act: cuts(
      whole,
      [4.6, 6.4, { at: [-0.35, 0, 0.45], wide: 1.45, turn: 0.18, rise: 0.12 }],
      [9.6, 12, { at: [0.35, -0.16, 0.4], wide: 2.5, turn: -0.12, rise: 0.08 }]
    ),
    help: { at: [0, 0.4, -0.1], wide: 3.9, turn: 0.3, rise: 0.2 },
    at(t, clock) {
      const p = idle(stand(), clock);
      const gone = 0.42 * k(t, 0.6, 2.4);
      const dig = hump(t, 2.3, 2.9, 7.4, 8);
      const eat = hump(t, 7.6, 8.2, 9.2, 10);
      walk(hero, p, start, gone, 'walk', 0.15, 0.03, hump(t, 0.5, 0.8, 2.2, 2.6), z, c);
      p.pitch -= 0.2 * dig + 0.1 * eat;
      p.neck -= 0.3 * dig + 0.35 * eat;
      p.look *= 1 - dig;
      p.head += 0.08 * dig * Math.sin(clock * 6) + 0.12 * eat * Math.sin(clock * 17);
      // One paw after the other, back under the belly.
      [0, 1].forEach(i => {
        const a = clock * 9 + i * Math.PI;
        p.paws[i].x += dig * (0.04 + 0.07 * Math.cos(a));
        p.paws[i].y += dig * (0.025 + 0.035 * Math.sin(a)) - dig * 0.02;
        p.paws[i].roll += dig * -0.5 * Math.max(0, Math.sin(a));
      });
      p.lift += 0.006 * dig * Math.sin(clock * 18);
      hero.pose(p);
      const x = hero.root.position.x;
      tread(c, 0, x, z, 0.38);
      const s = t - 2.7;
      crumbs.set(
        s > 0 && s < 5.6 ? s % 1.15 : s >= 5.6 ? s - 4.6 : -1,
        [x + 0.24, 0.05, z + 0.05],
        [-1.35, 1.35, 0.1],
        0.8,
        0.9
      );
      rest.set(s - 0.8, [x + 0.24, 0.05, z + 0.1], [0.45, 0.9, 0.7], 0.7, 4);
      worms.forEach((w, i) => {
        w.rotation.z = i * 0.8 + 0.18 * Math.sin(clock * 1.4 + i);
        w.scale.setScalar(1 + 0.1 * Math.sin(clock * 2 + i));
      });
      prey.visible = t < 8;
      prey.rotation.z = 0.2 * Math.sin(clock * 3);
      c.live.hurt.value = 0;
      c.live.thrive.value = k(t, 9.6, 12);
      aid.grow(c.show.value);
    },
  };
}
const sett: Scenario = {
  plan: {
    lie: 'root',
    sward: 0.11,
    sparse: 1,
    bores: [
      { from: [-0.42, 0.06], to: [-0.1, -0.22], r: 0.13 },
      { from: [-0.1, -0.22], to: [0.45, -0.38], r: 0.125 },
      { from: [0.45, -0.38], to: [0.85, -0.44], r: 0.12 },
      { from: [0.9, -0.46], to: [1.12, -0.47], r: 0.2 },
      { from: [0.45, -0.38], to: [0.2, -0.62], r: 0.11 },
      { from: [0.05, -0.65], to: [0.2, -0.65], r: 0.15 },
      { from: [1.12, -0.42], to: [1.75, -0.2], r: 0.11 },
      { from: [1.75, -0.2], to: [1.95, 0.05], r: 0.11 },
    ],
  },
  play: digsSett,
};

// ------------------------------------------------------------------ the night watch
function patrol(name: 'JACKAL' | 'DOG'): Scenario {
  return {
    plan: { lie: 'root', bores: VOLES, sward: 0.12, sparse: 1 },
    *play(c) {
      const hero = c.beast(name);
      yield;
      const mate = name === 'JACKAL' ? c.beast(name) : null;
      yield;
      const mice = yield* voles(c);
      const aid = c.help();
      const z = 0.16;
      const start = -0.85;
      const whole: Shot = { at: [0.05, 0.18, 0.25], wide: 2.7, turn: 0.14, rise: 0.1 };
      return {
        length: 14,
        beats: [0.4, 5, 9.4],
        who: hero.whole(start, c.height(start, z), z),
        act: cuts(
          whole,
          [4.4, 6.2, { at: [0.85, 0.05, 0.4], wide: 1.95, turn: 0.05, rise: 0.12 }],
          [8, 9.8, { at: [0.35, 0.28, 0.2], wide: 1.9, turn: -0.16, rise: 0.08 }]
        ),
        help: { at: [0.1, 0.45, -0.1], wide: 3.9, turn: 0.32, rise: 0.2 },
        at(t, clock) {
          const gone = 1.25 * k(t, 0.8, 4.2);
          const p = idle(stand(), clock);
          const sniff = hump(t, 4.4, 5.2, 8, 8.8);
          const call = name === 'JACKAL' ? hump(t, 9.6, 10.4, 12.4, 13.2) : 0;
          walk(hero, p, start, gone, 'trot', 0.27, 0.05, hump(t, 0.7, 1, 4, 4.4), z, c);
          p.neck += -0.85 * sniff + 0.75 * call;
          p.head += 0.1 * sniff * Math.sin(clock * 9) + 0.42 * call;
          p.look *= 1 - Math.max(sniff, call);
          p.ears -= 0.6 * call;
          p.pitch -= 0.1 * sniff;
          hero.pose(p);
          tread(c, 0, hero.root.position.x, z, 0.4);
          if (mate) {
            const q = idle(stand(), clock + 7);
            const behind = 1.0 * k(t, 1.5, 5.2);
            walk(mate, q, -1.72, behind, 'trot', 0.27, 0.05, hump(t, 1.4, 1.7, 5, 5.4), -0.18, c);
            const joins = hump(t, 10.3, 11, 12.7, 13.4);
            q.neck += 0.7 * joins;
            q.head += 0.4 * joins;
            q.look *= 1 - joins;
            mate.pose(q);
            tread(c, 1, mate.root.position.x, -0.18, 0.36);
          }
          mice(clock, t > 5.6 ? (t - 5.6) / 1.7 : 0);
          c.live.hurt.value = t === 0 ? 0.25 : 0.7 * (1 - k(t, 6, 8));
          c.live.thrive.value = k(t, 9.4, 12);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ the boar
const rooter: Scenario = {
  plan: { lie: 'open', sward: 0.1, litter: true, sparse: 1 },
  *play(c) {
    const hero = c.beast('BOAR');
    yield;
    const soil = c.spray(110, '#3b2616', 0.016);
    const leaves = c.spray(40, '#8a5a24', 0.02);
    const aid = c.help();
    const z = 0.12;
    const start = -0.95;
    const whole: Shot = { at: [0, 0.3, 0.1], wide: 2.9, turn: 0.16, rise: 0.13 };
    return {
      length: 15,
      beats: [0.4, 5, 10.2],
      who: hero.whole(start, c.height(start, z), z),
      act: cuts(
        whole,
        [3, 5.4, { at: [0.25, 0.14, 0.2], wide: 1.5, turn: 0.24, rise: 0.2 }],
        [9.6, 11.6, { at: [0.25, 0.42, 0], wide: 2.6, turn: -0.2, rise: 0.12 }]
      ),
      help: { at: [0, 0.45, -0.1], wide: 3.9, turn: 0.3, rise: 0.2 },
      at(t, clock) {
        const p = idle(stand(), clock);
        const gone = 0.85 * smooth(1.2, 9, t);
        const down = hump(t, 0.6, 1.8, 9, 10);
        const eat = hump(t, 10.6, 11.4, 13.8, 14.6);
        walk(hero, p, start, gone, 'walk', 0.2, 0.05, hump(t, 1.1, 1.5, 8.6, 9.2), z, c);
        const push = Math.sin(clock * 2.6);
        p.look *= 1 - down;
        p.pitch -= 0.1 * down;
        p.neck -= (0.42 + 0.05 * push) * down;
        p.head -= (0.02 - 0.14 * push) * down;
        p.neck += 0.16 * eat;
        p.head += 0.1 * eat + 0.06 * eat * Math.sin(clock * 9);
        p.look += 0.35 * eat;
        hero.pose(p);
        const x = hero.root.position.x;
        const snout = x + 0.8;
        tread(c, 0, x, z, 0.5);
        const opened = k(t, 1.4, 2);
        c.live.furrow.value.set(
          start + 0.72,
          Math.max(start + 0.72, snout * opened + (start + 0.72) * (1 - opened)),
          z,
          0.15 * opened
        );
        const s = t - 1.7;
        soil.set(
          s > 0 && s < 7.4 ? s % 1.2 : s >= 7.4 ? s - 6.2 : -1,
          [snout, 0.03, z],
          [0.7, 1, 0.2],
          1,
          0.9
        );
        leaves.set(
          s > 0.4 && s < 7.4 ? (s - 0.4) % 1.6 : -1,
          [snout + 0.03, 0.04, z],
          [0.8, 1.2, 0],
          1.3,
          0.9
        );
        c.live.hurt.value = 0;
        c.live.thrive.value = 0;
        aid.grow(c.show.value);
      },
    };
  },
};

// ------------------------------------------------------------------ those who mow
function grazer(name: 'HARE' | 'HORSE'): Scenario {
  const horse = name === 'HORSE';
  return {
    plan: { lie: 'open', sward: 0.21, sparse: 1.15 },
    *play(c) {
      const hero = c.beast(name);
      yield;
      const aid = c.help();
      const z = horse ? -0.05 : 0.2;
      const start = horse ? -0.75 : -0.32;
      const mouth = horse ? 1.3 : 0.3;
      const whole: Shot = {
        at: [horse ? 0 : 0.05, horse ? 0.75 : 0.17, z],
        wide: horse ? 3.6 : 1.7,
        turn: 0.2,
        rise: 0.12,
      };
      return {
        length: 14,
        beats: [0.4, 5, 9.6],
        still: 5.4,
        who: hero.whole(start, c.height(start, z), z),
        act: cuts(
          whole,
          [
            3.4,
            5.6,
            {
              at: [horse ? 0.45 : 0.12, horse ? 0.5 : 0.1, z],
              wide: horse ? 2.6 : 1.15,
              turn: 0.34,
              rise: 0.24,
            },
          ],
          [
            6,
            7.2,
            {
              at: [horse ? 0.7 : 0.5, horse ? 0.5 : 0.1, z],
              wide: horse ? 2.7 : 1.2,
              turn: 0.24,
              rise: 0.22,
            },
          ],
          [9, 11, { ...whole, turn: -0.14, rise: 0.2 }]
        ),
        help: { at: [0, 0.4, -0.1], wide: 3.9, turn: 0.3, rise: 0.2 },
        at(t, clock) {
          const p = idle(stand(), clock, horse ? 3 : 1);
          const gone = (horse ? 0.3 : 0.36) * (k(t, 3.3, 4) + k(t, 6.3, 7));
          const graze = Math.max(
            hump(t, 0.7, 1.5, 3, 3.4),
            hump(t, 3.9, 4.5, 6, 6.4),
            hump(t, 6.9, 7.5, 9, 9.7)
          );
          const going = Math.max(hump(t, 3.2, 3.4, 3.9, 4.1), hump(t, 6.2, 6.4, 6.9, 7.1));
          walk(
            hero,
            p,
            start,
            gone,
            horse ? 'walk' : 'bound',
            horse ? 0.45 : 0.16,
            horse ? 0.07 : 0.045,
            going,
            z,
            c
          );
          p.look *= 1 - graze;
          if (horse) {
            p.neck -= 1.35 * graze;
            p.head += 0.3 * graze + 0.03 * graze * Math.sin(clock * 6);
            p.wag += 0.35 * Math.sin(clock * 1.7) * Math.max(0, Math.sin(clock * 0.5));
          } else {
            p.pitch -= 0.34 * graze;
            p.lift -= 0.02 * graze;
            p.neck -= 0.85 * graze;
            p.head += 0.25 * graze + 0.07 * graze * Math.sin(clock * 15);
            p.ears -= 0.3 * graze;
            const up = k(t, 9.6, 10.6);
            p.ears += 0.25 * up * Math.max(0, Math.sin(clock * 2.2));
            p.neck += 0.12 * up;
          }
          hero.pose(p);
          const x = hero.root.position.x;
          tread(c, 0, x, z, 0.3 * (horse ? 1.6 : 1));
          c.live.bite.value.set(
            x + mouth,
            z,
            (horse ? 0.75 : 0.52) * k(t, 0.8, 8.8),
            horse ? 0.07 : 0.085
          );
          c.live.hurt.value = 0;
          c.live.thrive.value = 0;
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ the roe
const browser: Scenario = {
  plan: { lie: 'open', sward: 0.14, hedge: true, sparse: 1 },
  *play(c) {
    const hero = c.beast('ROE');
    yield;
    const guards = [0.62, 1.12, 1.62].map(x => c.aid('guards', x, 0.32));
    const z = -0.12;
    const start = -1.25;
    const whole: Shot = { at: [0, 0.5, -0.1], wide: 3.1, turn: 0.18, rise: 0.1 };
    return {
      length: 14,
      beats: [0.4, 5.4, 9.8],
      who: hero.whole(start, c.height(start, z), z),
      act: cuts(
        whole,
        [4.8, 6.6, { at: [0.35, 0.62, -0.2], wide: 1.8, turn: 0.3, rise: 0.08 }],
        [9.4, 11.4, { ...whole, turn: -0.12 }]
      ),
      help: { at: [0.5, 0.42, 0], wide: 3.2, turn: 0.3, rise: 0.18 },
      at(t, clock) {
        const p = idle(stand(), clock, 2);
        const gone = 1.05 * k(t, 0.8, 4.8);
        const bite = hump(t, 5.4, 6.4, 8.8, 9.6);
        walk(hero, p, start, gone, 'walk', 0.42, 0.1, hump(t, 0.7, 1.1, 4.5, 5), z, c);
        p.neck -= 0.16 * bite;
        p.look *= 1 - bite;
        p.look -= 0.95 * bite;
        p.head += 0.1 * bite * Math.sin(clock * 7);
        p.ears += 0.4 * k(t, 10, 10.6) * Math.max(0, Math.sin(clock * 2));
        p.neck += 0.08 * k(t, 10, 10.6);
        hero.pose(p);
        tread(c, 0, hero.root.position.x, z, 0.36);
        c.live.hurt.value = 0;
        c.live.thrive.value = 0;
        guards.forEach((g, i) => g.grow(k(c.show.value, i * 0.2, 0.6 + i * 0.2)));
      },
    };
  },
};

// ------------------------------------------------------------------ birds on the ground
/** Bows until the bill is at `y`, the neck helping. */
const dipper = (b: Bird, y: number) => {
  const stalks = ['heron', 'crane', 'goose'].includes(b.fowl.family);
  const shape = (n: number): BirdPose => {
    const p = perch();
    // Those with a long neck send that down, the rest go down whole.
    p.bow = n * (stalks ? 0.62 : 1.35);
    p.neck = n * (stalks ? 1.75 : 0.95);
    p.head = n * (stalks ? -0.1 : 0.25);
    p.lift = -n * b.fowl.height * (stalks ? 0.1 : 0.16);
    return p;
  };
  const most = bowTo(b.rig, b.fowl, y, shape);
  return (p: BirdPose, much: number) => {
    const s = shape(most * much);
    p.bow += s.bow;
    p.neck += s.neck;
    p.head += s.head;
    p.lift += s.lift;
    p.look *= 1 - much;
    p.tilt *= 1 - much;
  };
};
/** Hops: up and down, both feet together. */
const hop = (p: BirdPose, t: number, high: number) => {
  const up = Math.sin(Math.PI * t);
  p.lift += high * up;
  p.feet.forEach(f => {
    f[1] += high * up * 0.92;
    f[0] -= high * 0.4 * up;
  });
};
const strut = (p: BirdPose, phase: number, stride: number, high: number, share: number) =>
  p.feet.forEach((f, i) => {
    const t = (((phase + i * 0.5) % 1) + 1) % 1;
    if (t < 0.6) f[0] += share * stride * (0.5 - t / 0.6);
    else {
      const s = (t - 0.6) / 0.4;
      f[0] += share * stride * (ease(s) - 0.5);
      f[1] += share * high * Math.sin(Math.PI * s);
    }
    if (i) p.neck += share * 0.12 * Math.sin(phase * Math.PI * 4);
  });

function seeds(species: Species, brood: boolean): Scenario {
  return {
    plan: { lie: 'open', sward: 0.075, seeds: true, sparse: 0.9 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const size = hero.fowl.half;
      const { long } = hero;
      const z = 0.24;
      const mates: Array<{ b: Bird; x: number; z: number; way: number; s: number }> = [];
      const others: Array<[number, number, number]> = brood
        ? [
            [0.62, 0.42, -1],
            [0.92, 0.2, -1],
            [0.5, 0.02, 1],
            [-0.5, 0.44, 1],
          ]
        : [
            [4.2, -1.6, -1],
            [-3.4, -2.6, 1],
          ].map(([a, b2, w]) => [a * long * 0.42, z + b2 * long * 0.3, w]);
      for (const [x, y, way] of others) {
        const b = c.bird(brood ? { sci: 'Coturnix coturnix' } : species, brood ? 0.72 : 0.97);
        mates.push({ b, x, z: Math.min(0.5, y), way, s: x * 3.1 });
        yield;
      }
      const dip = dipper(hero, 0.004);
      const dips = mates.map(m => dipper(m.b, 0.004));
      const grain = c.motes(46, Math.max(0.0032, size * 0.018), '#ffc65a');
      const span = long * 2.4;
      const spots = Array.from({ length: 46 }, (_, i) => {
        const x = -0.35 * span + ((i * 0.755) % 1) * span;
        const gz = z + 0.05 + (((i * 0.57) % 1) - 0.4) * long * 0.9;
        return { x, z: Math.min(0.58, gz), y: c.height(x, Math.min(0.58, gz)) + 0.006 };
      });
      const aid = c.help();
      const start = -long * 0.7;
      const whole: Shot = {
        at: [0.1 * long, hero.fowl.height * 0.7, z],
        wide: long * 2.9 + (brood ? 0.3 : 0.08),
        turn: 0.16,
        rise: 0.2,
      };
      const close: Shot = {
        at: [long * 0.35, hero.fowl.height * 0.4, z],
        wide: long * 1.7 + 0.03,
        turn: 0.32,
        rise: 0.22,
      };
      return {
        length: 13,
        beats: [0.4, 4.8, 9],
        who: hero.whole(start, c.height(start, z), z),
        act: cuts(
          whole,
          [0.4, 2.4, close],
          [4.6, 6.4, whole],
          [9, 11, { ...whole, wide: whole.wide * 1.25, turn: -0.14 }]
        ),
        help: { at: [0, 0.42, -0.1], wide: 3.6, turn: 0.3, rise: 0.2 },
        at(t, clock) {
          const n = 7;
          const each = 11 / n;
          const i = Math.min(n - 1, Math.floor(Math.max(0, t - 0.6) / each));
          const f = Math.max(0, t - 0.6) / each - i;
          const over = t > 0.6 + n * each;
          const go = t > 0 && !over ? f : 1;
          const x = start + ((i + (t > 0 ? k(go, 0, 0.3) : 0)) * long) / n / 0.62;
          const p = idleBird(perch(), clock);
          const peck =
            t > 0.6 && !over
              ? Math.max(hump(f, 0.36, 0.46, 0.5, 0.6), hump(f, 0.64, 0.74, 0.78, 0.9))
              : 0;
          if (t > 0.6 && !over && f < 0.3) {
            if (size > 0.24) strut(p, f / 0.3, (long / n / 0.62) * 0.6, hero.fowl.height * 0.2, 1);
            else hop(p, f / 0.3, hero.fowl.height * 0.35);
          }
          dip(p, peck);
          hero.pose(p);
          hero.root.position.set(x, c.height(x, z), z);
          tread(c, 0, x, z, long * 0.45);
          mates.forEach((m, q) => {
            const b = idleBird(perch(), clock + 3 * q, q + 1);
            const beat = (clock * 0.42 + m.s) % 1;
            const busy = t > 0 ? 1 : 0.6;
            dips[q](
              b,
              busy * Math.max(hump(beat, 0.3, 0.37, 0.4, 0.47), hump(beat, 0.55, 0.62, 0.66, 0.74))
            );
            const wander = Math.sin(clock * 0.23 + m.s) * long * 0.2;
            const going = Math.abs(Math.cos(clock * 0.23 + m.s)) * (beat < 0.25 ? 1 : 0);
            strut(b, clock * 1.8, m.b.fowl.height * 0.3, m.b.fowl.height * 0.12, going * 0.8);
            m.b.pose(b);
            const mx = m.x + wander;
            m.b.root.position.set(mx, c.height(mx, m.z), m.z);
            m.b.root.rotation.y =
              m.way > 0 ? 0.4 * Math.sin(m.s) : Math.PI + 0.5 * Math.sin(m.s * 2);
            if (q < 3) tread(c, q + 1, mx, m.z, long * (brood ? 0.24 : 0.4));
          });
          // Seeds go where the bill has been.
          spots.forEach((s, q) => {
            grain.at.set([s.x, s.y, s.z], q * 3);
            const eaten = t > 0 ? k(t, 1 + (q / 46) * 9, 1.4 + (q / 46) * 9) : 0;
            grain.power[q] =
              (0.62 + 0.25 * Math.sin(clock * 2 + q)) * (1 - eaten * (q % 5 ? 1 : 0));
          });
          grain.update();
          c.live.hurt.value = 0;
          c.live.thrive.value = 0;
          aid.grow(c.show.value);
        },
      };
    },
  };
}

function digger(species: Species): Scenario {
  return {
    plan: { lie: 'root', sward: 0.07, sparse: 0.9 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const f = hero.fowl;
      const { long } = hero;
      const z = PLOT.front - 0.11;
      const spot = 0.9;
      const [first, second] = [
        grub(Math.max(0.026, Math.min(0.036, f.girth * 0.7))),
        worm(Math.max(0.09, f.girth * 2.4)),
      ];
      const extra = [0.26, 0.4, 0.72].map((dx, i) => {
        const g = grub(0.026);
        g.position.set(spot + dx, -0.12 - 0.07 * (i % 2), PLOT.front + 0.005);
        g.rotation.z = i * 2;
        c.scene.add(g);
        return g;
      });
      c.scene.add(first, second);
      const crumbs = c.spray(40, '#3a2616', 0.0055);
      const dip = dipper(hero, -0.012);
      const aid = c.help(0.2, -0.5);
      const start = spot - long * 1.25;
      const reach = f.bill[0];
      const stops = [start, spot - reach - 0.02, spot + long * 0.5 - reach];
      const whole: Shot = {
        at: [spot - long * 0.1, hero.top * 0.52 - 0.02, z],
        wide: Math.max(0.5, long * 2.5, hero.top * 3.4),
        turn: 0.18,
        rise: 0.12,
      };
      const under: Shot = {
        at: [spot + 0.05, -0.02, z],
        wide: Math.max(0.42, long * 1.7),
        turn: 0.1,
        rise: 0.08,
      };
      return {
        length: 13.5,
        beats: [0.4, 4.6, 9.4],
        still: 5.95,
        who: hero.whole(start, c.height(start, z), z),
        act: cuts(
          under,
          [3, 4.6, whole],
          [9.2, 11.4, { ...whole, wide: whole.wide * 1.5, turn: -0.14, rise: 0.1 }]
        ),
        help: { at: [0.4, 0.92, -0.1], wide: 3.8, turn: 0.3, rise: 0.1 },
        at(t, clock) {
          const p = idleBird(perch(), clock);
          const legs = [hump(t, 1.4, 1.5, 3.1, 3.2), hump(t, 6.9, 7, 7.7, 7.8)];
          const [a, b] = [
            Math.min(1, Math.max(0, (t - 1.4) / 1.8)),
            Math.min(1, Math.max(0, (t - 6.9) / 0.9)),
          ];
          const hops = 3;
          const at = (q: number) =>
            (Math.floor(q * hops) + ease(Math.min(1, (q * hops - Math.floor(q * hops)) * 1.6))) /
            hops;
          const x =
            stops[0] +
            (stops[1] - stops[0]) * Math.min(1, at(a)) +
            (stops[2] - stops[1]) * Math.min(1, at(b));
          const q = legs[0] ? a : b;
          if (legs[0] + legs[1] > 0.5) {
            const h = Math.min(1, ((q * hops) % 1) * 1.6);
            if (f.half > 0.24) strut(p, q * hops, long * 0.3, f.height * 0.2, 1);
            else hop(p, h, f.height * 0.4);
          }
          // It tilts its head to the ground first.
          const hark = Math.max(hump(t, 3.4, 3.7, 4.3, 4.5), hump(t, 7.9, 8.1, 8.4, 8.6));
          p.look = mix(p.look, 0.5, hark);
          p.tilt = mix(p.tilt, 0.6, hark);
          p.bow += 0.3 * hark;
          const strike = Math.max(
            hump(t, 4.45, 4.6, 4.75, 4.95),
            hump(t, 5.05, 5.2, 5.35, 6),
            hump(t, 8.55, 8.7, 8.95, 9.8)
          );
          dip(p, strike);
          const lift = Math.max(k(t, 5.5, 6), 0) * (1 - k(t, 6.4, 6.7));
          p.neck -= 0.5 * lift;
          p.jaw +=
            0.22 *
            Math.max(
              hump(t, 4.5, 4.55, 5.25, 5.35),
              hump(t, 6.2, 6.3, 6.5, 6.65),
              hump(t, 10, 10.1, 10.3, 10.5)
            );
          hero.pose(p);
          hero.root.position.set(x, c.height(x, z), z);
          tread(c, 0, x, z, long * 0.5);
          const bill = hero.rig.bones[2];
          const tip = new Vector3(f.bill[0] - f.head[0], f.bill[1] - f.head[1], 0.002);
          hero.root.updateMatrixWorld(true);
          bill.localToWorld(tip);
          const taken = (m: Mesh, from: P3, get: number, gone: number, turn: number) => {
            const h = k(t, get, get + 0.12);
            m.position.set(mix(from[0], tip.x, h), mix(from[1], tip.y, h), mix(from[2], tip.z, h));
            m.rotation.z = turn + 0.3 * Math.sin(clock * (t > get ? 14 : 2.4));
            m.scale.setScalar(Math.max(1e-3, 1 - k(t, gone, gone + 0.25)));
          };
          taken(first, [spot, -0.045, PLOT.front + 0.006], 5.2, 6.35, 0.4);
          taken(second, [spot + long * 0.5, -0.03, PLOT.front + 0.005], 8.75, 10.1, 1.2);
          extra.forEach((g, i) => (g.rotation.z = i * 2 + 0.16 * Math.sin(clock * 1.6 + i)));
          crumbs.set(
            t < 8 ? t - 4.62 : t - 8.72,
            [t < 8 ? spot : spot + long * 0.5, 0.01, z + 0.02],
            [0, 0.7, 0.2],
            0.7,
            0.7
          );
          c.live.hurt.value = t === 0 ? 0 : 0.55 * k(t, 0.2, 1) * (1 - k(t, 6, 8));
          c.live.thrive.value = k(t, 9.4, 11.4);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ birds in the vine
function gleaner(species: Species): Scenario {
  return {
    plan: { lie: 'root', sward: 0.12, sparse: 1 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const f = hero.fowl;
      const { long } = hero;
      const z = rowOf('root') + 0.26;
      const y = 1.16;
      const twig = c.twig(
        [-0.62, y + 0.02, z],
        [0.72, y - 0.01, z + 0.02],
        Math.max(0.004, f.girth * 0.16)
      );
      const on = (x: number) =>
        twig.getPoint(Math.min(1, Math.max(0, (x + 0.62) / 1.34))).y +
        Math.max(0.004, f.girth * 0.16) * 0.8;
      const eaten = { value: 0 };
      const prey = caterpillar(Math.min(0.038, Math.max(0.024, f.girth * 0.95)));
      c.scene.add(prey.group);
      const target = 0.2;
      const reach = f.bill[0] + long * 0.1;
      const start = target - reach - long * 0.95;
      const leafAt: P3 = [target + 0.012, on(target) + f.height * 0.62, z + 0.015];
      const size = 0.062 + f.girth * 0.7;
      c.leaf(
        [leafAt[0] + size * 0.25, leafAt[1] - size * 0.32, leafAt[2] - 0.012],
        size,
        [-0.32, 0.25, -0.9],
        eaten,
        [target + 0.13, on(target + 0.13), z]
      );
      const calm = { value: 0 };
      const some: Array<[number, number, number, number]> = [
        [-0.36, 0.045, 0.06, 0.4],
        [-0.5, -0.05, 0.05, 2.6],
        [0.42, 0.05, 0.062, -0.5],
        [0.55, -0.06, 0.055, 2.3],
        [-0.18, -0.075, 0.05, 2.9],
        [0.02, -0.1, 0.056, 3.4],
      ];
      some.forEach(([x, dy, s, a], i) =>
        c.leaf(
          [x, y + dy, z + (i % 2 ? 0.02 : -0.04)],
          s,
          [-0.35 + 0.2 * (i % 3), 0.4 * (i % 2 ? 1 : -1), a],
          calm,
          [x + 0.05, on(x + 0.05), z]
        )
      );
      const aid = c.help(-0.15, -0.35);
      const spark = c.motes(14, 0.012, '#ffd070');
      const shape = (n: number) => {
        const p = perch();
        p.bow = 0.55 * n;
        p.neck = -0.1 * n;
        p.head = -0.2 * n;
        p.surge = long * 0.08 * n;
        return p;
      };
      const close: Shot = {
        at: [target - 0.01, leafAt[1], z],
        wide: Math.max(0.2, long * 1.2),
        turn: 0.2,
        rise: 0.06,
      };
      const whole: Shot = {
        at: [target - long * 0.4, y + f.height * 0.6, z],
        wide: long * 2.5,
        turn: 0.26,
        rise: 0.08,
      };
      return {
        length: 14,
        beats: [0.4, 4.4, 9],
        still: 7,
        who: hero.whole(start, on(start), z),
        act: cuts(
          close,
          [3.2, 5, whole],
          [
            8.8,
            11.6,
            { at: [0.1, y, z - 0.1], wide: Math.max(1.1, long * 4), turn: -0.12, rise: 0.08 },
          ]
        ),
        help: { at: [0, 1.2, -0.1], wide: 3.1, turn: 0.28, rise: 0.08 },
        at(t, clock) {
          const p = idleBird(perch(), clock);
          const hops = [k(t, 3.6, 3.95), k(t, 4.7, 5.05)];
          const x = start + long * 0.475 * (hops[0] + hops[1]);
          for (const [a, b] of [
            [3.6, 3.95],
            [4.7, 5.05],
          ])
            if (t > a && t < b) hop(p, (t - a) / (b - a), f.height * 0.5);
          const aim = hump(t, 5.4, 5.7, 6.4, 6.5);
          p.look = mix(p.look, 0.45, aim);
          p.tilt = mix(p.tilt, -0.35, aim);
          const lunge = hump(t, 6.5, 6.62, 6.8, 7.2);
          const s = shape(lunge);
          p.look *= 1 - lunge;
          p.tilt *= 1 - lunge;
          p.bow += s.bow;
          p.neck += s.neck;
          p.head += s.head;
          p.surge += s.surge;
          p.wings += 0.5 * lunge;
          const shake = hump(t, 7.3, 7.45, 7.9, 8.05);
          p.look += 0.7 * shake * Math.sin(t * 34);
          const gulp = hump(t, 8.2, 8.4, 8.7, 8.95);
          p.neck -= 0.45 * gulp;
          p.head -= 0.3 * gulp;
          p.jaw += 0.3 * Math.max(hump(t, 6.45, 6.55, 6.62, 6.7), hump(t, 8.3, 8.4, 8.6, 8.7));
          // Afterwards it sings, if anything.
          const sing = hump(t, 10.2, 10.5, 13, 13.6) * Math.max(0, Math.sin(clock * 9));
          p.jaw += 0.28 * sing;
          p.neck -= 0.1 * sing;
          hero.pose(p);
          hero.root.position.set(x, on(x), z);
          const tip = new Vector3(f.bill[0] - f.head[0], f.bill[1] - f.head[1], 0);
          hero.root.updateMatrixWorld(true);
          hero.rig.bones[2].localToWorld(tip);
          const got = t > 6.62 ? 1 : 0;
          const creep = 0.012 * (clock * 0.12 - Math.floor(clock * 0.12)) * (1 - got);
          prey.step(got ? 0.3 + 0.3 * Math.sin(clock * 11) : 0.5 + 0.5 * Math.sin(clock * 1.7));
          prey.group.position.set(
            got ? tip.x + 0.004 : leafAt[0] - 0.004 + creep,
            got ? tip.y - 0.003 : leafAt[1] + size * 0.02,
            got ? tip.z : leafAt[2] + 0.01
          );
          prey.group.rotation.set(0, got ? 1.35 : 0.1, got ? 0 : -0.35);
          prey.group.scale.setScalar(Math.max(1e-3, 1 - k(t, 8.45, 8.7)));
          eaten.value = t === 0 ? 0.42 : 0.3 + 0.55 * k(t, 0, 5);
          for (let i = 0; i < 14; i += 1) {
            const age = (t - 6.62) * 1.4;
            const a = i * 2.4;
            spark.at.set(
              [
                leafAt[0] + Math.cos(a) * age * 0.05,
                leafAt[1] + Math.sin(a) * age * 0.05 - age * age * 0.02,
                leafAt[2] + 0.02,
              ],
              i * 3
            );
            spark.power[i] = age > 0 && age < 1 ? (1 - age) * 0.8 : 0;
          }
          spark.update();
          c.live.hurt.value = 0;
          c.live.thrive.value = k(t, 9, 11.5);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

/** Bark: the bird holds on to the stem and hammers. */
function barker(species: Species): Scenario {
  return {
    plan: { lie: 'root', sward: 0.12, sparse: 1 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const f = hero.fowl;
      const { long } = hero;
      const [sx, sz] = [0.34, 0.3];
      const stem = snag(sx, sz, 2.1, c.height(sx, sz), c.glow);
      c.scene.add(stem.mesh);
      yield;
      const chips = c.spray(36, '#c8a878', 0.0032);
      const larvae = [0, 1, 2].map(i => {
        const g = grub(0.024);
        c.scene.add(g);
        g.position.set(sx - 0.03 + i * 0.03, 1.3 + 0.075 * i, sz + 0.086);
        g.rotation.z = i * 1.7;
        return g;
      });
      const aid = c.help(-0.55, -0.35);
      const y0 = 1.02;
      const surface = stem.side(y0 + long * 0.3) + 0.002;
      const bow = (STAND_TILT(f) - 0.2) * 1;
      const close: Shot = {
        at: [surface - f.height * 0.2, y0 + long * 0.55, sz],
        wide: long * 2.5 + 0.06,
        turn: -0.5,
        rise: 0.05,
      };
      return {
        length: 13,
        beats: [0.4, 4.6, 9],
        who: {
          at: [surface - hero.top * 0.2, y0 + long * 0.24, sz],
          wide: long * 2.3,
          turn: -0.5,
          rise: 0.05,
        },
        act: cuts(
          close,
          [
            4.4,
            6,
            {
              at: [surface, y0 + long * 0.85, sz],
              wide: long * 1.6 + 0.05,
              turn: -0.62,
              rise: 0.04,
            },
          ],
          [8.8, 11, { at: [0.1, 1.05, sz - 0.1], wide: 1.9, turn: -0.3, rise: 0.08 }]
        ),
        help: { at: [-0.2, 1.2, -0.1], wide: 3.1, turn: 0.28, rise: 0.08 },
        at(t, clock) {
          const p = perch();
          const free = t === 0 || t > 9.4 ? 1 : 0.25;
          const idleOne = idleBird(perch(), clock);
          p.bow = bow;
          p.lift = -Math.max(0, f.height - f.girth * 1.2);
          p.neck = 0.34;
          p.head = 0.42;
          p.look = idleOne.look * free * 0.8;
          p.tilt = idleOne.tilt * free;
          const climb = long * 0.3 * (k(t, 0.8, 1.1) + k(t, 1.5, 1.8));
          const drum = Math.max(
            hump(t, 2.4, 2.5, 3.3, 3.4),
            hump(t, 3.8, 3.9, 4.6, 4.7),
            hump(t, 5.4, 5.5, 6.3, 6.4)
          );
          p.neck += drum * 0.3 * Math.sin(t * 74);
          p.look *= 1 - drum;
          const pull = hump(t, 6.7, 6.9, 7.3, 7.6);
          p.head += 0.2 * pull;
          p.neck -= 0.4 * hump(t, 7.6, 7.8, 8.1, 8.4);
          p.jaw = 0.2 * hump(t, 7.7, 7.8, 8, 8.1);
          p.tail = -0.32;
          hero.pose(p);
          hero.root.position.set(surface, y0 + climb, sz);
          // The stem is its ground.
          hero.root.rotation.z = Math.PI / 2;
          larvae.forEach((g, i) => {
            g.rotation.z = i * 1.7 + 0.2 * Math.sin(clock * 2 + i);
            if (i === 0) g.scale.setScalar(Math.max(1e-3, 1 - k(t, 7, 7.3)));
          });
          chips.set(
            t > 2.4 ? (t < 6.5 ? (t - 2.4) % 1.5 : t - 5.4) : -1,
            [surface - 0.005, y0 + climb + long * 0.62, sz + 0.02],
            [-0.7, 0.4, 0.35],
            0.8,
            1
          );
          c.live.hurt.value = 0;
          c.live.thrive.value = k(t, 9, 11);
          aid.grow(c.show.value);
        },
      };
    },
  };
}
const STAND_TILT = (f: Fowl0) => (f.family === 'woodpecker' ? 1.08 : 0.6);
type Fowl0 = { family: string };

// ------------------------------------------------------------------ on the wing
/** Midges over the row. */
function midges(c: Cast, many: number, mid: P3, wide: P3) {
  const m = c.motes(many, 0.013, '#ffe2a0');
  const home = Array.from(
    { length: many },
    (_, i) =>
      [0, 1, 2].map(a => mid[a] + (((i * [0.819, 0.671, 0.55][a]) % 1) - 0.5) * wide[a]) as P3
  );
  const taken = new Float32Array(many).fill(-1);
  return {
    step(clock: number, t: number, hunters: Vector3[], r: number) {
      if (t < 0.05) taken.fill(-1);
      home.forEach((h, i) => {
        const p: P3 = [
          h[0] + 0.05 * Math.sin(clock * 1.9 + i) + 0.02 * Math.sin(clock * 7 + i * 3),
          h[1] + 0.05 * Math.sin(clock * 1.4 + i * 2) + 0.02 * Math.cos(clock * 6 + i),
          h[2] + 0.05 * Math.cos(clock * 1.6 + i),
        ];
        m.at.set(p, i * 3);
        if (taken[i] < 0 && t > 0.3)
          for (const q of hunters)
            if ((q.x - p[0]) ** 2 + (q.y - p[1]) ** 2 + (q.z - p[2]) ** 2 < r * r) taken[i] = clock;
        const age = taken[i] < 0 ? -1 : (clock - taken[i]) * 3;
        // One bright moment, and it is gone.
        m.power[i] = age < 0 ? 0.55 : Math.max(0, 1 - age) * 1.6;
      });
      m.update();
    },
  };
}

function flies(
  f: Flyer,
  line: CatmullRomCurve3,
  u: number,
  clock: number,
  seed: number,
  pace_: number
) {
  const { build } = f.fowl.look;
  const p = line.getPointAt(((u % 1) + 1) % 1);
  const way = line.getTangentAt(((u % 1) + 1) % 1);
  const next = line.getTangentAt((((u + 0.02) % 1) + 1) % 1);
  const turn = way.x * next.z - way.z * next.x;
  f.root.position.copy(p);
  head(f.root, way, Math.max(-0.95, Math.min(0.95, turn * 9 * pace_)));
  const beat = clock * build.beat + seed;
  // It beats going up, and glides going down.
  const work = Math.min(
    1,
    Math.max(0.12, 0.62 + way.y * 1.6 - build.glide * 0.35 * Math.sin(clock * 0.9 + seed))
  );
  flap(f.wings, beat, 0.72 * work, 1, 0.1 + 0.1 * (1 - work));
}

function catcher(species: Species, sallies: boolean): Scenario {
  return {
    plan: { lie: 'root', sward: 0.13, sparse: 1 },
    *play(c) {
      const wing = c.flyer(species);
      yield;
      const sits = c.bird(species);
      yield;
      const flock = sallies ? [wing] : [wing, c.flyer(species), c.flyer(species)];
      yield;
      const f = sits.fowl;
      const { long } = sits;
      const z = rowOf('root');
      // Small ones sit on the top wire between two vines, the bigger on a branch laid over it.
      const wire = 1.62 + c.height(0, rowOf('root'));
      const heavy = f.girth > 0.034;
      if (heavy)
        c.twig([-0.62, wire + 0.0, rowOf('root')], [0.5, wire + 0.03, rowOf('root')], 0.009);
      const seat = new Vector3(-0.08, wire + (heavy ? 0.02 : 0.0015), rowOf('root'));
      const big = Math.max(1, f.half / 0.16);
      const ring = (s: number, r: number, y: number) =>
        new CatmullRomCurve3(
          Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return new Vector3(
              0.25 + Math.cos(a) * r * 1.15 * s,
              y + 0.16 * Math.sin(a * 2 + r * 5),
              z - 0.1 + Math.sin(a) * r * 0.62
            );
          }),
          true
        );
      const rounds = [
        ring(1, 0.92 + 0.1 * big, 2.1),
        ring(1, 0.7 + 0.1 * big, 1.92),
        ring(-1, 1.05 + 0.1 * big, 2.28),
      ];
      const out = [1, 0.7, 1.15].map(
        (s, i) =>
          new CatmullRomCurve3(
            [
              seat.clone().add(new Vector3(0, f.height, 0)),
              new Vector3(seat.x + 0.35 * s, seat.y + 0.12 + 0.1 * i, z + 0.06),
              new Vector3(seat.x + 0.85 * s, seat.y + 0.27 - 0.07 * i, z - 0.05),
              new Vector3(seat.x + 0.72 * s, seat.y + 0.36, z - 0.22),
              new Vector3(seat.x + 0.2 * s, seat.y + 0.24, z - 0.1),
              seat.clone().add(new Vector3(0, f.height, 0)),
            ],
            false
          )
      );
      const cloud = midges(c, 110, [0.28, 2.1, z - 0.08], [2, 0.75, 0.9]);
      const aid = c.help(0.7, -0.5);
      const whole: Shot = sallies
        ? {
            at: [seat.x + 0.36, seat.y + 0.19, z],
            wide: Math.max(0.95, long * 4),
            turn: 0.2,
            rise: 0.02,
          }
        : { at: [0.25, 2, z], wide: 2 + f.half, turn: 0.18, rise: 0.03 };
      const eyes: Vector3[] = [];
      return {
        length: 13,
        beats: [0.4, 4.6, 9],
        still: sallies ? 5.35 : 7.8,
        who: sits.whole(seat.x, seat.y, z),
        act: cuts(
          whole,
          [4.4, 6.4, { ...whole, wide: whole.wide * (sallies ? 0.92 : 0.78), turn: 0.42 }],
          [8.8, 11, { at: [0.1, 1.62, z - 0.1], wide: 2.9, turn: -0.14, rise: 0.05 }]
        ),
        help: { at: [0.2, 1.3, -0.1], wide: 3.4, turn: 0.28, rise: 0.07 },
        at(t, clock) {
          eyes.length = 0;
          let away = t > 0.9 && t < 12.2;
          if (sallies) {
            // Out from the twig, a snap, and back to it.
            const trips: Array<[number, number, number]> = [
              [1.2, 3.2, 0],
              [4.8, 6.5, 1],
              [7.9, 10, 2],
            ];
            const trip = trips.find(([a, b]) => t > a && t < b);
            away = Boolean(trip);
            wing.root.visible = away;
            if (trip) {
              const u = (t - trip[0]) / (trip[1] - trip[0]);
              flies(
                wing,
                out[trip[2]],
                Math.min(0.999, ease(u) * 0.55 + u * 0.45),
                clock * 1.15,
                0,
                0.35
              );
              const last = k(u, 0.88, 1);
              flap(
                wing.wings,
                clock * f.look.build.beat * 1.15,
                0.8,
                1 - 0.55 * last,
                0.2 + 0.5 * last
              );
              eyes.push(wing.root.position);
            }
          } else {
            const first = Math.max(0, t - 0.9);
            flock.forEach((b, i) => {
              b.root.visible = t > 0.9 || i > 0;
              const speed = (0.092 - 0.012 * i) / Math.sqrt(big);
              const u = (i ? clock * speed : 0.52 + first * speed) + i * 0.31;
              flies(b, rounds[i], u, clock, i * 2, 1);
              if (b.root.visible) eyes.push(b.root.position);
            });
            if (t > 0.9 && t < 2) {
              // The first of them leaves the twig for the round.
              const a = k(t, 0.9, 2);
              wing.root.position.lerpVectors(
                seat.clone().add(new Vector3(0, f.height, 0)),
                wing.root.position.clone(),
                a
              );
            }
            away = t > 0.9;
          }
          sits.root.visible = !away;
          const p = idleBird(perch(), clock);
          sits.pose(p);
          sits.root.position.copy(seat);
          cloud.step(clock, t, eyes, Math.max(0.12, f.half * 0.7));
          c.live.hurt.value = 0;
          c.live.thrive.value = k(t, 9, 11);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ from a post, on to a vole
function raptor(species: Species): Scenario {
  return {
    plan: { lie: 'root', bores: VOLES, sward: 0.12, sparse: 1 },
    *play(c) {
      const sits = c.bird(species);
      yield;
      const wing = c.flyer(species);
      yield;
      const prey = c.beast('VOLE', { shells: 8, strands: 0, coarse: 1 });
      yield;
      const mice = yield* voles(c);
      const f = sits.fowl;
      const [px, pz] = [-0.3, 0.06];
      const tall = Math.max(1.05, 1.45 - f.half * 0.25);
      const post = c.aid('perch', px, pz);
      post.group.scale.set(1, tall / 2.35, 1);
      const foot = c.height(px, pz);
      post.group.position.y = foot * (1 - tall / 2.35);
      const seat = new Vector3(px, foot + tall + 0.016, pz);
      const crumbs = c.spray(50, '#4a3a20', 0.009);
      const aid = c.help(0.6, -0.6);
      const spot = new Vector3(0.72, 0, 0.2);
      spot.y = c.height(spot.x, spot.z);
      const high = new Vector3(0, f.height, 0);
      const down = new CatmullRomCurve3([
        seat.clone().add(high),
        new Vector3(0, seat.y + f.height * 0.6, pz + 0.05),
        new Vector3(0.42, 0.62, 0.16),
        spot.clone().add(new Vector3(0, f.girth * 1.3, 0)),
      ]);
      const back = new CatmullRomCurve3([
        spot.clone().add(new Vector3(0, f.girth * 1.3, 0)),
        new Vector3(1.05, 0.55, 0.36),
        new Vector3(0.85, 1, 0.46),
        new Vector3(0.3, 1.3 + f.half * 0.3, 0.34),
        seat.clone().add(new Vector3(0.1, f.height * 1.3, 0)),
        seat.clone().add(high),
      ]);
      const whole: Shot = {
        at: [0, 0.72 + f.half * 0.12, 0.15],
        wide: 2.7 + f.half * 0.5,
        turn: 0.18,
        rise: 0.08,
      };
      return {
        length: 14,
        beats: [0.4, 4.6, 9.6],
        still: 5.75,
        who: {
          ...sits.whole(seat.x, seat.y, pz),
          turn: f.family === 'owl' ? 0.86 : 0.55,
          rise: 0.04,
        },
        act: cuts(
          { at: [0.72, 0, 0.35], wide: 1.5, turn: 0.1, rise: 0.12 },
          [2.6, 4.2, whole],
          [9.4, 11.6, { ...whole, turn: -0.14 }]
        ),
        help: { at: [0.5, 1.05, -0.1], wide: 3.8, turn: 0.28, rise: 0.09 },
        at(t, clock) {
          const away = t > 4.9 && t < 9.4;
          const caught = t > 6.1;
          const p = idleBird(perch(), clock);
          const aim = hump(t, 3, 3.4, 4.7, 4.9);
          p.look = mix(p.look, 0.2, aim);
          p.tilt *= 1 - aim;
          p.head += 0.4 * aim;
          p.bow += 0.35 * hump(t, 4.2, 4.7, 4.85, 4.95);
          sits.pose(p);
          sits.root.position.copy(seat);
          sits.root.visible = !away;
          wing.root.visible = away;
          if (away) {
            const drop = Math.min(1, (t - 4.9) / 1.25);
            const hold = t < 6.9;
            if (hold) {
              const u = ease(drop) * 0.6 + drop * 0.4;
              const at = Math.min(0.999, u);
              wing.root.position.copy(down.getPointAt(at));
              const way = down.getTangentAt(at);
              if (drop >= 1) way.set(1, 0.25, 0);
              const brake = k(t, 5.75, 6.15);
              // Tipped to us on the way down, so that its spread is seen.
              head(wing.root, way, 0.75 * hump(t, 4.9, 5.2, 5.6, 6.1));
              flap(
                wing.wings,
                clock * 7,
                0.1 + 0.3 * hump(t, 6.1, 6.2, 6.6, 6.9),
                1 - 0.12 * brake,
                0.18 + 0.75 * brake
              );
            } else {
              const u = Math.min(0.999, (t - 6.9) / 2.5);
              const e = u * 0.6 + ease(u) * 0.4;
              wing.root.position.copy(back.getPointAt(Math.min(0.999, e)));
              head(wing.root, back.getTangentAt(Math.min(0.999, e)), Math.sin(u * Math.PI) * 0.4);
              const last = k(u, 0.9, 1);
              flap(
                wing.wings,
                clock * Math.min(14, f.look.build.beat * 1.35),
                0.75,
                1 - 0.4 * last,
                0.15 + 0.3 * last
              );
            }
          }
          // The vole crosses the grass; then it is carried.
          const v = stand();
          const run = Math.min(1, t / 6.05);
          const vx = t === 0 ? 1.1 + 0.02 * Math.sin(clock) : mix(1.55, spot.x, ease(run));
          step(v, 'bound', t * 5, 0.035, 0.008, t > 0 && !caught ? 0.8 : 0);
          v.head += 0.06 * Math.sin(clock * 15);
          prey.pose(v);
          prey.root.scale.setScalar(1.15);
          if (caught && away) {
            const q = wing.root.position;
            prey.root.position.set(q.x - 0.02, q.y - f.girth * 1.25 - 0.02, q.z);
            prey.root.rotation.set(0, Math.PI, -0.9);
          } else {
            prey.root.position.set(vx, c.height(vx, spot.z), spot.z);
            prey.root.rotation.set(0, Math.PI, 0);
          }
          prey.root.visible = t < 9.4;
          tread(c, 1, prey.root.position.x, spot.z, 0.09, caught ? 0 : 1);
          if (t > 5.9) tread(c, 0, spot.x, spot.z, 0.3, hump(t, 5.9, 6.1, 7.2, 8.4));
          else tread(c, 0, 0, -9, 0.1, 0);
          crumbs.set(t - 6.1, [spot.x, spot.y + 0.02, spot.z], [0.2, 0.9, 0.3], 1.4, 0.2);
          mice(clock, t > 6.2 ? (t - 6.2) / 2 : 0);
          c.live.hurt.value = t === 0 ? 0.2 : 0.75 * k(t, 0.2, 1.2) * (1 - k(t, 7, 9));
          c.live.thrive.value = k(t, 9.4, 11.6);
          aid.grow(c.show.value);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ by the water
function wader(species: Species): Scenario {
  return {
    plan: { lie: 'shore', sward: 0.12, sparse: 0.9 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const f = hero.fowl;
      const { long } = hero;
      const tall = Math.max(f.bill[1], f.head[1]) + f.headR;
      const z = 0.3;
      // As deep as its legs allow.
      const deep = Math.min(0.24, Math.max(0.0, (f.height - f.girth) * 0.55));
      let start = -0.55;
      while (start < 1.2 && c.height(start, z) > -0.075 - deep) start += 0.01;
      const goes = Math.min(0.5, long * 0.8);
      start -= goes * 0.6;
      const frog = c.motes(18, 0.02, '#ffe9b0');
      const aid = c.help();
      const dipTo = -Math.max(0.01, deep * 0.6);
      const dip = dipper(hero, dipTo);
      const whole: Shot = {
        at: [start + goes * 0.6, tall * 0.42 - 0.05, z],
        wide: Math.max(0.7, long * 2.1, tall * 2.1),
        turn: 0.2,
        rise: 0.1,
      };
      return {
        length: 13,
        beats: [0.4, 4.6, 9],
        still: 6.4,
        who: hero.whole(start, -deep * 0.7, z),
        act: cuts(
          whole,
          [
            3.8,
            5.4,
            {
              ...whole,
              wide: whole.wide * 0.8,
              turn: 0.34,
              at: [whole.at[0] + f.bill[0] * 0.4, whole.at[1] - tall * 0.08, z],
            },
          ],
          [8.8, 11, { at: [0, 0.35, -0.1], wide: 3.2, turn: -0.12, rise: 0.12 }]
        ),
        help: { at: [-0.1, 0.3, -0.1], wide: 3.8, turn: 0.26, rise: 0.16 },
        at(t, clock) {
          const p = idleBird(perch(), clock * 0.7);
          const a = Math.min(1, Math.max(0, (t - 0.8) / 3.2));
          const steps = 3;
          const x = start + goes * a;
          strut(p, a * steps, (goes / steps) * 0.6, f.height * 0.2, hump(t, 0.7, 0.9, 3.9, 4.1));
          const still = hump(t, 4.2, 4.7, 5.9, 6);
          p.look *= 1 - still;
          p.neck += 0.22 * still;
          p.head += 0.16 * still;
          const strikes = Math.max(
            hump(t, 6, 6.14, 6.24, 6.7),
            f.height < 0.25 ? hump(t, 7, 7.1, 7.2, 7.5) : 0,
            f.height < 0.25 ? hump(t, 7.8, 7.9, 8, 8.3) : 0
          );
          dip(p, strikes);
          p.jaw += 0.14 * hump(t, 6.05, 6.1, 6.3, 6.4) + 0.18 * hump(t, 7, 7.1, 7.3, 7.4);
          hero.pose(p);
          hero.root.position.set(x, c.height(x, z), z);
          const ring = t > 6.1 ? Math.max(0, 1 - (t - 6.1) / 2.5) : 0;
          tread(
            c,
            0,
            ring ? x + f.bill[0] : x,
            z,
            long * 0.35,
            Math.max(ring, 0.25 + 0.5 * hump(t, 0.8, 1, 4, 4.6))
          );
          for (let i = 0; i < 18; i += 1) {
            const age = (t - 6.14) * 1.5;
            const b = i * 2.4;
            const v = 0.3 + 0.3 * ((i * 0.37) % 1);
            frog.at.set(
              [
                x + f.bill[0] + Math.cos(b) * v * age * 0.5,
                -0.07 + v * 1.6 * age - 2.2 * age * age,
                z + Math.sin(b) * v * age * 0.4,
              ],
              i * 3
            );
            frog.power[i] = age > 0 && age < 0.8 ? 0.6 * (1 - age) : 0;
          }
          frog.update();
          c.live.hurt.value = 0;
          c.live.thrive.value = 0;
          aid.grow(c.show.value);
        },
      };
    },
  };
}

function swimmer(species: Species): Scenario {
  return {
    plan: { lie: 'shore', sward: 0.12, sparse: 0.9 },
    *play(c) {
      const hero = c.bird(species);
      yield;
      const mate = c.bird(species, 0.96);
      yield;
      const f = hero.fowl;
      const { long } = hero;
      const tall = f.head[1] - f.height + f.headR + f.girth;
      const level = -0.075 - (f.height - f.girth * 0.55);
      const z = 0.12;
      const start = 0.75;
      const dip = dipper(hero, f.height - f.girth * 0.75);
      const aid = c.help();
      const whole: Shot = {
        at: [0.95, tall * 0.3, z],
        wide: Math.max(1, long * 2.2),
        turn: 0.18,
        rise: 0.12,
      };
      return {
        length: 13,
        beats: [0.4, 4.6, 9],
        who: hero.whole(start, level, z),
        act: cuts(whole, [8.8, 11, { at: [0, 0.3, -0.1], wide: 3.3, turn: -0.12, rise: 0.14 }]),
        help: { at: [-0.1, 0.3, -0.1], wide: 3.8, turn: 0.26, rise: 0.16 },
        at(t, clock) {
          const p = idleBird(perch(), clock * 0.7);
          const x = start + 0.45 * smooth(0.6, 5, t);
          const feed = Math.max(hump(t, 5.2, 5.6, 6.4, 6.9), hump(t, 7.2, 7.6, 8.3, 8.8));
          dip(p, feed);
          p.bow += STAND_LEVEL(f);
          p.feet.forEach((q, i) => {
            q[0] +=
              -f.girth * 0.7 +
              f.girth * 0.5 * Math.sin(clock * 3 + i * Math.PI) * (t > 0 ? 1 : 0.4);
            q[1] += f.girth * 0.25;
          });
          hero.pose(p);
          const bob = 0.006 * Math.sin(clock * 1.5);
          hero.root.position.set(x, level + bob, z);
          tread(c, 0, x, z, long * 0.4, 0.35 + 0.4 * feed);
          const m = idleBird(perch(), clock * 0.7 + 5, 2);
          mate.pose(m);
          const mx = 1.75 + 0.12 * Math.sin(clock * 0.2);
          mate.root.position.set(mx, level + 0.006 * Math.sin(clock * 1.3 + 2), -0.42);
          mate.root.rotation.y = 2.8;
          tread(c, 1, mx, -0.42, long * 0.35, 0.3);
          c.live.hurt.value = 0;
          c.live.thrive.value = 0;
          aid.grow(c.show.value);
        },
      };
    },
  };
}
const STAND_LEVEL = (f: Fowl0) => (f.family === 'rail' ? 0.12 : 0.04);

export function scenarioOf(species: Species, role: Role): Scenario {
  const name = BEAST_OF[species.sci];
  switch (role) {
    case 'mouser':
      return mouser(name ?? 'FOX');
    case 'sett':
      return sett;
    case 'patrol':
      return patrol(name === 'DOG' ? 'DOG' : 'JACKAL');
    case 'rooter':
      return rooter;
    case 'grazer':
      return grazer(name === 'HORSE' ? 'HORSE' : 'HARE');
    case 'browser':
      return browser;
    case 'seeds':
      return seeds(species, species.sci === 'Phasianus colchicus');
    case 'digger':
      return digger(species);
    case 'gleaner':
      return gleaner(species);
    case 'barker':
      return barker(species);
    case 'catcher':
      return catcher(species, false);
    case 'sallier':
      return catcher(species, true);
    case 'raptor':
      return raptor(species);
    case 'wader':
      return wader(species);
    case 'swimmer':
      return swimmer(species);
  }
}
