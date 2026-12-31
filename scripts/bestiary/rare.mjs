/**
 * The long tail: the birds the recorders heard a handful of times, most of them
 * once. They have a chapter to stand in together with all the others, so each
 * has a body of its own, cut from the families in `birds.mjs` and `kit.mjs` and
 * painted by the marks it is told by in the field.
 */
import { V, noise3 } from './sculpt.mjs';
import { bird, columbid, DARK, hex, passerine, wood } from './kit.mjs';
import {
  brow,
  corvid,
  finch,
  hirundine,
  nightingale,
  paint,
  pecker,
  slender,
  spots,
  streaks,
  strigid,
  tall,
  thrush,
} from './birds.mjs';

const under = (tag, top) => !top && ['breast', 'body', 'neck', 'vent'].includes(tag);
/** Dark centres down a brown back: larks, pipits, buntings and sparrows. */
const quilled = ({ tag, l, p, s, top }, f = 95, cut = 0.35) =>
  (tag === 'body' || tag === 'neck') && top && streaks(l, p, s, f, cut);

// ------------------------------------------------------- finches and buntings --

const brambling = () =>
  paint(finch(0.15, 1.05), {
    back: '2a2320',
    belly: 'f6f0e6',
    breast: 'e8883a',
    rump: 'faf6ee',
    crown: '1c181a',
    face: '221c1c',
    throat: 'e58434',
    nape: '3a302a',
    wing: 'e08a3c',
    primaries: '1c191b',
    primaryEdge: 'd8c08c',
    tail: '17151a',
    bill: 'e6bc48',
    leg: 'a87862',
    mark: ({ tag, l, k }) => (tag === 'wing' && l.f < 0.0 && l.f > -0.05 ? hex('faf4e6') : k),
  });

const twite = () =>
  paint(finch(0.135, 0.78), {
    back: '8a6a48',
    belly: 'efe3cd',
    breast: 'd9b27e',
    rump: 'c46a80',
    crown: '84643f',
    face: 'c8945a',
    throat: 'd49c5c',
    wing: '775a3c',
    wingEdge: 'e2cfa6',
    primaries: '362c26',
    primaryEdge: 'efe6d6',
    tail: '332a25',
    bill: 'ecc64a',
    leg: '3a2c26',
    mark: o =>
      quilled(o, 110, 0.2)
        ? hex('46321f')
        : under(o.tag, o.top) && o.l.f > -0.05 && streaks(o.l, o.p, o.s, 120, 0.5)
          ? hex('80603e')
          : o.k,
  });

const rosefinch = () =>
  paint(finch(0.148, 1.15), {
    back: '84604e',
    belly: 'f0e2da',
    breast: 'd23a44',
    rump: 'cf4a50',
    crown: 'cc2230',
    face: 'b8323a',
    throat: 'd62834',
    nape: 'a8484a',
    wing: '7a5c4a',
    wingEdge: 'c49a84',
    primaries: '4a3a32',
    tail: '564238',
    bill: '7a6458',
    leg: '7a5a4a',
    mark: ({ tag, h, k }) =>
      tag === 'head' && h.f < 0.03 && Math.abs(h.u - 0.012) < 0.014 ? hex('6e3a34') : k,
  });

const bullfinch = () =>
  paint(
    finch(0.158, 0.9, {
      body: [0.235, 0.185, 0.168],
      head: { at: [0.262, 0.1], r: [0.138, 0.126, 0.122], tilt: 0 },
      neckR: [0.165, 0.142],
      bill: {
        pts: [
          [0.108, -0.014],
          [0.16, -0.04],
        ],
        r: [0.056, 0.012],
        flat: 0.92,
      },
    }),
    {
      back: '8794a4',
      belly: 'e8605a',
      breast: 'e4504a',
      vent: 'f8f4ec',
      rump: 'faf7f0',
      crown: '121116',
      face: 'e2524c',
      nape: '8a97a6',
      wing: '19181e',
      primaries: '19181e',
      tail: '141318',
      bill: '1a191d',
      leg: '5a4038',
      mark: ({ tag, l, h, k }) => {
        if (tag === 'head' && (h.f > 0.082 || (h.f > 0.04 && h.u < -0.055))) return hex('121116');
        if (tag === 'wing' && l.f < 0.02 && l.f > -0.05) return hex('c9ced4');
        return k;
      },
    }
  );

const crossbill = () => {
  const s = 0.168;
  const c = finch(s, 1.35, {
    head: { at: [0.275, 0.105], r: [0.15, 0.136, 0.13], tilt: 0 },
    neckR: [0.162, 0.146],
    bill: {
      pts: [
        [0.115, -0.002],
        [0.185, -0.014],
        [0.226, -0.056],
      ],
      r: [0.044, 0.03, 0.006],
      flat: 0.8,
    },
  });
  // The lower half crosses over the upper: a pair of pliers for pine cones.
  c.chain(
    [c.o.ha(0.11, -0.04, 0.0), c.o.ha(0.175, -0.04, 0.012), c.o.ha(0.208, 0.004, 0.02)],
    [0.03 * s, 0.02 * s, 0.005 * s],
    { k: 0.006 * s, tag: 'bill', rigA: [1, 0] }
  );
  return paint(c, {
    back: 'a8402c',
    belly: 'd8604a',
    breast: 'd04a30',
    vent: 'cfc0b4',
    rump: 'e0503a',
    crown: 'c44028',
    face: 'b84a34',
    throat: 'd4543a',
    wing: '4a3630',
    wingEdge: '6c4a40',
    primaries: '332826',
    tail: '332826',
    bill: '4c4648',
    leg: '4a3a36',
  });
};

const sparrow = tree =>
  paint(finch(tree ? 0.138 : 0.15, 1.05), {
    back: '8e5f38',
    belly: 'dcd4c8',
    breast: tree ? 'd3c9ba' : 'c8c2ba',
    rump: tree ? 'a88860' : '9a9894',
    crown: tree ? '7c3c22' : '8a8c90',
    face: tree ? 'f6f2ea' : 'd6d2cc',
    throat: '17141a',
    nape: tree ? 'f0ebe0' : '7e3e22',
    wing: '95562e',
    wingEdge: 'c49060',
    primaries: '4a3728',
    primaryEdge: '8c6844',
    tail: '55422f',
    bill: '22202a',
    leg: 'b88a76',
    mark: o => {
      const { tag, l, h, k } = o;
      if (quilled(o, 80, 0.3)) return hex('2a1e18');
      if (tag === 'head') {
        if (h.f > 0.045 && Math.abs(h.u - 0.008) < 0.016) return hex('17141a');
        if (tree && Math.hypot(h.f + 0.018, h.u + 0.022) < 0.028) return hex('17141a');
        if (!tree && h.f < 0.03 && h.u > 0.0 && h.u < 0.07) return hex('7e3e22');
      }
      if (tag === 'neck' && !o.top && l.z < 0.05 && !tree) return hex('17141a');
      if (tag === 'wing' && l.f < 0.05 && l.f > 0.01) return hex('faf4e8');
      return k;
    },
  });

const cirlBunting = () =>
  paint(finch(0.162, 0.85), {
    back: '94603a',
    belly: 'f2df6a',
    breast: 'a8553a',
    vent: 'f4e88a',
    rump: '8a8a56',
    crown: '6a6c3a',
    face: 'f3d92a',
    throat: '15131a',
    nape: '6f7448',
    wing: '8a5a38',
    wingEdge: 'c8a070',
    primaries: '3a2e26',
    tail: '3a3028',
    tailSide: 'f7f2e8',
    bill: '7a8494',
    leg: 'c49a80',
    mark: o => {
      const { tag, l, h, k, top } = o;
      if (quilled(o)) return hex('33231a');
      if (tag === 'head' && Math.abs(h.u - 0.01) < 0.015) return hex('15131a');
      if (tag === 'neck' && !top && h.u < -0.11 && h.u > -0.145) return hex('f1da34');
      if (tag === 'breast' && !top && l.f > 0.12) return hex('8a9058');
      return k;
    },
  });

const ortolan = () =>
  paint(finch(0.16, 0.9), {
    back: '8f6844',
    belly: 'd98a54',
    breast: '8fa08a',
    vent: 'e0a068',
    crown: '8a9c88',
    face: '8fa08c',
    throat: 'f2e27a',
    nape: '8a9a82',
    wing: '80593a',
    wingEdge: 'c49a6c',
    primaries: '3c3028',
    tail: '3e332b',
    tailSide: 'f7f2e8',
    bill: 'dc8a6c',
    leg: 'd49a80',
    mark: o => {
      const { tag, h, k } = o;
      if (quilled(o)) return hex('33241a');
      if (tag === 'head' && Math.abs(Math.hypot(h.f - 0.052, h.u - 0.02) - 0.031) < 0.007)
        return hex('f6ec9a');
      if (tag === 'head' && h.f > 0.03 && h.u < -0.02 && h.u > -0.045) return hex('f2e27a');
      return k;
    },
  });

// ------------------------------------------- warblers, chats and flycatchers --

const collaredFlycatcher = () =>
  paint(slender(0.13, { pitch: 0.76 }), {
    back: '141118',
    belly: 'fcf9f3',
    breast: 'fcf9f3',
    rump: 'cfd0d2',
    crown: '131018',
    face: '16131a',
    throat: 'fcf9f3',
    nape: 'fcf9f3',
    wing: '19161c',
    primaries: '241f22',
    tail: '141118',
    bill: '121014',
    leg: '141216',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'neck') return hex('fcf9f3');
      if (tag === 'wing' && l.f < 0.05 && l.f > -0.18 && l.u > 0.0) return hex('fcf9f3');
      if (tag === 'head' && ((h.f > 0.07 && h.u > 0.01) || h.u < -0.045)) return hex('fcf9f3');
      return k;
    },
  });

const stonechat = () =>
  paint(slender(0.128, { pitch: 0.82, body: [0.22, 0.156, 0.144], neckR: [0.142, 0.122] }), {
    back: '2c2320',
    belly: 'f0dfc8',
    breast: 'd8622a',
    rump: 'f2eadc',
    crown: '121016',
    face: '121016',
    throat: '121016',
    nape: '1a161a',
    wing: '2c2422',
    wingEdge: '5a4638',
    primaries: '2a2220',
    tail: '141216',
    bill: '121014',
    leg: '141216',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'neck' && h.z > 0.05 && h.u < -0.03) return hex('faf6ee');
      if (tag === 'wing' && l.u > 0.05 && l.f > -0.1) return hex('faf6ee');
      return k;
    },
  });

const grassWarbler = spotted =>
  paint(
    slender(spotted ? 0.13 : 0.145, {
      pitch: 0.36,
      tail: {
        pts: [
          [-0.38, 0.03],
          [-0.6, -0.005],
          [-0.7, -0.03],
        ],
        r: [0.05, 0.056, 0.058, 0.03],
        flat: 0.36,
      },
    }),
    {
      back: spotted ? '857a50' : '7a5a3e',
      belly: spotted ? 'e8dfc0' : 'dccab0',
      breast: spotted ? 'd8cda0' : 'cdb698',
      crown: spotted ? '7c7248' : '75563b',
      face: spotted ? 'a0946a' : '937252',
      throat: spotted ? 'efe8cc' : 'ece0cc',
      wing: spotted ? '776c46' : '72543a',
      wingEdge: spotted ? '9c9066' : '8c6a4c',
      primaries: spotted ? '5a5136' : '5e4430',
      tail: spotted ? '6c6240' : '6c4e36',
      bill: '5a4a3c',
      leg: 'd2a48c',
      mark: o => {
        if (
          spotted &&
          (quilled(o, 80, 0.45) ||
            (o.tag === 'head' && o.h.u > 0.03 && streaks(o.h, o.p, o.s, 90, 0.5)))
        )
          return hex('3c3522');
        return (
          (o.tag === 'head' &&
            brow(o.h, spotted ? 'd8cf9e' : 'cdb494', spotted ? '5c5436' : '5e4430')) ||
          o.k
        );
      },
    }
  );

const barredWarbler = () =>
  paint(slender(0.162, { eye: { f: 0.046, u: 0.018, z: 0.081, r: 0.0205 } }), {
    back: '8a8e94',
    belly: 'f2eee6',
    breast: 'ece8e0',
    crown: '84898f',
    face: '8c9096',
    throat: 'eeeae2',
    wing: '7c7a78',
    wingEdge: 'd8d2c6',
    primaries: '565250',
    tail: '6a6a6c',
    tailSide: 'f4f0e8',
    bill: '4c4648',
    eye: 'f2d03a',
    leg: '8a7a70',
    mark: ({ tag, l, h, k, top }) => {
      if (
        under(tag, top) &&
        Math.sin((tag === 'neck' ? h.u : l.f) * 170 + Math.sin(l.z * 60)) > 0.45
      )
        return hex('74747a');
      return k;
    },
  });

const commonWhitethroat = () =>
  paint(slender(0.14), {
    back: '8f7a62',
    belly: 'f2e6da',
    breast: 'ecd2c6',
    crown: '8a9098',
    face: '8d9299',
    throat: 'fcf9f3',
    nape: '8c8a86',
    wing: 'a8683a',
    wingEdge: 'c8854e',
    primaries: '56443a',
    primaryEdge: 'a8764c',
    tail: '5e5046',
    tailSide: 'f4f0e8',
    bill: '8a7466',
    leg: 'c49a80',
    mark: ({ tag, h, k }) =>
      tag === 'head' && Math.abs(Math.hypot(h.f - 0.046, h.u - 0.018) - 0.026) < 0.005
        ? hex('f6f2ea')
        : k,
  });

const blackcap = () =>
  paint(slender(0.142), {
    back: '7f7c70',
    belly: 'd9d7d2',
    breast: 'b9bbbc',
    crown: '121116',
    face: 'a4a8ac',
    throat: 'c6c8ca',
    nape: '949894',
    wing: '74705f',
    wingEdge: '8f8b78',
    primaries: '524c42',
    tail: '5a554c',
    bill: '34343a',
    leg: '5c626c',
    mark: ({ tag, h, k }) => (tag === 'head' && h.u > 0.026 && h.f > -0.095 ? hex('121116') : k),
  });

const woodWarbler = () =>
  paint(slender(0.122), {
    back: '86a045',
    belly: 'fcfaf4',
    breast: 'f4e34e',
    crown: '809a42',
    face: 'e8dc58',
    throat: 'f7e64a',
    wing: '6e7c3c',
    wingEdge: 'c0c860',
    primaries: '3c3c2c',
    primaryEdge: 'a8b456',
    tail: '4e5434',
    bill: '6a5a44',
    leg: 'b08a68',
    mark: ({ tag, l, h, k, top }) => {
      if (tag === 'breast' && !top && l.f < 0.1) return hex('fcfaf4');
      return (tag === 'head' && brow(h, 'f9ea52', '5c6a30')) || k;
    },
  });

const dunnock = () =>
  paint(slender(0.145, { pitch: 0.42, body: [0.23, 0.148, 0.136] }), {
    back: '7a5236',
    belly: 'c2bdb6',
    breast: '7e8894',
    crown: '77706a',
    face: '808a96',
    throat: '828d99',
    nape: '808894',
    wing: '7c5234',
    wingEdge: 'a87a52',
    primaries: '4c3828',
    tail: '574232',
    bill: '2a2426',
    eye: '8a4a2a',
    leg: 'b87e62',
    mark: o => {
      if (
        quilled(o, 85, 0.25) ||
        (o.tag === 'wing' && o.l.u > 0.02 && streaks(o.l, o.p, o.s, 90, 0.5))
      )
        return hex('32221a');
      if (o.tag === 'head' && Math.abs(o.h.u - 0.004) < 0.012 && o.h.f < 0.02) return hex('6a5040');
      if (o.tag === 'body' && !o.top && streaks(o.l, o.p, o.s, 110, 0.6)) return hex('7a543a');
      return o.k;
    },
  });

const southernNightingale = () => {
  const c = nightingale();
  const before = c.paint;
  // Warmer all over than its northern twin, and its breast is plain.
  c.paint = (p, n, tag, rand) => {
    const k = before(p, n, tag, rand);
    if (tag === 'perch' || tag === 'eye' || tag === 'bill' || tag === 'leg') return k;
    return [Math.min(1, k[0] * 1.2 + 0.03), k[1] * 1.03, k[2] * 0.88];
  };
  return c;
};

// ------------------------------------------------- pipits, wagtails and larks --

const slim = (size, long, extra = {}) =>
  slender(size, {
    pitch: 0.36,
    body: [0.21, 0.12, 0.11],
    head: { at: [0.262, 0.105], r: [0.1, 0.088, 0.084], tilt: 0.02 },
    neckR: [0.106, 0.088],
    bill: {
      pts: [
        [0.082, -0.004],
        [0.16, -0.01],
      ],
      r: [0.0155, 0.004],
      flat: 0.9,
    },
    eye: { f: 0.038, u: 0.013, z: 0.067, r: 0.0152 },
    tail: {
      pts: [
        [-0.34, 0.02],
        [-0.5, 0.005],
        [-long, -0.015],
      ],
      r: [0.034, 0.028, 0.027, 0.022],
      flat: 0.4,
    },
    ...extra,
  });

const pipit = tree =>
  paint(slim(tree ? 0.15 : 0.145, 0.64), {
    back: tree ? '94805a' : '7e7c50',
    belly: 'f7f2e4',
    breast: tree ? 'efd9a8' : 'e6dfc2',
    crown: tree ? '8c7852' : '777548',
    face: tree ? 'b8a274' : 'a09c70',
    throat: 'f8f2e0',
    wing: tree ? '7c6a4a' : '6c6844',
    wingEdge: 'e4d8b0',
    primaries: '463c2c',
    tail: '3e3628',
    tailSide: 'f7f3ea',
    bill: tree ? 'b88a70' : '8a6e52',
    leg: tree ? 'dca48c' : 'c48a6c',
    mark: o => {
      if (quilled(o, 100, 0.2)) return hex('382c1e');
      if (o.tag === 'head' && o.h.u > 0.034 && streaks(o.h, o.p, o.s, 140, 0.2))
        return hex('3c3020');
      if (
        (o.tag === 'breast' || o.tag === 'neck') &&
        !o.top &&
        o.h.u < -0.06 &&
        streaks(o.l, o.p, o.s, 105, 0.35)
      )
        return hex('3a2c1e');
      return o.k;
    },
  });

const whiteWagtail = () =>
  paint(slim(0.18, 0.86), {
    back: '98a0a8',
    belly: 'faf8f4',
    breast: '121116',
    crown: '121116',
    face: 'faf8f4',
    throat: '121116',
    nape: '121116',
    wing: '55585e',
    wingEdge: 'f0eeea',
    primaries: '26262c',
    tail: '141318',
    tailSide: 'faf8f4',
    bill: '141318',
    leg: '141318',
    mark: ({ tag, l, h, k, top }) => {
      if (tag === 'breast' && !top && l.f < 0.1) return hex('faf8f4');
      if (tag === 'head' && h.f < -0.05 && h.u > -0.02) return hex('121116');
      return k;
    },
  });

const citrineWagtail = () =>
  paint(slim(0.17, 0.8), {
    back: '868c92',
    belly: 'f8e42c',
    breast: 'f8df1e',
    crown: 'f9e222',
    face: 'f9e222',
    throat: 'f8df1e',
    nape: '17161b',
    wing: '3e4046',
    wingEdge: 'faf8f2',
    primaries: '2a2a2e',
    tail: '151419',
    tailSide: 'faf8f4',
    bill: '1a191d',
    leg: '19181c',
  });

const shoreLark = () => {
  const s = 0.165;
  const c = slender(s, {
    pitch: 0.38,
    body: [0.235, 0.145, 0.134],
    bill: {
      pts: [
        [0.098, -0.008],
        [0.16, -0.016],
      ],
      r: [0.024, 0.005],
      flat: 0.88,
    },
  });
  // Two little horns, which are feathers.
  c.limb(c.o.ha(0.0, 0.085, 0.05), c.o.ha(-0.075, 0.15, 0.062), 0.014 * s, 0.004 * s, {
    mirror: true,
    k: 0.004 * s,
    tag: 'horn',
    rigA: [1, 0],
  });
  return paint(c, {
    back: 'a8866a',
    belly: 'faf6ec',
    breast: '1b181c',
    crown: 'b08c74',
    face: 'f7e268',
    throat: 'f8e058',
    nape: 'b48e78',
    wing: 'a08066',
    wingEdge: 'd8c0a4',
    primaries: '5c4a3c',
    tail: '2c2624',
    horn: '141216',
    bill: '4c4a50',
    leg: '2a2422',
    mark: o => {
      const { tag, l, h, k, top } = o;
      if (quilled(o, 80, 0.55)) return hex('6a5242');
      if (tag === 'head') {
        if (h.f > 0.03 && h.u < 0.02 && h.u > -0.04) return hex('141216');
        if (h.u > 0.055 && h.f > 0.02) return hex('141216');
      }
      if (tag === 'breast' && !top && l.f < 0.1) return hex('faf6ec');
      return k;
    },
  });
};

const woodLark = () =>
  paint(
    slender(0.15, {
      pitch: 0.42,
      body: [0.23, 0.15, 0.138],
      tail: {
        pts: [
          [-0.36, 0.03],
          [-0.5, 0.02],
        ],
        r: [0.05, 0.05, 0.05],
        flat: 0.36,
      },
    }),
    {
      back: 'a07c54',
      belly: 'f7f0e0',
      breast: 'ecd8b2',
      crown: '86643f',
      face: 'b88a5c',
      throat: 'f6eedc',
      wing: '94704a',
      wingEdge: 'dcc094',
      primaries: '5a4430',
      tail: '45362a',
      bill: '6a5242',
      leg: 'd6a48c',
      mark: o => {
        const { tag, l, h, k } = o;
        if (quilled(o, 80, 0.15)) return hex('3a2a1c');
        if (tag === 'head' && h.u > 0.032 && h.u < 0.052 && h.f > -0.1) return hex('fbf2dc');
        if (tag === 'head' && h.u > 0.05 && streaks(h, o.p, o.s, 110, 0.2)) return hex('3a2a1c');
        if (
          (tag === 'breast' || tag === 'neck') &&
          !o.top &&
          h.u < -0.06 &&
          streaks(l, o.p, o.s, 105, 0.35)
        )
          return hex('4a3624');
        if (tag === 'wing' && l.f < 0.02 && l.f > -0.03 && l.u < 0.02) return hex('241a14');
        return k;
      },
    }
  );

// --------------------------------------- waxwing, penduline tit, thrushes ------

const waxwing = () => {
  const s = 0.19;
  const c = finch(s, 0.7, { pitch: 0.72, body: [0.23, 0.16, 0.148] });
  c.chain(
    [c.o.ha(0.04, 0.09), c.o.ha(-0.06, 0.16), c.o.ha(-0.17, 0.19)],
    [0.055 * s, 0.045 * s, 0.01 * s],
    {
      k: 0.03 * s,
      tag: 'crest',
      flat: 0.6,
      side: [0, 0, 1],
      rigA: [1, 0],
      flow: [-0.8, 0.6, 0],
    }
  );
  return paint(c, {
    back: 'a88474',
    belly: 'cbb4a4',
    breast: 'c69a86',
    vent: 'a04a26',
    rump: '9a9a9c',
    crown: 'c88c70',
    crest: 'c4866c',
    face: 'cc8a68',
    throat: '141116',
    wing: '8f7a72',
    primaries: '1a181d',
    primaryEdge: 'f6d63a',
    tail: '4c4c52',
    bill: '1d1b20',
    leg: '1c1a1e',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'head' && h.f < 0.095 && Math.abs(h.u - 0.018) < 0.016) return hex('141116');
      if (tag === 'tail') return l.f < -0.585 ? hex('fbdc2c') : l.f < -0.5 ? hex('17161b') : k;
      if (tag === 'wing' && l.f < -0.15 && l.f > -0.2)
        return l.u < 0.03 ? hex('e02420') : hex('faf6ee');
      return k;
    },
  });
};

const pendulineTit = () =>
  paint(
    passerine(0.11, {
      bill: {
        pts: [
          [0.11, -0.012],
          [0.185, -0.02],
        ],
        r: [0.026, 0.0045],
        flat: 0.85,
      },
    }),
    {
      back: 'a4552c',
      belly: 'f0dcc4',
      breast: 'e6c0a0',
      crown: 'c4c6c8',
      face: '121016',
      throat: 'f2ede6',
      nape: 'b9bbbd',
      wing: '9a5230',
      wingEdge: 'd8a880',
      primaries: '2c2624',
      primaryEdge: 'c8b49a',
      tail: '2c2624',
      bill: '5a5a62',
      leg: '34343c',
      mark: ({ tag, h, k }) =>
        tag === 'head' && h.u < 0.05 && h.u > -0.03 && h.f > -0.06 ? hex('121016') : k,
    }
  );

const fieldfare = () =>
  paint(thrush(0.255), {
    back: '6e3a28',
    belly: 'faf6ec',
    breast: 'e0a850',
    rump: 'a4aab4',
    crown: '949ca8',
    face: '9aa2ae',
    throat: 'f2dfae',
    nape: '98a0ac',
    wing: '6c4232',
    wingEdge: '8c6450',
    primaries: '35292a',
    tail: '1a181d',
    bill: 'eeb43a',
    leg: '3e2e28',
    mark: ({ tag, l, h, p, s, k, top }) => {
      if (tag === 'head' && h.f > 0.05 && Math.abs(h.u - 0.012) < 0.016) return hex('1a171b');
      if (under(tag, top) && l.f > -0.16 && (streaks(l, p, s, 80, 0.5) || spots(p, s, 26, 0.68)))
        return hex('201612');
      return k;
    },
  });

const redwing = () =>
  paint(thrush(0.215), {
    back: '6b563c',
    belly: 'fbf7ec',
    breast: 'f4ecd4',
    crown: '635036',
    face: '7a6648',
    throat: 'f8f2e0',
    wing: '66513a',
    wingEdge: '8c7452',
    primaries: '4a3a2a',
    tail: '58462f',
    bill: '4a3c2c',
    leg: 'c89a80',
    mark: ({ tag, l, h, p, s, k, top }) => {
      // Rust under the wing, spilling out along the flank.
      if ((tag === 'body' || tag === 'breast') && !top && l.u > -0.06 && l.z > 0.085)
        return hex('c2502a');
      if (tag === 'head' && h.u > 0.03 && h.u < 0.052 && h.f > -0.09) return hex('f8efcc');
      if (tag === 'head' && h.u < -0.022 && h.u > -0.038 && h.f > -0.05) return hex('f4e8c4');
      if (under(tag, top) && l.f > -0.16 && streaks(l, p, s, 78, 0.35)) return hex('3a2a1c');
      return k;
    },
  });

// ----------------------------------------------- martins, crows, a dove, a pecker

const sandMartin = () =>
  paint(hirundine(0.125, 0.14), {
    back: '86705a',
    belly: 'fbf8f2',
    breast: 'fbf8f2',
    crown: '806a55',
    face: '7a644f',
    throat: 'fbf8f2',
    wing: '6c5946',
    wingEdge: '8c7660',
    primaries: '3e332a',
    tail: '5c4b3c',
    bill: '1a1614',
    leg: '2a221e',
    mark: ({ tag, h, k, top }) =>
      (tag === 'neck' || tag === 'breast') && !top && h.u < -0.075 && h.u > -0.135
        ? hex('7c6650')
        : k,
  });

const cragMartin = () =>
  paint(hirundine(0.145, 0.06), {
    back: '8a8074',
    belly: 'a89a8a',
    breast: 'c4b6a4',
    vent: '7a6c5e',
    crown: '82786c',
    face: '7c7166',
    throat: 'd8ccba',
    wing: '6e645a',
    wingEdge: '8c8276',
    primaries: '453d36',
    tail: '6a6056',
    bill: '1a1614',
    leg: 'c89a88',
    mark: ({ tag, l, k }) =>
      tag === 'tail' && l.f < -0.44 && l.f > -0.47 && l.z > 0.015 ? hex('f6f0e6') : k,
  });

const rook = () =>
  paint(
    corvid(0.46, {
      bill: {
        pts: [
          [0.084, -0.002],
          [0.17, -0.012],
          [0.245, -0.04],
        ],
        r: [0.036, 0.024, 0.005],
        flat: 0.74,
      },
      head: { at: [0.29, 0.14], r: [0.106, 0.098, 0.082], tilt: 0 },
    }),
    {
      back: '17161f',
      belly: '131219',
      breast: '191823',
      crown: '181722',
      face: '17161f',
      throat: 'b8b2aa',
      wing: '181a28',
      wingEdge: '3c3a62',
      primaries: '15151c',
      primaryEdge: '2c2c44',
      tail: '131219',
      bill: '8c8680',
      leg: '1a191d',
      rough: 0.28,
      mark: ({ tag, h, k, rand, back }) => {
        // The bare grey face an old rook has, and a crow never.
        if (tag === 'head' && h.f > 0.052 && h.u < 0.035) return hex('b9b2a8');
        return tag !== 'bill' && back > 0.2 && rand() < 0.16 ? hex('46406e') : k;
      },
    }
  );

/** Seen by the camera traps and never heard: it is in no list of this file. */
export const crow = () =>
  paint(
    corvid(0.47, {
      bill: {
        pts: [
          [0.084, 0.002],
          [0.165, 0.002],
          [0.218, -0.03],
        ],
        r: [0.036, 0.029, 0.006],
        flat: 0.72,
      },
      neckR: [0.134, 0.106],
    }),
    {
      back: '14161c',
      belly: '111218',
      breast: '161820',
      crown: '14161d',
      face: '12131a',
      wing: '151a22',
      wingEdge: '2e4250',
      primaries: '131419',
      primaryEdge: '263540',
      tail: '111218',
      bill: '191a1e',
      leg: '18181c',
      rough: 0.26,
      mark: ({ k, rand, back, tag }) =>
        tag !== 'bill' && back > 0.2 && rand() < 0.15 ? hex('34505e') : k,
    }
  );

/** The same: short in the tail, sharp in the bill, and full of stars. */
export const starling = () =>
  paint(
    thrush(0.215, {
      pitch: 0.42,
      bill: {
        pts: [
          [0.088, -0.004],
          [0.16, -0.008],
          [0.226, -0.02],
        ],
        r: [0.023, 0.016, 0.004],
        flat: 0.8,
      },
      tail: {
        pts: [
          [-0.36, 0.03],
          [-0.52, 0.015],
        ],
        r: [0.05, 0.044, 0.044],
        flat: 0.36,
      },
    }),
    {
      back: '1d2230',
      belly: '1a1a26',
      breast: '241c34',
      vent: '2a2632',
      crown: '1c1c2c',
      face: '1b1a28',
      nape: '1b2a2e',
      wing: '2a2420',
      wingEdge: '9a7448',
      primaries: '231e1c',
      primaryEdge: '8a6a44',
      tail: '221e1c',
      bill: 'e2b23a',
      leg: 'c46a54',
      rough: 0.18,
      mark: ({ tag, p, s, k, rand, top }) => {
        if (tag === 'wing' || tag === 'bill' || tag === 'leg' || tag === 'foot') return k;
        if (spots(p, s, top ? 34 : 38, 0.63)) return hex(top ? 'd9b27a' : 'efe6d4');
        if (rand() < 0.2) return top ? hex('1f5a4c') : hex('4a2a6a');
        return k;
      },
    }
  );

const jackdaw = () =>
  paint(
    corvid(0.33, {
      bill: {
        pts: [
          [0.084, -0.002],
          [0.13, -0.006],
          [0.158, -0.022],
        ],
        r: [0.028, 0.02, 0.005],
        flat: 0.75,
      },
    }),
    {
      back: '24242c',
      belly: '2c2c34',
      breast: '26262e',
      crown: '121218',
      face: '1c1c24',
      throat: '1a1a22',
      nape: '9aa0aa',
      wing: '1c1d28',
      wingEdge: '34384c',
      primaries: '16161c',
      tail: '15151b',
      bill: '17171c',
      eye: 'dfe6ea',
      leg: '17171b',
      rough: 0.2,
      mark: ({ tag, h, k }) => (tag === 'head' && h.f < -0.02 && h.u < 0.06 ? hex('a0a6b0') : k),
    }
  );

const laughingDove = () =>
  paint(columbid(0.255, -0.7), {
    back: 'a8674a',
    belly: 'f0e0dc',
    breast: 'c88c84',
    vent: 'f7f2ee',
    crown: 'c4958e',
    face: 'cc9c94',
    throat: 'd4a8a0',
    nape: 'c49088',
    wing: 'a4643f',
    wingEdge: 'c08460',
    primaries: '4c423e',
    tail: '7c7472',
    tailSide: 'f6f2ec',
    bill: '2c282c',
    eye: '3a1a18',
    leg: 'b8404c',
    mark: ({ tag, l, h, p, s, k, top }) => {
      if (tag === 'neck' && !top && h.u < -0.055 && h.u > -0.125)
        return spots(p, s, 40, 0.5) ? hex('1c1418') : hex('d28a54');
      if (tag === 'wing' && l.u < -0.005 && l.f > -0.18) return hex('8f9db2');
      return k;
    },
  });

const lesserPecker = () =>
  pecker(
    0.148,
    ({ y, z, f, u, n, tag, back }) => {
      const black = hex('141217');
      const white = hex('f8f2e6');
      if (tag === 'bill') return hex('45444a');
      if (tag === 'eye') return DARK;
      if (tag === 'leg') return hex('6e6c70');
      if (tag === 'tail') return z > 0.034 && y < 0.24 ? white : black;
      // Laddered right across the back: no shoulder blaze on this one.
      if (tag === 'wing') return Math.sin(y * 74) > 0.25 ? white : black;
      if (tag === 'head') {
        if (u > 0.03) return f > -0.06 ? hex('d42024') : black;
        if (f > 0.07) return hex('c8b08c');
        return f < -0.075 ? black : white;
      }
      if (tag === 'neck') {
        if (n[0] < -0.35 && z < 0.055) return black;
        return Math.abs(u + 0.085) < 0.016 && n[0] > -0.3 ? black : white;
      }
      if (back) return Math.sin(y * 74) > 0.1 && y < 0.74 ? white : black;
      return Math.sin(z * 100) > 0.78 ? hex('5a4a42') : hex('efe4d0');
    },
    0.06
  );

const greyPartridge = () =>
  paint(
    bird({
      size: 0.3,
      pitch: 0.34,
      stand: 0.42,
      body: [0.27, 0.19, 0.175],
      neckBase: [0.17, 0.07],
      neck: [[0.27, 0.16]],
      neckR: [0.155, 0.1, 0.082],
      head: { at: [0.32, 0.26], r: [0.086, 0.074, 0.068], tilt: 0 },
      bill: {
        pts: [
          [0.068, -0.002],
          [0.1, -0.008],
          [0.114, -0.024],
        ],
        r: [0.022, 0.017, 0.005],
        flat: 0.84,
      },
      eye: { f: 0.03, u: 0.012, z: 0.056, r: 0.0115 },
      wing: {
        pts: [
          [0.15, 0.02, 0.14],
          [-0.08, 0.02, 0.162],
          [-0.3, 0.03, 0.09],
        ],
        r: [0.086, 0.1, 0.03],
      },
      tail: {
        pts: [
          [-0.34, 0.02],
          [-0.46, -0.02],
        ],
        r: [0.06, 0.055, 0.04],
        flat: 0.45,
      },
      legs: {
        hip: [0.0, -0.15],
        z: 0.065,
        r: 0.0125,
        thigh: 0.05,
        toe: 0.075,
        foot: 0.03,
        knee: -0.02,
      },
    }),
    {
      back: '9a7f5e',
      belly: 'd8d0c0',
      breast: '9fa4a8',
      crown: '8a6242',
      face: 'dd8a48',
      throat: 'e08e4a',
      nape: 'a09a8e',
      wing: '8c6c4a',
      wingEdge: 'dcc49a',
      primaries: '6a5038',
      tail: 'a8583a',
      bill: '7c8878',
      leg: '9aa29c',
      mark: ({ tag, l, h, p, s, k, top }) => {
        if ((tag === 'body' || tag === 'breast') && !top && l.f < 0.03 && l.f > -0.1 && l.z < 0.1)
          return hex('74321e');
        if (tag === 'body' && !top && l.f < 0.1 && l.z > 0.12 && Math.sin(l.f * 60) > 0.45)
          return hex('9a4c2c');
        if ((tag === 'wing' || top) && tag !== 'head' && spots(p, s, 26, 0.62))
          return hex('54402c');
        if (tag === 'head' && h.f < 0.0 && Math.abs(h.u - 0.006) < 0.016) return hex('9a7a5c');
        return k;
      },
    }
  );

// ---------------------------------------------------------------------- owls --

const pygmyOwl = () =>
  strigid({
    s: 0.175,
    body: [0.19, 0.33, 0.2],
    head: [0.175, 0.14, 0.19],
    headY: 0.75,
    disc: { z: 0.07, ry: 0.08, rz: 0.076 },
    eye: { y: 0.008, z: 0.07, r: 0.028, iris: hex('f8d23a') },
    tail: 0.12,
    paint: ({ p, tag, Y, Z, X, eye, rim, s, front }) => {
      const spot = noise3((p[0] / s) * 30, (p[1] / s) * 30, (p[2] / s) * 30);
      let k = spot > 0.68 ? hex('f4ead8') : hex('70543f');
      if (tag === 'breast' || (tag === 'body' && front))
        k = Math.sin(Z * 90 + X * 24) > 0.55 ? hex('54402f') : hex('f6efe2');
      if (tag === 'disc') {
        k = Math.sin(eye * 240) > 0.2 ? hex('a08a74') : hex('d8c8b0');
        if (rim > 0.95) k = hex('5c4634');
        if (Y > 0.034) k = hex('f4ecdc');
      }
      if (tag === 'eye') k = eye < 0.0135 ? DARK : hex('f8d23a');
      if (tag === 'bill') k = hex('d8c860');
      if (tag === 'leg' || tag === 'foot') k = hex('e4d8c2');
      if (tag === 'tail') k = Math.sin(Y * 74) > 0.55 ? hex('f0e6d4') : hex('5c4636');
      return k;
    },
  });

const longEaredOwl = () =>
  strigid({
    s: 0.36,
    body: [0.155, 0.35, 0.16],
    head: [0.16, 0.15, 0.178],
    headY: 0.8,
    disc: { z: 0.066, ry: 0.108, rz: 0.08 },
    eye: { y: 0.008, z: 0.066, r: 0.03, iris: hex('f58a1c') },
    tuft: 0.23,
    tail: 0.06,
    paint: ({ p, tag, X, Y, Z, eye, rim, s, front }) => {
      const mottle = noise3((p[0] / s) * 28, (p[1] / s) * 20, (p[2] / s) * 28);
      const streak = Math.sin(Z * 100 + X * 30 + mottle * 4);
      let k = mottle > 0.62 ? hex('c8a070') : mottle < 0.36 ? hex('4a3626') : hex('8f6d48');
      if (tag === 'breast' || (tag === 'body' && front))
        k = streak > 0.6 ? hex('3a281a') : mottle > 0.6 ? hex('d8a868') : hex('e8cc9a');
      if (tag === 'disc') {
        k = hex('dc9f5e');
        if (rim > 0.93) k = hex('2a1c14');
        if (eye < 0.045) k = hex('3c2a1e');
        if (Z < 0.032) k = hex('f2e8d8');
      }
      if (tag === 'tuft') k = front && Z < 0.13 ? hex('dcb47c') : hex('2a1d16');
      if (tag === 'eye') k = eye < 0.015 ? DARK : hex('f58a1c');
      if (tag === 'bill') k = hex('2e2a2c');
      if (tag === 'leg' || tag === 'foot') k = hex('dcb684');
      if (tag === 'tail') k = Math.sin(Y * 90) > 0.35 ? hex('4c3828') : hex('b08c5c');
      return k;
    },
  });

const tengmalmsOwl = () =>
  strigid({
    s: 0.25,
    body: [0.19, 0.31, 0.2],
    head: [0.195, 0.165, 0.222],
    headY: 0.75,
    disc: { z: 0.084, ry: 0.118, rz: 0.1 },
    eye: { y: 0.016, z: 0.084, r: 0.034, iris: hex('fbdc3c') },
    tail: 0.05,
    paint: ({ p, tag, Y, Z, eye, rim, s, front }) => {
      const spot = noise3((p[0] / s) * 24, (p[1] / s) * 24, (p[2] / s) * 24);
      let k = spot > 0.68 ? hex('f8f2e6') : hex('6f5340');
      if (tag === 'breast' || (tag === 'body' && front))
        k = spot > 0.58 ? hex('9a7a60') : hex('f6f0e4');
      if (tag === 'disc') {
        k = hex('f4eee2');
        if (rim > 0.9) k = hex('3a2a20');
        if (Y > 0.07) k = hex('54402f');
        if (eye < 0.044) k = hex('b8a894');
      }
      if (tag === 'eye') k = eye < 0.0165 ? DARK : hex('fbdc3c');
      if (tag === 'bill') k = hex('dcd49a');
      if (tag === 'leg' || tag === 'foot') k = hex('f4eee2');
      if (tag === 'tail') k = Math.sin(Y * 90) > 0.5 ? hex('f0e6d6') : hex('644a38');
      return k;
    },
  });

// --------------------------------------------------------- rails, coot, moorhen --

const rail = (size, extra = {}) =>
  bird({
    size,
    pitch: 0.24,
    stand: 0.52,
    body: [0.25, 0.155, 0.12],
    neckBase: [0.15, 0.05],
    neck: [[0.24, 0.13]],
    neckR: [0.125, 0.084, 0.068],
    head: { at: [0.3, 0.215], r: [0.092, 0.072, 0.064], tilt: 0.02 },
    bill: {
      pts: [
        [0.072, -0.004],
        [0.112, -0.006],
        [0.15, -0.014],
      ],
      r: [0.024, 0.017, 0.005],
      flat: 0.72,
    },
    eye: { f: 0.034, u: 0.012, z: 0.053, r: 0.0125 },
    wing: {
      pts: [
        [0.13, 0.03, 0.096],
        [-0.1, 0.03, 0.112],
        [-0.32, 0.06, 0.045],
      ],
      r: [0.08, 0.09, 0.02],
    },
    tail: {
      pts: [
        [-0.34, 0.06],
        [-0.44, 0.1],
      ],
      r: [0.05, 0.042, 0.018],
      flat: 0.5,
    },
    legs: {
      hip: [-0.02, -0.12],
      z: 0.045,
      r: 0.0125,
      thigh: 0.036,
      toe: 0.13,
      foot: 0.03,
      knee: -0.05,
    },
    ...extra,
  });

const crake = spotted =>
  paint(rail(spotted ? 0.225 : 0.19), {
    back: spotted ? '6c5a3c' : '7c6440',
    belly: spotted ? '8a8468' : '6f8296',
    breast: spotted ? '7a8074' : '6c8096',
    vent: spotted ? 'e8d6ae' : '5a5a58',
    crown: spotted ? '5a4a32' : '6a5638',
    face: spotted ? '7c8480' : '6e8298',
    throat: spotted ? '7e8680' : '72869c',
    nape: '6c5838',
    wing: spotted ? '6a5636' : '80683f',
    wingEdge: spotted ? 'e6dcc0' : 'a88c58',
    primaries: '4c3c28',
    tail: '4c3c28',
    bill: spotted ? 'e0b83c' : '9aae3a',
    eye: spotted ? '7a4a28' : 'c8302c',
    leg: spotted ? '8a9a50' : '88a04a',
    mark: ({ tag, l, h, p, s, k, top }) => {
      if (tag === 'bill' && h.f < 0.095) return hex(spotted ? 'd8542c' : 'd03a2c');
      if (spotted && tag !== 'bill' && tag !== 'leg' && tag !== 'eye' && spots(p, s, 38, 0.72))
        return hex('f6f0e2');
      if ((tag === 'body' || tag === 'wing') && top && streaks(l, p, s, 70, 0.55))
        return hex('2a2118');
      if (tag === 'vent' && !top && Math.sin(l.f * 120) > 0.3) return hex('f4efe4');
      return k;
    },
  });

const waterRail = () =>
  paint(
    rail(0.26, {
      bill: {
        pts: [
          [0.074, 0.0],
          [0.17, -0.012],
          [0.25, -0.03],
        ],
        r: [0.0215, 0.0135, 0.004],
        flat: 0.72,
      },
    }),
    {
      back: '7c6240',
      belly: '707c8c',
      breast: '6c7a8c',
      vent: 'f0ece2',
      thigh: '66707e',
      crown: '6c5438',
      face: '70808f',
      throat: '78889a',
      nape: '745a3c',
      wing: '7a5f3e',
      wingEdge: '9a7e54',
      primaries: '4c3a28',
      tail: '4c3a28',
      bill: 'd8382c',
      eye: 'c02c24',
      leg: 'b87a62',
      mark: ({ tag, l, p, s, k, top }) => {
        if (
          tag !== 'neck' &&
          (tag === 'body' || tag === 'wing') &&
          top &&
          streaks(l, p, s, 72, 0.4)
        )
          return hex('2c2118');
        if ((tag === 'body' || tag === 'vent') && !top && l.f < 0.02 && Math.sin(l.f * 105) > 0.0)
          return hex(l.u > -0.13 ? 'f6f2e8' : '1c1a1c');
        return k;
      },
    }
  );

const moorhen = () =>
  paint(rail(0.33), {
    back: '40382c',
    belly: '3c444e',
    breast: '39424d',
    vent: 'f7f4ec',
    thigh: '3c444e',
    crown: '23262c',
    face: '272b32',
    throat: '2a2f37',
    nape: '2c2f36',
    wing: '463c2e',
    wingEdge: '5c5040',
    primaries: '2c2620',
    tail: '262220',
    bill: 'd8281e',
    eye: '6a2a20',
    leg: 'c2c83a',
    mark: ({ tag, l, h, k }) => {
      if (tag === 'bill' && h.f > 0.116) return hex('f4dc34');
      if (tag === 'head' && h.f > 0.058 && h.u > -0.01) return hex('dc2a1e');
      if (
        (tag === 'body' || tag === 'wing') &&
        l.u < -0.005 &&
        l.u > -0.028 &&
        l.f < 0.1 &&
        l.f > -0.2
      )
        return hex('f6f3ea');
      return k;
    },
  });

const coot = () =>
  paint(
    rail(0.38, {
      body: [0.26, 0.178, 0.15],
      neckR: [0.14, 0.1, 0.08],
      head: { at: [0.295, 0.225], r: [0.1, 0.082, 0.074], tilt: 0.02 },
    }),
    {
      back: '34353c',
      belly: '3c3d45',
      breast: '32333a',
      crown: '131318',
      face: '15151a',
      throat: '16161b',
      nape: '1a1a20',
      wing: '36373e',
      wingEdge: '4c4e58',
      primaries: '2c2c32',
      tail: '26262c',
      bill: 'f8f3ec',
      eye: 'c02420',
      leg: '8c9c72',
      rough: 0.18,
      mark: ({ tag, h, k }) =>
        tag === 'head' && h.f > 0.06 && h.u > -0.01 && h.z < 0.04 ? hex('fbf8f3') : k,
    }
  );

// -------------------------------------------------------------------- waders ----

const wader = (size, extra = {}) =>
  bird({
    size,
    pitch: 0.18,
    stand: 0.6,
    body: [0.225, 0.128, 0.118],
    neckBase: [0.14, 0.05],
    neck: [[0.225, 0.14]],
    neckR: [0.1, 0.066, 0.052],
    head: { at: [0.27, 0.235], r: [0.076, 0.06, 0.055], tilt: -0.03 },
    bill: {
      pts: [
        [0.06, -0.004],
        [0.13, -0.01],
        [0.2, -0.016],
      ],
      r: [0.0155, 0.0105, 0.0042],
      flat: 0.86,
    },
    eye: { f: 0.026, u: 0.011, z: 0.047, r: 0.0102 },
    wing: {
      pts: [
        [0.14, 0.02, 0.096],
        [-0.08, 0.025, 0.108],
        [-0.38, 0.05, 0.032],
      ],
      r: [0.066, 0.074, 0.015],
    },
    tail: {
      pts: [
        [-0.33, 0.03],
        [-0.42, 0.025],
      ],
      r: [0.04, 0.038, 0.032],
      flat: 0.36,
    },
    legs: {
      hip: [-0.02, -0.1],
      z: 0.042,
      r: 0.0088,
      thigh: 0.028,
      toe: 0.056,
      foot: 0.01,
      knee: -0.045,
    },
    ...extra,
  });

const whimbrel = () =>
  paint(
    wader(0.41, {
      bill: {
        pts: [
          [0.056, -0.002],
          [0.13, -0.004],
          [0.2, -0.022],
          [0.246, -0.054],
        ],
        r: [0.0155, 0.0112, 0.0085, 0.0038],
        flat: 0.84,
      },
    }),
    {
      back: '6e5a44',
      belly: 'f2ead8',
      breast: 'd9c8a8',
      crown: '42331f',
      face: 'c4b08c',
      throat: 'f2ead6',
      nape: 'a8926e',
      wing: '6a563f',
      wingEdge: 'cdb88f',
      primaries: '3a3026',
      tail: 'a89474',
      bill: '3c322c',
      leg: '8a94a0',
      bare: true,
      fine: 16,
      mark: ({ tag, l, h, p, s, k, top }) => {
        if (tag === 'head') {
          if (h.u > 0.046 && h.z < 0.01) return hex('e8dcc0');
          if (h.u > 0.02 && h.u < 0.036) return hex('efe4c8');
          if (Math.abs(h.u - 0.008) < 0.01) return hex('4a3a26');
        }
        if ((tag === 'neck' || tag === 'breast') && !top && streaks(l, p, s, 120, 0.25))
          return hex('604a34');
        if ((tag === 'wing' || (tag === 'body' && top)) && spots(p, s, 34, 0.68))
          return hex('d8c49c');
        if (tag === 'tail' && Math.sin(l.f * 150) > 0.2) return hex('5a4632');
        return k;
      },
    }
  );

const goldenPlover = () =>
  paint(
    wader(0.275, {
      pitch: 0.4,
      body: [0.225, 0.145, 0.132],
      neck: [[0.225, 0.11]],
      neckR: [0.125, 0.088, 0.072],
      head: { at: [0.27, 0.17], r: [0.092, 0.08, 0.074], tilt: 0 },
      bill: {
        pts: [
          [0.076, -0.006],
          [0.13, -0.012],
        ],
        r: [0.018, 0.006],
        flat: 0.86,
      },
      eye: { f: 0.034, u: 0.012, z: 0.06, r: 0.0165 },
    }),
    {
      back: '5c4e24',
      belly: '17151a',
      breast: '17151a',
      crown: '6a5a2a',
      face: '17151a',
      throat: '17151a',
      nape: '7a6a34',
      wing: '5e5026',
      wingEdge: 'f2cf4a',
      primaries: '3a3026',
      tail: '6a5a30',
      bill: '17151a',
      leg: '5c6066',
      mark: ({ tag, l, h, p, s, k, top }) => {
        if ((tag === 'wing' || (top && tag !== 'head')) && spots(p, s, 40, 0.52))
          return hex('f6cf3e');
        if (tag === 'head' && h.u > 0.028 && h.u < 0.05) return hex('faf6ea');
        if (
          (tag === 'neck' || tag === 'breast' || tag === 'body') &&
          !top &&
          l.u > -0.02 &&
          l.z > 0.07
        )
          return hex('faf6ea');
        return k;
      },
    }
  );

const avocet = () =>
  paint(
    wader(0.42, {
      stand: 0.7,
      neck: [[0.235, 0.16]],
      neckR: [0.09, 0.05, 0.042],
      head: { at: [0.262, 0.27], r: [0.066, 0.048, 0.044], tilt: -0.04 },
      // Turned up at the end, and there is no other like it.
      bill: {
        pts: [
          [0.05, -0.004],
          [0.13, -0.014],
          [0.2, -0.004],
          [0.25, 0.03],
        ],
        r: [0.0125, 0.008, 0.0055, 0.0025],
        flat: 0.84,
      },
      eye: { f: 0.024, u: 0.008, z: 0.037, r: 0.0088 },
    }),
    {
      back: 'fbf9f4',
      belly: 'fbf9f4',
      breast: 'fbf9f4',
      crown: '141318',
      face: 'fbf9f4',
      throat: 'fbf9f4',
      nape: '141318',
      wing: 'fbf9f4',
      primaries: '141318',
      tail: 'fbf9f4',
      bill: '141318',
      leg: '8fa4ba',
      bare: true,
      rough: 0.07,
      fine: 14,
      mark: ({ tag, l, h, k, n }) => {
        if (tag === 'head' && h.u > 0.012 && h.f < 0.05) return hex('141318');
        if (tag === 'neck' && n[0] < -0.35 && h.u > -0.1) return hex('141318');
        if (tag === 'wing' && ((l.u < 0.0 && l.f > -0.14) || (l.u > 0.06 && l.f > -0.2)))
          return hex('17161b');
        return k;
      },
    }
  );

const woodcock = () =>
  paint(
    wader(0.34, {
      pitch: 0.3,
      stand: 0.42,
      body: [0.255, 0.168, 0.155],
      neck: [[0.235, 0.11]],
      neckR: [0.145, 0.11, 0.09],
      head: { at: [0.285, 0.18], r: [0.098, 0.084, 0.076], tilt: -0.16 },
      bill: {
        pts: [
          [0.076, -0.006],
          [0.18, -0.02],
          [0.285, -0.03],
        ],
        r: [0.0205, 0.0125, 0.006],
        flat: 0.84,
      },
      // Set so far back that it sees behind itself.
      eye: { f: -0.004, u: 0.026, z: 0.064, r: 0.0165 },
      legs: {
        hip: [-0.02, -0.13],
        z: 0.055,
        r: 0.011,
        thigh: 0.044,
        toe: 0.07,
        foot: 0.02,
        knee: -0.02,
      },
    }),
    {
      back: '8c5a34',
      belly: 'd8b98c',
      breast: 'cfa878',
      crown: '241a14',
      face: 'c49a68',
      throat: 'e0c498',
      nape: '9a6a40',
      wing: '8a5834',
      wingEdge: 'cf9a5e',
      primaries: '4a3222',
      tail: '3a2a1e',
      bill: 'b08a72',
      leg: 'c49a84',
      rough: 0.16,
      mark: ({ tag, l, h, p, s, k, top }) => {
        const leaf = noise3((p[0] / s) * 14, (p[1] / s) * 22, (p[2] / s) * 22);
        if (under(tag, top) && Math.sin(l.f * 130 + leaf * 2) > 0.45) return hex('7a5636');
        if (tag === 'head' && h.u > 0.03)
          return Math.sin(h.f * 74) > 0.1 ? hex('241a14') : hex('dcb078');
        if ((tag === 'wing' || (tag === 'body' && top)) && leaf > 0.6) return hex('2c1d14');
        if ((tag === 'wing' || (tag === 'body' && top)) && leaf < 0.3) return hex('dcb888');
        return k;
      },
    }
  );

const littleTern = () =>
  paint(
    wader(0.23, {
      pitch: 0.1,
      stand: 0.4,
      body: [0.24, 0.105, 0.1],
      neck: [],
      neckBase: [0.15, 0.04],
      neckR: [0.094, 0.076],
      head: { at: [0.285, 0.1], r: [0.09, 0.07, 0.066], tilt: 0 },
      bill: {
        pts: [
          [0.074, -0.004],
          [0.14, -0.012],
          [0.2, -0.026],
        ],
        r: [0.0195, 0.013, 0.0035],
        flat: 0.76,
      },
      eye: { f: 0.032, u: 0.006, z: 0.055, r: 0.0115 },
      wing: {
        pts: [
          [0.15, 0.03, 0.086],
          [-0.12, 0.04, 0.094],
          [-0.46, 0.07, 0.046],
          [-0.72, 0.1, 0.014],
        ],
        r: [0.06, 0.062, 0.032, 0.008],
      },
      tail: {
        pts: [
          [-0.36, 0.02],
          [-0.6, 0.02],
        ],
        r: [0.036, 0.03, 0.012],
        flat: 0.36,
      },
      legs: {
        hip: [-0.02, -0.08],
        z: 0.04,
        r: 0.0095,
        thigh: 0.024,
        toe: 0.05,
        foot: 0.01,
        knee: -0.01,
      },
    }),
    {
      back: 'b4bec8',
      belly: 'fcfaf6',
      breast: 'fcfaf6',
      crown: '131218',
      face: 'fcfaf6',
      throat: 'fcfaf6',
      nape: '131218',
      wing: 'b2bcc6',
      wingEdge: 'c4ccd4',
      primaries: '3a3e46',
      tail: 'f6f4f0',
      bill: 'f6c02c',
      leg: 'f0942c',
      rough: 0.07,
      mark: ({ tag, h, k }) => {
        if (tag === 'bill' && h.f > 0.17) return hex('17161a');
        if (tag === 'head' && h.f > 0.052 && h.u > 0.016) return hex('fcfaf6');
        if (
          tag === 'head' &&
          ((h.u > 0.022 && h.f <= 0.052) || (Math.abs(h.u - 0.006) < 0.01 && h.f > 0.0))
        )
          return hex('131218');
        return k;
      },
    }
  );

const purpleHeron = () => {
  const s = 0.82;
  const c = tall(s, {
    neck: [
      [0.25, 0.12],
      [0.16, 0.26],
      [0.235, 0.4],
    ],
    neckR: [0.062, 0.038, 0.03, 0.026, 0.024],
    head: { at: [0.31, 0.47], r: [0.058, 0.031, 0.027], tilt: 0.02 },
    bill: {
      pts: [
        [0.046, 0.0],
        [0.11, -0.003],
        [0.195, -0.008],
      ],
      r: [0.0155, 0.0112, 0.003],
      flat: 0.76,
    },
    eye: { f: 0.028, u: 0.006, z: 0.0225, r: 0.006 },
  });
  return paint(c, {
    back: '6a5a66',
    belly: '7a2c24',
    breast: '94402c',
    crown: '15141a',
    face: 'd0854a',
    throat: 'f2e2c8',
    nape: 'c46c38',
    wing: '6c6674',
    wingEdge: 'a0604c',
    primaries: '2c2a34',
    tail: '4a4652',
    bill: 'e0b03c',
    eye: 'f4d23c',
    bare: true,
    leg: 'c08a3c',
    fine: 14,
    mark: ({ tag, l, h, k, n }) => {
      if (tag === 'head' && (h.u > 0.012 || Math.abs(h.u + 0.012) < 0.004)) return hex('15141a');
      if (tag === 'neck' && l.z > 0.014 && l.z < 0.02 && n[0] > -0.4) return hex('15141a');
      if (tag === 'neck' && n[0] > 0.5 && l.z < 0.01) return hex('f2e2c8');
      if (tag === 'thigh') return hex('8c3224');
      return k;
    },
  });
};

// ----------------------------------------------------- ducks, goose and grebe ----

const duck = (size, extra = {}) =>
  bird({
    size,
    pitch: 0.12,
    stand: 0.3,
    body: [0.29, 0.15, 0.158],
    neckBase: [0.17, 0.06],
    neck: [[0.255, 0.16]],
    neckR: [0.12, 0.074, 0.066],
    head: { at: [0.29, 0.25], r: [0.092, 0.076, 0.066], tilt: 0 },
    bill: {
      pts: [
        [0.076, -0.012],
        [0.125, -0.026],
        [0.176, -0.034],
      ],
      r: [0.03, 0.0235, 0.018],
      flat: 1.35,
    },
    eye: { f: 0.028, u: 0.014, z: 0.055, r: 0.0115 },
    wing: {
      pts: [
        [0.15, 0.04, 0.128],
        [-0.1, 0.05, 0.146],
        [-0.36, 0.09, 0.05],
      ],
      r: [0.082, 0.09, 0.018],
    },
    tail: {
      pts: [
        [-0.36, 0.05],
        [-0.47, 0.085],
      ],
      r: [0.056, 0.046, 0.014],
      flat: 0.45,
    },
    legs: {
      hip: [-0.02, -0.11],
      z: 0.06,
      r: 0.0135,
      thigh: 0.04,
      toe: 0.075,
      foot: 0.03,
      knee: -0.01,
    },
    ...extra,
  });

const teal = () =>
  paint(duck(0.35), {
    back: '9a9c9e',
    belly: 'f4f0e6',
    breast: 'e6d0ac',
    vent: 'f0d886',
    crown: '9a4a26',
    face: '9c4c28',
    throat: '944624',
    nape: '94461f',
    wing: '9c9ea0',
    primaries: '4c4640',
    tail: '5a544c',
    bill: '1c1c20',
    leg: '6a6c70',
    fine: 16,
    mark: ({ tag, l, h, p, s, k, top }) => {
      // A green comma through the eye, piped in cream.
      const d = Math.abs(h.u - 0.012 + Math.max(0, -h.f) * 0.32);
      if ((tag === 'head' || tag === 'neck') && h.f < 0.055 && h.u > -0.06) {
        if (d < 0.026) return hex('1f7a4a');
        if (d < 0.033) return hex('ecd8a0');
      }
      if (tag === 'breast' && !top && spots(p, s, 44, 0.62)) return hex('3a2c22');
      if (tag === 'wing' && l.f < -0.12 && l.f > -0.22 && l.u < 0.06) return hex('1f9a58');
      if (tag === 'wing' && l.u > 0.085) return hex('f6f2ea');
      return k;
    },
  });

const goldeneye = () =>
  paint(
    duck(0.44, {
      head: { at: [0.285, 0.25], r: [0.098, 0.1, 0.078], tilt: 0 },
      neckR: [0.12, 0.08, 0.07],
      bill: {
        pts: [
          [0.084, -0.02],
          [0.12, -0.032],
          [0.152, -0.042],
        ],
        r: [0.03, 0.022, 0.014],
        flat: 1.15,
      },
    }),
    {
      back: '141318',
      belly: 'fbf9f4',
      breast: 'fbf9f4',
      crown: '1a4a38',
      face: '1c4c3a',
      throat: '17382e',
      nape: '17382e',
      wing: 'f7f5f0',
      primaries: '17161b',
      tail: '3a3a40',
      bill: '1c1b20',
      eye: 'fbdc34',
      leg: 'f0a43a',
      rough: 0.08,
      fine: 15,
      mark: ({ tag, l, h, k }) => {
        if (tag === 'head' && Math.hypot(h.f - 0.062, h.u + 0.022) < 0.021) return hex('fbf9f4');
        if (tag === 'neck' && h.u < -0.09) return hex('fbf9f4');
        if (tag === 'wing' && Math.sin(l.u * 70) > 0.6) return hex('17161b');
        return k;
      },
    }
  );

const scoter = () =>
  paint(duck(0.47), {
    back: '15141a',
    belly: '1b1a20',
    breast: '17161c',
    crown: '131218',
    face: '141319',
    wing: '18171d',
    wingEdge: '2a2932',
    primaries: '24222a',
    tail: '131218',
    bill: '1a191d',
    leg: '2a282c',
    rough: 0.2,
    fine: 15,
    mark: ({ tag, h, k }) =>
      tag === 'bill' && h.f < 0.135 && h.u > -0.03 && h.z < 0.022 ? hex('f4b428') : k,
  });

const ruddyShelduck = () =>
  paint(
    duck(0.62, {
      pitch: 0.2,
      stand: 0.46,
      neck: [
        [0.25, 0.17],
        [0.27, 0.26],
      ],
      neckR: [0.115, 0.07, 0.056, 0.054],
      head: { at: [0.3, 0.335], r: [0.075, 0.062, 0.054], tilt: 0 },
      eye: { f: 0.024, u: 0.01, z: 0.045, r: 0.0088 },
      bill: {
        pts: [
          [0.062, -0.008],
          [0.1, -0.016],
          [0.136, -0.022],
        ],
        r: [0.023, 0.0175, 0.0135],
        flat: 1.25,
      },
    }),
    {
      back: 'd8782c',
      belly: 'd4742c',
      breast: 'dc7e2e',
      crown: 'f2dcb4',
      face: 'f0d8ac',
      throat: 'eccb94',
      nape: 'e6b06c',
      wing: 'da7c30',
      wingEdge: 'e8964a',
      primaries: '17161b',
      tail: '17161b',
      bill: '1a191d',
      leg: '1d1b1f',
      fine: 13,
      mark: ({ tag, l, h, k }) => {
        if (tag === 'neck' && h.u < -0.115 && h.u > -0.135) return hex('17161b');
        if (tag === 'wing' && l.f < -0.12 && l.f > -0.2 && l.u < 0.06) return hex('1f7a52');
        return k;
      },
    }
  );

const greylag = () =>
  paint(
    duck(0.8, {
      pitch: 0.16,
      stand: 0.46,
      body: [0.27, 0.142, 0.142],
      neck: [
        [0.235, 0.19],
        [0.235, 0.32],
      ],
      neckR: [0.11, 0.062, 0.05, 0.046],
      head: { at: [0.272, 0.41], r: [0.068, 0.052, 0.045], tilt: -0.02 },
      eye: { f: 0.02, u: 0.01, z: 0.038, r: 0.0068 },
      bill: {
        pts: [
          [0.054, -0.006],
          [0.09, -0.014],
          [0.124, -0.024],
        ],
        r: [0.026, 0.021, 0.012],
        flat: 0.9,
      },
    }),
    {
      back: '8a7e6e',
      belly: 'cfc6b8',
      breast: 'b4a898',
      vent: 'faf8f2',
      rump: 'aab0b4',
      crown: '94836c',
      face: '9a8a74',
      throat: 'a49680',
      nape: '8f7e68',
      wing: '8c7f6e',
      wingEdge: 'd6ccba',
      primaries: '3c3630',
      tail: '55504a',
      bill: 'ec9048',
      leg: 'e08c84',
      fine: 11,
      mark: ({ tag, l, h, k, top }) => {
        if (tag === 'neck' && Math.sin(h.u * 60 + l.z * 130) > 0.72) return hex('7a6a56');
        if (tag === 'body' && !top && l.z > 0.08 && Math.sin(l.f * 70) > 0.6) return hex('8a7c6a');
        return k;
      },
    }
  );

const littleGrebe = () =>
  paint(
    duck(0.26, {
      body: [0.28, 0.17, 0.168],
      neckR: [0.13, 0.086, 0.076],
      head: { at: [0.275, 0.235], r: [0.092, 0.076, 0.07], tilt: 0 },
      bill: {
        pts: [
          [0.074, -0.006],
          [0.11, -0.01],
          [0.15, -0.014],
        ],
        r: [0.02, 0.0145, 0.004],
        flat: 0.8,
      },
      tail: {
        pts: [
          [-0.33, 0.04],
          [-0.38, 0.05],
        ],
        r: [0.07, 0.06, 0.03],
        flat: 0.8,
      },
    }),
    {
      back: '3c2c22',
      belly: '8a6c50',
      breast: '6a3a28',
      vent: 'c8b498',
      crown: '1a1518',
      face: '8c2c1c',
      throat: '94301c',
      nape: '221a1a',
      wing: '453428',
      wingEdge: '604a38',
      primaries: '2c221c',
      tail: 'c0a888',
      bill: '1b181b',
      eye: '8a3a22',
      leg: '4a5048',
      mark: ({ tag, h, k }) => {
        if (tag === 'bill' && h.f < 0.088) return hex('f4ec7a');
        if (tag === 'head' && h.u > 0.03) return hex('1a1518');
        return k;
      },
    }
  );

export const RARE = {
  'Corvus frugilegus': rook,
  'Glaucidium passerinum': pygmyOwl,
  'Asio otus': longEaredOwl,
  'Aegolius funereus': tengmalmsOwl,
  'Zapornia parva': () => crake(false),
  'Porzana porzana': () => crake(true),
  'Numenius phaeopus': whimbrel,
  'Fulica atra': coot,
  'Recurvirostra avosetta': avocet,
  'Anser anser': greylag,
  'Scolopax rusticola': woodcock,
  'Gallinula chloropus': moorhen,
  'Bucephala clangula': goldeneye,
  'Tachybaptus ruficollis': littleGrebe,
  'Ardea purpurea': purpleHeron,
  'Melanitta nigra': scoter,
  'Pluvialis apricaria': goldenPlover,
  'Rallus aquaticus': waterRail,
  'Anas crecca': teal,
  'Sternula albifrons': littleTern,
  'Tadorna ferruginea': ruddyShelduck,
  'Luscinia megarhynchos': southernNightingale,
  'Turdus pilaris': fieldfare,
  'Turdus iliacus': redwing,
  'Passer montanus': () => sparrow(true),
  'Passer domesticus': () => sparrow(false),
  'Coloeus monedula': jackdaw,
  'Dryobates minor': lesserPecker,
  'Anthus trivialis': () => pipit(true),
  'Anthus pratensis': () => pipit(false),
  'Eremophila alpestris': shoreLark,
  'Lullula arborea': woodLark,
  'Ficedula albicollis': collaredFlycatcher,
  'Riparia riparia': sandMartin,
  'Ptyonoprogne rupestris': cragMartin,
  'Locustella luscinioides': () => grassWarbler(false),
  'Locustella naevia': () => grassWarbler(true),
  'Motacilla citreola': citrineWagtail,
  'Motacilla alba': whiteWagtail,
  'Bombycilla garrulus': waxwing,
  'Carpodacus erythrinus': rosefinch,
  'Emberiza cirlus': cirlBunting,
  'Emberiza hortulana': ortolan,
  'Sylvia atricapilla': blackcap,
  'Curruca nisoria': barredWarbler,
  'Curruca communis': commonWhitethroat,
  'Spilopelia senegalensis': laughingDove,
  'Phylloscopus sibilatrix': woodWarbler,
  'Remiz pendulinus': pendulineTit,
  'Prunella modularis': dunnock,
  'Loxia curvirostra': crossbill,
  'Pyrrhula pyrrhula': bullfinch,
  'Linaria flavirostris': twite,
  'Perdix perdix': greyPartridge,
  'Fringilla montifringilla': brambling,
  'Saxicola rubicola': stonechat,
};

/** Fewer dabs than the leads: they are met one at a time, and never fill a wall. */
export const RARE_POSE = Object.fromEntries(
  Object.keys(RARE).map(name => [
    name,
    {
      dabs: 2300,
      ...(/^(Glaucidium|Asio|Aegolius) /.test(name) && { yaw: -1.08 }),
      ...(/^Dryobates /.test(name) && { yaw: 0.12 }),
    },
  ])
);
