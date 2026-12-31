/**
 * What every sculpture shares: colour, grain, the bough a bird sits on, and the
 * frame anything with feathers is built around.
 */
import { Clay, clamp, noise3, smooth, V } from './sculpt.mjs';

export const hex = h => [
  parseInt(h.slice(0, 2), 16) / 255,
  parseInt(h.slice(2, 4), 16) / 255,
  parseInt(h.slice(4, 6), 16) / 255,
];
export const mix = (a, b, t) => V.mix(a, b, clamp(t));
/** A coat colour with grain: broad mottling, plus a little per-hair scatter. */
export const grain = (c, p, rand, scale = 18, amount = 0.16) => {
  const m =
    1 +
    (noise3(p[0] * scale, p[1] * scale, p[2] * scale) - 0.5) * amount * 2 +
    (rand() - 0.5) * amount;
  return c.map(v => clamp(v * m));
};

export const DARK = hex('0d0a0c');
export const GLINT = [1, 0.97, 0.9];

/**
 * An owl's eye: iris, pupil and one light, drawn on as round marks. It faces
 * forward out of a deep dish, where feathers laid as strokes would run over it.
 */
export function owlEye(c, at, r, iris = null) {
  const seat = out => V.add(at, [r * out, r * 0.18 * out, r * 0.16 * out]);
  const way = [0.95, 0.2, 0.2];
  const on = { rig: [1, 0], mirror: true };
  c.mark(seat(0.78), way, r * 1.08, iris ?? DARK, on);
  if (iris) c.mark(seat(0.86), way, r * 0.58, DARK, on);
  c.mark(V.add(seat(0.94), [0, r * 0.34, 0]), way, r * 0.26, GLINT, on);
}

const WOOD = hex('4a3a30');
export const wood = (p, rand) => grain(mix(WOOD, hex('7d6750'), rand() * 0.6), p, rand, 30, 0.3);

/**
 * Anything with feathers that is standing still. `pitch` is how upright the
 * trunk is; everything else hangs off that line.
 */
export function bird(o) {
  const c = new Clay();
  const s = o.size; // bill to tail, metres
  const ph = o.pitch;
  const ax = [Math.cos(ph), Math.sin(ph), 0];
  const up = [-Math.sin(ph), Math.cos(ph), 0];
  const o0 = [0, o.stand * s, 0];
  const at = (f, u, z = 0) => [
    o0[0] + (ax[0] * f + up[0] * u) * s,
    o0[1] + (ax[1] * f + up[1] * u) * s,
    z * s,
  ];
  const back = V.mul(ax, -1);
  const B = o.body;
  c.mass(at(0, 0), [B[0] * s, B[1] * s, B[2] * s], {
    tilt: ph,
    k: 0.06 * s,
    tag: 'body',
    flow: back,
  });
  c.mass(at(B[0] * 0.42, -B[1] * 0.12), [B[0] * 0.66 * s, B[1] * 0.98 * s, B[2] * 0.98 * s], {
    tilt: ph,
    k: 0.08 * s,
    tag: 'breast',
    flow: back,
  });
  c.limb(
    at(-B[0] * 0.55, B[1] * 0.02),
    at(-B[0] * 1.12, B[1] * 0.12),
    B[1] * 0.66 * s,
    B[1] * 0.24 * s,
    { k: 0.05 * s, tag: 'vent', flat: 0.9, side: [0, 0, 1], flow: back }
  );

  const nb = at(...(o.neckBase ?? [B[0] * 0.66, B[1] * 0.3]));
  const neck = (o.neck ?? []).map(q => at(q[0], q[1]));
  const hp = at(...o.head.at);
  const nr = o.neckR.map(r => r * s);
  // The neck has to end inside the skull, or its paint covers the face.
  nr[nr.length - 1] = Math.min(nr.at(-1), Math.min(...o.head.r) * 0.84 * s);
  c.chain([nb, ...neck, hp], nr, {
    curve: neck.length ? 3 : 0,
    k: 0.045 * s,
    tag: 'neck',
    rig: t => [smooth(0, 1, t), 0],
    flow: V.norm(V.sub(nb, hp)),
  });
  const H = o.head;
  const hd = [Math.cos(H.tilt ?? 0), Math.sin(H.tilt ?? 0), 0];
  const hu = [-hd[1], hd[0], 0];
  const ha = (f, u, z = 0) => [
    hp[0] + (hd[0] * f + hu[0] * u) * s,
    hp[1] + (hd[1] * f + hu[1] * u) * s,
    z * s,
  ];
  const R = { rigA: [1, 0] };
  c.mass(hp, [H.r[0] * s, H.r[1] * s, H.r[2] * s], {
    ...R,
    tilt: H.tilt ?? 0,
    k: 0.03 * s,
    tag: 'head',
    flow: V.mul(hd, -1),
  });
  if (o.bill)
    c.chain(
      o.bill.pts.map(q => ha(q[0], q[1])),
      o.bill.r.map(r => r * s),
      {
        ...R,
        k: (o.bill.k ?? 0.012) * s,
        tag: 'bill',
        flat: o.bill.flat ?? 0.75,
        side: [0, 0, 1],
        flow: hd,
      }
    );
  const e = o.eye;
  const ep = ha(e.f, e.u, e.z);
  c.mass(ep, [e.r * s, e.r * s, e.r * s * 0.7], {
    ...R,
    mirror: true,
    k: e.r * s * 0.25,
    tag: 'eye',
  });
  c.mark(
    V.add(ep, [e.r * s * 0.4, e.r * s * 0.5, e.r * s * 0.75]),
    [0.35, 0.45, 0.85],
    e.r * s * 0.58,
    GLINT,
    { rig: [1, 0], mirror: true }
  );

  if (o.wing) {
    const w = o.wing;
    c.chain(
      w.pts.map(q => at(q[0], q[1], q[2])),
      w.r.map(r => r * s),
      {
        mirror: true,
        flat: w.flat ?? 0.26,
        side: [0, 0.16, 1],
        k: 0.022 * s,
        tag: 'wing',
        flow: back,
      }
    );
  }
  if (o.tail)
    c.chain(
      [at(-B[0] * 0.95, B[1] * 0.12), ...o.tail.pts.map(q => at(q[0], q[1], q[2] ?? 0))],
      o.tail.r.map(r => r * s),
      {
        flat: o.tail.flat ?? 0.3,
        side: o.tail.side ?? up,
        k: 0.02 * s,
        tag: 'tail',
        rig: t => [0, smooth(0, 0.6, t)],
        flow: back,
      }
    );

  if (o.legs) {
    const l = o.legs;
    const hip = at(l.hip[0], l.hip[1], l.z);
    const foot = [hip[0] + (l.foot ?? 0) * s, (l.ground ?? 0) * s + l.r * s, l.z * s];
    const knee = [
      V.mix(hip, foot, 0.46)[0] + (l.knee ?? -0.03) * s,
      hip[1] + (foot[1] - hip[1]) * 0.46,
      l.z * s,
    ];
    c.limb(at(l.hip[0] + 0.01, l.hip[1] + 0.04, l.z), knee, l.thigh * s, l.r * 1.25 * s, {
      mirror: true,
      k: 0.03 * s,
      tag: 'thigh',
      flow: [0, -1, 0],
    });
    c.limb(knee, foot, l.r * 1.15 * s, l.r * s, { mirror: true, k: 0.006 * s, tag: 'leg' });
    for (const a of [-0.55, 0, 0.55, Math.PI])
      c.limb(
        foot,
        [
          foot[0] + Math.cos(a) * l.toe * (a > 2 ? 0.55 : 1) * s,
          foot[1] - l.r * 0.2 * s,
          foot[2] + Math.sin(a) * l.toe * s,
        ],
        l.r * 0.85 * s,
        l.r * 0.5 * s,
        { mirror: true, k: 0.004 * s, tag: 'foot' }
      );
  }
  if (o.perch) {
    const q = o.perch;
    c.chain(
      [
        [-q.len * s, q.y * s - 0.02 * s, -0.12 * s],
        [-0.05 * s, q.y * s, 0.02 * s],
        [q.len * s, q.y * s + 0.05 * s, 0.1 * s],
      ],
      [q.r * 0.8 * s, q.r * s, q.r * 0.55 * s],
      { k: 0.004 * s, tag: 'perch', flow: [1, 0.05, 0] }
    );
    c.limb(
      [q.len * 0.5 * s, q.y * s + 0.03 * s, 0.05 * s],
      [q.len * 0.82 * s, q.y * s + 0.22 * s, 0.0],
      q.r * 0.5 * s,
      q.r * 0.22 * s,
      { k: 0.01 * s, tag: 'perch' }
    );
  }
  c.headPivot = nb;
  c.tailPivot = at(-B[0] * 0.9, B[1] * 0.12);
  c.o = { s, at, ha, hp, ax, up, o0, hd, hu, e, body: B };
  c.local = p => {
    const q = V.sub(p, o0);
    return { f: V.dot(q, ax) / s, u: V.dot(q, up) / s, z: Math.abs(p[2]) / s };
  };
  c.headLocal = p => {
    const q = V.sub(p, hp);
    return { f: V.dot(q, hd) / s, u: V.dot(q, hu) / s, z: Math.abs(p[2]) / s };
  };
  return c;
}

/** Scalloped feather edges: the thing that makes a wing a wing. */
export const scallop = (l, a = 46, b = 30) => {
  const row = Math.floor(l.f * a);
  return (
    Math.abs(Math.sin(l.u * b * Math.PI + (row % 2) * Math.PI * 0.5)) * 0.6 + (l.f * a - row) * 0.4
  );
};

export const passerine = (size, extra = {}) =>
  bird({
    size,
    pitch: 0.62,
    stand: 0.47,
    body: [0.235, 0.17, 0.15],
    neckBase: [0.12, 0.05],
    neckR: [0.15, 0.128],
    head: { at: [0.27, 0.1], r: [0.135, 0.122, 0.116], tilt: 0.02 },
    bill: {
      pts: [
        [0.115, -0.012],
        [0.19, -0.022],
      ],
      r: [0.028, 0.006],
      flat: 0.85,
    },
    eye: { f: 0.052, u: 0.02, z: 0.092, r: 0.0205 },
    wing: {
      pts: [
        [0.13, 0.03, 0.13],
        [-0.12, 0.04, 0.142],
        [-0.36, 0.06, 0.066],
      ],
      r: [0.085, 0.098, 0.02],
    },
    tail: {
      pts: [
        [-0.38, 0.03],
        [-0.6, 0.02],
      ],
      r: [0.05, 0.046, 0.05],
      flat: 0.36,
    },
    legs: {
      hip: [-0.04, -0.14],
      z: 0.055,
      r: 0.0085,
      thigh: 0.036,
      toe: 0.055,
      ground: 0.16,
      foot: 0.05,
    },
    perch: { len: 0.72, y: 0.145, r: 0.032 },
    ...extra,
  });

/** Any pigeon or dove: small head, deep breast, `tail` how far back it ends. */
export const columbid = (size, tail) =>
  bird({
    size,
    pitch: 0.36,
    stand: 0.44,
    body: [0.235, 0.142, 0.13],
    neckBase: [0.13, 0.05],
    neck: [[0.235, 0.12]],
    neckR: [0.12, 0.084, 0.066],
    head: { at: [0.31, 0.2], r: [0.08, 0.071, 0.064], tilt: -0.02 },
    bill: {
      pts: [
        [0.068, -0.008],
        [0.098, -0.012],
        [0.13, -0.022],
      ],
      r: [0.017, 0.0148, 0.006],
      flat: 0.8,
    },
    eye: { f: 0.028, u: 0.012, z: 0.054, r: 0.0125 },
    wing: {
      pts: [
        [0.15, 0.02, 0.108],
        [-0.1, 0.035, 0.122],
        [-0.4, 0.06, 0.05],
      ],
      r: [0.072, 0.088, 0.018],
    },
    tail: {
      pts: [
        [-0.38, 0.045],
        [tail, 0.03],
      ],
      r: [0.05, 0.05, 0.062],
      flat: 0.3,
    },
    legs: {
      hip: [-0.02, -0.12],
      z: 0.05,
      r: 0.0098,
      thigh: 0.034,
      toe: 0.056,
      ground: 0.17,
      foot: 0.02,
    },
    perch: { len: 0.66, y: 0.15, r: 0.034 },
  });
