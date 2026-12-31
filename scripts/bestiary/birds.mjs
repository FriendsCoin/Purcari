/**
 * The singers: the birds the recorders heard most, modelled for the chapter
 * where they are called out of the cloud one at a time.
 *
 * Built like the rest of the cast — by eye, from each bird's build and field
 * marks — on the shared frame in `kit.mjs`. A family gives the proportions; the
 * plumage is written out bird by bird, because a goldfinch and a linnet are the
 * same clay and two different animals.
 */
import { Clay, noise3, V } from './sculpt.mjs';
import {
  bird,
  columbid,
  DARK,
  GLINT,
  grain,
  hex as parse,
  mix,
  passerine,
  scallop,
  wood,
  owlEye,
} from './kit.mjs';

const known = new Map();
const hex = h => {
  if (!known.has(h)) known.set(h, parse(h));
  return known.get(h);
};

export const spots = (p, s, f = 22, cut = 0.72) =>
  noise3((p[0] / s) * f, (p[1] / s) * f, (p[2] / s) * f) > cut;
export const streaks = (l, p, s, f = 110, cut = 0.35) =>
  Math.sin(l.z * f + noise3((p[0] / s) * 9, (p[1] / s) * 9, 0) * 6) > cut;

/**
 * Paints a bird from the parts a field guide names. `mark` has the last word
 * and sees everything: it is where the one thing you know the bird by goes.
 */
function plumage(c, P) {
  const { s, up, e } = c.o;
  // The eye is painted on, ring and pupil: a dozen dabs of feather size cannot
  // draw a circle, and a bird without a pupil is looking at nothing.
  const r = e.r * s;
  const at = out => V.add(c.o.ha(e.f, e.u, e.z), [r * 0.12 * out, r * 0.1 * out, r * out]);
  const iris = { rig: [1, 0], mirror: true };
  c.mark(at(0.74), [0.2, 0.15, 0.95], r * 1.02, P.eye ?? DARK, iris);
  if (P.eye) c.mark(at(0.84), [0.2, 0.15, 0.95], r * 0.6, DARK, iris);
  const width = c.o.body[2];
  const fine = P.fine ?? 13 / s;
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return (P.perch ?? wood)(p, rand);
    const l = c.local(p);
    const h = c.headLocal(p);
    const back = V.dot(n, up);
    // The shoulder above the folded wing is back, however far it turns away;
    // left to its angle alone it takes the breast's colour and reads as a hole.
    const top =
      back > (P.line ?? 0.22) ||
      (tag !== 'neck' &&
        ((l.u > 0.012 && l.f < 0.15) || (l.u > -0.05 && l.f < 0.1 && l.z > 0.55 * width)));
    let k = P.belly;
    if (tag === 'body' || tag === 'breast' || tag === 'vent') {
      if (top) k = l.f < -0.17 && P.rump ? P.rump : P.back;
      else if (l.f > 0.03) k = P.breast ?? P.belly;
      else if (l.f < -0.2) k = P.vent ?? P.belly;
    } else if (tag === 'neck') {
      if (top) k = P.nape ?? P.back;
      else k = h.u > -0.13 ? (P.throat ?? P.breast ?? P.belly) : (P.breast ?? P.belly);
    } else if (tag === 'head') {
      k = h.u > 0.036 ? P.crown : h.u < -0.03 && h.f > -0.03 ? (P.throat ?? P.face) : P.face;
    } else if (tag === 'wing') {
      const edge = scallop(l) > 0.68;
      if (l.f < (P.primary ?? -0.17)) k = edge ? (P.primaryEdge ?? P.primaries) : P.primaries;
      else k = edge ? (P.wingEdge ?? P.wing) : P.wing;
    } else if (tag === 'tail') k = P.tailSide && l.z > 0.026 && l.u < 0.016 ? P.tailSide : P.tail;
    else if (tag === 'bill') k = P.bill;
    else if (tag === 'thigh') k = P.bare && l.u < -0.125 ? P.leg : (P.thigh ?? P.vent ?? P.belly);
    else if (tag === 'leg' || tag === 'foot') k = P.leg;
    else if (tag === 'eye') k = P.eye ?? DARK;
    else k = P[tag] ?? P.back;
    const over = P.mark?.({ k, p, n, tag, l, h, rand, top, back, s });
    return grain(over ?? k, p, rand, fine, P.rough ?? 0.11);
  };
  return c;
}

/** Colours by name, parsed once. */
export const paint = (c, P) =>
  plumage(
    c,
    Object.fromEntries(
      Object.entries(P).map(([key, v]) => [key, typeof v === 'string' ? hex(v) : v])
    )
  );

// ------------------------------------------------------------------ finches --

export const finch = (size, bill = 1, extra = {}) =>
  passerine(size, {
    bill: {
      pts: [
        [0.1, -0.012],
        [0.1 + 0.095 * bill, -0.026],
      ],
      r: [0.045 * bill ** 0.7, 0.007],
      flat: 0.86,
    },
    tail: {
      pts: [
        [-0.38, 0.03],
        [-0.63, 0.02],
      ],
      r: [0.05, 0.044, 0.05],
      flat: 0.36,
    },
    ...extra,
  });

const greenfinch = () =>
  paint(finch(0.15, 1.12), {
    back: '6f8a34',
    belly: 'a8b548',
    breast: '9db03e',
    vent: 'd9dba0',
    crown: '71863c',
    face: '7f9244',
    throat: '9aad42',
    wing: '7d8a52',
    wingEdge: '9aa468',
    primaries: '35332c',
    tail: '34322c',
    tailSide: 'ecd232',
    bill: 'e6c4a8',
    leg: 'c08a78',
    // The yellow leading edge of the primaries, seen from across a yard.
    mark: ({ tag, l, h, k }) => {
      if (tag === 'wing' && l.u < 0.012 && l.f < 0.0 && l.f > -0.27) return hex('f4d62c');
      if (tag === 'tail' && l.f < -0.52) return hex('34322c');
      if (tag === 'head' && h.f > 0.06 && h.u < 0.03 && h.u > -0.02) return hex('4c5a30');
      return k;
    },
  });

const goldfinch = () =>
  paint(finch(0.125, 1.2), {
    back: 'ab7c4c',
    belly: 'f2eadb',
    breast: 'd2a878',
    vent: 'f6f1e6',
    rump: 'efe6d6',
    crown: '121014',
    face: 'f4eee2',
    throat: 'f0e6d6',
    nape: 'c49a6c',
    wing: '141216',
    primaries: '141216',
    tail: '141216',
    bill: 'e9d6c0',
    leg: 'c49a86',
    mark: ({ tag, l, h, k, top }) => {
      if (tag === 'head') {
        // Red mask, white cheek, black crown that runs down behind it.
        if (h.f > 0.028 && h.u > -0.09)
          return h.f > 0.088 && Math.abs(h.u) < 0.02 ? hex('1a1014') : hex('cc1820');
        if (h.u > 0.046 || (h.f < -0.052 && h.u > -0.075)) return hex('121014');
      }
      if (tag === 'wing' && l.f < 0.02 && l.f > -0.2 && l.u < 0.075) return hex('fbd21c');
      if (tag === 'wing' && l.f < -0.3) return hex('f4efe4');
      if (tag === 'breast' && !top && l.z < 0.045) return hex('f4ecde');
      return k;
    },
  });

const linnet = () =>
  paint(finch(0.135, 0.85), {
    back: '8e5230',
    belly: 'eadfce',
    breast: 'c2283a',
    crown: '8d8f92',
    face: '95969a',
    throat: 'd8d2c6',
    nape: '8f8f90',
    wing: '95552f',
    wingEdge: 'b4754a',
    primaries: '2f2927',
    primaryEdge: 'f1ece2',
    tail: '2b2624',
    tailSide: 'f1ece2',
    bill: '6d6a6c',
    leg: '6a4a3c',
    mark: ({ tag, l, h, k, rand }) => {
      if (tag === 'head' && h.f > 0.045 && h.u > 0.052) return hex('c2283a');
      if (tag === 'breast' && l.z < 0.03) return rand() < 0.6 ? hex('e2c4b8') : hex('c84a56');
      return k;
    },
  });

const redpoll = () =>
  paint(finch(0.125, 0.72), {
    back: '8a6a4c',
    belly: 'f0e8dc',
    breast: 'dc8f92',
    crown: 'a5835f',
    face: 'b0906c',
    throat: '1c1514',
    nape: '9a7a58',
    wing: '6d553f',
    wingEdge: 'd9c29a',
    primaries: '3b3029',
    primaryEdge: 'c9b18c',
    tail: '3b3029',
    bill: 'e8b83c',
    leg: '3a2c28',
    mark: ({ tag, l, h, k, p, top, s }) => {
      if (tag === 'head' && h.f > 0.032 && h.u > 0.045) return hex('cf1a2c');
      if ((tag === 'body' || tag === 'neck') && streaks(l, p, s, 120, 0.25))
        return top ? hex('4b3728') : hex('8b6e54');
      return k;
    },
  });

const chaffinch = () =>
  paint(finch(0.148, 1), {
    back: '8a5238',
    belly: 'd9a48c',
    breast: 'cf8166',
    vent: 'f1e9de',
    rump: '7f9148',
    crown: '6a829c',
    face: 'c87a5c',
    throat: 'cc7e62',
    nape: '6e869e',
    wing: '1b181c',
    primaries: '1f1c1f',
    primaryEdge: 'cfc27e',
    tail: '24242a',
    tailSide: 'f4f0e6',
    bill: '6f86a0',
    leg: '8a5e50',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'wing' && ((l.f > 0.05 && l.f < 0.13) || (l.f > -0.075 && l.f < -0.035)))
        return hex('f8f4ea');
      if (tag === 'head' && h.f > 0.095) return hex('1c1a20');
      return k;
    },
  });

const hawfinch = () =>
  paint(
    finch(0.178, 1.75, {
      head: { at: [0.27, 0.105], r: [0.155, 0.142, 0.135], tilt: 0 },
      neckR: [0.165, 0.15],
      eye: { f: 0.06, u: 0.02, z: 0.112, r: 0.0195 },
      bill: {
        pts: [
          [0.115, -0.018],
          [0.235, -0.048],
        ],
        r: [0.074, 0.008],
        flat: 0.8,
      },
      tail: {
        pts: [
          [-0.36, 0.03],
          [-0.5, 0.02],
        ],
        r: [0.055, 0.052, 0.056],
        flat: 0.36,
      },
    }),
    {
      back: '6d4028',
      belly: 'cda188',
      breast: 'cf9c80',
      vent: 'f3ece0',
      crown: 'bd7134',
      face: 'c98444',
      throat: '15101a',
      nape: '9a9ea6',
      wing: '7c4a2c',
      primaries: '1c2338',
      primaryEdge: '34446a',
      tail: '7a4826',
      bill: '74849a',
      eye: 'b5603c',
      leg: 'c8a090',
      mark: ({ tag, l, h, k }) => {
        if (tag === 'head' && h.f > 0.098) return hex('15101a');
        if (tag === 'wing' && l.f < 0.045 && l.f > -0.05) return hex('f5efe4');
        if (tag === 'tail' && l.f < -0.46) return hex('f7f2e8');
        return k;
      },
    }
  );

// ---------------------------------------------------- warblers, flycatchers --

export const slender = (size, extra = {}) =>
  passerine(size, {
    pitch: 0.56,
    body: [0.225, 0.142, 0.13],
    head: { at: [0.262, 0.098], r: [0.12, 0.106, 0.102], tilt: 0.02 },
    neckR: [0.13, 0.112],
    bill: {
      pts: [
        [0.1, -0.008],
        [0.185, -0.014],
      ],
      r: [0.0185, 0.0045],
      flat: 0.9,
    },
    eye: { f: 0.046, u: 0.018, z: 0.081, r: 0.0185 },
    wing: {
      pts: [
        [0.13, 0.03, 0.112],
        [-0.12, 0.035, 0.124],
        [-0.36, 0.05, 0.05],
      ],
      r: [0.07, 0.08, 0.017],
    },
    tail: {
      pts: [
        [-0.38, 0.03],
        [-0.63, 0.015],
      ],
      r: [0.042, 0.038, 0.042],
      flat: 0.36,
    },
    ...extra,
  });

/** A pale line over the eye and a dark one through it. */
export const brow = (h, light, dark) => {
  if (h.u > 0.034 && h.u < 0.056 && h.f > -0.07) return hex(light);
  if (h.u > 0.008 && h.u < 0.03 && h.f > -0.085 && Math.abs(h.f - 0.046) > 0.02) return hex(dark);
  return null;
};

const leafWarbler = willow =>
  paint(slender(willow ? 0.118 : 0.112), {
    back: willow ? '8b9152' : '7c7852',
    belly: willow ? 'f6f1d2' : 'ece4cc',
    breast: willow ? 'ebdf92' : 'ddd0a6',
    crown: willow ? '868c50' : '757150',
    face: willow ? 'c8c284' : 'b3a77e',
    throat: willow ? 'efe49c' : 'e2d8b4',
    wing: willow ? '7f8450' : '6f6a48',
    wingEdge: willow ? 'a9ad70' : '948e62',
    primaries: '4a4632',
    primaryEdge: willow ? '9ca05e' : '7f7c50',
    tail: '565238',
    bill: willow ? '8a6a4c' : '2c241e',
    leg: willow ? 'bf8f70' : '1f1a18',
    mark: ({ tag, h, k }) =>
      (tag === 'head' && brow(h, willow ? 'f3e9a4' : 'e0d5ac', willow ? '6a6a3c' : '4f4a32')) || k,
  });

const whitethroat = () =>
  paint(slender(0.132), {
    back: '8f8376',
    belly: 'f4efe6',
    breast: 'efe6da',
    crown: '8b949e',
    face: '565a62',
    throat: 'fbf8f1',
    nape: '8d9299',
    wing: '7b6e60',
    wingEdge: '9a8b7a',
    primaries: '4a423a',
    tail: '4e4a48',
    tailSide: 'f4f0e8',
    bill: '3a3a40',
    leg: '3c3f48',
  });

const spottedFlycatcher = () =>
  paint(
    slender(0.142, {
      pitch: 0.92,
      body: [0.225, 0.13, 0.12],
      wing: {
        pts: [
          [0.13, 0.03, 0.104],
          [-0.12, 0.035, 0.116],
          [-0.44, 0.05, 0.046],
        ],
        r: [0.07, 0.078, 0.016],
      },
    }),
    {
      back: '8a7866',
      belly: 'f1eadd',
      breast: 'e4d9c8',
      crown: '7f6e5e',
      face: 'a8967f',
      throat: 'f0e8da',
      wing: '6d5e50',
      wingEdge: 'c2b096',
      primaries: '463c34',
      primaryEdge: '8a7a68',
      tail: '54493f',
      bill: '1f1a18',
      leg: '1c1816',
      mark: ({ tag, l, h, p, s, k, top }) => {
        if ((tag === 'breast' || tag === 'neck') && !top && streaks(l, p, s, 130, 0.4))
          return hex('8d7a66');
        if (tag === 'head' && h.u > 0.04 && streaks(h, p, s, 150, 0.3)) return hex('4a3f35');
        return k;
      },
    }
  );

const piedFlycatcher = () =>
  paint(slender(0.13, { pitch: 0.74 }), {
    back: '17141a',
    belly: 'fbf8f1',
    breast: 'fbf8f1',
    crown: '15121a',
    face: '18151c',
    throat: 'fbf8f1',
    wing: '1b181e',
    primaries: '2c2628',
    tail: '141218',
    tailSide: 'f5f1e8',
    bill: '121014',
    leg: '141216',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'wing' && l.f < 0.03 && l.f > -0.16 && l.u > 0.02) return hex('fbf8f1');
      if (tag === 'head' && h.f > 0.082 && h.u > 0.01) return hex('fbf8f1');
      if (tag === 'head' && h.u < -0.045) return hex('fbf8f1');
      return k;
    },
  });

const redstart = () =>
  paint(slender(0.142, { pitch: 0.7 }), {
    back: '8592a4',
    belly: 'f0c39a',
    breast: 'e0701e',
    vent: 'f3dcc0',
    rump: 'd2551a',
    crown: '8895a6',
    face: '121014',
    throat: '121014',
    nape: '8794a6',
    wing: '6f5a48',
    wingEdge: '94795e',
    primaries: '473a30',
    tail: 'dc5e1c',
    bill: '121014',
    leg: '1c1816',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'tail' && l.z < 0.014) return hex('6a3018');
      return tag === 'head' && h.f > 0.04 && h.u > 0.04 && h.u < 0.09 ? hex('fbf8f1') : k;
    },
  });

export const nightingale = () =>
  paint(
    slender(0.165, {
      pitch: 0.52,
      body: [0.23, 0.15, 0.138],
      tail: {
        pts: [
          [-0.38, 0.05],
          [-0.66, 0.09],
        ],
        r: [0.05, 0.048, 0.054],
        flat: 0.36,
      },
      eye: { f: 0.046, u: 0.018, z: 0.081, r: 0.0215 },
    }),
    {
      back: '6d5038',
      belly: 'ddd3c0',
      breast: 'b7a48a',
      vent: 'e6dcc8',
      crown: '674b35',
      face: '806349',
      throat: 'ece4d4',
      wing: '6a4c34',
      wingEdge: '86654a',
      primaries: '553b28',
      tail: '8f4f28',
      bill: '4a382c',
      leg: 'a8826a',
      mark: ({ tag, h, p, s, k, top }) => {
        if (tag === 'head' && Math.abs(Math.hypot(h.f - 0.046, h.u - 0.018) - 0.029) < 0.006)
          return hex('e4d8c2');
        if (tag === 'breast' && !top && spots(p, s, 26, 0.62)) return hex('94806a');
        return k;
      },
    }
  );

const blueTit = () =>
  paint(passerine(0.118), {
    back: '8b9e50',
    belly: 'f4d83c',
    breast: 'f2d432',
    vent: 'f3e688',
    crown: '3a78c2',
    face: 'faf7ee',
    throat: '1c2c56',
    nape: '24407c',
    wing: '3f7cc0',
    wingEdge: '6aa0d6',
    primaries: '35619c',
    primaryEdge: '6a94c4',
    tail: '3a6cae',
    bill: '24242c',
    leg: '4e6488',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'head') {
        if (h.u > 0.036 && h.u < 0.052) return hex('faf7ee');
        if (h.u > 0.006 && h.u < 0.034 && Math.abs(h.f - 0.052) > 0.016) return hex('16224a');
        if (h.f < -0.09) return hex('1e356c');
      }
      if (tag === 'wing' && l.f < 0.045 && l.f > 0.005) return hex('faf7ee');
      return k;
    },
  });

const longTailedTit = () =>
  paint(
    passerine(0.142, {
      body: [0.185, 0.15, 0.14],
      head: { at: [0.215, 0.09], r: [0.125, 0.118, 0.112], tilt: 0.02 },
      neckR: [0.145, 0.13],
      bill: {
        pts: [
          [0.108, -0.014],
          [0.142, -0.022],
        ],
        r: [0.019, 0.006],
        flat: 0.9,
      },
      eye: { f: 0.05, u: 0.014, z: 0.088, r: 0.0165 },
      wing: {
        pts: [
          [0.1, 0.03, 0.122],
          [-0.1, 0.04, 0.13],
          [-0.27, 0.05, 0.055],
        ],
        r: [0.07, 0.078, 0.018],
      },
      tail: {
        pts: [
          [-0.34, 0.02],
          [-0.62, 0.0],
          [-0.98, -0.02],
        ],
        r: [0.036, 0.028, 0.026, 0.012],
        flat: 0.5,
      },
    }),
    {
      back: 'c48f8c',
      belly: 'f4ece4',
      breast: 'faf6f0',
      vent: 'd9a6a0',
      crown: 'fbf8f3',
      face: 'fbf8f3',
      throat: 'fbf8f3',
      wing: '1c181c',
      wingEdge: 'c9a4a0',
      primaries: '1a171b',
      primaryEdge: 'efe8e0',
      tail: '141216',
      tailSide: 'f6f1ea',
      bill: '141216',
      leg: '1a1718',
      mark: ({ tag, l, k, top }) =>
        (tag === 'body' || tag === 'neck') && top && l.z < 0.05 ? hex('16141a') : k,
    }
  );

const yellowWagtail = () =>
  paint(
    slender(0.168, {
      pitch: 0.34,
      body: [0.205, 0.115, 0.106],
      head: { at: [0.262, 0.105], r: [0.095, 0.084, 0.08], tilt: 0.02 },
      neckR: [0.1, 0.082],
      bill: {
        pts: [
          [0.08, -0.004],
          [0.155, -0.01],
        ],
        r: [0.0145, 0.004],
        flat: 0.9,
      },
      eye: { f: 0.036, u: 0.012, z: 0.064, r: 0.0145 },
      wing: {
        pts: [
          [0.12, 0.025, 0.092],
          [-0.1, 0.03, 0.1],
          [-0.33, 0.045, 0.036],
        ],
        r: [0.055, 0.064, 0.014],
      },
      tail: {
        pts: [
          [-0.34, 0.02],
          [-0.6, 0.0],
          [-0.8, -0.02],
        ],
        r: [0.032, 0.026, 0.025, 0.022],
        flat: 0.4,
      },
    }),
    {
      back: '7f8f3c',
      belly: 'f6d824',
      breast: 'f7d61e',
      crown: '62788f',
      face: '52667c',
      throat: 'f8e05a',
      nape: '66798c',
      wing: '35332c',
      wingEdge: 'e8e2c0',
      primaries: '2a2824',
      tail: '17151a',
      tailSide: 'f7f3ea',
      bill: '1a181c',
      leg: '141216',
      mark: ({ tag, h, k }) =>
        tag === 'head' && h.u > 0.024 && h.u < 0.043 && h.f > -0.06 ? hex('faf7ee') : k,
    }
  );

// ------------------------------------------------------- thrushes and oriole --

export const thrush = (size, extra = {}) =>
  passerine(size, {
    pitch: 0.5,
    body: [0.235, 0.145, 0.132],
    head: { at: [0.278, 0.104], r: [0.108, 0.094, 0.09], tilt: 0.02 },
    neckR: [0.132, 0.1],
    bill: {
      pts: [
        [0.088, -0.006],
        [0.15, -0.01],
        [0.192, -0.02],
      ],
      r: [0.021, 0.0155, 0.0045],
      flat: 0.84,
    },
    eye: { f: 0.044, u: 0.016, z: 0.071, r: 0.0155 },
    tail: {
      pts: [
        [-0.38, 0.03],
        [-0.7, 0.01],
      ],
      r: [0.05, 0.046, 0.05],
      flat: 0.34,
    },
    wing: {
      pts: [
        [0.14, 0.03, 0.112],
        [-0.12, 0.035, 0.126],
        [-0.38, 0.05, 0.05],
      ],
      r: [0.074, 0.086, 0.018],
    },
    ...extra,
  });

const blackbird = () =>
  paint(thrush(0.25), {
    back: '16151b',
    belly: '141318',
    breast: '17161d',
    crown: '15141a',
    face: '16151b',
    wing: '17161c',
    wingEdge: '2c2c36',
    primaries: '1b1a20',
    tail: '131217',
    bill: 'f0a01c',
    leg: '3c2c24',
    rough: 0.2,
    mark: ({ tag, h, k }) =>
      tag === 'head' && Math.abs(Math.hypot(h.f - 0.044, h.u - 0.016) - 0.0205) < 0.0055
        ? hex('f0a01c')
        : k,
  });

const songThrush = () =>
  paint(thrush(0.23), {
    back: '84694a',
    belly: 'faf5e9',
    breast: 'f0dcb0',
    crown: '7d6344',
    face: 'a08762',
    throat: 'faf4e6',
    wing: '7c6143',
    wingEdge: 'a98a5e',
    primaries: '66503a',
    tail: '6e5640',
    bill: '6b523c',
    leg: 'd0a48c',
    mark: ({ tag, p, s, k, top }) =>
      ['breast', 'body', 'neck'].includes(tag) && !top && spots(p, s, 30, 0.66) ? hex('33241a') : k,
  });

const goldenOriole = () =>
  paint(thrush(0.245, { pitch: 0.66 }), {
    back: 'f7c716',
    belly: 'fbd42a',
    breast: 'fcd022',
    crown: 'f8ca18',
    face: 'f9cc1a',
    wing: '131115',
    primaries: '131115',
    primaryEdge: '3a3632',
    tail: '131115',
    tailSide: 'f8cc1c',
    bill: 'c85a48',
    eye: 'a8282c',
    leg: '5c6472',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'head' && h.f > 0.052 && h.u > -0.01 && h.u < 0.028) return hex('131115');
      if (tag === 'wing' && l.f < -0.03 && l.f > -0.1 && l.u < 0.06) return hex('f8cc1c');
      if (tag === 'tail' && l.f > -0.6) return hex('131115');
      return k;
    },
  });

// ----------------------------------------------------------------- swallows --

export const hirundine = (size, fork, extra = {}) => {
  const c = passerine(size, {
    pitch: 0.46,
    body: [0.225, 0.122, 0.116],
    neckBase: [0.12, 0.03],
    head: { at: [0.262, 0.07], r: [0.115, 0.096, 0.1], tilt: 0 },
    neckR: [0.118, 0.1],
    bill: {
      pts: [
        [0.098, -0.012],
        [0.136, -0.018],
      ],
      r: [0.028, 0.006],
      flat: 1,
    },
    eye: { f: 0.046, u: 0.012, z: 0.078, r: 0.0165 },
    wing: {
      pts: [
        [0.14, 0.03, 0.104],
        [-0.14, 0.035, 0.11],
        [-0.42, 0.05, 0.06],
        [-0.68, 0.07, 0.02],
      ],
      r: [0.068, 0.07, 0.034, 0.01],
    },
    tail: {
      pts: [
        [-0.36, 0.02],
        [-0.5, 0.012],
      ],
      r: [0.044, 0.044, 0.04],
      flat: 0.34,
    },
    legs: {
      hip: [-0.04, -0.1],
      z: 0.045,
      r: 0.0085,
      thigh: 0.03,
      toe: 0.045,
      ground: 0.23,
      foot: 0.03,
    },
    // A wire's worth of twig: they sit on anything thin.
    perch: { len: 0.8, y: 0.222, r: 0.02 },
    ...extra,
  });
  c.chain(
    [
      c.o.at(-0.42, 0.012, 0.02),
      c.o.at(-0.42 - fork * 0.5, 0.0, 0.05),
      c.o.at(-0.42 - fork, -0.01, 0.075),
    ],
    [0.03 * size, fork > 0.3 ? 0.015 * size : 0.024 * size, 0.006 * size],
    {
      mirror: true,
      flat: 0.45,
      side: c.o.up,
      k: 0.012 * size,
      tag: 'tail',
      flow: V.mul(c.o.ax, -1),
      rig: t => [0, t],
    }
  );
  return c;
};

const barnSwallow = () =>
  paint(hirundine(0.17, 0.58), {
    back: '1d2f6a',
    belly: 'f7e8d0',
    breast: 'f4e0c4',
    crown: '1c2e68',
    face: '1a2a5e',
    throat: '9c3214',
    nape: '1c2e68',
    wing: '1f2f60',
    wingEdge: '3c54a0',
    primaries: '18181f',
    tail: '16182a',
    bill: '121014',
    leg: '1c1816',
    mark: ({ tag, l, h, k, top }) => {
      if (tag === 'head' && h.f > 0.07 && h.u > 0.0) return hex('9c3214');
      if ((tag === 'neck' || tag === 'breast') && !top && h.u < -0.08 && h.u > -0.145)
        return hex('18265a');
      if (tag === 'tail' && l.f > -0.56 && l.f < -0.5 && l.z > 0.02) return hex('f7f0e2');
      return k;
    },
  });

const houseMartin = () =>
  paint(hirundine(0.135, 0.2), {
    back: '1c2c5c',
    belly: 'fbf8f2',
    breast: 'fbf8f2',
    rump: 'fbf8f2',
    crown: '1a2a58',
    face: '18264e',
    throat: 'fbf8f2',
    nape: '1a2a58',
    wing: '1d2740',
    wingEdge: '3a4a78',
    primaries: '1c1c22',
    tail: '161824',
    bill: '121014',
    leg: 'f3eee6',
    mark: ({ tag, h, k }) => (tag === 'head' && h.u < -0.022 ? hex('fbf8f2') : k),
  });

// ------------------------------------------------------------------- pigeons --

const collaredDove = () =>
  paint(columbid(0.31, -0.66), {
    back: 'b4a598',
    belly: 'd9ccc4',
    breast: 'd8c0b8',
    vent: 'c9c4c4',
    crown: 'cfc0ba',
    face: 'd9cac4',
    throat: 'e4d8d2',
    nape: 'cdbeb6',
    wing: 'b3a292',
    wingEdge: 'c6b8aa',
    primaries: '5f5652',
    primaryEdge: '8a807a',
    tail: 'b0a294',
    bill: '2a2628',
    eye: 'a8242c',
    leg: 'b0404c',
    mark: ({ tag, l, h, k, n }) => {
      // Half a collar, open at the throat: it is what the bird is named for.
      if (tag === 'neck' && n[0] < 0.45) {
        if (h.u < -0.075 && h.u > -0.1) return hex('17141a');
        if (h.u < -0.06 && h.u > -0.115) return hex('f4efe8');
      }
      if (tag === 'tail' && l.f < -0.56) return hex('f7f3ec');
      return k;
    },
  });

const woodPigeon = () =>
  paint(columbid(0.41, -0.58), {
    back: '7d8796',
    belly: 'b3a8b2',
    breast: 'b88a94',
    vent: 'b9bec8',
    crown: '8493a8',
    face: '8c9bb0',
    throat: '94a0b2',
    nape: '7f9a92',
    wing: '828c9a',
    wingEdge: '96a0ae',
    primaries: '3a3e48',
    tail: '7e8a9c',
    bill: 'ec9a3c',
    eye: 'f0e6a8',
    leg: 'd05a5c',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'neck' && h.u < -0.05 && h.u > -0.125 && h.z > 0.036) return hex('fbf8f2');
      if (tag === 'wing' && l.u < -0.012 && l.f < 0.12 && l.f > -0.16) return hex('fbf8f2');
      if (tag === 'tail' && l.f < -0.5) return hex('22242c');
      return k;
    },
  });

// -------------------------------------------- cuckoo, bee-eater, hoopoe ------

const cuckoo = () =>
  paint(
    bird({
      size: 0.33,
      pitch: 0.24,
      stand: 0.42,
      body: [0.235, 0.112, 0.108],
      neckBase: [0.13, 0.04],
      neckR: [0.1, 0.08],
      head: { at: [0.285, 0.105], r: [0.09, 0.074, 0.07], tilt: 0 },
      bill: {
        pts: [
          [0.072, -0.004],
          [0.115, -0.008],
          [0.138, -0.022],
        ],
        r: [0.018, 0.0135, 0.0045],
        flat: 0.82,
      },
      eye: { f: 0.034, u: 0.012, z: 0.057, r: 0.0135 },
      wing: {
        pts: [
          [0.13, 0.01, 0.094],
          [-0.1, 0.0, 0.104],
          [-0.42, -0.01, 0.05],
        ],
        r: [0.062, 0.07, 0.015],
      },
      tail: {
        pts: [
          [-0.4, 0.045],
          [-0.66, 0.06],
          [-0.88, 0.075],
        ],
        r: [0.045, 0.045, 0.05, 0.034],
        flat: 0.28,
      },
      legs: {
        hip: [-0.02, -0.095],
        z: 0.04,
        r: 0.0095,
        thigh: 0.03,
        toe: 0.045,
        ground: 0.18,
        foot: 0.01,
      },
      perch: { len: 0.66, y: 0.165, r: 0.032 },
    }),
    {
      back: '7f8ea2',
      belly: 'f7f3ec',
      breast: 'f7f3ec',
      crown: '8696aa',
      face: '8c9bae',
      throat: '95a3b4',
      nape: '8494a8',
      wing: '76869a',
      wingEdge: '8a99ac',
      primaries: '4c545e',
      primaryEdge: '6a7480',
      tail: '4a5260',
      bill: '2c2a2c',
      eye: 'f0b41c',
      leg: 'f0b41c',
      mark: ({ tag, l, h, k, top }) => {
        // Barred like a sparrowhawk, which is the disguise.
        if (['breast', 'body', 'vent'].includes(tag) && !top && Math.sin(l.f * 150) > 0.35)
          return hex('4c4a4e');
        if (tag === 'bill' && h.u < -0.004 && h.f < 0.11) return hex('ecb53a');
        if (tag === 'tail' && (l.f < -0.86 || (Math.sin(l.f * 62) > 0.9 && l.z < 0.016)))
          return hex('f7f3ec');
        return k;
      },
    }
  );

const beeEater = () => {
  const c = bird({
    size: 0.27,
    pitch: 0.92,
    stand: 0.52,
    body: [0.225, 0.112, 0.108],
    neckBase: [0.13, 0.03],
    neckR: [0.106, 0.088],
    head: { at: [0.285, 0.055], r: [0.105, 0.082, 0.078], tilt: 0.1 },
    bill: {
      pts: [
        [0.085, -0.004],
        [0.17, -0.014],
        [0.262, -0.052],
      ],
      r: [0.0235, 0.0165, 0.004],
      flat: 0.78,
    },
    eye: { f: 0.036, u: 0.01, z: 0.064, r: 0.0135 },
    wing: {
      pts: [
        [0.14, 0.02, 0.09],
        [-0.12, 0.025, 0.1],
        [-0.42, 0.045, 0.04],
      ],
      r: [0.062, 0.068, 0.014],
    },
    tail: {
      pts: [
        [-0.38, 0.03],
        [-0.64, 0.02],
      ],
      r: [0.042, 0.038, 0.042],
      flat: 0.32,
    },
    legs: {
      hip: [-0.05, -0.1],
      z: 0.04,
      r: 0.0085,
      thigh: 0.028,
      toe: 0.042,
      ground: 0.21,
      foot: 0.06,
    },
    perch: { len: 0.66, y: 0.198, r: 0.026 },
  });
  // The two central feathers run on past the rest.
  c.limb(c.o.at(-0.6, 0.022), c.o.at(-0.78, 0.014), 0.012 * 0.27, 0.004 * 0.27, {
    k: 0.003,
    tag: 'tail',
    rigA: [0, 1],
  });
  return paint(c, {
    back: 'c67c2c',
    belly: '2fa8a0',
    breast: '2ea6a6',
    vent: '7cc4b8',
    rump: 'dca23c',
    crown: '8c3a16',
    face: '131014',
    throat: 'fbd01e',
    nape: '9a4418',
    wing: '9c4a1c',
    wingEdge: 'c0702c',
    primaries: '2a8f8c',
    primaryEdge: '52b4a4',
    tail: '1f7f74',
    bill: '121014',
    eye: 'b4202a',
    leg: '4a3c3a',
    mark: ({ tag, l, h, k, top }) => {
      if (tag === 'head') {
        if (h.f > 0.072 && h.u > 0.02) return hex('e8f0e4');
        if (h.u < 0.034 && h.u > -0.016) return hex('131014');
        if (h.u <= -0.016) return hex('fbd01e');
      }
      if (tag === 'neck' && !top)
        return h.u < -0.098 && h.u > -0.13 ? hex('121014') : h.u >= -0.098 ? hex('fbd01e') : k;
      if (tag === 'wing' && l.f > -0.02 && l.u > 0.03) return hex('e0ac44');
      return k;
    },
  });
};

const hoopoe = () => {
  const s = 0.27;
  const c = bird({
    size: s,
    pitch: 0.34,
    stand: 0.44,
    body: [0.225, 0.118, 0.112],
    neckBase: [0.13, 0.05],
    neck: [[0.22, 0.12]],
    neckR: [0.1, 0.068, 0.056],
    head: { at: [0.272, 0.205], r: [0.082, 0.062, 0.058], tilt: 0.06 },
    bill: {
      pts: [
        [0.066, -0.004],
        [0.16, -0.014],
        [0.262, -0.05],
      ],
      r: [0.0165, 0.0105, 0.0035],
      flat: 0.85,
    },
    eye: { f: 0.028, u: 0.01, z: 0.049, r: 0.0105 },
    wing: {
      pts: [
        [0.13, 0.03, 0.098],
        [-0.1, 0.035, 0.114],
        [-0.34, 0.045, 0.05],
      ],
      r: [0.068, 0.082, 0.02],
    },
    tail: {
      pts: [
        [-0.36, 0.03],
        [-0.62, 0.02],
      ],
      r: [0.044, 0.042, 0.046],
      flat: 0.3,
    },
    legs: {
      hip: [-0.02, -0.1],
      z: 0.045,
      r: 0.0095,
      thigh: 0.03,
      toe: 0.045,
      ground: 0.17,
      foot: 0.02,
    },
    perch: { len: 0.66, y: 0.155, r: 0.032 },
  });
  // The crest, thrown open: a fan of feathers, each dipped in ink.
  for (let i = 0; i < 9; i += 1) {
    const a = 0.75 + i * 0.2;
    const len = 0.2 - Math.abs(i - 3.5) * 0.009;
    const root = c.o.ha(0.034 - i * 0.012, 0.046 - Math.max(0, i - 5) * 0.008);
    const tip = c.o.ha(
      0.034 - i * 0.012 + Math.cos(a) * len,
      0.046 - Math.max(0, i - 5) * 0.008 + Math.sin(a) * len
    );
    c.limb(root, tip, 0.013 * s, 0.0165 * s, {
      rigA: [1, 0],
      flat: 0.4,
      side: [0, 0, 1],
      k: 0.004 * s,
      tag: 'crest',
      flow: V.norm(V.sub(tip, root)),
    });
  }
  return paint(c, {
    back: 'c89272',
    belly: 'f0dccb',
    breast: 'dc9c74',
    vent: 'f7f1e8',
    rump: 'f7f1e8',
    crown: 'd98f5c',
    face: 'dc9c70',
    wing: '15131a',
    primaries: '15131a',
    tail: '141218',
    bill: '3a3234',
    leg: '6a6266',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'wing')
        return Math.sin(l.f * 60 + l.u * 16) > 0.15 ? hex('f8f3ea') : hex('15131a');
      if (tag === 'tail' && l.f < -0.44 && l.f > -0.52) return hex('f8f3ea');
      if (tag === 'crest') {
        const r = Math.hypot(h.f - 0.0, h.u - 0.04);
        return r > 0.178 ? hex('131014') : r > 0.158 ? hex('f3e2cc') : hex('e29a5e');
      }
      return k;
    },
  });
};

// ------------------------------------------------------------------ nightjar --

const nightjar = () => {
  const s = 0.27;
  const c = bird({
    size: s,
    pitch: 0.05,
    stand: 0.36,
    body: [0.29, 0.108, 0.128],
    neckBase: [0.18, 0.03],
    neckR: [0.105, 0.092],
    head: { at: [0.325, 0.052], r: [0.118, 0.08, 0.098], tilt: 0.02 },
    bill: {
      pts: [
        [0.1, -0.002],
        [0.142, -0.012],
      ],
      r: [0.0165, 0.005],
      flat: 1,
    },
    eye: { f: 0.03, u: 0.016, z: 0.078, r: 0.0185 },
    wing: {
      pts: [
        [0.18, 0.03, 0.108],
        [-0.1, 0.03, 0.124],
        [-0.42, 0.03, 0.082],
        [-0.72, 0.02, 0.05],
      ],
      r: [0.076, 0.078, 0.046, 0.014],
      flat: 0.34,
    },
    tail: {
      pts: [
        [-0.5, 0.01],
        [-0.98, -0.02],
      ],
      r: [0.062, 0.056, 0.052],
      flat: 0.24,
    },
    // Along the bough, not across it: it means to be taken for a broken stub.
    perch: { len: 1.05, y: 0.19, r: 0.062 },
  });
  return paint(c, {
    back: '8a7a6a',
    belly: '8d7660',
    crown: '8c7e70',
    face: '7d6a58',
    wing: '80705e',
    primaries: '4a3c32',
    tail: '86786a',
    bill: '1c1816',
    leg: '6a5648',
    rough: 0.18,
    mark: ({ tag, l, h, p, s: size, k, top, rand }) => {
      if (tag === 'eye' || tag === 'bill') return k;
      const bark = noise3((p[0] / size) * 16, (p[1] / size) * 34, (p[2] / size) * 34);
      let c2 = bark > 0.6 ? hex('4a3a2e') : bark < 0.3 ? hex('b09c84') : k;
      if ((tag === 'body' || tag === 'head') && top && l.z < 0.026)
        c2 = Math.sin(l.f * 60) > -0.2 ? hex('201713') : hex('a08c74');
      if (tag === 'wing' && l.u > 0.035 && l.u < 0.06 && Math.sin(l.f * 80) > 0.2)
        c2 = hex('dcb988');
      if (tag === 'wing' && l.f < -0.26)
        c2 = Math.sin(l.f * 85) > 0 ? hex('b07c4c') : hex('30241e');
      if (tag === 'tail') c2 = Math.sin(l.f * 70 + bark * 4) > 0.35 ? hex('3b2d25') : hex('a69684');
      if (!top && (tag === 'body' || tag === 'breast'))
        c2 = Math.sin(l.f * 130) > 0.2 ? hex('4c3b2e') : hex('a98c6c');
      if (tag === 'head' && h.u < -0.012 && h.u > -0.036) c2 = hex('ead9bd');
      return rand() < 0.08 ? hex('d8c4a4') : c2;
    },
  });
};

// ------------------------------------------------------------------ small owls --

/** An owl by its numbers, in shares of its own height. */
export function strigid(o) {
  const c = new Clay();
  const { s } = o;
  const q = (x, y, z = 0) => [x * s, y * s, z * s];
  const m = v => v * s;
  const y0 = 0.17 + (o.leggy ?? 0);
  const flow = [-0.15, -1, 0];
  const R = { rigA: [1, 0] };
  c.mass(q(0, y0 + 0.4), o.body.map(m), { tilt: -0.1, k: m(0.08), tag: 'body', flow });
  c.mass(q(0.04, y0 + 0.47), [m(o.body[0] * 0.92), m(o.body[1] * 0.7), m(o.body[2] * 0.94)], {
    k: m(0.08),
    tag: 'breast',
    flow,
  });
  const base = q(0.02, y0 + 0.63);
  const hy = y0 + o.headY;
  const hp = q(0.04, hy);
  c.chain([base, hp], [m(o.head[2] * 0.96), m(o.head[2] * 0.84)], {
    k: m(0.08),
    tag: 'neck',
    rig: t => [t, 0],
    flow,
  });
  c.mass(hp, o.head.map(m), { ...R, k: m(0.05), tag: 'head', flow });
  const fx = 0.04 + o.head[0] * 0.66;
  c.mass(q(fx, hy - 0.002, o.disc.z), [m(0.042), m(o.disc.ry), m(o.disc.rz)], {
    ...R,
    mirror: true,
    k: m(0.028),
    tag: 'disc',
    flow: [0.1, 0.2, 0.9],
  });
  c.chain(
    [q(fx + 0.034, hy + 0.0), q(fx + 0.062, hy - 0.034), q(fx + 0.046, hy - 0.074)],
    [m(0.018), m(0.0195), m(0.006)],
    { ...R, k: m(0.012), tag: 'bill' }
  );
  const e = o.eye;
  const ep = q(fx + 0.032, hy + e.y, e.z);
  c.mass(ep, [m(e.r) * 0.75, m(e.r), m(e.r)], { ...R, mirror: true, k: m(0.004), tag: 'eye' });
  owlEye(c, ep, m(e.r), e.iris);
  if (o.tuft)
    c.chain(
      [
        q(0.07, hy + o.head[1] * 0.68, o.head[2] * 0.6),
        q(0.045, hy + o.head[1] * 0.68 + o.tuft * 0.6, o.head[2] * 0.8),
        q(0.01, hy + o.head[1] * 0.68 + o.tuft, o.head[2] * 0.92),
      ],
      [m(0.046), m(0.034), m(0.007)],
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
  const wz = o.body[2] * 0.96;
  c.chain(
    [q(0.02, y0 + 0.6, wz * 0.94), q(-0.05, y0 + 0.34, wz), q(-0.13, y0 + 0.02, 0.07)],
    [m(0.1), m(0.112), m(0.026)],
    { mirror: true, flat: 0.32, side: [0.18, 0, 1], k: m(0.03), tag: 'wing', flow }
  );
  c.chain(
    [q(-0.09, y0 + 0.16), q(-0.14, y0 - 0.01), q(-0.158, y0 - 0.02 - o.tail)],
    [m(0.085), m(0.072), m(0.058)],
    { flat: 0.42, side: [1, 0.3, 0], k: m(0.03), tag: 'tail', flow, rig: t => [0, t] }
  );
  c.chain(
    [q(0.035, y0 + 0.17, 0.065), q(0.05, 0.17 + 0.055, 0.065), q(0.045, 0.165, 0.065)],
    [m(0.052), m(0.034), m(0.026)],
    { mirror: true, k: m(0.03), tag: 'leg', flow: [0, -1, 0] }
  );
  for (const a of [-0.45, 0, 0.45])
    c.limb(
      q(0.045, 0.158, 0.065),
      q(0.045 + Math.cos(a) * 0.072, 0.138, 0.065 + Math.sin(a) * 0.072),
      m(0.016),
      m(0.009),
      { mirror: true, k: m(0.006), tag: 'foot' }
    );
  c.chain(
    [q(-0.5, 0.075, -0.1), q(0, 0.098, 0), q(0.48, 0.115, 0.1)],
    [m(0.046), m(0.058), m(0.04)],
    { k: m(0.01), tag: 'perch', flow: [1, 0, 0] }
  );
  c.limb(q(0.3, 0.11, 0.05), q(0.42, 0.28, 0.1), m(0.028), m(0.012), { k: m(0.02), tag: 'perch' });
  c.headPivot = base;
  c.tailPivot = q(-0.09, y0 + 0.16);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') return wood(p, rand);
    const at = { X: p[0] / s, Y: p[1] / s - hy, Z: Math.abs(p[2]) / s };
    const eye = Math.hypot(at.Y - e.y, at.Z - e.z);
    const rim = Math.hypot((at.Z - o.disc.z) / (o.disc.rz * 1.02), at.Y / (o.disc.ry * 1.02));
    const k = o.paint({ p, n, tag, rand, ...at, eye, rim, s, front: n[0] > 0.1 });
    return grain(k, p, rand, 24 / s, 0.13);
  };
  return c;
}

const tawnyOwl = () =>
  strigid({
    s: 0.4,
    body: [0.195, 0.33, 0.205],
    head: [0.185, 0.165, 0.205],
    headY: 0.79,
    disc: { z: 0.074, ry: 0.112, rz: 0.092 },
    eye: { y: 0.018, z: 0.073, r: 0.034 },
    tail: 0.06,
    paint: ({ p, tag, X, Y, Z, eye, rim, s, front }) => {
      const mottle = noise3((p[0] / s) * 26, (p[1] / s) * 26, (p[2] / s) * 26);
      const streak = Math.sin(Z * 86 + X * 30 + noise3((p[0] / s) * 8, (p[1] / s) * 4, 0) * 4);
      let k = mottle > 0.62 ? hex('b08a62') : mottle < 0.34 ? hex('4c3524') : hex('7d5a3c');
      if (tag === 'breast' || (tag === 'body' && front))
        k = streak > 0.62 ? hex('3c281b') : mottle > 0.66 ? hex('a67c52') : hex('e6d2b2');
      if (tag === 'wing') k = mottle > 0.7 ? hex('ecdcc0') : k;
      if (tag === 'disc') {
        k = Math.sin(eye * 260) > 0.3 ? hex('b89c7c') : hex('d4bd9c');
        if (rim > 0.94) k = hex('3a261a');
        if (Z < 0.03 && Y > 0.0) k = hex('ece0c8');
        if (eye < 0.046) k = hex('4a3324');
      }
      if (tag === 'head' && Z > 0.03 && Z < 0.062 && Y > 0.09) k = hex('dccaac');
      if (tag === 'eye') k = DARK;
      if (tag === 'bill') k = hex('d8c88a');
      if (tag === 'leg') k = hex('dcc6a2');
      if (tag === 'foot') k = hex('b8a888');
      if (tag === 'tail') k = Math.sin(Y * 80) > 0.2 ? hex('6a4a32') : hex('a8835a');
      return k;
    },
  });

const scopsOwl = () =>
  strigid({
    s: 0.2,
    body: [0.165, 0.34, 0.168],
    head: [0.16, 0.13, 0.178],
    headY: 0.77,
    disc: { z: 0.066, ry: 0.088, rz: 0.08 },
    eye: { y: 0.014, z: 0.072, r: 0.034, iris: hex('ffc81e') },
    tuft: 0.135,
    tail: 0.05,
    paint: ({ p, tag, X, Y, Z, eye, rim, s, front }) => {
      // Bark, and nothing but bark, with two lamps in it.
      const bark = noise3((p[0] / s) * 34, (p[1] / s) * 13, (p[2] / s) * 34);
      const streak = Math.sin(Z * 96 + X * 40 + bark * 5);
      let k = bark > 0.6 ? hex('b4a692') : bark < 0.34 ? hex('4a3e36') : hex('86776a');
      if (tag === 'breast' || (tag === 'body' && front))
        k = streak > 0.72 ? hex('221a17') : bark > 0.55 ? hex('c0b09a') : hex('94836f');
      if (tag === 'wing' && Z > 0.13 && Y > -0.24 && Y < -0.08 && Math.sin(Y * 90) > 0.35)
        k = hex('f3e8d4');
      if (tag === 'disc') {
        k = hex('a4968a');
        if (rim > 0.94) k = hex('231b18');
        if (eye < 0.046) k = hex('5a4c42');
      }
      if (tag === 'tuft') k = front ? hex('9c8c7a') : hex('3e332c');
      if (tag === 'eye') k = eye < 0.0165 ? DARK : hex('ffc81e');
      if (tag === 'bill') k = hex('3c3636');
      if (tag === 'leg') k = hex('b0a08c');
      if (tag === 'foot') k = hex('8c8078');
      if (tag === 'tail') k = Math.sin(Y * 90) > 0.3 ? hex('4c4038') : hex('9c8e7e');
      return k;
    },
  });

const littleOwl = () =>
  strigid({
    s: 0.235,
    leggy: 0.055,
    body: [0.2, 0.285, 0.215],
    head: [0.185, 0.14, 0.215],
    headY: 0.68,
    disc: { z: 0.078, ry: 0.088, rz: 0.088 },
    eye: { y: 0.006, z: 0.082, r: 0.036, iris: hex('f7d43a') },
    tail: 0.02,
    paint: ({ p, tag, Y, Z, eye, rim, s, front, n }) => {
      const spot = noise3((p[0] / s) * 24, (p[1] / s) * 24, (p[2] / s) * 24);
      let k = spot > 0.66 ? hex('f0e6d2') : hex('7a5a3e');
      if (tag === 'head') k = spot > 0.76 && Y > 0.02 ? hex('ead9bc') : hex('745439');
      if (tag === 'breast' || (tag === 'body' && front))
        k = Math.sin(Z * 74 + spot * 7) > -0.15 && Y < -0.17 ? hex('7a5b40') : hex('f2e8d6');
      if (tag === 'neck' && n[0] > 0.5) k = Y > -0.13 ? hex('f6efe0') : hex('806246');
      if (tag === 'disc') {
        k = hex('b8a288');
        if (rim > 0.95) k = hex('7a5c42');
        // The frown: two white bars set low over the eyes.
        if (Y > 0.034 && Y < 0.066) k = hex('f8f2e4');
        if (eye < 0.047) k = hex('54402f');
        if (Z < 0.03 || Y < -0.05) k = hex('f2e9d8');
      }
      if (tag === 'eye') k = eye < 0.0175 ? DARK : hex('f7d43a');
      if (tag === 'bill') k = hex('d6d08e');
      if (tag === 'leg') k = hex('f0e6d4');
      if (tag === 'foot') k = hex('a89c88');
      if (tag === 'tail') k = Math.sin(Y * 90) > 0.4 ? hex('ead9bd') : hex('6e5038');
      return k;
    },
  });

// --------------------------------------------------------------- woodpeckers --

/** Clinging to a trunk, propped on its tail. */
export function pecker(s, markings, billLen = 0.1) {
  const c = new Clay();
  const q = (x, h, z = 0) => [x * s, h * s, z * s];
  const flow = [-0.08, -1, 0];
  c.mass(q(-0.02, 0.6), [0.142 * s, 0.265 * s, 0.14 * s], {
    tilt: 0.16,
    k: 0.05 * s,
    tag: 'body',
    flow,
  });
  const base = q(-0.045, 0.78);
  const hp = q(-0.015, 0.955);
  c.chain([base, q(-0.045, 0.87), hp], [0.115 * s, 0.088 * s, 0.08 * s], {
    k: 0.04 * s,
    tag: 'neck',
    rig: t => [t, 0],
    flow,
  });
  const R = { rigA: [1, 0] };
  c.mass(hp, [0.102 * s, 0.082 * s, 0.076 * s], {
    ...R,
    k: 0.02 * s,
    tag: 'head',
    flow: [-1, 0, 0],
  });
  c.limb(q(0.066, 0.95), q(0.08 + billLen, 0.94), 0.028 * s, 0.0062 * s, {
    ...R,
    k: 0.008 * s,
    tag: 'bill',
    flow: [1, 0, 0],
  });
  const ep = q(0.03, 0.966, 0.061);
  c.mass(ep, [0.0155 * s, 0.0155 * s, 0.0105 * s], {
    ...R,
    mirror: true,
    k: 0.003 * s,
    tag: 'eye',
  });
  c.mark(V.add(ep, [0.004 * s, 0.006 * s, 0.0105 * s]), [0.3, 0.45, 0.85], 0.0085 * s, GLINT, {
    rig: [1, 0],
    mirror: true,
  });
  c.chain(
    [q(-0.06, 0.76, 0.112), q(-0.1, 0.54, 0.13), q(-0.1, 0.28, 0.048)],
    [0.076 * s, 0.084 * s, 0.018 * s],
    { mirror: true, flat: 0.3, side: [0.3, 0, 1], k: 0.02 * s, tag: 'wing', flow }
  );
  c.chain([q(-0.05, 0.35), q(-0.02, 0.19), q(0.05, 0.05)], [0.064 * s, 0.05 * s, 0.018 * s], {
    flat: 0.42,
    side: [1, 0, 0],
    k: 0.02 * s,
    tag: 'tail',
    flow,
  });
  c.chain([q(0.05, 0.54, 0.066), q(0.115, 0.5, 0.066)], [0.032 * s, 0.015 * s], {
    mirror: true,
    k: 0.01 * s,
    tag: 'leg',
  });
  for (const a of [-0.5, 0.35, 0.8])
    c.limb(q(0.125, 0.5, 0.066), q(0.15, 0.5 + a * 0.09, 0.066 + 0.035 * a), 0.013 * s, 0.007 * s, {
      mirror: true,
      k: 0.003 * s,
      tag: 'leg',
    });
  c.chain([q(0.24, 0.02), q(0.232, 0.6), q(0.242, 1.08)], [0.098 * s, 0.088 * s, 0.076 * s], {
    k: 0.01 * s,
    tag: 'perch',
    flow: [0, 1, 0],
  });
  c.headPivot = base;
  c.tailPivot = q(-0.05, 0.35);
  c.paint = (p, n, tag, rand) => {
    if (tag === 'perch') {
      const ridge = Math.sin(
        Math.atan2(p[2], p[0] - 0.238 * s) * 11 +
          noise3((p[0] / s) * 9, (p[1] / s) * 3, (p[2] / s) * 9) * 5
      );
      return grain(hex(ridge > 0.1 ? '94795e' : '4a392e'), p, rand, 10 / s, 0.25);
    }
    const at = {
      x: p[0] / s,
      y: p[1] / s,
      z: Math.abs(p[2]) / s,
      f: p[0] / s + 0.015,
      u: p[1] / s - 0.955,
    };
    return grain(markings({ ...at, n, tag, rand, back: n[0] < -0.12, p, s }), p, rand, 16 / s, 0.1);
  };
  return c;
}

/** Black, white and red: three woodpeckers told apart by where the lines meet. */
const pied =
  kind =>
  ({ y, z, f, u, n, tag, back, p, s }) => {
    const black = hex('131116');
    const white = hex(kind === 'medius' ? 'f6efdd' : 'faf6ec');
    const red = hex(kind === 'syriacus' ? 'd83a44' : 'd01822');
    if (tag === 'bill') return hex(kind === 'medius' ? '6d6a70' : '35343a');
    if (tag === 'eye') return kind === 'medius' ? hex('7a2a20') : DARK;
    if (tag === 'leg') return hex('6e6c70');
    if (tag === 'tail') return z > 0.034 && y < 0.24 ? white : black;
    if (tag === 'wing') {
      // The white shoulder blaze, then barred quills.
      if (y > 0.5 && y < 0.74 && z > 0.07 && z < 0.135 && n[0] < 0.55) return white;
      return y < 0.5 && Math.sin(y * 95) > 0.45 ? white : black;
    }
    if (tag === 'head') {
      if (kind === 'medius' && u > 0.03) return red;
      if (f > 0.075) return hex('d9c4a2');
      if (u > 0.036) return kind !== 'medius' && f < -0.06 ? red : black;
      if (f < -0.075) return kind === 'medius' ? white : u > -0.01 ? red : black;
      return white;
    }
    if (tag === 'neck') {
      if (n[0] < -0.35 && z < 0.055) return kind !== 'medius' && u > -0.075 ? red : black;
      // Great spotted closes the bar from the moustache to the nape; Syrian
      // leaves it open, and that gap is the whole difference in the field.
      const stripe = Math.abs(u + 0.075) < 0.017;
      if (stripe && (kind === 'major' || (kind === 'syriacus' && n[0] > -0.05))) return black;
      if (kind === 'medius' && Math.abs(u + 0.105) < 0.014 && n[0] > -0.3) return black;
      if (u < -0.12 && z > 0.07 && n[0] < 0.2) return black;
      return white;
    }
    if (back) return black;
    if (y < 0.47)
      return kind === 'syriacus' ? hex('ec8f8e') : kind === 'medius' ? hex('f09a90') : red;
    if (kind === 'medius' && Math.sin(z * 90 + noise3((p[0] / s) * 9, (p[1] / s) * 6, 0) * 5) > 0.6)
      return hex('4a3a34');
    if (kind === 'medius') return hex('f3dfb4');
    return hex('f3ead8');
  };

// ------------------------------------------------------------------- raptor --

const buzzard = () => {
  const s = 0.53;
  const c = bird({
    size: s,
    pitch: 1.02,
    stand: 0.62,
    body: [0.25, 0.158, 0.155],
    neckBase: [0.16, 0.03],
    neckR: [0.142, 0.108],
    head: { at: [0.3, 0.035], r: [0.098, 0.092, 0.086], tilt: -0.02 },
    bill: {
      pts: [
        [0.078, 0.006],
        [0.112, -0.004],
        [0.12, -0.038],
      ],
      r: [0.03, 0.024, 0.005],
      flat: 0.72,
    },
    eye: { f: 0.046, u: 0.016, z: 0.066, r: 0.0155 },
    wing: {
      pts: [
        [0.16, 0.02, 0.132],
        [-0.12, 0.035, 0.15],
        [-0.42, 0.06, 0.06],
      ],
      r: [0.088, 0.1, 0.022],
    },
    tail: {
      pts: [
        [-0.4, 0.02],
        [-0.62, 0.0],
      ],
      r: [0.066, 0.064, 0.068],
      flat: 0.3,
    },
    legs: {
      hip: [-0.1, -0.1],
      z: 0.07,
      r: 0.0155,
      thigh: 0.066,
      toe: 0.07,
      ground: 0.24,
      foot: 0.05,
      knee: 0,
    },
    perch: { len: 0.5, y: 0.215, r: 0.05 },
  });
  return paint(c, {
    back: '5a3f2c',
    belly: 'e2cfae',
    breast: '7a5a40',
    crown: '64472f',
    face: '785638',
    throat: 'b89a74',
    wing: '5c402c',
    wingEdge: '8a6a4a',
    primaries: '3a2a20',
    primaryEdge: '5c4634',
    tail: '9a7c5a',
    thigh: '6a4c34',
    bill: '232126',
    eye: '8a5a2c',
    leg: 'ecbc30',
    fine: 20,
    mark: ({ tag, l, h, p, s: size, k, top }) => {
      if (tag === 'bill' && h.f < 0.1) return hex('ecbc30');
      if (tag === 'tail' && Math.sin(l.f * 130) > 0.2) return hex('4c3626');
      if ((tag === 'body' || tag === 'breast' || tag === 'vent') && !top) {
        const bar = Math.sin(
          l.f * 105 + noise3((p[0] / size) * 12, (p[1] / size) * 12, (p[2] / size) * 12) * 5
        );
        if (l.f > 0.13) return bar > 0.5 ? hex('c9ab82') : hex('64482f');
        // The pale crescent across the breast, then barring under it.
        if (l.f > 0.02) return bar > 0.75 ? hex('8a6848') : hex('ecdcbe');
        return bar > 0.1 ? hex('74543a') : hex('ead8b8');
      }
      return k;
    },
  });
};

// ------------------------------------------------------------------- corvids --

export const corvid = (size, extra = {}) =>
  thrush(size, {
    pitch: 0.34,
    stand: 0.46,
    body: [0.24, 0.142, 0.132],
    head: { at: [0.29, 0.13], r: [0.11, 0.09, 0.084], tilt: 0 },
    neckBase: [0.13, 0.05],
    neckR: [0.13, 0.098],
    eye: { f: 0.042, u: 0.016, z: 0.066, r: 0.0125 },
    legs: {
      hip: [0.0, -0.12],
      z: 0.055,
      r: 0.0125,
      thigh: 0.046,
      toe: 0.065,
      ground: 0.17,
      foot: 0.015,
    },
    perch: { len: 0.62, y: 0.152, r: 0.04 },
    ...extra,
  });

const raven = () =>
  paint(
    corvid(0.62, {
      bill: {
        pts: [
          [0.08, 0.0],
          [0.17, 0.002],
          [0.232, -0.032],
        ],
        r: [0.038, 0.032, 0.007],
        flat: 0.7,
      },
      neckR: [0.142, 0.118],
      tail: {
        pts: [
          [-0.4, 0.03],
          [-0.72, 0.015],
        ],
        r: [0.055, 0.06, 0.04],
        flat: 0.3,
      },
    }),
    {
      back: '15151d',
      belly: '121218',
      breast: '17171f',
      crown: '15151e',
      face: '14141b',
      wing: '161722',
      wingEdge: '343a56',
      primaries: '14141a',
      primaryEdge: '282c40',
      tail: '121218',
      bill: '1c1c22',
      leg: '18181c',
      rough: 0.3,
      mark: ({ k, rand, back, tag }) =>
        tag !== 'bill' && back > 0.2 && rand() < 0.16 ? hex('3a3f62') : k,
    }
  );

const jay = () =>
  paint(
    corvid(0.34, {
      bill: {
        pts: [
          [0.084, -0.002],
          [0.14, -0.004],
          [0.166, -0.018],
        ],
        r: [0.03, 0.022, 0.006],
        flat: 0.75,
      },
      head: { at: [0.285, 0.125], r: [0.115, 0.1, 0.094], tilt: 0 },
      eye: { f: 0.042, u: 0.016, z: 0.075, r: 0.0145 },
    }),
    {
      back: 'b8877a',
      belly: 'd3a596',
      breast: 'cf9c8c',
      vent: 'f8f3ec',
      rump: 'f8f3ec',
      crown: 'd8c4b8',
      face: 'c79484',
      throat: 'f3e8de',
      nape: 'be8d7e',
      wing: 'b0806e',
      primaries: '1b191e',
      primaryEdge: '8f8a8c',
      tail: '15131a',
      bill: '1a181c',
      eye: 'a8c4dc',
      leg: 'b08a74',
      mark: ({ tag, l, h, p, s, k }) => {
        if (tag === 'head' && h.u > 0.05 && streaks(h, p, s, 120, 0.3)) return hex('2a2226');
        if (tag === 'head' && h.f > 0.03 && h.u < -0.026 && h.u > -0.074) return hex('121014');
        // The one patch of blue in the whole wood.
        if (tag === 'wing' && l.f < 0.1 && l.f > -0.06 && l.u < 0.05)
          return Math.sin(l.f * 190) > 0.1 ? hex('3f94e0') : hex('0f1830');
        if (tag === 'wing' && l.f < -0.06 && l.f > -0.17 && l.u < 0.07) return hex('f8f3ec');
        return k;
      },
    }
  );

const magpie = () =>
  paint(
    corvid(0.42, {
      body: [0.215, 0.13, 0.122],
      head: { at: [0.262, 0.12], r: [0.095, 0.08, 0.075], tilt: 0 },
      neckR: [0.12, 0.088],
      bill: {
        pts: [
          [0.07, 0.0],
          [0.13, -0.002],
          [0.162, -0.02],
        ],
        r: [0.026, 0.02, 0.005],
        flat: 0.75,
      },
      eye: { f: 0.034, u: 0.014, z: 0.059, r: 0.011 },
      tail: {
        pts: [
          [-0.36, 0.045],
          [-0.72, 0.1],
          [-1.1, 0.17],
        ],
        r: [0.048, 0.046, 0.05, 0.016],
        flat: 0.28,
      },
    }),
    {
      back: '15151c',
      belly: 'faf7f0',
      breast: '15151c',
      vent: '15151c',
      crown: '14141b',
      face: '14141b',
      throat: '14141b',
      wing: '1c3a78',
      wingEdge: '2f62a8',
      primaries: '17274c',
      primaryEdge: '2f7a8a',
      tail: '14503f',
      bill: '16151a',
      leg: '17161a',
      mark: ({ tag, l, k, top, rand }) => {
        if (tag === 'breast' && !top && l.f < 0.1) return hex('faf7f0');
        if (tag === 'wing' && l.u > 0.02 && l.f > -0.07) return hex('faf7f0');
        if (tag === 'tail') return rand() < 0.3 ? hex('4a2c6a') : rand() < 0.4 ? hex('1f7a5c') : k;
        return k;
      },
    }
  );

// ------------------------------------------------------- herons and their kin --

export const reed = (p, rand) => grain(mix(hex('8a8a4c'), hex('c2a868'), rand() * 0.7), p, rand, 20, 0.18);

const nightHeron = () => {
  const s = 0.6;
  const c = bird({
    size: s,
    pitch: 0.56,
    stand: 0.56,
    body: [0.245, 0.142, 0.13],
    neckBase: [0.15, 0.05],
    neckR: [0.13, 0.098],
    head: { at: [0.285, 0.12], r: [0.112, 0.082, 0.074], tilt: -0.04 },
    bill: {
      pts: [
        [0.09, -0.004],
        [0.17, -0.01],
        [0.232, -0.028],
      ],
      r: [0.027, 0.0195, 0.0045],
      flat: 0.72,
    },
    eye: { f: 0.05, u: 0.014, z: 0.058, r: 0.0145 },
    wing: {
      pts: [
        [0.15, 0.02, 0.112],
        [-0.12, 0.03, 0.128],
        [-0.38, 0.05, 0.05],
      ],
      r: [0.08, 0.092, 0.02],
    },
    tail: {
      pts: [
        [-0.36, 0.03],
        [-0.46, 0.025],
      ],
      r: [0.048, 0.046, 0.044],
      flat: 0.34,
    },
    legs: {
      hip: [-0.05, -0.1],
      z: 0.05,
      r: 0.0115,
      thigh: 0.036,
      toe: 0.07,
      ground: 0.17,
      foot: 0.05,
      knee: -0.02,
    },
    perch: { len: 0.6, y: 0.155, r: 0.036 },
  });
  // Two white plumes laid down the nape.
  c.chain(
    [c.o.ha(-0.07, 0.03), c.o.ha(-0.19, -0.03), c.o.ha(-0.3, -0.13)],
    [0.0085 * s, 0.0065 * s, 0.003 * s],
    {
      k: 0.003 * s,
      tag: 'plume',
      rigA: [1, 0],
    }
  );
  return paint(c, {
    back: '1c2a36',
    belly: 'f3f0ea',
    breast: 'e8e6e2',
    crown: '172430',
    face: 'e4e4e2',
    throat: 'f6f3ec',
    nape: 'a8b0b8',
    wing: 'a2abb4',
    wingEdge: 'b6bec6',
    primaries: '8f98a2',
    tail: '98a0aa',
    plume: 'fbf9f4',
    bill: '1c1c20',
    eye: 'd4181c',
    leg: 'd8c050',
    mark: ({ tag, h, k }) => (tag === 'head' && h.u > 0.03 ? hex('172430') : k),
  });
};

const littleBittern = () =>
  paint(
    bird({
      size: 0.36,
      pitch: 0.42,
      stand: 0.6,
      body: [0.235, 0.105, 0.096],
      neckBase: [0.16, 0.03],
      neck: [[0.29, 0.06]],
      neckR: [0.09, 0.07, 0.058],
      head: { at: [0.42, 0.12], r: [0.088, 0.058, 0.052], tilt: 0.12 },
      bill: {
        pts: [
          [0.07, 0.0],
          [0.14, 0.002],
          [0.205, -0.004],
        ],
        r: [0.02, 0.0135, 0.0035],
        flat: 0.75,
      },
      eye: { f: 0.042, u: 0.01, z: 0.041, r: 0.0105 },
      wing: {
        pts: [
          [0.14, 0.015, 0.084],
          [-0.1, 0.02, 0.096],
          [-0.34, 0.035, 0.036],
        ],
        r: [0.062, 0.07, 0.016],
      },
      tail: {
        pts: [
          [-0.34, 0.02],
          [-0.42, 0.018],
        ],
        r: [0.036, 0.034, 0.03],
        flat: 0.36,
      },
      legs: {
        hip: [-0.03, -0.08],
        z: 0.045,
        r: 0.0098,
        thigh: 0.03,
        toe: 0.065,
        ground: 0.2,
        foot: 0.02,
      },
      perch: { len: 0.62, y: 0.188, r: 0.024 },
    }),
    {
      perch: reed,
      back: '16181e',
      belly: 'f0dcb4',
      breast: 'e2bf86',
      crown: '14161c',
      face: 'd8ae76',
      throat: 'f0dcb4',
      nape: 'c99a62',
      wing: 'ecd4a4',
      primaries: '15161b',
      tail: '15161b',
      bill: 'e2b43a',
      eye: 'f0a81c',
      bare: true,
      leg: '9aa04a',
      mark: ({ tag, h, k }) => (tag === 'head' && h.u > 0.024 ? hex('14161c') : k),
    }
  );

const bittern = () =>
  paint(
    bird({
      size: 0.72,
      pitch: 0.66,
      stand: 0.44,
      body: [0.235, 0.13, 0.115],
      neckBase: [0.16, 0.02],
      neck: [
        [0.3, 0.05],
        [0.42, 0.13],
      ],
      neckR: [0.112, 0.085, 0.064, 0.05],
      // Reeds go up, so the bittern goes up.
      head: { at: [0.53, 0.17], r: [0.075, 0.05, 0.045], tilt: 0.98 },
      bill: {
        pts: [
          [0.06, 0.0],
          [0.11, 0.0],
          [0.158, -0.003],
        ],
        r: [0.0185, 0.0125, 0.0035],
        flat: 0.76,
      },
      eye: { f: 0.036, u: 0.006, z: 0.036, r: 0.0085 },
      wing: {
        pts: [
          [0.14, 0.02, 0.1],
          [-0.12, 0.03, 0.112],
          [-0.36, 0.045, 0.04],
        ],
        r: [0.074, 0.084, 0.018],
      },
      tail: {
        pts: [
          [-0.34, 0.02],
          [-0.42, 0.02],
        ],
        r: [0.04, 0.038, 0.032],
        flat: 0.36,
      },
      legs: {
        hip: [-0.05, -0.08],
        z: 0.05,
        r: 0.0115,
        thigh: 0.036,
        toe: 0.085,
        foot: 0.05,
        knee: -0.02,
      },
    }),
    {
      back: 'b0803e',
      belly: 'e2c488',
      breast: 'dab872',
      crown: '1c1512',
      face: 'c89850',
      throat: 'ecd8a8',
      wing: 'b08040',
      primaries: 'a06a34',
      tail: 'a4783c',
      bill: 'b8b05a',
      eye: 'f2c63a',
      leg: '9cae5a',
      fine: 18,
      mark: ({ tag, l, h, p, s, k, top }) => {
        const line = streaks({ z: l.z }, p, s, 88, 0.4);
        if (['neck', 'breast', 'body'].includes(tag) && !top && line) return hex('4c2f18');
        if (
          (tag === 'wing' || top) &&
          ['wing', 'body', 'neck', 'tail'].includes(tag) &&
          spots(p, s, 24, 0.58)
        )
          return hex('2c1c12');
        if (tag === 'head' && h.u < -0.004 && h.u > -0.02 && h.f > 0.0) return hex('1c1512');
        return k;
      },
    }
  );

export const tall = (size, o) =>
  bird({
    size,
    pitch: 0.24,
    stand: 0.72,
    body: [0.205, 0.105, 0.098],
    neckBase: [0.14, 0.03],
    wing: {
      pts: [
        [0.13, 0.025, 0.084],
        [-0.08, 0.03, 0.098],
        [-0.28, 0.02, 0.05],
      ],
      r: [0.064, 0.074, 0.03],
    },
    tail: {
      pts: [
        [-0.28, 0.01],
        [-0.35, -0.01],
      ],
      r: [0.044, 0.042, 0.034],
      flat: 0.5,
    },
    legs: {
      hip: [-0.02, -0.08],
      z: 0.034,
      r: 0.0088,
      thigh: 0.03,
      toe: 0.06,
      foot: 0.01,
      knee: -0.035,
    },
    ...o,
  });

const greyHeron = () => {
  const s = 0.92;
  const c = tall(s, {
    neck: [
      [0.24, 0.12],
      [0.17, 0.25],
      [0.23, 0.37],
    ],
    neckR: [0.066, 0.042, 0.034, 0.03, 0.028],
    head: { at: [0.3, 0.44], r: [0.062, 0.035, 0.031], tilt: 0.0 },
    bill: {
      pts: [
        [0.05, 0.0],
        [0.11, -0.003],
        [0.18, -0.008],
      ],
      r: [0.0165, 0.0118, 0.003],
      flat: 0.76,
    },
    eye: { f: 0.03, u: 0.006, z: 0.0255, r: 0.0062 },
  });
  c.chain(
    [c.o.ha(-0.04, 0.02), c.o.ha(-0.13, 0.008), c.o.ha(-0.2, -0.04)],
    [0.0075 * s, 0.005 * s, 0.002 * s],
    {
      k: 0.003 * s,
      tag: 'plume',
      rigA: [1, 0],
    }
  );
  return paint(c, {
    back: '8b97a6',
    belly: 'f1eeea',
    breast: 'eceae6',
    crown: 'f6f4ef',
    face: 'f6f4ef',
    throat: 'f6f4ef',
    nape: 'd4d6d8',
    wing: '93a0b0',
    wingEdge: 'a8b4c2',
    primaries: '3a424e',
    tail: '8b97a6',
    plume: '15161c',
    bill: 'e2a63c',
    eye: 'f0d03c',
    bare: true,
    leg: '9a8a68',
    fine: 14,
    mark: ({ tag, l, h, k, n }) => {
      if (tag === 'head' && h.u > 0.01 && h.f < 0.036 && h.z > 0.007) return hex('15161c');
      if (tag === 'neck' && n[0] > 0.45 && l.z < 0.014 && Math.sin(h.u * 170) > -0.2)
        return hex('1c1c22');
      if (tag === 'wing' && l.f > 0.13) return hex('17181e');
      return k;
    },
  });
};

const whiteStork = () =>
  paint(
    tall(1.0, {
      neck: [
        [0.24, 0.13],
        [0.24, 0.25],
      ],
      neckR: [0.076, 0.05, 0.042, 0.038],
      head: { at: [0.285, 0.335], r: [0.058, 0.042, 0.038], tilt: -0.14 },
      bill: {
        pts: [
          [0.046, 0.0],
          [0.12, -0.002],
          [0.205, -0.006],
        ],
        r: [0.0185, 0.0128, 0.0035],
        flat: 0.8,
      },
      eye: { f: 0.026, u: 0.008, z: 0.0305, r: 0.0058 },
    }),
    {
      back: 'f7f4ee',
      belly: 'f7f4ee',
      crown: 'f9f6f0',
      face: 'f9f6f0',
      wing: 'f7f4ee',
      primary: -0.02,
      primaries: '15151a',
      primaryEdge: '30323c',
      tail: 'f7f4ee',
      bill: 'd8341c',
      bare: true,
      leg: 'dc3c20',
      fine: 12,
      rough: 0.07,
      mark: ({ tag, h, k }) =>
        tag === 'head' && Math.hypot((h.f - 0.026) * 0.7, h.u - 0.008) < 0.0095 ? hex('17161a') : k,
    }
  );

const crane = () => {
  const s = 1.12;
  const c = tall(s, {
    body: [0.21, 0.108, 0.1],
    neck: [
      [0.235, 0.14],
      [0.22, 0.28],
    ],
    neckR: [0.076, 0.042, 0.034, 0.031],
    head: { at: [0.262, 0.4], r: [0.05, 0.034, 0.031], tilt: 0.02 },
    bill: {
      pts: [
        [0.04, 0.0],
        [0.08, -0.002],
        [0.125, -0.006],
      ],
      r: [0.0145, 0.0108, 0.0035],
      flat: 0.78,
    },
    eye: { f: 0.02, u: 0.006, z: 0.0255, r: 0.0052 },
  });
  // The bustle: long inner wing feathers falling over the tail.
  for (const [i, z] of [
    [0, 0.0],
    [1, 0.03],
    [2, 0.055],
  ])
    c.chain(
      [
        c.o.at(-0.14, 0.055, z),
        c.o.at(-0.29, 0.04 - i * 0.012, z * 1.2),
        c.o.at(-0.39, -0.045 - i * 0.02, z * 1.1),
      ],
      [0.04 * s, 0.034 * s, 0.01 * s],
      {
        mirror: z > 0,
        flat: 0.5,
        side: [0, 0, 1],
        k: 0.018 * s,
        tag: 'bustle',
        flow: [-0.8, -0.6, 0],
        rig: t => [0, t * 0.7],
      }
    );
  return paint(c, {
    back: '98a2ae',
    belly: 'a6aeb8',
    breast: '9ea8b4',
    crown: '1b1c22',
    face: '1b1c22',
    throat: '1b1c22',
    nape: 'f0eeea',
    wing: '9aa4b0',
    wingEdge: 'aeb7c2',
    primaries: '4a525c',
    tail: '5a626c',
    bustle: '555d68',
    bill: 'b8ae8c',
    eye: 'd8502c',
    bare: true,
    leg: '1c1c20',
    fine: 13,
    mark: ({ tag, h, k, n }) => {
      if (tag === 'head') {
        if (h.u > 0.021 && h.f < 0.016 && h.f > -0.026) return hex('cc2424');
        if (h.f < -0.012 && h.z > 0.012) return hex('f0eeea');
      }
      if (tag === 'neck')
        return h.u < -0.21 ? hex('9ea8b4') : n[0] > 0.1 ? hex('1f2026') : hex('f0eeea');
      return k;
    },
  });
};

// ------------------------------------------------------------ ground and shore --

const greenSandpiper = () =>
  paint(
    bird({
      size: 0.225,
      pitch: 0.16,
      stand: 0.56,
      body: [0.235, 0.132, 0.122],
      neckBase: [0.14, 0.05],
      neck: [[0.225, 0.12]],
      neckR: [0.105, 0.072, 0.058],
      head: { at: [0.275, 0.2], r: [0.08, 0.064, 0.06], tilt: -0.04 },
      bill: {
        pts: [
          [0.062, -0.004],
          [0.14, -0.01],
          [0.21, -0.016],
        ],
        r: [0.0155, 0.0105, 0.0045],
        flat: 0.88,
      },
      eye: { f: 0.028, u: 0.012, z: 0.051, r: 0.0115 },
      wing: {
        pts: [
          [0.15, 0.02, 0.1],
          [-0.08, 0.025, 0.112],
          [-0.38, 0.05, 0.034],
        ],
        r: [0.066, 0.076, 0.015],
      },
      tail: {
        pts: [
          [-0.34, 0.03],
          [-0.44, 0.025],
        ],
        r: [0.042, 0.04, 0.036],
        flat: 0.36,
      },
      legs: {
        hip: [-0.02, -0.1],
        z: 0.045,
        r: 0.0088,
        thigh: 0.028,
        toe: 0.058,
        foot: 0.01,
        knee: -0.045,
      },
    }),
    {
      back: '4c4438',
      belly: 'faf7f0',
      breast: 'e2dace',
      vent: 'faf7f0',
      crown: '544a3e',
      face: '7a6e60',
      throat: 'f6f2ea',
      nape: '5c5246',
      wing: '463e34',
      primaries: '2a2622',
      tail: 'f6f2ea',
      bill: '3e443c',
      bare: true,
      leg: '7e8a68',
      mark: ({ tag, l, h, p, s, k, top }) => {
        if ((tag === 'wing' || (tag === 'body' && top)) && spots(p, s, 34, 0.78))
          return hex('ece2cc');
        if (
          (tag === 'neck' || tag === 'breast') &&
          !top &&
          l.f > 0.08 &&
          streaks(l, p, s, 120, 0.2)
        )
          return hex('6a5e50');
        if (tag === 'tail' && Math.sin(l.f * 130) > 0.2 && l.f < -0.38) return hex('2a2622');
        if (tag === 'head' && Math.abs(Math.hypot(h.f - 0.028, h.u - 0.012) - 0.0175) < 0.0045)
          return hex('f4eee2');
        return k;
      },
    }
  );

const quail = () =>
  paint(
    bird({
      size: 0.18,
      pitch: 0.3,
      stand: 0.36,
      body: [0.29, 0.2, 0.185],
      neckBase: [0.18, 0.07],
      neckR: [0.17, 0.112],
      head: { at: [0.33, 0.2], r: [0.1, 0.084, 0.078], tilt: 0 },
      bill: {
        pts: [
          [0.08, -0.004],
          [0.112, -0.008],
          [0.128, -0.022],
        ],
        r: [0.0205, 0.0155, 0.005],
        flat: 0.84,
      },
      eye: { f: 0.036, u: 0.014, z: 0.064, r: 0.0145 },
      wing: {
        pts: [
          [0.16, 0.02, 0.15],
          [-0.08, 0.02, 0.17],
          [-0.32, 0.03, 0.09],
        ],
        r: [0.09, 0.105, 0.03],
      },
      tail: {
        pts: [
          [-0.36, 0.02],
          [-0.42, 0.0],
        ],
        r: [0.06, 0.05, 0.03],
        flat: 0.5,
      },
      legs: {
        hip: [0.0, -0.15],
        z: 0.07,
        r: 0.013,
        thigh: 0.05,
        toe: 0.085,
        foot: 0.03,
        knee: -0.02,
      },
    }),
    {
      back: '7a5c3c',
      belly: 'ead6b0',
      breast: 'd39a58',
      crown: '4a3626',
      face: 'c09a68',
      throat: '241a16',
      nape: '80603e',
      wing: '84643f',
      wingEdge: 'a4834f',
      primaries: '5a442f',
      tail: '6a5036',
      bill: '4a4240',
      leg: 'd4ac8c',
      mark: ({ tag, l, h, p, s, k, top }) => {
        // Cream quills down the back and flanks: dry grass, drawn on a bird.
        const quill = Math.sin(l.z * 62 + 0.6) > 0.82;
        if (['body', 'wing', 'vent', 'breast'].includes(tag) && quill && (top || l.f < 0.06))
          return hex('f6e6bc');
        if ((tag === 'body' || tag === 'wing') && top && spots(p, s, 26, 0.6)) return hex('33241a');
        if (tag === 'head' && ((h.u > 0.034 && h.u < 0.054) || (h.u > 0.05 && h.z < 0.012)))
          return hex('f2e2bc');
        return k;
      },
    }
  );

/** Turned differently from the rest of the cast. */
const TURNED = {
  // Three dabs for every one of the 2,665 detections it is gathered from.
  'Ciconia ciconia volans': { dabs: 8000 },
  'Strix aluco': { yaw: -1.08 },
  'Otus scops': { yaw: -1.05 },
  'Athene noctua': { yaw: -1.08 },
  'Dendrocopos syriacus': { yaw: 0.12 },
  'Dendrocopos major': { yaw: 0.12 },
  'Leiopicus medius': { yaw: 0.12 },
  'Buteo buteo': { yaw: -0.7 },
};

/**
 * The white stork on the wing: the bird the opening chapter gathers the whole
 * record into. Wings flat and level, so that the shader can beat them.
 */
const storkInFlight = () => {
  const c = new Clay();
  const R = { rigA: [1, 0] };
  const back = [-1, 0, 0];
  c.mass([-0.02, 0, 0], [0.235, 0.088, 0.094], { k: 0.05, tag: 'body', flow: back });
  c.mass([0.12, -0.012, 0], [0.145, 0.086, 0.09], { k: 0.05, tag: 'body', flow: back });
  const base = [0.21, 0.016, 0];
  const hp = [0.525, 0.07, 0];
  c.chain(
    [base, [0.33, 0.036, 0], [0.44, 0.056, 0], hp],
    [0.066, 0.046, 0.036, 0.034],
    { k: 0.04, tag: 'neck', rig: t => [t, 0], flow: back }
  );
  c.mass(hp, [0.056, 0.038, 0.034], { ...R, k: 0.02, tag: 'head', flow: back });
  c.chain(
    [
      [0.565, 0.068, 0],
      [0.66, 0.058, 0],
      [0.775, 0.042, 0],
    ],
    [0.0195, 0.014, 0.0045],
    { ...R, k: 0.01, tag: 'bill', flow: [1, -0.1, 0] }
  );
  c.mark([0.546, 0.08, 0.031], [0.25, 0.25, 0.95], 0.0105, DARK, { rig: [1, 0], mirror: true });
  c.mark([0.549, 0.084, 0.0335], [0.3, 0.45, 0.85], 0.0042, GLINT, { rig: [1, 0], mirror: true });

  // Red legs carried straight out behind, past the tail.
  c.chain(
    [
      [-0.16, -0.045, 0.034],
      [-0.4, -0.05, 0.036],
      [-0.64, -0.066, 0.036],
    ],
    [0.034, 0.0135, 0.011],
    { mirror: true, k: 0.02, tag: 'leg', flow: back, rig: t => [0, t * 0.5] }
  );
  for (const a of [-0.16, 0, 0.16])
    c.limb(
      [-0.64, -0.066, 0.036],
      [-0.64 - Math.cos(a) * 0.11, -0.076, 0.036 + Math.sin(a) * 0.11],
      0.009,
      0.005,
      { mirror: true, k: 0.004, tag: 'leg', flow: back, rigA: [0, 0.5] }
    );
  for (let i = -3; i <= 3; i += 1) {
    const a = i * 0.13;
    c.limb(
      [-0.2, 0.012, i * 0.012],
      [-0.2 - Math.cos(a) * 0.17, 0.008, Math.sin(a) * 0.19],
      0.036,
      0.026,
      { flat: 0.2, side: [0, 1, 0], k: 0.012, tag: 'tail', flow: back, rigA: [0, 0], rigB: [0, 1] }
    );
  }

  const W = { mirror: true, side: [0, 1, 0], k: 0.016 };
  const wrist = [0.17, 0.05, 0.62];
  c.chain(
    [[0.12, 0.045, 0.05], [0.215, 0.054, 0.33], wrist],
    [0.07, 0.05, 0.036],
    { ...W, flat: 0.5, tag: 'arm', flow: [-0.75, 0, 0.55] }
  );
  // Long secondaries: the back edge of a stork's wing is nearly straight.
  for (let i = 0; i < 11; i += 1) {
    const t = i / 10;
    const z = 0.075 + t * 0.55;
    const lead = 0.13 + 0.075 * Math.sin(t * 2.6);
    c.limb([lead, 0.05, z], [-0.225 + t * 0.045, 0.042, z + 0.012 + t * 0.03], 0.056, 0.042, {
      ...W,
      flat: 0.16,
      tag: 'secondary',
      flow: [-1, 0, 0.06],
    });
  }
  // The hand: eight primaries, the outer ones spread like fingers.
  for (let i = 0; i < 8; i += 1) {
    const a = -1.36 + i * 0.212;
    const long = [0.35, 0.385, 0.42, 0.45, 0.47, 0.475, 0.45, 0.385][i];
    const at = [wrist[0] - 0.012 * (7 - i), 0.05, wrist[2] + 0.004 * i];
    c.limb(
      at,
      [at[0] + Math.sin(a) * long, 0.052 + i * 0.003, at[2] + Math.cos(a) * long],
      0.034,
      0.0185,
      { ...W, k: 0.006, flat: 0.17, tag: 'primary', flow: V.norm([Math.sin(a), 0, Math.cos(a)]) }
    );
  }

  c.headPivot = base;
  c.tailPivot = [-0.2, 0.01, 0];
  c.flies = true;
  const white = hex('f8f4ec');
  const ink = hex('17171d');
  c.paint = (p, n, tag, rand) => {
    let k = white;
    if ((tag === 'leg' && p[0] < -0.24) || tag === 'bill') k = mix(hex('d63a1e'), hex('b32415'), rand() * 0.7);
    else if (tag === 'primary') k = mix(ink, hex('343846'), rand() * 0.45);
    else if (tag === 'secondary') {
      // White coverts over black quills, with a scalloped edge between the two.
      const edge = 0.005 + 0.016 * Math.sin(Math.abs(p[2]) * 74) + (rand() - 0.5) * 0.014;
      k = p[0] < edge ? mix(ink, hex('343846'), rand() * 0.45) : white;
      if (p[0] > edge && rand() < 0.1) k = hex('e3dccf');
    } else if (tag === 'arm' && Math.abs(p[2]) > 0.56) k = mix(ink, hex('343846'), rand() * 0.45);
    else if (rand() < 0.1) k = hex('e6dfd2');
    return grain(k, p, rand, 26, 0.09);
  };
  return c;
};

export const BIRDS = {
  'Chloris chloris': greenfinch,
  'Streptopelia decaocto': collaredDove,
  'Hirundo rustica': barnSwallow,
  'Delichon urbicum': houseMartin,
  'Carduelis carduelis': goldfinch,
  'Merops apiaster': beeEater,
  'Oriolus oriolus': goldenOriole,
  'Muscicapa striata': spottedFlycatcher,
  'Columba palumbus': woodPigeon,
  'Caprimulgus europaeus': nightjar,
  'Strix aluco': tawnyOwl,
  'Otus scops': scopsOwl,
  'Dendrocopos syriacus': () => pecker(0.23, pied('syriacus')),
  'Linaria cannabina': linnet,
  'Nycticorax nycticorax': nightHeron,
  'Ficedula hypoleuca': piedFlycatcher,
  'Dendrocopos major': () => pecker(0.23, pied('major')),
  'Cuculus canorus': cuckoo,
  'Phylloscopus collybita': () => leafWarbler(false),
  'Ixobrychus minutus': littleBittern,
  'Phoenicurus phoenicurus': redstart,
  'Buteo buteo': buzzard,
  'Turdus merula': blackbird,
  'Motacilla flava': yellowWagtail,
  'Fringilla coelebs': chaffinch,
  'Luscinia luscinia': nightingale,
  'Athene noctua': littleOwl,
  'Coccothraustes coccothraustes': hawfinch,
  'Corvus corax': raven,
  'Tringa ochropus': greenSandpiper,
  'Acanthis flammea': redpoll,
  'Phylloscopus trochilus': () => leafWarbler(true),
  'Curruca curruca': whitethroat,
  'Turdus philomelos': songThrush,
  'Leiopicus medius': () => pecker(0.21, pied('medius'), 0.072),
  'Botaurus stellaris': bittern,
  'Upupa epops': hoopoe,
  'Coturnix coturnix': quail,
  'Grus grus': crane,
  'Aegithalos caudatus': longTailedTit,
  'Ardea cinerea': greyHeron,
  'Cyanistes caeruleus': blueTit,
  'Garrulus glandarius': jay,
  'Pica pica': magpie,
  'Ciconia ciconia': whiteStork,
  // Not a species of its own: the same bird, in the air.
  'Ciconia ciconia volans': storkInFlight,
};

/** Small in the file, because there are many of them; still whole up close. */
export const BIRD_POSE = Object.fromEntries(
  Object.keys(BIRDS).map(name => [name, { dabs: 3200, ...TURNED[name] }])
);
