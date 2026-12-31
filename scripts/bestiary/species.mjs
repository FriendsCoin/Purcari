/**
 * The animals themselves: the camera traps' cast and the Red Book's, modelled
 * one by one. The singers of the acoustic survey live in `birds.mjs`.
 *
 * These are sculpted by eye from each animal's build and coat, not scanned from
 * a specimen, so they are likenesses rather than measurements. Every species
 * has its own proportions and its own painter — the point of the exercise is
 * that a roe deer, a boar and a hare can never again be the same shape with a
 * different label.
 */
import { Clay, clamp, noise3, smooth, V } from './sculpt.mjs';
import { BIRD_POSE, BIRDS } from './birds.mjs';
import { barque } from './boat.mjs';
import { crow, RARE, RARE_POSE, starling } from './rare.mjs';
import {
  bird,
  columbid,
  DARK,
  GLINT,
  grain,
  hex,
  mix,
  owlEye,
  passerine,
  scallop,
  wood,
} from './kit.mjs';
import { tub } from './tub.mjs';

/** Anything on four legs. Every number is in metres. */
function quadruped(o) {
  const c = new Clay();
  const { L, H } = o;
  const Hr = o.Hr ?? H;
  const [cd, cw] = o.chest;
  const [wd, ww] = o.waist;
  const [rd, rw] = o.rump;
  const kb = o.k ?? cd * 0.3;

  c.mass([0.2 * L, H - cd / 2, 0], [0.27 * L, cd / 2, cw / 2], {
    k: kb,
    tag: 'chest',
    flow: [-1, 0, 0],
  });
  c.mass([-0.05 * L, (H + Hr) / 2 - (o.sag ?? 0) - wd / 2, 0], [0.32 * L, wd / 2, ww / 2], {
    k: kb,
    tag: 'belly',
    flow: [-1, 0, 0],
  });
  c.mass([-0.29 * L, Hr - rd / 2, 0], [0.22 * L, rd / 2, rw / 2], {
    k: kb,
    tag: 'rump',
    flow: [-1, -0.2, 0],
  });

  // Neck and head. The neck carries the head's motion up from nothing.
  const base = [0.33 * L, H - cd * (o.neckAt ?? 0.36), 0];
  const hp = [o.head.at[0], o.head.at[1], 0];
  const rigNeck = t => [smooth(0.05, 0.95, t), 0];
  const midN = V.add(V.mix(base, hp, 0.5), o.neckBow ?? [0, 0, 0]);
  c.chain([base, midN, hp], [o.neck[0], o.neck[1], Math.min(o.neck[2], o.head.size * 0.8)], {
    curve: 2,
    k: kb * 0.7,
    tag: 'neck',
    flat: o.neckFlat ?? 0.82,
    side: [0, 0, 1],
    rig: rigNeck,
    flow: V.norm(V.sub(base, hp)),
  });

  const h = o.head;
  const R = { rigA: [1, 0] };
  const dir = [Math.cos(h.drop), -Math.sin(h.drop), 0];
  const up = [Math.sin(h.drop), Math.cos(h.drop), 0];
  const at = (f, u, z = 0) => [hp[0] + dir[0] * f + up[0] * u, hp[1] + dir[1] * f + up[1] * u, z];
  const s = h.size;
  c.mass(hp, [s * 1.12, s * 0.94, s * (h.wide ?? 0.92)], {
    ...R,
    tilt: -h.drop,
    k: s * 0.5,
    tag: 'head',
    flow: V.mul(dir, -1),
  });
  const mz = h.muzzle;
  c.limb(at(s * 0.45, -s * 0.14), at(mz.len, mz.fall ?? -s * 0.3), mz.r0, mz.r1, {
    ...R,
    k: s * 0.42,
    tag: 'muzzle',
    flat: mz.flat ?? 0.86,
    side: [0, 0, 1],
    flow: V.mul(dir, -1),
  });
  c.limb(
    at(s * 0.2, -s * 0.5),
    at(mz.len * 0.88, (mz.fall ?? -s * 0.3) - mz.r1 * 0.75),
    mz.r0 * 0.66,
    mz.r1 * 0.58,
    { ...R, k: s * 0.25, tag: 'jaw', flat: 0.8, side: [0, 0, 1], flow: V.mul(dir, -1) }
  );
  if (h.cheek)
    c.mass(at(s * 0.02, -s * 0.3, s * 0.48), [s * h.cheek, s * h.cheek * 0.9, s * h.cheek * 0.6], {
      ...R,
      mirror: true,
      k: s * 0.5,
      tag: 'cheek',
      flow: V.mul(dir, -1),
    });
  c.mass(
    at(mz.len + mz.r1 * 0.55, (mz.fall ?? -s * 0.3) + mz.r1 * 0.3),
    [mz.r1 * 0.5, mz.r1 * 0.45, mz.r1 * 0.6],
    { ...R, k: mz.r1 * 0.35, tag: 'nose' }
  );

  const e = h.ear;
  const ea = at(e.back ?? -s * 0.25, s * (e.high ?? 0.55), s * (e.out ?? 0.52));
  const et = V.add(ea, [
    up[0] * e.len * (e.up ?? 0.9) - dir[0] * e.len * (e.sweep ?? 0.2),
    up[1] * e.len * (e.up ?? 0.9) - dir[1] * e.len * (e.sweep ?? 0.2),
    e.len * (e.spread ?? 0.35),
  ]);
  const em = V.add(V.mix(ea, et, 0.45), e.bow ?? [0, 0, 0]);
  const side = V.norm([0.9, 0, e.turn ?? 0.45]);
  c.chain([ea, em, et], [e.r * 0.72, e.r, e.r * (e.tip ?? 0.22)], {
    ...R,
    mirror: true,
    flat: e.flat ?? 0.32,
    side,
    k: s * 0.12,
    tag: 'ear',
  });

  // Eyes: set proud of the skull, then given a wet light.
  const ey = h.eye;
  const ep = at(s * (ey.f ?? 0.5), s * (ey.u ?? 0.2), s * (ey.z ?? 0.62));
  c.mass(ep, [ey.r, ey.r, ey.r * 0.7], { ...R, mirror: true, k: ey.r * 0.35, tag: 'eye' });
  c.mark(V.add(ep, [ey.r * 0.45, ey.r * 0.55, ey.r * 0.75]), [0.4, 0.5, 0.8], ey.r * 0.55, GLINT, {
    rig: [1, 0],
    mirror: true,
  });

  // Legs, caught mid-stride so the animal is going somewhere.
  const g = o.gait ?? 0.05 * L;
  const clearF = H - cd;
  const clearH = Hr - rd;
  const xS = 0.27 * L;
  const xH = -0.3 * L;
  const leg = (z, step, front) => {
    const r = front ? o.fore : o.hind;
    const zz = z * (front ? cw * 0.3 : rw * 0.3);
    const lift = Math.max(0, -step) * 0.35;
    const pts = front
      ? [
          [xS + 0.02 * L, H - cd * 0.5, zz],
          [xS - 0.045 * L + step * 0.25, clearF * 1.02, zz],
          [xS + step * 0.75, clearF * 0.5 + lift, zz * 0.95],
          [xS + step * 1.0, clearF * 0.13 + lift, zz * 0.95],
          [xS + step * 1.05 + r[4] * 1.4, r[4] * 0.8 + lift * 0.7, zz * 0.95],
        ]
      : [
          [xH, Hr - rd * 0.45, zz * 0.8],
          [xH + 0.09 * L + step * 0.2, clearH * 1.0, zz],
          [xH - 0.075 * L + step * 0.6, clearH * 0.56 + lift, zz * 0.95],
          [xH - 0.045 * L + step * 1.0, clearH * 0.14 + lift, zz * 0.95],
          [xH - 0.03 * L + step * 1.05 + r[4] * 1.4, r[4] * 0.8 + lift * 0.7, zz * 0.95],
        ];
    c.chain(pts, r, {
      k: r[1] * 0.9,
      tag: front ? 'foreleg' : 'hindleg',
      flat: 0.9,
      side: [0, 0, 1],
    });
  };
  leg(1, g, true);
  leg(-1, -g, true);
  leg(1, -g * 0.9, false);
  leg(-1, g * 0.9, false);

  if (o.tail) {
    const tb = [-0.46 * L, Hr - rd * (o.tail.low ?? 0.2), 0];
    c.chain([tb, ...o.tail.pts.map(q => V.add(tb, q))], o.tail.r, {
      curve: 3,
      k: o.tail.r[0] * 0.8,
      tag: 'tail',
      rig: t => [0, smooth(0, 0.7, t)],
    });
    c.tailPivot = tb;
  }
  c.headPivot = base;
  c.at = at;
  c.S = { L, H, Hr, cd, rd, hp, dir, up, s, drop: h.drop };
  return c;
}

/** Local head coordinates: forward, up, side — for faces that need drawing. */
const face = (c, p) => {
  const q = V.sub(p, c.S.hp);
  return { f: V.dot(q, c.S.dir) / c.S.s, u: V.dot(q, c.S.up) / c.S.s, z: Math.abs(p[2]) / c.S.s };
};

const canid = {
  fox: () => {
    const c = quadruped({
      L: 0.62,
      H: 0.37,
      chest: [0.17, 0.125],
      waist: [0.135, 0.105],
      rump: [0.15, 0.115],
      neck: [0.074, 0.062, 0.05],
      neckAt: 0.34,
      head: {
        at: [0.335, 0.425],
        size: 0.055,
        drop: 0.34,
        wide: 1.02,
        cheek: 0.6,
        muzzle: { len: 0.142, r0: 0.032, r1: 0.0125, fall: -0.02 },
        ear: {
          len: 0.088,
          r: 0.028,
          up: 1,
          sweep: 0.08,
          spread: 0.3,
          out: 0.56,
          high: 0.5,
          tip: 0.15,
        },
        eye: { r: 0.0085, f: 0.62, u: 0.2, z: 0.62 },
      },
      fore: [0.05, 0.026, 0.0155, 0.0135, 0.017],
      hind: [0.062, 0.036, 0.0165, 0.0135, 0.017],
      tail: {
        low: 0.26,
        pts: [
          [-0.12, -0.05, 0],
          [-0.27, -0.13, 0.01],
          [-0.41, -0.17, 0.02],
        ],
        r: [0.026, 0.05, 0.062, 0.018],
      },
    });
    c.paint = (p, n, tag, rand) => {
      const ember = hex('c65a1e');
      let k = mix(ember, hex('e08a3c'), smooth(0.02, -0.6, n[1]) * 0.5);
      k = mix(k, hex('8c3a16'), smooth(0.55, 1, n[1]) * 0.45);
      const { f, u, z } = face(c, p);
      if (tag === 'ear') k = n[0] < 0.05 ? hex('17100f') : hex('e8c9a4');
      if (tag === 'foreleg' || tag === 'hindleg')
        k = mix(k, hex('15100f'), smooth(0.19, 0.12, p[1]));
      if (tag === 'tail') {
        k = mix(k, hex('6e3015'), 0.35 * rand());
        k = mix(k, hex('f3e9da'), smooth(-0.6, -0.645, p[0]));
      }
      const throat =
        tag === 'jaw' ||
        (tag === 'muzzle' && u < -0.32) ||
        (tag === 'cheek' && u < -0.18) ||
        ((tag === 'neck' || tag === 'chest') &&
          n[0] > 0.18 &&
          n[1] < 0.25 &&
          p[0] > 0.17 &&
          z < 1.05);
      if (throat) k = hex('f0e6d6');
      if (tag === 'belly' && n[1] < -0.75) k = hex('d8c3aa');
      if (tag === 'muzzle' && Math.abs(u + 0.22) < 0.14 && f > 1.2 && z > 0.16)
        k = mix(k, hex('5b2a16'), 0.6);
      if (tag === 'eye') k = f > 0 ? hex('2a1406') : DARK;
      if (tag === 'nose') k = DARK;
      return grain(k, p, rand, 26, 0.15);
    };
    return c;
  },
  jackal: () => {
    const c = quadruped({
      L: 0.68,
      H: 0.46,
      chest: [0.2, 0.15],
      waist: [0.155, 0.125],
      rump: [0.17, 0.13],
      neck: [0.088, 0.072, 0.058],
      neckAt: 0.32,
      head: {
        at: [0.4, 0.525],
        size: 0.063,
        drop: 0.24,
        wide: 0.98,
        cheek: 0.6,
        muzzle: { len: 0.158, r0: 0.036, r1: 0.0165, fall: -0.022 },
        ear: { len: 0.086, r: 0.03, up: 1, sweep: 0.12, spread: 0.32, tip: 0.2 },
        eye: { r: 0.0088, f: 0.62, u: 0.22, z: 0.62 },
      },
      fore: [0.058, 0.03, 0.0185, 0.0155, 0.02],
      hind: [0.072, 0.042, 0.0195, 0.0155, 0.02],
      tail: {
        low: 0.22,
        pts: [
          [-0.07, -0.08, 0],
          [-0.12, -0.2, 0],
          [-0.15, -0.29, 0],
        ],
        r: [0.026, 0.04, 0.042, 0.014],
      },
    });
    c.paint = (p, n, tag, rand) => {
      const back = smooth(0.1, 0.8, n[1]);
      let k = mix(hex('b98d57'), hex('6d5a48'), back * (0.6 + rand() * 0.6));
      if (back > 0.4 && rand() < 0.3) k = hex('1f1a18');
      const { f, u } = face(c, p);
      if (tag === 'foreleg' || tag === 'hindleg')
        k = mix(hex('c08142'), hex('cfa877'), smooth(0.2, 0.03, p[1]));
      if (tag === 'ear') k = n[0] < 0.05 ? hex('b0713a') : hex('e2cdac');
      if (tag === 'head' || tag === 'muzzle')
        k = mix(hex('b3793f'), hex('8a7257'), smooth(0.2, 0.9, u) * 0.7);
      if (
        tag === 'jaw' ||
        (tag === 'neck' && n[0] > 0.3 && n[1] < 0) ||
        (tag === 'cheek' && u < -0.25)
      )
        k = hex('dfd0b8');
      if (tag === 'belly' && n[1] < -0.7) k = hex('d0b78f');
      if (tag === 'tail') {
        k = mix(k, hex('8f6b45'), 0.5);
        if (p[1] < 0.2) k = hex('1a1514');
      }
      if (tag === 'eye') k = f > 0 ? hex('3a2108') : DARK;
      if (tag === 'nose') k = DARK;
      return grain(k, p, rand, 24, 0.2);
    };
    return c;
  },
  dog: () => {
    const c = quadruped({
      L: 0.7,
      H: 0.55,
      chest: [0.26, 0.19],
      waist: [0.19, 0.15],
      rump: [0.21, 0.165],
      neck: [0.1, 0.082, 0.068],
      neckAt: 0.26,
      head: {
        at: [0.42, 0.68],
        size: 0.078,
        drop: 0.2,
        wide: 0.98,
        cheek: 0.55,
        muzzle: { len: 0.172, r0: 0.05, r1: 0.031, fall: -0.03 },
        ear: {
          len: 0.115,
          r: 0.038,
          up: -0.72,
          sweep: 0.05,
          spread: 0.32,
          out: 0.8,
          high: 0.6,
          flat: 0.28,
          tip: 0.6,
          bow: [0, 0.03, 0.02],
        },
        eye: { r: 0.0115, f: 0.66, u: 0.26, z: 0.58 },
      },
      fore: [0.074, 0.038, 0.026, 0.021, 0.028],
      hind: [0.09, 0.052, 0.026, 0.021, 0.028],
      tail: {
        low: 0.14,
        pts: [
          [-0.11, 0.05, 0],
          [-0.21, 0.16, 0],
          [-0.23, 0.31, 0],
        ],
        r: [0.03, 0.028, 0.026, 0.009],
      },
    });
    c.paint = (p, n, tag, rand) => {
      const patch = noise3(p[0] * 5.2 + 3, p[1] * 5.2, p[2] * 5.2 + 7);
      let k = patch > 0.5 ? hex('8a4b22') : hex('efe4d2');
      const { f, z } = face(c, p);
      if (tag === 'head' || tag === 'cheek')
        k = z < 0.2 && f > -0.2 ? hex('f3eadb') : hex('7d421d');
      if (tag === 'muzzle' || tag === 'jaw') k = hex('f1e7d6');
      if (tag === 'ear') k = hex('5a2d14');
      if ((tag === 'foreleg' || tag === 'hindleg') && p[1] < 0.24) k = hex('f0e6d5');
      if (tag === 'neck' && n[0] > 0.1) k = hex('f0e6d5');
      if (tag === 'eye') k = DARK;
      if (tag === 'nose') k = DARK;
      return grain(k, p, rand, 20, 0.12);
    };
    return c;
  },
};

const felid = wild => {
  const m = wild ? 1.18 : 1;
  const c = quadruped({
    L: 0.42 * m,
    H: 0.27 * m,
    Hr: 0.28 * m,
    chest: [0.125 * m, 0.105 * m],
    waist: [0.12 * m, 0.105 * m],
    rump: [0.125 * m, 0.11 * m],
    neck: [0.056 * m, 0.05 * m, 0.045 * m],
    neckAt: 0.28,
    head: {
      at: [0.262 * m, 0.318 * m],
      size: 0.05 * m,
      drop: 0.12,
      wide: 1.05,
      cheek: 0.62,
      muzzle: { len: 0.06 * m, r0: 0.03 * m, r1: 0.0165 * m, fall: -0.016 * m, flat: 1.15 },
      ear: {
        len: 0.05 * m,
        r: 0.022 * m,
        up: 1,
        sweep: 0.0,
        spread: 0.32,
        out: 0.6,
        high: 0.62,
        back: 0,
        tip: 0.16,
      },
      eye: { r: 0.0098 * m, f: 0.84, u: 0.14, z: 0.46 },
    },
    fore: [0.036 * m, 0.021 * m, 0.0145 * m, 0.0135 * m, 0.0175 * m],
    hind: [0.046 * m, 0.03 * m, 0.015 * m, 0.0135 * m, 0.0175 * m],
    tail: wild
      ? {
          low: 0.2,
          pts: [
            [-0.1, -0.05, 0],
            [-0.2, -0.13, 0.02],
            [-0.3, -0.13, 0.03],
          ],
          r: [0.026, 0.03, 0.032, 0.029],
        }
      : {
          low: 0.18,
          pts: [
            [-0.09, 0.02, 0],
            [-0.15, 0.13, 0],
            [-0.12, 0.25, 0],
          ],
          r: [0.0165, 0.0155, 0.014, 0.011],
        },
  });
  c.paint = (p, n, tag, rand) => {
    const x = p[0] / m;
    const y = p[1] / m;
    const base = wild ? hex('8d7a5e') : hex('b06a33');
    const line = wild ? hex('2a211b') : hex('6b3312');
    let k = mix(base, wild ? hex('5f5140') : hex('8f4f22'), smooth(0.3, 1, n[1]) * 0.6);
    const wob = noise3(p[0] * 30, p[1] * 30, p[2] * 30) * 1.6;
    const bars = Math.sin(x * (wild ? 74 : 86) + wob + y * 9);
    if (
      (tag === 'belly' || tag === 'chest' || tag === 'rump') &&
      bars > (wild ? 0.5 : 0.35) &&
      n[1] > -0.6
    )
      k = mix(k, line, 0.75);
    if (wild && n[1] > 0.93 && tag !== 'tail' && tag !== 'head') k = line;
    if ((tag === 'foreleg' || tag === 'hindleg') && Math.sin(y * 150 + wob) > 0.45 && y > 0.05)
      k = mix(k, line, 0.7);
    const { f, u, z } = face(c, p);
    if (tag === 'tail') {
      const t = wild ? -p[0] / m : y;
      k = wild
        ? Math.sin((t - 0.2) * 95) > 0.1 && t > 0.3
          ? line
          : k
        : Math.sin(t * 100) > 0.3
          ? line
          : k;
      if (wild && t > 0.47) k = DARK;
    }
    if (tag === 'head' && u > 0.35 && Math.sin(z * 19) > 0.35) k = mix(k, line, 0.8);
    if (tag === 'cheek' && Math.sin((u + f * 0.5) * 13) > 0.55) k = mix(k, line, 0.65);
    if (tag === 'muzzle' || tag === 'jaw')
      k = u < -0.05 ? hex('efe5d3') : mix(k, hex('d9c3a0'), 0.4);
    if ((tag === 'chest' || tag === 'neck') && n[0] > 0.5 && n[1] < 0.2) k = hex('e9dcc6');
    if (tag === 'belly' && n[1] < -0.7) k = hex('d9c8ad');
    if (tag === 'ear') k = n[0] > 0.1 ? hex('d8b796') : mix(base, line, 0.4);
    if (tag === 'eye') k = wild ? hex('b7c25a') : hex('d9a534');
    if (tag === 'nose') k = hex('a65a50');
    return grain(k, p, rand, 34, 0.14);
  };
  // Slit pupils: a cat without them is a button-eyed toy.
  const s = c.S.s;
  const e = c.at(s * 0.84, s * 0.14, s * 0.46);
  const r = 0.0098 * m;
  for (const v of [-0.35, 0, 0.35])
    c.mark([e[0] + r * 0.95, e[1] + r * v, e[2] + r * 0.32], [0.95, 0, 0.3], r * 0.42, DARK, {
      rig: [1, 0],
      mirror: true,
    });
  return c;
};

const badger = () => {
  const c = quadruped({
    L: 0.66,
    H: 0.31,
    Hr: 0.33,
    chest: [0.215, 0.25],
    waist: [0.235, 0.285],
    rump: [0.24, 0.27],
    k: 0.09,
    neck: [0.092, 0.08, 0.062],
    neckAt: 0.5,
    neckFlat: 1,
    head: {
      at: [0.42, 0.205],
      size: 0.058,
      drop: 0.3,
      wide: 0.98,
      cheek: 0.55,
      muzzle: { len: 0.142, r0: 0.041, r1: 0.0195, fall: -0.012, flat: 0.95 },
      ear: {
        len: 0.026,
        r: 0.017,
        up: 1,
        sweep: 0.4,
        spread: 0.6,
        out: 0.82,
        high: 0.5,
        tip: 0.7,
        flat: 0.45,
      },
      eye: { r: 0.0066, f: 0.92, u: 0.26, z: 0.48 },
    },
    fore: [0.068, 0.046, 0.031, 0.026, 0.03],
    hind: [0.074, 0.05, 0.03, 0.025, 0.03],
    gait: 0.045,
    tail: {
      low: 0.4,
      pts: [
        [-0.07, -0.03, 0],
        [-0.15, -0.08, 0],
      ],
      r: [0.034, 0.034, 0.012],
    },
  });
  c.paint = (p, n, tag, rand) => {
    // Guard hairs banded black and white: grey only from across a field.
    let k = rand() < 0.3 ? hex('6b6664') : hex('918c86');
    if (n[1] < -0.35 || p[1] < 0.15) k = hex('151213');
    if (tag === 'foreleg' || tag === 'hindleg') k = hex('141112');
    if (tag === 'tail') k = hex('c9c0b2');
    const { u, z, f } = face(c, p);
    if (
      ['head', 'muzzle', 'cheek', 'jaw', 'nose', 'ear'].includes(tag) ||
      (tag === 'neck' && p[0] > 0.33)
    ) {
      // The mask: white crown stripe, one black bar through the eye, white cheek.
      const inner = clamp(0.3 - f * 0.05, 0.14, 0.34);
      const outer = clamp(0.86 - f * 0.12, 0.42, 1);
      k =
        u > 0.05 && z < inner
          ? hex('f6efe3')
          : u > -0.12 && z < outer + 0.3
            ? hex('0f0c0d')
            : hex('f2eadd');
      if (u < -0.6 || (tag === 'jaw' && u < -0.45)) k = hex('1a1617');
      if (tag === 'ear') k = p[1] > c.S.hp[1] + 0.05 ? hex('f3ecdf') : hex('0f0c0d');
    }
    if (tag === 'eye' || tag === 'nose') k = DARK;
    return grain(k, p, rand, 24, 0.12);
  };
  return c;
};

const marten = () => {
  const c = quadruped({
    L: 0.43,
    H: 0.185,
    Hr: 0.205,
    chest: [0.088, 0.075],
    waist: [0.085, 0.074],
    rump: [0.095, 0.082],
    neck: [0.043, 0.039, 0.034],
    neckAt: 0.3,
    sag: -0.02,
    head: {
      at: [0.262, 0.232],
      size: 0.036,
      drop: 0.2,
      wide: 0.98,
      cheek: 0.52,
      muzzle: { len: 0.068, r0: 0.0225, r1: 0.0098, fall: -0.01 },
      ear: {
        len: 0.034,
        r: 0.0185,
        up: 1,
        sweep: 0.05,
        spread: 0.5,
        out: 0.68,
        high: 0.5,
        tip: 0.72,
        flat: 0.34,
      },
      eye: { r: 0.0062, f: 0.68, u: 0.22, z: 0.6 },
    },
    fore: [0.029, 0.018, 0.0122, 0.0118, 0.0158],
    hind: [0.037, 0.025, 0.0125, 0.0118, 0.0158],
    gait: 0.034,
    tail: {
      low: 0.22,
      pts: [
        [-0.08, 0.01, 0],
        [-0.17, 0.0, 0.01],
        [-0.27, 0.04, 0.01],
      ],
      r: [0.018, 0.029, 0.035, 0.013],
    },
  });
  c.paint = (p, n, tag, rand) => {
    let k = mix(hex('6b3f22'), hex('3b2013'), smooth(0.2, 0.9, n[1]) * 0.6 + rand() * 0.2);
    if (tag === 'foreleg' || tag === 'hindleg') k = hex('24140e');
    if (tag === 'tail') k = mix(hex('3a1f12'), hex('1d100b'), smooth(-0.3, -0.45, p[0]));
    // The bib is the field mark: cream to apricot, from chin to chest.
    if (
      (tag === 'neck' || tag === 'chest' || tag === 'jaw') &&
      n[0] > 0.12 &&
      n[1] < 0.2 &&
      Math.abs(p[2]) < 0.033 &&
      p[1] > 0.1
    )
      k = mix(hex('f3dca6'), hex('e9b765'), rand() * 0.5);
    if (tag === 'ear') k = Math.abs(n[0]) < 0.5 || n[0] > 0.2 ? hex('eadbb8') : hex('4a2a18');
    if (tag === 'eye' || tag === 'nose') k = DARK;
    return grain(k, p, rand, 42, 0.17);
  };
  return c;
};

/** One coat for a hare however it holds itself. `eye` is where its eye is. */
const hareCoat = (eye, iris) => (p, n, tag, rand) => {
  let k = mix(hex('a87a48'), hex('6f4e30'), rand() * 0.8);
  if (rand() < 0.16) k = hex('2c211a');
  if (tag === 'haunch' || tag === 'hindleg') k = mix(k, hex('b78b58'), 0.45);
  if (tag === 'foreleg') k = hex('b98850');
  if (tag === 'neck' || (tag === 'chest' && n[0] > 0.2)) k = mix(hex('bf8147'), k, rand() * 0.5);
  if (n[1] < -0.55 && (tag === 'chest' || tag === 'rump' || tag === 'belly')) k = hex('efe6d8');
  if (tag === 'jaw' || (tag === 'muzzle' && n[1] < -0.35)) k = hex('eadfce');
  if (tag === 'cheek') k = hex('c39a68');
  if (tag === 'ear') {
    const up = Math.hypot(p[0] - eye[0], p[1] - eye[1]);
    k = up > 0.176 ? hex('120d0c') : n[0] > 0.15 ? hex('dcb893') : hex('8a6440');
  }
  if (tag === 'tail') k = n[1] > 0.45 ? hex('15100f') : hex('f4eee2');
  if (tag === 'eye') k = Math.hypot(p[0] - eye[0], p[1] - eye[1]) > iris ? hex('d08a24') : DARK;
  if (tag === 'nose') k = hex('4a2f28');
  return grain(k, p, rand, 34, 0.14);
};

const hare = () => {
  // Sitting up, which is how anyone has ever seen one before it left.
  const c = new Clay();
  const R = { rigA: [1, 0] };
  c.mass([-0.1, 0.145, 0], [0.135, 0.135, 0.092], {
    tilt: 0.35,
    k: 0.06,
    tag: 'rump',
    flow: [-0.8, -0.6, 0],
  });
  c.mass([0.04, 0.235, 0], [0.13, 0.092, 0.074], {
    tilt: 0.85,
    k: 0.07,
    tag: 'chest',
    flow: [-0.6, -0.8, 0],
  });
  c.mass([-0.075, 0.12, 0.066], [0.105, 0.095, 0.042], {
    tilt: 0.3,
    mirror: true,
    k: 0.035,
    tag: 'haunch',
    flow: [-0.6, -0.8, 0],
  });
  c.chain(
    [
      [-0.13, 0.045, 0.082],
      [0.0, 0.021, 0.086],
      [0.075, 0.017, 0.086],
    ],
    [0.03, 0.021, 0.0135],
    { mirror: true, k: 0.02, tag: 'hindleg' }
  );
  c.chain(
    [
      [0.09, 0.24, 0.042],
      [0.1, 0.13, 0.042],
      [0.112, 0.03, 0.04],
      [0.135, 0.013, 0.04],
    ],
    [0.032, 0.0185, 0.0125, 0.0125],
    { mirror: true, k: 0.018, tag: 'foreleg' }
  );
  const base = [0.1, 0.315, 0];
  const hp = [0.155, 0.405, 0];
  c.chain([base, hp], [0.054, 0.045], {
    k: 0.04,
    tag: 'neck',
    rig: t => [smooth(0, 1, t), 0],
    flow: [-0.4, -0.9, 0],
  });
  c.mass(hp, [0.054, 0.044, 0.038], {
    ...R,
    tilt: -0.35,
    k: 0.02,
    tag: 'head',
    flow: [-1, 0.3, 0],
  });
  c.limb([0.18, 0.392, 0], [0.224, 0.374, 0], 0.031, 0.0195, {
    ...R,
    k: 0.022,
    tag: 'muzzle',
    flat: 0.9,
    side: [0, 0, 1],
    flow: [-1, 0.3, 0],
  });
  c.mass([0.165, 0.384, 0.02], [0.028, 0.024, 0.018], {
    ...R,
    mirror: true,
    k: 0.02,
    tag: 'cheek',
    flow: [-1, 0, 0],
  });
  c.mass([0.2425, 0.379, 0], [0.006, 0.0065, 0.009], { ...R, k: 0.004, tag: 'nose' });
  c.chain(
    [
      [0.128, 0.437, 0.019],
      [0.094, 0.52, 0.036],
      [0.058, 0.612, 0.044],
    ],
    [0.0145, 0.0235, 0.0065],
    { ...R, mirror: true, flat: 0.36, side: [0.75, 0.3, 0.6], k: 0.01, tag: 'ear' }
  );
  const e = [0.176, 0.417, 0.031];
  c.mass(e, [0.0105, 0.0105, 0.0075], { ...R, mirror: true, k: 0.003, tag: 'eye' });
  c.mark([0.18, 0.422, 0.0385], [0.3, 0.5, 0.8], 0.0052, GLINT, { rig: [1, 0], mirror: true });
  c.mass([-0.232, 0.12, 0], [0.032, 0.036, 0.024], {
    k: 0.016,
    tag: 'tail',
    rigA: [0, 1],
    flow: [-0.6, 0.8, 0],
  });
  c.headPivot = base;
  c.tailPivot = [-0.2, 0.12, 0];
  c.paint = hareCoat(e, 0.0072);
  return c;
};

/** At a lope, which is how a camera on a path sees one: gathered, ears back. */
const runningHare = () => {
  const c = quadruped({
    L: 0.46,
    H: 0.29,
    Hr: 0.345,
    sag: -0.012,
    chest: [0.142, 0.108],
    waist: [0.15, 0.108],
    rump: [0.2, 0.128],
    neck: [0.062, 0.05, 0.042],
    neckAt: 0.3,
    k: 0.06,
    gait: 0.05,
    head: {
      at: [0.262, 0.338],
      size: 0.045,
      drop: 0.36,
      wide: 0.84,
      cheek: 0.5,
      muzzle: { len: 0.078, r0: 0.031, r1: 0.019, fall: -0.012, flat: 0.9 },
      ear: {
        len: 0.198,
        r: 0.023,
        up: 0.82,
        sweep: 0.56,
        spread: 0.17,
        out: 0.4,
        high: 0.62,
        tip: 0.26,
        flat: 0.36,
        turn: 0.7,
      },
      eye: { r: 0.0105, f: 0.5, u: 0.24, z: 0.7 },
    },
    fore: [0.036, 0.021, 0.0135, 0.012, 0.014],
    hind: [0.075, 0.048, 0.0205, 0.0145, 0.0165],
    tail: {
      low: 0.3,
      pts: [
        [-0.03, 0.012, 0],
        [-0.055, 0.032, 0],
      ],
      r: [0.026, 0.032, 0.022],
    },
  });
  c.paint = hareCoat(c.at(0.0225, 0.0108), 0.0072);
  return c;
};

/**
 * A wood mouse: mostly ear, eye and tail. Modelled four times as large as life,
 * where the clay still has room for its feet.
 */
const mouse = () => {
  const m = 4;
  const c = quadruped({
    L: 0.088 * m,
    H: 0.04 * m,
    Hr: 0.047 * m,
    sag: -0.002 * m,
    chest: [0.03 * m, 0.027 * m],
    waist: [0.034 * m, 0.031 * m],
    rump: [0.038 * m, 0.035 * m],
    k: 0.018 * m,
    neck: [0.0145 * m, 0.0135 * m, 0.0125 * m],
    neckAt: 0.4,
    neckFlat: 0.95,
    head: {
      at: [0.047 * m, 0.0395 * m],
      size: 0.0142 * m,
      drop: 0.22,
      wide: 0.92,
      cheek: 0.55,
      muzzle: { len: 0.0265 * m, r0: 0.0092 * m, r1: 0.0034 * m, fall: -0.003 * m, flat: 0.92 },
      ear: {
        len: 0.0185 * m,
        r: 0.0094 * m,
        up: 0.95,
        sweep: 0.26,
        spread: 0.5,
        out: 0.58,
        high: 0.5,
        tip: 0.78,
        flat: 0.26,
        turn: 0.7,
      },
      eye: { r: 0.0036 * m, f: 0.6, u: 0.3, z: 0.7 },
    },
    fore: [0.0078 * m, 0.0048 * m, 0.0029 * m, 0.0025 * m, 0.003 * m],
    hind: [0.0125 * m, 0.0088 * m, 0.0038 * m, 0.0028 * m, 0.0034 * m],
    gait: 0.0075 * m,
    tail: {
      low: 0.55,
      pts: [
        [-0.02 * m, -0.008 * m, 0],
        [-0.045 * m, -0.006 * m, 0.006 * m],
        [-0.072 * m, 0.008 * m, 0.004 * m],
        [-0.092 * m, 0.028 * m, -0.002 * m],
      ],
      r: [0.0042 * m, 0.0032 * m, 0.0026 * m, 0.0021 * m, 0.0012 * m],
    },
  });
  c.paint = (p, n, tag, rand) => {
    let k = mix(hex('b1763f'), hex('7a4d2b'), smooth(0.1, 0.95, n[1]) * 0.7 + rand() * 0.25);
    if (rand() < 0.1) k = hex('4a2f1e');
    if (n[1] < -0.25 && ['chest', 'belly', 'rump', 'neck'].includes(tag)) k = hex('f3ece0');
    if (tag === 'jaw' || (tag === 'muzzle' && n[1] < -0.2)) k = hex('f3ece0');
    if (tag === 'foreleg' || tag === 'hindleg') k = p[1] < 0.014 * m ? hex('e6b8a2') : k;
    if (tag === 'ear') k = n[0] > 0.1 ? hex('e2a894') : hex('9a6a4c');
    if (tag === 'tail') k = n[1] > 0 ? hex('8a5f4c') : hex('dba994');
    if (tag === 'eye') k = DARK;
    if (tag === 'nose') k = hex('d98f86');
    return grain(k, p, rand, 60, 0.13);
  };
  return c;
};

const roe = () => {
  const c = quadruped({
    L: 0.8,
    H: 0.7,
    Hr: 0.735,
    chest: [0.27, 0.185],
    waist: [0.225, 0.175],
    rump: [0.26, 0.195],
    neck: [0.092, 0.062, 0.05],
    neckAt: 0.24,
    neckBow: [0.03, -0.012, 0],
    head: {
      at: [0.485, 1.0],
      size: 0.064,
      drop: 0.42,
      wide: 0.84,
      cheek: 0.48,
      muzzle: { len: 0.182, r0: 0.04, r1: 0.0225, fall: -0.014, flat: 0.88 },
      ear: {
        len: 0.142,
        r: 0.034,
        up: 0.72,
        sweep: 0.42,
        spread: 0.72,
        out: 0.62,
        high: 0.42,
        back: -0.03,
        tip: 0.18,
        flat: 0.34,
        turn: 0.2,
      },
      eye: { r: 0.0135, f: 0.5, u: 0.26, z: 0.66 },
    },
    fore: [0.074, 0.033, 0.018, 0.0125, 0.0165],
    hind: [0.098, 0.05, 0.0205, 0.0128, 0.0165],
    gait: 0.075,
  });
  // A summer buck: short rough antlers, three points a side.
  const A = { rigA: [1, 0], mirror: true, k: 0.007, tag: 'antler' };
  const b = c.at(-0.006, 0.054, 0.024);
  c.limb(V.add(b, [0, -0.012, 0]), V.add(b, [0, 0.012, 0]), 0.0165, 0.0175, A);
  c.chain(
    [
      b,
      V.add(b, [-0.012, 0.088, 0.02]),
      V.add(b, [-0.04, 0.168, 0.03]),
      V.add(b, [-0.018, 0.232, 0.032]),
    ],
    [0.0125, 0.0105, 0.0085, 0.0032],
    A
  );
  c.limb(V.add(b, [-0.012, 0.09, 0.02]), V.add(b, [0.052, 0.148, 0.032]), 0.0085, 0.0028, A);
  c.limb(V.add(b, [-0.038, 0.166, 0.03]), V.add(b, [-0.086, 0.212, 0.034]), 0.0076, 0.0026, A);
  c.paint = (p, n, tag, rand) => {
    let k = mix(hex('b4632b'), hex('8d4a20'), smooth(0.3, 1, n[1]) * 0.55 + rand() * 0.15);
    const { f, u, z } = face(c, p);
    if (tag === 'foreleg' || tag === 'hindleg')
      k = mix(hex('b06a34'), hex('8a5128'), smooth(0.4, 0.05, p[1]) * 0.7);
    if (tag === 'rump' && n[0] < -0.62 && p[1] > 0.5) k = hex('f2e8d6');
    if (n[1] < -0.72 && (tag === 'belly' || tag === 'chest')) k = hex('dcb98c');
    if (tag === 'neck' && n[0] > 0.45) k = hex('c98a52');
    if (tag === 'head' || tag === 'cheek')
      k = mix(hex('a4673a'), hex('6e5540'), smooth(0.1, 0.8, u) * 0.8);
    if (tag === 'muzzle') k = f > 2.35 ? hex('1b1413') : mix(hex('9c6a42'), hex('7a5c46'), 0.5);
    if (tag === 'jaw' || (tag === 'muzzle' && u < -0.35)) k = hex('efe4d1');
    if (tag === 'ear') k = n[0] > 0.1 ? hex('e9dcc6') : hex('7f5231');
    if (tag === 'ear' && z > 2.05) k = hex('241814');
    if (tag === 'antler') k = mix(hex('5d4632'), hex('e8d8bb'), smooth(1.16, 1.28, p[1]));
    if (tag === 'eye' || tag === 'nose') k = DARK;
    if ((tag === 'foreleg' || tag === 'hindleg') && p[1] < 0.036) k = hex('17110f');
    return grain(k, p, rand, 16, 0.13);
  };
  return c;
};

const boar = () => {
  const c = quadruped({
    L: 1.16,
    H: 0.88,
    Hr: 0.76,
    chest: [0.52, 0.36],
    waist: [0.44, 0.34],
    rump: [0.42, 0.31],
    k: 0.17,
    neck: [0.225, 0.2, 0.145],
    neckAt: 0.46,
    neckFlat: 0.8,
    head: {
      at: [0.68, 0.56],
      size: 0.118,
      drop: 0.46,
      wide: 0.88,
      cheek: 0.52,
      muzzle: { len: 0.37, r0: 0.093, r1: 0.05, fall: -0.028, flat: 0.86 },
      ear: {
        len: 0.13,
        r: 0.047,
        up: 1,
        sweep: 0.35,
        spread: 0.3,
        out: 0.66,
        high: 0.55,
        tip: 0.2,
        flat: 0.3,
      },
      eye: { r: 0.0125, f: 0.72, u: 0.36, z: 0.63 },
    },
    fore: [0.135, 0.066, 0.037, 0.029, 0.034],
    hind: [0.15, 0.078, 0.038, 0.029, 0.034],
    gait: 0.085,
    tail: {
      low: 0.16,
      pts: [
        [-0.06, -0.11, 0.01],
        [-0.075, -0.27, 0.015],
      ],
      r: [0.017, 0.013, 0.021],
    },
  });
  // The ridge of bristle, the disc of the snout and the lower tusks.
  c.chain(
    [
      [-0.12, 0.8, 0],
      [0.12, 0.885, 0],
      [0.3, 0.885, 0],
      [0.5, 0.79, 0],
      [0.62, 0.69, 0],
    ],
    [0.034, 0.06, 0.072, 0.066, 0.036],
    {
      flat: 0.4,
      side: [0, 0, 1],
      k: 0.05,
      tag: 'mane',
      flow: [-0.75, 0.65, 0],
      rig: t => [smooth(0.6, 1, t), 0],
    }
  );
  const R = { rigA: [1, 0] };
  const sn = c.at(0.37, -0.028);
  c.mass(V.add(sn, V.mul(c.S.dir, 0.034)), [0.02, 0.052, 0.047], {
    ...R,
    tilt: -c.S.drop,
    k: 0.02,
    tag: 'snout',
    flow: c.S.up,
  });
  const tk = c.at(0.262, -0.075, 0.046);
  c.chain(
    [tk, V.add(tk, [0.02, 0.022, 0.028]), V.add(tk, [0.006, 0.072, 0.036])],
    [0.0125, 0.0105, 0.0035],
    { ...R, mirror: true, k: 0.004, tag: 'tusk' }
  );
  c.paint = (p, n, tag, rand) => {
    let k = mix(hex('3a2f29'), hex('6a5a4a'), rand() * 0.7 * (1 - smooth(0.4, 1, n[1]) * 0.6));
    if (tag === 'mane') k = rand() < 0.3 ? hex('8d7a62') : hex('1c1614');
    if (tag === 'foreleg' || tag === 'hindleg') k = mix(k, hex('110d0d'), smooth(0.42, 0.24, p[1]));
    if (tag === 'cheek') k = mix(k, hex('8b7a66'), 0.5);
    if (tag === 'muzzle') k = mix(k, hex('6f6054'), 0.4);
    if (tag === 'snout' || tag === 'nose') k = hex('5e4640');
    if (
      tag === 'snout' &&
      n[0] > 0.6 &&
      Math.abs(Math.abs(p[2]) - 0.018) < 0.0095 &&
      Math.abs(p[1] - sn[1] + 0.012) < 0.016
    )
      k = DARK;
    if (tag === 'tusk') k = hex('f5ecd6');
    if (tag === 'tail' && p[1] < 0.5) k = hex('120e0d');
    if (tag === 'eye') k = DARK;
    if (tag === 'ear') k = hex('29211d');
    return grain(k, p, rand, 14, 0.22);
  };
  return c;
};

const horse = () => {
  const c = quadruped({
    L: 1.86,
    H: 1.54,
    Hr: 1.55,
    chest: [0.76, 0.5],
    waist: [0.66, 0.52],
    rump: [0.7, 0.56],
    sag: 0.04,
    k: 0.2,
    neck: [0.31, 0.2, 0.13],
    neckAt: 0.32,
    neckFlat: 0.56,
    neckBow: [-0.02, 0.06, 0],
    head: {
      at: [1.17, 1.93],
      size: 0.15,
      drop: 0.88,
      wide: 0.72,
      cheek: 0.62,
      muzzle: { len: 0.5, r0: 0.12, r1: 0.072, fall: 0.0, flat: 0.8 },
      ear: {
        len: 0.155,
        r: 0.034,
        up: 1,
        sweep: 0.3,
        spread: 0.2,
        out: 0.4,
        high: 0.72,
        back: -0.05,
        tip: 0.2,
        flat: 0.45,
      },
      eye: { r: 0.023, f: 0.72, u: 0.42, z: 0.62 },
    },
    fore: [0.21, 0.1, 0.058, 0.043, 0.07],
    hind: [0.26, 0.135, 0.064, 0.044, 0.07],
    gait: 0.13,
    tail: {
      low: 0.12,
      pts: [
        [-0.1, -0.09, 0],
        [-0.15, -0.5, 0.01],
        [-0.13, -0.92, 0.02],
      ],
      r: [0.05, 0.07, 0.075, 0.025],
    },
  });
  c.chain(
    [
      [0.48, 1.56, 0],
      [0.74, 1.86, 0],
      [1.0, 2.07, 0],
      [1.2, 2.08, 0],
    ],
    [0.05, 0.085, 0.08, 0.035],
    { flat: 0.42, side: [0, 0, 1], k: 0.04, tag: 'mane', flow: [-0.5, -0.8, 0.2], rig: t => [t, 0] }
  );
  c.paint = (p, n, tag, rand) => {
    let k = mix(hex('7c3f1e'), hex('5a2a14'), smooth(0.4, 1, n[1]) * 0.5 + rand() * 0.15);
    const { f, u, z } = face(c, p);
    if (tag === 'mane' || tag === 'tail') k = mix(hex('120d0e'), hex('2f221d'), rand());
    if ((tag === 'foreleg' || tag === 'hindleg') && p[1] < 0.62)
      k = mix(k, hex('140f0f'), smooth(0.66, 0.44, p[1]));
    if ((tag === 'head' || tag === 'muzzle') && z < 0.17 && u > 0.2) k = hex('efe6d8');
    if (tag === 'muzzle' && f > 2.9) k = hex('2a1d1a');
    if (tag === 'hindleg' && p[2] > 0 && p[1] < 0.24 && p[1] > 0.07) k = hex('e9e0d1');
    if (tag === 'eye' || tag === 'nose') k = DARK;
    if (p[1] < 0.075) k = hex('241c19');
    return grain(k, p, rand, 9, 0.1);
  };
  return c;
};

// -------------------------------------------------------------------- birds --

/** Takes the twig away. The feet were made to stand on something flat. */
const ON_FOOT = { perch: null };
/** The same, of a bird that is already made. */
const afoot = make => () => {
  const c = make();
  c.prims = c.prims.filter(prim => prim.tag !== 'perch');
  return c;
};

const robin = footing => {
  const c = passerine(0.15, footing);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = hex('7a6240');
    if (tag === 'wing') k = scallop(l) > 0.72 ? hex('9a7f56') : hex('665036');
    if (tag === 'tail') k = hex('5c4630');
    const red =
      ((tag === 'breast' || tag === 'neck' || tag === 'body') &&
        n[0] * 0.8 - n[1] * 0.45 > 0.1 &&
        l.f > 0.02) ||
      (tag === 'head' && h.f > 0.03 && h.u < 0.075);
    if (red) k = mix(hex('d9601c'), hex('ee8232'), rand() * 0.6);
    if ((tag === 'body' || tag === 'vent' || tag === 'breast') && l.f < 0.04 && n[1] < 0)
      k = hex('e9e2d4');
    if (tag === 'thigh') k = hex('d8cdb8');
    if (tag === 'bill') k = hex('2b211d');
    if (tag === 'leg' || tag === 'foot') k = hex('6d4a38');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, 90, 0.12);
  };
  return c;
};

const greatTit = footing => {
  const c = passerine(0.15, footing);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = hex('7e9147');
    if (tag === 'breast' || tag === 'body' || tag === 'vent')
      k = n[1] * 0.8 - n[0] * 0.5 > 0.42 ? hex('7c8f4a') : hex('f0cd3e');
    if ((tag === 'breast' || tag === 'body' || tag === 'neck') && l.z < 0.036 && n[0] - n[1] > 0.3)
      k = hex('101014');
    if (tag === 'wing')
      k = l.f < 0.02 && l.f > -0.035 ? hex('f1f0e6') : l.f > 0 ? hex('7e9288') : hex('4d6275');
    if (tag === 'tail') k = hex('4a5d74');
    if (tag === 'head' || tag === 'neck') {
      k = hex('0f1017');
      if (tag === 'head' && h.u < 0.004 && h.u > -0.1 && h.z > 0.036 && h.f < 0.085 && h.f > -0.12)
        k = hex('f7f4ea');
      if (tag === 'neck' && l.z > 0.05 && h.u > -0.12 && h.f > -0.13) k = hex('f7f4ea');
      if (tag === 'neck' && n[1] > 0.45 && n[0] < 0) k = hex('a9b256');
    }
    if (tag === 'thigh') k = hex('e6c23c');
    if (tag === 'bill') k = hex('16141a');
    if (tag === 'leg' || tag === 'foot') k = hex('5a6578');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, 90, 0.1);
  };
  return c;
};

const shrike = footing => {
  const c = passerine(0.185, {
    pitch: 0.86,
    body: [0.215, 0.138, 0.126],
    head: { at: [0.27, 0.075], r: [0.115, 0.1, 0.097], tilt: 0 },
    neckR: [0.125, 0.105],
    bill: {
      pts: [
        [0.095, -0.006],
        [0.15, -0.012],
        [0.166, -0.036],
      ],
      r: [0.031, 0.0195, 0.005],
      flat: 0.8,
    },
    eye: { f: 0.05, u: 0.018, z: 0.076, r: 0.0175 },
    tail: {
      pts: [
        [-0.4, 0.02],
        [-0.72, 0.0],
      ],
      r: [0.042, 0.038, 0.045],
      flat: 0.36,
    },
    wing: {
      pts: [
        [0.13, 0.03, 0.106],
        [-0.12, 0.035, 0.118],
        [-0.35, 0.05, 0.05],
      ],
      r: [0.07, 0.078, 0.018],
    },
    ...footing,
  });
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const l = c.local(p);
    const h = c.headLocal(p);
    const top = n[1] * 0.7 - n[0] * 0.6 > 0.18;
    let k = top ? hex('9c4a22') : hex('efcdbf');
    if (tag === 'wing')
      k = l.f > -0.05 ? hex('9a4720') : scallop(l) > 0.7 ? hex('b07a52') : hex('35261f');
    if (tag === 'tail') k = l.z > 0.026 && l.f > -0.52 ? hex('f2ede2') : hex('141114');
    if (tag === 'neck') k = top ? hex('8f9caa') : hex('f1e3d8');
    if (tag === 'head')
      k =
        h.u > 0.036 ? hex('97a5b4') : h.u > -0.024 && h.f > -0.095 ? hex('0e0c0f') : hex('f4ebe1');
    if (tag === 'vent' && !top) k = hex('f3e8dd');
    if (tag === 'bill') k = hex('141114');
    if (tag === 'thigh') k = hex('ecd0c2');
    if (tag === 'leg' || tag === 'foot') k = hex('2a2527');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, 80, 0.1);
  };
  return c;
};

const dove = turtle => {
  const c = columbid(turtle ? 0.28 : 0.33, turtle ? -0.62 : -0.56);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = turtle ? hex('d9a398') : hex('7f92a8');
    if (turtle) {
      if (tag === 'wing')
        k = l.f < -0.24 ? hex('3a3436') : scallop(l, 40, 26) > 0.52 ? hex('cf7d36') : hex('1f1a1b');
      if (tag === 'body' && n[1] > 0.4) k = hex('8b7566');
      if (tag === 'head') k = h.u > 0.01 ? hex('93a3b5') : hex('c3a7a0');
      if (tag === 'neck') {
        k = n[0] > 0.2 ? hex('dba093') : hex('a8a4a8');
        if (h.f < -0.035 && h.f > -0.13 && h.u < -0.045 && h.u > -0.14 && h.z > 0.034)
          k = Math.sin((h.f * 0.6 + h.u) * 210) > 0 ? hex('f3f1ec') : hex('0f0e12');
      }
      if (tag === 'vent' && n[1] < 0) k = hex('f0eae0');
      if (tag === 'tail') k = l.f < -0.565 ? hex('f5f1e8') : hex('2b2628');
    } else {
      if (tag === 'wing')
        k =
          l.f < -0.27
            ? hex('2c323c')
            : Math.abs(l.f + 0.11 + l.u * 0.3) < 0.013 && l.u > 0.0
              ? hex('14151b')
              : hex('94a7bb');
      if (tag === 'neck') {
        k = n[0] > 0.35 ? hex('b28aa0') : hex('8093ab');
        if (h.z > 0.042 && h.u < -0.06 && h.u > -0.15)
          k = rand() < 0.6 ? hex('3f9f7b') : hex('8a6aa8');
      }
      if (tag === 'breast' && n[0] > 0.25) k = hex('ab8ea0');
      if (tag === 'tail') k = l.f < -0.5 ? hex('22242c') : hex('7f91a6');
    }
    if (tag === 'bill') k = turtle ? hex('3a3034') : hex('d6a24d');
    if (tag === 'leg' || tag === 'foot') k = hex('c0525a');
    if (tag === 'eye') k = turtle ? hex('d8772a') : DARK;
    if (
      tag === 'eye' &&
      Math.hypot(...V.sub(p, c.o.ha(0.028, 0.012, Math.sign(p[2]) * 0.054)).slice(0, 2)) <
        0.0066 * c.o.s
    )
      k = DARK;
    return grain(k, p, rand, 60, 0.1);
  };
  return c;
};

const pheasant = () => {
  const c = bird({
    size: 0.52,
    pitch: 0.2,
    stand: 0.62,
    body: [0.27, 0.165, 0.145],
    neckBase: [0.17, 0.06],
    neck: [[0.29, 0.19]],
    neckR: [0.135, 0.074, 0.056],
    head: { at: [0.305, 0.33], r: [0.074, 0.063, 0.056], tilt: 0.02 },
    bill: {
      pts: [
        [0.058, 0.0],
        [0.098, -0.004],
        [0.122, -0.026],
      ],
      r: [0.022, 0.0165, 0.005],
      flat: 0.82,
    },
    eye: { f: 0.024, u: 0.012, z: 0.048, r: 0.0098 },
    wing: {
      pts: [
        [0.17, 0.02, 0.118],
        [-0.06, 0.02, 0.138],
        [-0.27, 0.02, 0.09],
      ],
      r: [0.082, 0.1, 0.032],
    },
    tail: {
      pts: [
        [-0.46, 0.09],
        [-0.86, 0.13],
        [-1.22, 0.13],
      ],
      r: [0.055, 0.048, 0.034, 0.008],
      flat: 0.42,
    },
    legs: {
      hip: [0.0, -0.13],
      z: 0.062,
      r: 0.0125,
      thigh: 0.05,
      toe: 0.082,
      foot: 0.03,
      knee: -0.05,
    },
  });
  const ear = c.o.ha(-0.03, 0.05, 0.03);
  c.limb(ear, V.add(ear, [-0.022, 0.02, 0.006]), 0.0075, 0.002, {
    mirror: true,
    rigA: [1, 0],
    k: 0.004,
    tag: 'tuft',
  });
  c.paint = (p, n, tag, rand) => {
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = mix(hex('c0591c'), hex('7d2c14'), rand() * 0.6);
    const sc = scallop(l, 30, 20);
    if (tag === 'body' || tag === 'breast' || tag === 'vent') {
      if (sc > 0.76) k = hex('23121a');
      else if (n[1] > 0.5) k = rand() < 0.35 ? hex('e6b765') : hex('9c4a1c');
    }
    if (tag === 'breast' && n[1] < -0.6) k = hex('2a1512');
    if (tag === 'wing') k = sc > 0.66 ? hex('e2c48d') : l.f < -0.12 ? hex('8a6f56') : hex('a4612e');
    if (tag === 'vent' && n[1] > 0.2) k = hex('6f8c78');
    if (tag === 'tail')
      k = Math.sin(l.f * 105) > 0.55 ? hex('1d1312') : mix(hex('c0935a'), hex('a06a3c'), l.z * 8);
    if (tag === 'neck') {
      k = rand() < 0.4 ? hex('1d6d5a') : rand() < 0.5 ? hex('24407e') : hex('11362f');
      const ring = p[1] - (c.headPivot[1] + 0.035);
      if (Math.abs(ring) < 0.0145 && p[0] > c.headPivot[0] - 0.1) k = hex('faf6ec');
      if (ring < -0.0145) k = mix(hex('c65f1e'), hex('8e3317'), rand());
    }
    if (tag === 'head') {
      k = rand() < 0.5 ? hex('1a5c4c') : hex('16304f');
      if (h.z > 0.024 && h.u < 0.034 && h.f > -0.035) k = mix(hex('d3202a'), hex('a10f1e'), rand());
      if (h.u > 0.034) k = hex('4e7a5a');
    }
    if (tag === 'tuft') k = hex('14323a');
    if (tag === 'bill') k = hex('d9cba4');
    if (tag === 'thigh') k = hex('4a2a1e');
    if (tag === 'leg' || tag === 'foot') k = hex('8b7f70');
    if (tag === 'eye') k = hex('e7b43a');
    if (
      tag === 'eye' &&
      Math.hypot(...V.sub(p, c.o.ha(0.024, 0.012, 0)).slice(0, 2)) < 0.0052 * c.o.s
    )
      k = DARK;
    return grain(k, p, rand, 46, 0.12);
  };
  return c;
};

const wader = big => {
  const c = bird({
    size: big ? 0.55 : 0.2,
    pitch: big ? 0.2 : 0.12,
    stand: big ? 0.6 : 0.44,
    body: [0.25, big ? 0.14 : 0.165, big ? 0.125 : 0.148],
    neckBase: [0.15, 0.05],
    neck: big ? [[0.27, 0.19]] : [[0.23, 0.1]],
    neckR: big ? [0.11, 0.05, 0.042] : [0.125, 0.092, 0.078],
    head: {
      at: big ? [0.31, 0.32] : [0.285, 0.17],
      r: big ? [0.064, 0.052, 0.046] : [0.092, 0.08, 0.074],
      tilt: big ? 0 : -0.06,
    },
    bill: big
      ? {
          pts: [
            [0.05, -0.002],
            [0.13, 0.0],
            [0.215, -0.03],
            [0.275, -0.088],
          ],
          r: [0.0145, 0.0098, 0.0078, 0.0045],
          flat: 0.9,
          k: 0.008,
        }
      : {
          pts: [
            [0.075, -0.012],
            [0.16, -0.02],
            [0.235, -0.046],
          ],
          r: [0.0165, 0.0098, 0.0058],
          flat: 0.9,
        },
    eye: big
      ? { f: 0.018, u: 0.01, z: 0.039, r: 0.0088 }
      : { f: 0.03, u: 0.014, z: 0.062, r: 0.0128 },
    wing: {
      pts: [
        [0.16, 0.02, 0.102],
        [-0.08, 0.02, 0.118],
        [-0.4, 0.05, 0.03],
      ],
      r: [0.072, 0.086, 0.016],
    },
    tail: {
      pts: [
        [-0.36, 0.03],
        [-0.45, 0.02],
      ],
      r: [0.045, 0.042, 0.036],
      flat: 0.35,
    },
    legs: {
      hip: [-0.02, -0.11],
      z: 0.05,
      r: big ? 0.0098 : 0.0095,
      thigh: 0.034,
      toe: 0.062,
      foot: 0.01,
      knee: big ? -0.06 : -0.035,
    },
  });
  c.paint = (p, n, tag, rand) => {
    const l = c.local(p);
    const h = c.headLocal(p);
    let k;
    if (big) {
      const streak = Math.sin(l.z * 120 + noise3(p[0] * 60, p[1] * 60, 0) * 5) > 0.35;
      k = streak ? hex('4d3a29') : hex('c9ab80');
      if (tag === 'wing') k = scallop(l, 34, 26) > 0.6 ? hex('d8bd92') : hex('54402e');
      if ((tag === 'breast' || tag === 'body' || tag === 'vent') && n[1] < -0.35) k = hex('efe7d6');
      if (tag === 'head' && h.u > 0.02) k = rand() < 0.5 ? hex('4a3828') : hex('a78a64');
      if (tag === 'bill') k = h.f < 0.12 && h.u < 0.0 ? hex('b27a66') : hex('2c2422');
      if (tag === 'leg' || tag === 'foot') k = hex('7f8a90');
      if (tag === 'tail') k = Math.sin(l.f * 150) > 0 ? hex('4e3c2c') : hex('e2d5bd');
    } else {
      const top = n[1] > 0.12;
      k = top ? (scallop(l, 26, 18) > 0.62 ? hex('c56a2c') : hex('2a1d18')) : hex('f0ebe0');
      if (tag === 'wing') k = scallop(l, 26, 18) > 0.64 ? hex('bf6b30') : hex('4b3a31');
      if ((tag === 'breast' || tag === 'body') && n[1] < -0.45 && l.f < 0.16 && l.f > -0.16)
        k = hex('0f0d0e');
      if (tag === 'neck' || tag === 'head') k = rand() < 0.38 ? hex('4b3f37') : hex('dcd1bf');
      if (tag === 'head' && h.u > 0.034) k = hex('9a5a30');
      if (tag === 'bill' || tag === 'leg' || tag === 'foot') k = hex('15120f');
    }
    if (tag === 'thigh') k = hex('e3d6bf');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, big ? 50 : 100, 0.12);
  };
  return c;
};

const swan = () => {
  // Afloat. The whooper's neck stands up like a post; that is how you know it.
  const c = bird({
    size: 1.25,
    pitch: 0.05,
    stand: 0.075,
    body: [0.35, 0.135, 0.18],
    neckBase: [0.25, 0.02],
    neck: [
      [0.335, 0.1],
      [0.32, 0.3],
      [0.33, 0.49],
    ],
    neckR: [0.095, 0.054, 0.038, 0.034, 0.036],
    head: { at: [0.372, 0.555], r: [0.058, 0.042, 0.036], tilt: -0.16 },
    bill: {
      pts: [
        [0.045, -0.004],
        [0.09, -0.018],
        [0.138, -0.03],
      ],
      r: [0.0265, 0.0185, 0.0135],
      flat: 0.92,
      k: 0.01,
    },
    eye: { f: 0.034, u: 0.012, z: 0.028, r: 0.0055 },
    wing: {
      pts: [
        [0.2, 0.05, 0.11],
        [-0.08, 0.085, 0.135],
        [-0.38, 0.1, 0.06],
      ],
      r: [0.1, 0.115, 0.03],
      flat: 0.5,
    },
    tail: {
      pts: [
        [-0.4, 0.05],
        [-0.46, 0.07],
      ],
      r: [0.06, 0.05, 0.02],
      flat: 0.5,
    },
  });
  c.water = true;
  c.paint = (p, n, tag, rand) => {
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = mix(hex('f4f1ea'), hex('dfe3ec'), rand() * 0.5);
    if (tag === 'wing' && scallop(l, 16, 11) > 0.8) k = hex('c9cfdd');
    if (tag === 'head' || tag === 'neck') k = mix(k, hex('eddcb4'), 0.25);
    if (tag === 'bill') k = h.f < 0.108 - h.u * 0.6 && h.z > 0.004 ? hex('f0bf2e') : hex('131114');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, 12, 0.05);
  };
  return c;
};

const eider = () => {
  const c = bird({
    size: 0.62,
    pitch: 0.05,
    stand: 0.11,
    body: [0.37, 0.165, 0.2],
    neckBase: [0.24, 0.06],
    neck: [[0.3, 0.17]],
    neckR: [0.13, 0.092, 0.084],
    head: { at: [0.325, 0.275], r: [0.098, 0.082, 0.07], tilt: -0.2 },
    bill: {
      pts: [
        [0.02, 0.028],
        [0.1, 0.0],
        [0.168, -0.022],
      ],
      r: [0.046, 0.0365, 0.019],
      flat: 0.74,
      k: 0.016,
    },
    eye: { f: 0.016, u: 0.008, z: 0.063, r: 0.0085 },
    wing: {
      pts: [
        [0.18, 0.05, 0.13],
        [-0.08, 0.075, 0.155],
        [-0.36, 0.09, 0.05],
      ],
      r: [0.095, 0.11, 0.025],
      flat: 0.42,
    },
    tail: {
      pts: [
        [-0.42, 0.06],
        [-0.5, 0.075],
      ],
      r: [0.06, 0.05, 0.025],
      flat: 0.5,
    },
  });
  c.water = true;
  c.paint = (p, n, tag, rand) => {
    const l = c.local(p);
    const h = c.headLocal(p);
    let k = p[1] < 0.075 || l.f < -0.3 ? hex('121014') : hex('f3efe6');
    if (tag === 'breast' && n[0] > 0.2) k = p[1] > 0.075 ? hex('efcdb6') : hex('121014');
    if (tag === 'wing') k = l.f < -0.2 ? hex('17141a') : hex('f3efe6');
    if (tag === 'tail') k = hex('131115');
    if (tag === 'neck') k = hex('f3efe6');
    if (tag === 'head') {
      k = hex('f3efe6');
      if (h.u > 0.006) k = h.z < 0.012 ? hex('f0ebe1') : hex('111016');
      if (h.f < -0.055 && h.u < 0.05) k = hex('8fc4a0');
    }
    if (tag === 'bill') k = hex('9aa66a');
    if (tag === 'eye') k = DARK;
    return grain(k, p, rand, 26, 0.07);
  };
  return c;
};

const owl = barn => {
  const s = barn ? 0.36 : 0.66;
  const c = new Clay();
  const m = v => v * s;
  const q = (x, y, z = 0) => [m(x), m(y), m(z)];
  const y0 = 0.17;
  const flow = [-0.15, -1, 0];
  c.mass(q(0, y0 + 0.42), [m(0.185), m(barn ? 0.33 : 0.36), m(barn ? 0.18 : 0.215)], {
    tilt: -0.1,
    k: m(0.08),
    tag: 'body',
    flow,
  });
  c.mass(q(0.04, y0 + 0.5), [m(0.165), m(0.24), m(barn ? 0.165 : 0.2)], {
    k: m(0.08),
    tag: 'breast',
    flow,
  });
  const base = q(0.02, y0 + 0.66);
  const hp = q(0.045, y0 + (barn ? 0.83 : 0.84));
  c.chain([base, hp], [m(0.155), m(0.14)], { k: m(0.08), tag: 'neck', rig: t => [t, 0], flow });
  const R = { rigA: [1, 0] };
  c.mass(hp, [m(barn ? 0.145 : 0.165), m(barn ? 0.15 : 0.145), m(barn ? 0.165 : 0.195)], {
    ...R,
    k: m(0.05),
    tag: 'head',
    flow,
  });
  // The face is a dish: two shallow plates meeting on the bill.
  c.mass(q(0.142, y0 + (barn ? 0.832 : 0.838), 0.066), [m(0.04), m(barn ? 0.1 : 0.088), m(0.082)], {
    ...R,
    mirror: true,
    k: m(0.028),
    tag: 'disc',
    flow: [0.1, 0.2, 0.9],
  });
  c.chain(
    [q(0.178, y0 + 0.836), q(0.206, y0 + 0.8), q(0.19, y0 + 0.758)],
    [m(0.02), m(0.0205), m(0.006)],
    { ...R, k: m(0.012), tag: 'bill' }
  );
  const ez = barn ? 0.062 : 0.078;
  const er = barn ? 0.024 : 0.04;
  const ep = q(barn ? 0.178 : 0.184, y0 + (barn ? 0.848 : 0.856), ez);
  c.mass(ep, [m(er) * 0.75, m(er), m(er)], { ...R, mirror: true, k: m(0.004), tag: 'eye' });
  owlEye(c, ep, m(er), barn ? null : hex('ee7d1a'));
  if (!barn)
    c.chain(
      [q(0.075, y0 + 0.93, 0.1), q(0.05, y0 + 1.03, 0.145), q(0.0, y0 + 1.115, 0.17)],
      [m(0.042), m(0.034), m(0.006)],
      {
        ...R,
        mirror: true,
        flat: 0.45,
        side: [1, 0, 0.3],
        k: m(0.03),
        tag: 'tuft',
        flow: [-0.3, 1, 0.2],
      }
    );
  c.chain(
    [
      q(0.02, y0 + 0.62, 0.17),
      q(-0.05, y0 + 0.34, barn ? 0.182 : 0.212),
      q(-0.13, y0 + (barn ? -0.02 : 0.02), 0.075),
    ],
    [m(0.1), m(0.115), m(0.026)],
    { mirror: true, flat: 0.32, side: [0.18, 0, 1], k: m(0.03), tag: 'wing', flow }
  );
  c.chain(
    [q(-0.09, y0 + 0.16), q(-0.145, y0 - 0.02), q(-0.165, y0 - 0.13)],
    [m(0.085), m(0.075), m(0.06)],
    { flat: 0.42, side: [1, 0.3, 0], k: m(0.03), tag: 'tail', flow, rig: t => [0, t] }
  );
  const lt = barn ? 0.036 : 0.055;
  c.chain(
    [q(0.035, y0 + 0.17, 0.07), q(0.05, y0 + 0.055, 0.07), q(0.045, y0 - 0.005, 0.07)],
    [m(lt * 1.35), m(lt), m(lt * 0.72)],
    { mirror: true, k: m(0.03), tag: 'leg', flow: [0, -1, 0] }
  );
  for (const a of [-0.45, 0, 0.45])
    c.limb(
      q(0.045, y0 - 0.012, 0.07),
      [m(0.045 + Math.cos(a) * 0.075), m(y0 - 0.032), m(0.07 + Math.sin(a) * 0.075)],
      m(0.017),
      m(0.0095),
      { mirror: true, k: m(0.006), tag: 'foot' }
    );
  // Barn owl on a worked beam, eagle-owl on a broken bough.
  c.chain(
    [q(-0.5, 0.075, -0.1), q(0, 0.098, 0), q(0.48, 0.115, 0.1)],
    [m(0.05), m(0.062), m(0.042)],
    { k: m(0.01), tag: 'perch', flow: [1, 0, 0] }
  );
  c.limb(q(-0.3, 0.09, -0.05), q(-0.42, 0.29, -0.12), m(0.03), m(0.012), {
    k: m(0.02),
    tag: 'perch',
  });
  c.headPivot = base;
  c.tailPivot = q(-0.09, y0 + 0.16);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const X = p[0] / s;
    const Y = p[1] / s - y0;
    const Z = Math.abs(p[2]) / s;
    let k;
    if (barn) {
      const spot = noise3(p[0] * 150, p[1] * 150, p[2] * 150);
      k = mix(hex('d89a4a'), hex('b9b3b4'), noise3(p[0] * 42, p[1] * 42, p[2] * 42) * 1.1);
      if (spot > 0.8) k = rand() < 0.5 ? hex('f6f0e4') : hex('3a3032');
      if (tag === 'breast' || (tag === 'body' && n[0] > 0.12) || tag === 'leg')
        k = spot > 0.86 ? hex('5a4634') : hex('f7f1e5');
      if (tag === 'disc' || (tag === 'head' && n[0] > 0.55)) {
        k = hex('fbf6ec');
        const rim = Math.hypot((Z - 0.066) / 0.09, (Y - 0.832) / 0.108);
        if (rim > 0.96) k = hex('b46f2e');
        if (Math.hypot(Z - ez, Y - 0.848) < 0.034) k = hex('c9a488');
      }
      if (tag === 'neck' && n[0] > 0.4) k = hex('f2dcb4');
      if (tag === 'eye') k = DARK;
      if (tag === 'bill') k = hex('e6cfc0');
      if (tag === 'foot') k = hex('c8a89a');
      if (tag === 'tail') k = Math.sin(Y * 90) > 0.6 ? hex('8c7560') : hex('e0b06c');
    } else {
      const bars = Math.sin(Y * 88 + noise3(p[0] * 26, p[1] * 26, p[2] * 26) * 5);
      const streak = Math.sin(Z * 95 + X * 40 + noise3(p[0] * 20, p[1] * 8, p[2] * 20) * 3);
      k = bars > 0.15 ? hex('4c3423') : hex('b98548');
      if (tag === 'breast' || (tag === 'body' && n[0] > 0.1))
        k = streak > 0.55 ? hex('24170f') : bars > 0.7 ? hex('a06a36') : hex('dba863');
      if (tag === 'wing') k = bars > 0.3 ? hex('3a271a') : hex('a4743f');
      if (tag === 'disc') {
        k = hex('b99670');
        const rim = Math.hypot((Z - 0.066) / 0.082, (Y - 0.838) / 0.088);
        if (rim > 0.98) k = hex('2a1b13');
        if (Math.hypot(Z - ez, Y - 0.856) < 0.056) k = hex('1d130e');
      }
      if (tag === 'head') k = rand() < 0.45 ? hex('2f2017') : hex('a87a46');
      if (Y < 0.77 && Y > 0.72 && n[0] > 0.6 && Z < 0.075 && tag !== 'eye') k = hex('f5ede0');
      if (tag === 'tuft') k = n[0] > 0.1 ? hex('b28a5a') : hex('1d130e');
      if (tag === 'leg') k = hex('d3a566');
      if (tag === 'foot' || tag === 'bill') k = hex('1c1718');
      if (tag === 'tail') k = Math.sin(Y * 84) > 0 ? hex('3e2a1c') : hex('a7743c');
      if (tag === 'eye')
        k = Math.hypot(p[1] - ep[1], Math.abs(p[2]) - ep[2]) < m(0.0185) ? DARK : hex('ff9416');
    }
    return grain(k, p, rand, 38 / (s * 1.6), 0.14);
  };
  return c;
};

const bootedEagle = () => {
  // On the wing, banked toward us: pale body, black flight feathers.
  const c = new Clay();
  const s = 0.48;
  const y = 0.62;
  const q = (x, h, z = 0) => [x * s, y + h * s, z * s];
  c.mass(q(0, 0), [0.32 * s, 0.13 * s, 0.13 * s], { k: 0.05 * s, tag: 'body', flow: [-1, 0, 0] });
  const base = q(0.2, 0.02);
  const hp = q(0.4, 0.045);
  c.chain([base, hp], [0.105 * s, 0.058 * s], {
    k: 0.04 * s,
    tag: 'neck',
    rig: t => [t, 0],
    flow: [-1, 0, 0],
  });
  const R = { rigA: [1, 0] };
  c.mass(hp, [0.09 * s, 0.07 * s, 0.066 * s], {
    ...R,
    k: 0.022 * s,
    tag: 'head',
    flow: [-1, 0, 0],
  });
  c.chain([q(0.478, 0.04), q(0.528, 0.032), q(0.54, 0.0)], [0.031 * s, 0.024 * s, 0.006 * s], {
    ...R,
    k: 0.012 * s,
    flat: 0.72,
    side: [0, 0, 1],
    tag: 'bill',
  });
  const ep = q(0.436, 0.06, 0.058);
  c.mass(ep, [0.0125 * s, 0.0125 * s, 0.009 * s], { ...R, mirror: true, k: 0.004 * s, tag: 'eye' });
  c.mark(V.add(ep, [0.004 * s, 0.006 * s, 0.009 * s]), [0.3, 0.5, 0.8], 0.0075 * s, GLINT, {
    rig: [1, 0],
    mirror: true,
  });
  const W = { mirror: true, side: [0.12, 1, 0], k: 0.02 * s };
  // The arm, then the hand; each primary is its own finger of feather.
  c.chain(
    [q(0.13, 0.05, 0.08), q(0.17, 0.15, 0.46), q(0.11, 0.21, 0.86)],
    [0.075 * s, 0.06 * s, 0.045 * s],
    { ...W, flat: 0.62, tag: 'arm', flow: [-0.6, 0, 0.7] }
  );
  for (let i = 0; i < 9; i += 1) {
    const t = i / 8;
    const z = 0.13 + t * 0.7;
    const h = 0.06 + t * 0.145;
    c.limb(
      q(0.09 + 0.05 * Math.sin(t * 3), h, z),
      q(-0.24 + t * 0.05, h - 0.02, z + 0.02 + t * 0.03),
      0.06 * s,
      0.036 * s,
      { ...W, flat: 0.17, tag: 'secondary', flow: [-1, 0, 0.05] }
    );
  }
  for (let i = 0; i < 6; i += 1) {
    const a = -1.42 + i * 0.33;
    const len = [0.36, 0.42, 0.47, 0.5, 0.47, 0.38][i];
    c.limb(
      q(0.1, 0.21, 0.86),
      q(0.1 + Math.sin(a) * len, 0.25 + i * 0.012, 0.86 + Math.cos(a) * len),
      0.044 * s,
      0.021 * s,
      { ...W, flat: 0.17, tag: 'primary', flow: V.norm([Math.sin(a), 0.05, Math.cos(a)]) }
    );
  }
  for (let i = -3; i <= 3; i += 1) {
    const a = i * 0.13;
    c.limb(
      q(-0.24, 0.0, i * 0.014),
      q(-0.24 - Math.cos(a) * 0.38, 0.0, Math.sin(a) * 0.38),
      0.036 * s,
      0.03 * s,
      {
        flat: 0.2,
        side: [0, 1, 0],
        k: 0.012 * s,
        tag: 'tail',
        flow: V.norm([-Math.cos(a), 0, Math.sin(a)]),
        rigA: [0, 0],
        rigB: [0, 1],
      }
    );
  }
  c.limb(q(-0.1, -0.1, 0.04), q(-0.24, -0.1, 0.045), 0.045 * s, 0.022 * s, {
    mirror: true,
    k: 0.02 * s,
    tag: 'body',
  });
  c.headPivot = base;
  c.tailPivot = q(-0.24, 0);
  c.flies = true;
  c.paint = (p, n, tag, rand) => {
    const top = n[1] > 0.1;
    let k = top ? hex('7a5636') : hex('efe0c4');
    if (tag === 'neck' || tag === 'head') k = mix(hex('c99a5e'), hex('8a5c34'), rand());
    if (tag === 'body' && !top && rand() < 0.16) k = hex('8d6844');
    if (tag === 'arm') k = top ? hex('b58a58') : hex('eedfc3');
    if (tag === 'secondary')
      k = p[0] / s > -0.03 ? (top ? hex('a87c4c') : hex('ecdcc0')) : hex('241a17');
    if (tag === 'primary') k = hex('1c1513');
    if (tag === 'tail') k = p[0] / s < -0.56 ? hex('6f5238') : hex('c9a878');
    if (tag === 'bill') k = p[0] / s < 0.495 ? hex('e2b23a') : hex('1d1a1c');
    if (tag === 'eye') k = hex('a5611c');
    return grain(k, p, rand, 26, 0.12);
  };
  return c;
};

const blackWoodpecker = () => {
  // Clinging to a trunk, propped on its tail.
  const c = new Clay();
  const s = 0.46;
  const q = (x, h, z = 0) => [x * s, h * s, z * s];
  const flow = [-0.08, -1, 0];
  c.mass(q(-0.02, 0.62), [0.125 * s, 0.27 * s, 0.125 * s], {
    tilt: 0.16,
    k: 0.05 * s,
    tag: 'body',
    flow,
  });
  const base = q(-0.045, 0.8);
  const hp = q(-0.02, 1.0);
  c.chain([base, q(-0.055, 0.9), hp], [0.095 * s, 0.062 * s, 0.062 * s], {
    k: 0.04 * s,
    tag: 'neck',
    rig: t => [t, 0],
    flow,
  });
  const R = { rigA: [1, 0] };
  c.mass(hp, [0.086 * s, 0.066 * s, 0.06 * s], {
    ...R,
    k: 0.02 * s,
    tag: 'head',
    flow: [-1, 0, 0],
  });
  c.limb(q(-0.05, 1.03), q(-0.11, 1.04), 0.045 * s, 0.014 * s, {
    ...R,
    k: 0.02 * s,
    tag: 'crest',
    flow: [-1, 0.2, 0],
  });
  c.limb(q(0.05, 1.0), q(0.175, 0.985), 0.0265 * s, 0.0068 * s, {
    ...R,
    k: 0.008 * s,
    tag: 'bill',
    flow: [1, 0, 0],
  });
  const ep = q(0.018, 1.012, 0.047);
  c.mass(ep, [0.0135 * s, 0.0135 * s, 0.0095 * s], {
    ...R,
    mirror: true,
    k: 0.003 * s,
    tag: 'eye',
  });
  c.chain(
    [q(-0.05, 0.78, 0.1), q(-0.09, 0.56, 0.118), q(-0.09, 0.3, 0.045)],
    [0.07 * s, 0.078 * s, 0.018 * s],
    { mirror: true, flat: 0.3, side: [0.3, 0, 1], k: 0.02 * s, tag: 'wing', flow }
  );
  c.chain([q(-0.05, 0.36), q(-0.02, 0.18), q(0.06, 0.03)], [0.062 * s, 0.052 * s, 0.018 * s], {
    flat: 0.42,
    side: [1, 0, 0],
    k: 0.02 * s,
    tag: 'tail',
    flow,
  });
  c.chain([q(0.05, 0.56, 0.06), q(0.105, 0.52, 0.06)], [0.03 * s, 0.014 * s], {
    mirror: true,
    k: 0.01 * s,
    tag: 'leg',
  });
  for (const a of [-0.5, 0.35, 0.8])
    c.limb(
      q(0.115, 0.52, 0.06),
      q(0.138, 0.52 + a * 0.09, 0.06 + 0.035 * a),
      0.0125 * s,
      0.007 * s,
      { mirror: true, k: 0.003 * s, tag: 'leg' }
    );
  c.chain([q(0.236, 0.0), q(0.226, 0.7), q(0.24, 1.26)], [0.118 * s, 0.104 * s, 0.092 * s], {
    k: 0.01 * s,
    tag: 'perch',
    flow: [0, 1, 0],
  });
  c.headPivot = base;
  c.tailPivot = q(-0.05, 0.36);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') {
      const ridge = Math.sin(
        Math.atan2(p[2], p[0] - 0.13) * 13 + noise3(p[0] * 20, p[1] * 7, p[2] * 20) * 5
      );
      return grain(ridge > 0.1 ? hex('9a7f62') : hex('4e3c30'), p, rand, 22, 0.25);
    }
    // Black, but a crow's black: blue where the light catches the vane.
    let k = mix(hex('141318'), hex('2c3040'), rand() * 0.6 + smooth(0.2, 0.9, n[1]) * 0.4);
    if (tag === 'wing' && rand() < 0.12) k = hex('4a5064');
    if (tag === 'crest' || (tag === 'head' && p[1] > hp[1] + 0.026 * s))
      k = mix(hex('e02a24'), hex('b0121c'), rand());
    if (tag === 'bill') k = p[0] > 0.145 * s ? hex('4c5058') : hex('efe3c2');
    if (tag === 'eye')
      k = Math.hypot(p[0] - ep[0], p[1] - ep[1]) < 0.007 * s ? DARK : hex('f4ecc8');
    if (tag === 'leg') k = hex('6c6e74');
    return grain(k, p, rand, 34, 0.12);
  };
  return c;
};

/**
 * The instrument itself: a vine stake with a camera strapped to it at the height
 * of a fox. It is modelled looking down +x, like every animal it looks at.
 */
const trap = () => {
  const c = new Clay();
  c.chain(
    [
      [-0.05, 0.0, 0],
      [-0.055, 0.5, 0.008],
      [-0.045, 1.06, -0.006],
    ],
    [0.042, 0.038, 0.034],
    { k: 0.004, tag: 'stake', flow: [0, 1, 0] }
  );
  const slab = (x, y, z, r, tag) => c.mass([x, y, z], r, { k: 0.018, tag, flow: [0, -1, 0] });
  for (const y of [0.6, 0.69, 0.78])
    for (const z of [-0.036, 0.036]) slab(0.03, y, z, [0.058, 0.07, 0.056], 'case');
  slab(0.055, 0.845, 0, [0.075, 0.014, 0.088], 'hood');
  c.mass([0.086, 0.7, 0], [0.022, 0.032, 0.032], { k: 0.004, tag: 'ring' });
  c.mass([0.103, 0.7, 0], [0.013, 0.022, 0.022], { k: 0.002, tag: 'lens' });
  c.mass([0.082, 0.795, 0], [0.012, 0.02, 0.056], { k: 0.003, tag: 'lamps' });
  c.mass([0.083, 0.607, 0], [0.012, 0.026, 0.03], { k: 0.003, tag: 'eye' });
  for (const y of [0.64, 0.76])
    c.chain(
      [
        [0.0, y, 0.09],
        [-0.075, y + 0.004, 0.05],
        [-0.1, y + 0.004, 0],
        [-0.075, y + 0.004, -0.05],
        [0.0, y, -0.09],
      ],
      [0.013, 0.013, 0.013, 0.013, 0.013],
      { k: 0.003, tag: 'strap', flow: [0, 0, 1] }
    );
  c.mark([0.118, 0.708, 0.009], [1, 0.1, 0.1], 0.008, GLINT, {});
  c.headPivot = [0, 1, 0];
  c.tailPivot = [0, 1, 0];
  c.paint = (p, n, tag, rand) => {
    if (tag === 'stake') return wood(p, rand);
    let k = mix(hex('4c5436'), hex('363c28'), rand());
    // Printed to be overlooked: bark and leaf in three greens.
    const blot = noise3(p[0] * 26 + 3, p[1] * 17, p[2] * 26 + 9);
    if (blot > 0.18) k = hex('6f6a48');
    if (blot < -0.22) k = hex('20241a');
    if (tag === 'hood') k = hex('2b3022');
    if (tag === 'ring') k = hex('15151a');
    if (tag === 'lens') k = n[0] > 0.8 ? hex('3a4a78') : hex('0d0d14');
    if (tag === 'lamps') k = rand() < 0.5 ? hex('7c2a26') : hex('2a1216');
    if (tag === 'eye') k = hex('c9c6b4');
    if (tag === 'strap') k = hex('1c1d18');
    return grain(k, p, rand, 40, 0.14);
  };
  return c;
};

/**
 * The other instrument: a recorder on its stake, as high as a hand can reach a
 * battery, with an ear out on either side under a ball of black foam. It has no
 * front to speak of, and is modelled looking down +x all the same.
 */
const recorder = () => {
  const c = new Clay();
  c.chain(
    [
      [-0.075, 0.0, 0],
      [-0.07, 0.6, -0.007],
      [-0.075, 1.3, 0.005],
    ],
    [0.046, 0.041, 0.036],
    { k: 0.004, tag: 'stake', flow: [0, 1, 0] }
  );
  for (const y of [0.84, 0.95, 1.06, 1.17])
    for (const z of [-0.055, 0.055])
      c.mass([0.012, y, z], [0.062, 0.082, 0.072], { k: 0.02, tag: 'case', flow: [0, -1, 0] });
  c.mass([0.03, 1.262, 0], [0.085, 0.014, 0.135], { k: 0.008, tag: 'lid', flow: [0, 0, 1] });
  c.mass([0.072, 1.12, 0], [0.01, 0.048, 0.062], { k: 0.003, tag: 'plate' });
  c.mass([0.075, 0.95, 0.03], [0.012, 0.016, 0.016], { k: 0.002, tag: 'latch' });
  for (const side of [-1, 1]) {
    c.chain(
      [
        [0.012, 1.02, side * 0.12],
        [0.012, 1.02, side * 0.2],
      ],
      [0.017, 0.015],
      { k: 0.004, tag: 'arm', flow: [0, 0, 1] }
    );
    c.mass([0.012, 1.02, side * 0.235], [0.052, 0.052, 0.052], { k: 0.004, tag: 'foam' });
  }
  c.mark([0.085, 1.155, -0.036], [1, 0.1, 0], 0.009, GLINT, {});
  c.headPivot = [0, 1, 0];
  c.tailPivot = [0, 1, 0];
  c.paint = (p, n, tag, rand) => {
    if (tag === 'stake') return wood(p, rand);
    let k = mix(hex('6d7a63'), hex('55604e'), rand());
    if (tag === 'lid') k = hex('3b4538');
    if (tag === 'plate') k = Math.abs(p[1] - 1.12) < 0.012 ? hex('2b2f2a') : hex('d8d2bd');
    if (tag === 'latch') k = hex('b9b7ae');
    if (tag === 'arm') k = hex('24262a');
    if (tag === 'foam') k = mix(hex('101014'), hex('2a2a32'), rand());
    return grain(k, p, rand, tag === 'foam' ? 70 : 40, 0.14);
  };
  return c;
};

/**
 * How each animal is best seen: `yaw` turns it toward the visitor from a plain
 * side view, `roll` banks it, `dabs` asks for a finer coat.
 */
export const POSE = {
  default: { yaw: -0.42, roll: 0, dabs: 4000 },
  'Bubo bubo': { yaw: -1.12 },
  'Tyto alba': { yaw: -1.05 },
  'Hieraaetus pennatus': { yaw: -0.9, roll: 0.45, dabs: 5200 },
  'Dryocopus martius': { yaw: 0.1 },
  'Meles meles': { yaw: -0.72 },
  'Sus scrofa': { yaw: -0.5 },
  'Piège photo': { yaw: -0.9, dabs: 2600 },
  Enregistreur: { yaw: -1.1, dabs: 2800 },
  'Corvus corone': { dabs: 3000 },
  'Sturnus vulgaris': { dabs: 3000 },
  'Turdus merula · au sol': { dabs: 3000 },
  'Turdus philomelos · au sol': { dabs: 3000 },
  'Fringilla coelebs · au sol': { dabs: 3000 },
  'Passer domesticus · au sol': { dabs: 3000 },
  'Corvus frugilegus · au sol': { dabs: 3000 },
  'Apodemus sylvaticus': { dabs: 3400 },
  Barque: { yaw: 0, dabs: 12000 },
  Cuve: { yaw: 0, dabs: 3600 },
  ...BIRD_POSE,
  ...RARE_POSE,
};

/** Keyed by scientific name, which is what both surveys agree on. */
export const SPECIES = {
  'Vulpes vulpes': canid.fox,
  'Canis aureus': canid.jackal,
  // The camera survey files the estate's dogs under the wolf's own name.
  'Canis lupus': canid.dog,
  'Felis catus': () => felid(false),
  'Felis silvestris': () => felid(true),
  'Meles meles': badger,
  'Martes martes': marten,
  'Lepus europaeus': hare,
  'Capreolus capreolus': roe,
  'Sus scrofa': boar,
  'Equus caballus': horse,
  'Phasianus colchicus': pheasant,
  'Parus major': () => greatTit(),
  'Lanius collurio': () => shrike(),
  'Erithacus rubecula': () => robin(),
  'Cygnus cygnus': swan,
  'Bubo bubo': () => owl(false),
  'Tyto alba': () => owl(true),
  'Hieraaetus pennatus': bootedEagle,
  'Dryocopus martius': blackWoodpecker,
  'Columba oenas': () => dove(false),
  'Streptopelia turtur': () => dove(true),
  'Numenius arquata': () => wader(true),
  'Calidris alpina': () => wader(false),
  'Somateria mollissima': eider,
  // The singers come last, so the cast before them keeps its place in the file.
  ...BIRDS,
  ...RARE,
  // For the chapter where they pass on foot: the same animals, off their perch
  // and out of the grass, and what took their picture.
  'Lepus europaeus · au pas': runningHare,
  'Parus major · au sol': () => greatTit(ON_FOOT),
  'Lanius collurio · au sol': () => shrike(ON_FOOT),
  'Erithacus rubecula · au sol': () => robin(ON_FOOT),
  'Piège photo': trap,
  Enregistreur: recorder,
  // And the rest of those who dance in Chapter V, on a floor.
  'Apodemus sylvaticus': mouse,
  'Corvus corone': afoot(crow),
  'Sturnus vulgaris': afoot(starling),
  'Turdus merula · au sol': afoot(BIRDS['Turdus merula']),
  'Turdus philomelos · au sol': afoot(BIRDS['Turdus philomelos']),
  'Fringilla coelebs · au sol': afoot(BIRDS['Fringilla coelebs']),
  'Passer domesticus · au sol': afoot(RARE['Passer domesticus']),
  'Corvus frugilegus · au sol': afoot(RARE['Corvus frugilegus']),
  // What the days go by in, in Chapter IV.
  Barque: barque,
  // And what they tread the grapes in, in Chapter V.
  Cuve: tub,
};
