/**
 * Birds on their feet and on the wing. How each is built and coloured is known already,
 * for the flocks; here the same numbers make a body with a bill, folded wings and toes.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { Species } from '../data';
import { buildOf, type Look } from '../plumage';
import { closeLook } from './hues';
import { ink, over, step, mottle, type Ink } from './ink';
import type { Horn, Plan, Leafage } from './rig';
import { surface, type P3, type Paint, type Piece, type Place } from './sculpt';

const PART = { back: 0, breast: 1, neck: 2, head: 3, wing: 4, tail: 5, thigh: 6, crest: 7 };
export const FOWL = {
  body: 0,
  neck: 1,
  head: 2,
  tail: 3,
  wingL: 4,
  wingR: 5,
  thighL: 6,
  shinL: 7,
  thighR: 8,
  shinR: 9,
  jaw: 10,
};

interface Stand {
  /** Lean of the body from level, degrees. */
  tilt: number;
  /** Leg under the body, neck, both in half wingspans as the rest of the build is. */
  leg: number;
  neck: number;
  plump: number;
  /** Length of the body in its own thicknesses. */
  long: number;
  bill?: 'cone' | 'hook' | 'down' | 'flat';
  /** Thickness of the bill to its length. */
  thick?: number;
}
const s = (
  tilt: number,
  leg: number,
  neck: number,
  plump: number,
  long: number,
  bill?: Stand['bill'],
  thick?: number
): Stand => ({ tilt, leg, neck, plump, long, bill, thick });
const STAND: Record<string, Stand> = {
  finch: s(40, 0.15, 0.02, 1.72, 1.75, 'cone', 0.5),
  songbird: s(40, 0.19, 0.02, 1.62, 1.7, undefined, 0.24),
  thrush: s(30, 0.18, 0.05, 1.5, 1.9, undefined, 0.22),
  wagtail: s(18, 0.25, 0.05, 1.6, 1.95, undefined, 0.2),
  swallow: s(32, 0.05, 0, 1.6, 2.1, undefined, 0.5),
  martin: s(34, 0.05, 0, 1.65, 1.9, undefined, 0.5),
  beeEater: s(46, 0.05, 0.03, 1.5, 2.1, 'down', 0.13),
  dove: s(26, 0.1, 0.1, 1.55, 1.95, undefined, 0.24),
  raptor: s(56, 0.12, 0.05, 1.5, 1.9, 'hook', 0.5),
  owl: s(68, 0.09, 0, 1.55, 1.6, 'hook', 0.5),
  heron: s(36, 0.42, 0.42, 1.42, 2.05, undefined, 0.13),
  crane: s(16, 0.42, 0.42, 1.55, 2.1, undefined, 0.14),
  goose: s(8, 0.13, 0.36, 1.5, 2.1, 'flat', 0.3),
  duck: s(4, 0.07, 0.13, 1.5, 2.1, 'flat', 0.3),
  crow: s(26, 0.15, 0.07, 1.6, 2, undefined, 0.26),
  magpie: s(20, 0.2, 0.06, 1.55, 1.8, undefined, 0.26),
  jay: s(30, 0.17, 0.05, 1.6, 1.8, undefined, 0.3),
  woodpecker: s(62, 0.08, 0.06, 1.6, 1.9, undefined, 0.18),
  wader: s(12, 0.24, 0.13, 1.45, 1.9, undefined, 0.09),
  tern: s(8, 0.06, 0.04, 1.6, 2.1, undefined, 0.16),
  gamebird: s(18, 0.19, 0.15, 1.3, 1.95, 'cone', 0.45),
  rail: s(12, 0.22, 0.1, 1.3, 1.75, undefined, 0.3),
  nightjar: s(3, 0.015, 0, 1.9, 2.2, undefined, 0.5),
  cuckoo: s(14, 0.06, 0.05, 1.7, 2.2, undefined, 0.26),
  hoopoe: s(28, 0.1, 0.09, 1.55, 1.95, 'down', 0.09),
};
/** Where one of a family stands in a way of its own. */
const OWN_STAND: Record<string, Partial<Stand>> = {
  // Squat, and in a thick loose collar.
  'Botaurus stellaris': { tilt: 34, leg: 0.2, neck: 0.26, plump: 1.45 },
  'Nycticorax nycticorax': { tilt: 40, leg: 0.2, neck: 0.12, plump: 1.5 },
  // On stilts, with a bill as fine as an awl.
  'Recurvirostra avosetta': { leg: 0.36, neck: 0.2, thick: 0.05 },
  'Numenius arquata': { leg: 0.27, neck: 0.17, thick: 0.055 },
  // Half a goose, but a duck's neck.
  'Tadorna ferruginea': { neck: 0.17 },
};
const COLLARED = new Set(['Botaurus stellaris', 'Nycticorax nycticorax']);
/** Known from afar by the colour of the whole head; close to, only a cap or a nape has it. */
const CAPPED = new Set(['Dryocopus martius', 'Dendrocoptes medius', 'Recurvirostra avosetta']);

/** What only some of them wear, laid over the common colours. */
type Trim = (
  p: Place & { u: number; v: number; back: number },
  o: Ink,
  head: { x: number; y: number; r: number }
) => void;
const [BLACK, WHITE, RED, YELLOW, BONE] = [
  '#17151a',
  '#f6f1e6',
  '#c8281e',
  '#f0c020',
  '#d8cdb8',
].map(ink);
/** The head, up to a firm edge: half a cap would be a grey one. */
const face = (p: Place) => step(0.12, 0.5, p.of[PART.head]);
const cap =
  (hue: Ink): Trim =>
  (p, o, h) =>
    over(o, hue, face(p) * step(h.y + h.r * 0.1, h.y + h.r * 0.3, p.y));
const cheek =
  (hue: Ink): Trim =>
  (p, o, h) =>
    over(
      o,
      hue,
      face(p) * step(0.75, 0.5, Math.hypot(p.x - h.x + h.r * 0.12, p.y - h.y + h.r * 0.28) / h.r)
    );
const mask =
  (hue: Ink): Trim =>
  (p, o, h) =>
    over(
      o,
      hue,
      face(p) *
        step(0.36, 0.2, Math.abs(p.y - h.y - h.r * 0.12) / h.r) *
        step(-0.5, -0.2, (p.x - h.x) / h.r)
    );
const bib =
  (hue: Ink, low = 0.5): Trim =>
  (p, o, h) =>
    over(
      o,
      hue,
      (face(p) + p.of[PART.neck] + p.of[PART.breast]) *
        step(-0.1, 0.35, p.nx - p.ny * 0.4) *
        step(h.y - h.r * 0.2, h.y - h.r * 0.45, p.y) *
        step(h.y - h.r * (low + 1.15), h.y - h.r * (low + 0.85), p.y)
    );
const nape =
  (hue: Ink): Trim =>
  (p, o, h) =>
    over(
      o,
      hue,
      face(p) * step(-0.45, -0.65, (p.x - h.x) / h.r) * step(-0.3, 0, (p.y - h.y) / h.r)
    );
/** From the bill back under the cheek. */
const moustache: Trim = (p, o, h) =>
  over(
    o,
    BLACK,
    (face(p) + p.of[PART.neck]) *
      step(
        0.16,
        0.08,
        Math.abs(p.y - h.y + h.r * (0.62 + 0.25 * step(0.6, -0.8, (p.x - h.x) / h.r))) / h.r
      ) *
      step(0.9, 0.7, (p.x - h.x) / h.r)
  );
const spots =
  (hue: Ink, fine = 1): Trim =>
  (p, o, h) =>
    over(
      o,
      hue,
      step(
        0.25,
        0.5,
        mottle((p.x * 5.2 * fine) / h.r, (p.y * 3.4 * fine) / h.r, (p.z * 5.2 * fine) / h.r)
      ) *
        step(0.2, -0.3, p.back) *
        (p.of[PART.breast] + p.of[PART.back] * 0.6) *
        0.75
    );
const TRIM: Record<string, Trim[]> = {
  'Parus major': [
    cap(BLACK),
    bib(BLACK, 0.9),
    cheek(WHITE),
    nape(BLACK),
    (p, o, h) =>
      over(
        o,
        BLACK,
        step(0.2, 0.1, Math.abs(p.z) / h.r) *
          step(0.1, -0.4, p.back) *
          (p.of[PART.breast] + p.of[PART.back])
      ),
  ],
  'Cyanistes caeruleus': [cheek(WHITE), mask(BLACK)],
  'Carduelis carduelis': [
    cap(BLACK),
    (p, o, h) =>
      over(
        o,
        BLACK,
        face(p) *
          step(0.34, 0.2, Math.abs(p.x - h.x + h.r * 0.45) / h.r) *
          step(-0.75, -0.5, (p.y - h.y) / h.r)
      ),
    (p, o, h) =>
      over(
        o,
        RED,
        face(p) * step(0.42, 0.6, (p.x - h.x) / h.r) * step(0.9, 0.7, Math.abs(p.y - h.y) / h.r)
      ),
  ],
  'Hirundo rustica': [
    (p, o, h) =>
      over(
        o,
        ink('#1a2140'),
        (p.of[PART.breast] + p.of[PART.neck]) *
          step(0.3, 0.12, Math.abs(p.y - h.y + h.r * 2) / h.r) *
          step(0.1, 0.4, p.nx)
      ),
    (p, o, h) =>
      over(
        o,
        ink('#93381f'),
        face(p) * step(0.5, 0.7, (p.x - h.x) / h.r) * step(0.05, 0.25, Math.abs(p.y - h.y) / h.r)
      ),
  ],
  'Merops apiaster': [
    mask(BLACK),
    bib(YELLOW, 0.7),
    (p, o, h) =>
      over(
        o,
        BLACK,
        0.9 *
          (p.of[PART.neck] + p.of[PART.breast]) *
          step(0.2, 0.1, Math.abs(p.y - h.y + h.r * 1.75) / h.r) *
          step(0, 0.3, p.nx)
      ),
  ],
  'Oriolus oriolus': [mask(BLACK), (p, o) => over(o, BLACK, p.of[PART.wing] * 0.96)],
  'Phasianus colchicus': [
    (p, o, h) =>
      over(
        o,
        RED,
        face(p) * step(0.62, 0.45, Math.hypot(p.x - h.x - h.r * 0.25, p.y - h.y - h.r * 0.05) / h.r)
      ),
    (p, o, h) =>
      over(
        o,
        WHITE,
        (p.of[PART.neck] + face(p)) * step(0.34, 0.2, Math.abs(p.y - h.y + h.r * 1.75) / h.r)
      ),
    (p, o, h) =>
      over(
        o,
        BLACK,
        0.8 *
          step(0.3, 0.55, mottle((p.x * 3) / h.r, (p.y * 3) / h.r, (p.z * 3) / h.r)) *
          (p.of[PART.breast] + p.of[PART.back])
      ),
    (p, o, h) =>
      over(o, BLACK, 0.75 * step(0.55, 0.9, Math.sin((p.x * 4.4) / h.r)) * p.of[PART.tail]),
  ],
  'Lanius collurio': [mask(BLACK)],
  'Phoenicurus phoenicurus': [
    bib(BLACK, 0.6),
    mask(BLACK),
    (p, o, h) =>
      over(
        o,
        WHITE,
        face(p) * step(0.25, 0.4, (p.y - h.y) / h.r) * step(0.35, 0.55, (p.x - h.x) / h.r)
      ),
  ],
  'Saxicola rubicola': [
    (p, o, h) =>
      over(o, WHITE, p.of[PART.neck] * step(0.5, 0.2, Math.abs(p.y - h.y + h.r * 1.1) / h.r) * 0.9),
  ],
  'Motacilla alba': [
    bib(BLACK, 1.3),
    (p, o, h) => over(o, WHITE, face(p) * step(-0.1, 0.25, (p.x - h.x) / h.r)),
  ],
  'Turdus philomelos': [spots(ink('#5c4128'))],
  'Turdus iliacus': [spots(ink('#5c4128'))],
  'Turdus pilaris': [spots(ink('#3c2c24'))],
  'Muscicapa striata': [spots(ink('#8e8175'), 1.4)],
  'Ficedula albicollis': [cap(BLACK), (p, o) => over(o, WHITE, p.of[PART.neck])],
  'Passer montanus': [
    cheek(WHITE),
    bib(BLACK, 0.05),
    (p, o, h) =>
      over(
        o,
        BLACK,
        face(p) * step(0.24, 0.15, Math.hypot(p.x - h.x + h.r * 0.2, p.y - h.y + h.r * 0.3) / h.r)
      ),
  ],
  'Passer domesticus': [bib(BLACK, 0.3)],
  'Pyrrhula pyrrhula': [cap(BLACK)],
  'Sylvia atricapilla': [cap(BLACK)],
  'Remiz pendulinus': [mask(BLACK)],
  'Aegithalos caudatus': [
    (p, o, h) =>
      over(
        o,
        BLACK,
        face(p) * step(0.3, 0.2, Math.abs(Math.abs(p.z) / h.r - 0.5)) * step(0, 0.3, p.ny)
      ),
  ],
  'Ciconia ciconia': [(p, o) => over(o, BLACK, p.of[PART.wing] * step(0.35, 0.6, p.along))],
  'Pica pica': [
    (p, o, h) =>
      over(
        o,
        BLACK,
        (face(p) + p.of[PART.neck] + p.of[PART.breast] * step(h.y - h.r * 3, h.y - h.r * 2, p.y)) *
          0.96
      ),
  ],
  'Garrulus glandarius': [
    (p, o, h) =>
      over(
        o,
        BLACK,
        face(p) *
          step(0.2, 0.12, Math.abs(p.y - h.y + h.r * 0.45 + (p.x - h.x) * 0.3) / h.r) *
          step(0, 0.2, (p.x - h.x) / h.r)
      ),
  ],
  'Grus grus': [
    (p, o, h) =>
      over(
        o,
        WHITE,
        (face(p) + p.of[PART.neck]) *
          step(0.4, 0.75, Math.abs(p.z) / h.r) *
          step(-0.1, -0.4, (p.x - h.x) / h.r)
      ),
    (p, o, h) => over(o, RED, face(p) * step(0.75, 0.95, (p.y - h.y) / h.r)),
  ],
  // A cap, and a black line down each side of a rusty neck.
  'Ardea purpurea': [
    cap(BLACK),
    (p, o) => over(o, BLACK, p.of[PART.neck] * step(0.78, 0.92, Math.abs(p.nz))),
  ],
  // Streaked down the front like the reeds it stands among.
  'Botaurus stellaris': [
    cap(BLACK),
    (p, o, h) =>
      over(
        o,
        ink('#5a3315'),
        (p.of[PART.neck] + p.of[PART.breast] * 0.8) *
          0.75 *
          step(0.35, 0.8, Math.sin((p.z * 11) / h.r + mottle(p.x * 40, p.y * 26, p.z * 40) * 2)) *
          step(0.5, 0.1, p.back)
      ),
  ],
  // Gold behind the white heart of the face, finely peppered.
  'Tyto alba': [
    (p, o, h) => {
      const behind =
        face(p) * step(0.46, 0.28, (p.x - h.x) / h.r) + p.of[PART.neck] * step(0, 0.4, p.back);
      over(o, ink('#d79a4c'), behind);
      const n = mottle((p.x * 9) / h.r, (p.y * 9) / h.r, (p.z * 9) / h.r);
      over(o, ink('#8d8378'), behind * 0.55 * step(0.1, 0.6, n));
      over(o, BLACK, 0.6 * step(0.72, 0.86, n) * (behind + p.of[PART.breast] * 0.7));
    },
  ],
  'Ardea cinerea': [
    (p, o) => over(o, WHITE, face(p) + p.of[PART.neck] * 0.7),
    (p, o, h) =>
      over(
        o,
        BLACK,
        face(p) * step(0.2, 0.4, (p.y - h.y) / h.r) * step(0.4, 0.1, (p.x - h.x) / h.r)
      ),
  ],
  'Nycticorax nycticorax': [
    cap(BLACK),
    (p, o) => over(o, WHITE, p.of[PART.neck] * step(0, 0.4, p.nx)),
  ],
  'Streptopelia decaocto': [
    (p, o, h) =>
      over(
        o,
        BLACK,
        p.of[PART.neck] *
          step(0.16, 0.1, Math.abs(p.y - h.y + h.r * 1.5) / h.r) *
          step(0.1, -0.2, p.nx)
      ),
  ],
  'Streptopelia turtur': [
    (p, o, h) =>
      over(
        o,
        BLACK,
        0.8 *
          step(0.3, 0.6, Math.sin((p.x * 5) / h.r) * Math.sin((p.z * 5) / h.r + 1)) *
          p.of[PART.wing] *
          step(0.6, 0.3, p.along)
      ),
  ],
  'Columba palumbus': [
    (p, o, h) =>
      over(
        o,
        WHITE,
        p.of[PART.neck] *
          step(0.4, 0.2, Math.abs(p.y - h.y + h.r * 1.4) / h.r) *
          step(0.5, 0.8, Math.abs(p.nz))
      ),
  ],
  'Sternula albifrons': [cap(BLACK)],
  'Fulica atra': [
    (p, o, h) =>
      over(
        o,
        WHITE,
        face(p) * step(0.55, 0.8, (p.x - h.x) / h.r) * step(-0.3, 0, (p.y - h.y) / h.r)
      ),
  ],
  'Dendrocopos major': [
    cap(BLACK),
    cheek(WHITE),
    moustache,
    nape(RED),
    (p, o) =>
      over(
        o,
        RED,
        (p.of[PART.breast] + p.of[PART.back] + p.of[PART.thigh]) *
          step(-0.25, -0.5, p.u) *
          step(0.1, -0.3, p.back)
      ),
  ],
  'Dendrocopos syriacus': [cap(BLACK), cheek(WHITE), moustache, nape(RED)],
  'Dendrocoptes medius': [cheek(WHITE), moustache, cap(RED)],
  'Dryobates minor': [cheek(WHITE), moustache, cap(RED)],
  'Dryocopus martius': [cap(RED)],
  'Recurvirostra avosetta': [cap(BLACK), nape(BLACK)],
  'Hieraaetus pennatus': [],
};
const EYES: Record<string, string> = {
  owl: '#f0a51e',
  raptor: '#c98a2a',
  heron: '#e8c23a',
  dove: '#c0502a',
};
const DARK_EYED = new Set(['Strix aluco', 'Tyto alba']);
/** Eyes that are known by their colour, and the bare rings some have round them. */
const IRIS: Record<string, string> = {
  'Coloeus monedula': '#d5dde0',
  'Curruca nisoria': '#e8c33a',
  'Garrulus glandarius': '#9fc3d8',
  'Bucephala clangula': '#ecc62e',
  'Dryocopus martius': '#e6dcc0',
  'Nycticorax nycticorax': '#c0261c',
  'Tachybaptus ruficollis': '#7a2a18',
  'Fulica atra': '#a01e16',
  'Cuculus canorus': '#dba93a',
};
const RINGS: Record<string, string> = {
  'Turdus merula': '#e39a22',
  'Cuculus canorus': '#e0b32c',
  'Streptopelia turtur': '#b0524a',
  'Curruca communis': '#e9e4d8',
  'Upupa epops': '#caa27a',
};

const BILLS: Record<string, string> = {
  'Tyto alba': '#d8cbb6',
  'Ardea purpurea': '#c79a45',
  'Botaurus stellaris': '#a9a45c',
};

export interface Fowl {
  look: Look;
  family: string;
  /** Half a wingspan, m. */
  half: number;
  /** Height of the middle of the body over the toes. */
  height: number;
  /** Where the bill ends, and how big the head is. */
  bill: P3;
  head: P3;
  headR: number;
  girth: number;
  plan: Plan;
}

export function fowl(species: Pick<Species, 'sci'>, flying: boolean): Fowl {
  const look = closeLook(species);
  const family = buildOf(species);
  const st = { ...(STAND[family] ?? STAND.songbird), ...OWN_STAND[species.sci] };
  const b = look.build;
  const half = look.span / 200;
  const g = b.girth * half * st.plump;
  const long = g * st.long;
  const headR =
    b.head *
    half *
    (family === 'owl' ? 1.12 : family === 'crane' ? 1 : family === 'heron' ? 0.84 : 1.08);
  const tilt = flying ? 0.06 : (st.tilt * Math.PI) / 180;
  const leg = st.leg * half;
  const height = flying ? 0 : leg + g * (0.86 + 0.25 * Math.sin(tilt));
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  /** Along the body from its middle, towards the back, and across. */
  const on = (u: number, v: number, z = 0): P3 => [
    u * cos - v * sin,
    height + u * sin + v * cos,
    z,
  ];

  const reach = (flying ? Math.min(b.neck, 0.5) : st.neck) * half;
  const throat = on(long * 0.62, g * 0.16);
  /** A bare long neck, thin as a wrist. */
  const slim = !flying && (family === 'heron' || family === 'crane') && !COLLARED.has(species.sci);
  // A long neck goes up in an S; a short one is only where the head goes on.
  const crook: P3 = flying
    ? on(long * 0.62 + reach * 0.5, g * 0.12)
    : [throat[0] + reach * (slim ? 0.02 : 0.16), throat[1] + reach * (slim ? 0.6 : 0.5), 0];
  /** The lower turn of it, forward over the breast. */
  const bend: P3 = [throat[0] + reach * 0.15, throat[1] + reach * 0.2, 0];
  const nape: P3 = flying
    ? on(long * 0.62 + reach + headR * 0.75, g * 0.18)
    : [
        throat[0] + reach * 0.3 + headR * 0.62,
        throat[1] + reach * 0.96 + headR * (family === 'owl' ? 0.75 : 0.62),
        0,
      ];
  const head: P3 = nape;
  const rump = on(-long * 0.86, g * 0.1);
  const wingAt = (z: number) => on(long * 0.46, g * 0.34, z * g * 0.8);
  const hip = (z: number) => on(-long * 0.16, -g * 0.62, z * g * 0.42);
  const footX = flying ? 0 : on(long * 0.12, 0)[0];
  const foot = (z: number): P3 => [
    footX,
    0,
    z * g * (family === 'owl' || family === 'raptor' ? 0.42 : 0.4),
  ];
  const ankle = (z: number): P3 => {
    const [h, f] = [hip(z), foot(z)];
    return [Math.min(h[0], f[0]) - leg * 0.26, f[1] + (h[1] - f[1]) * 0.46, f[2]];
  };
  const joints = [
    { name: 'body', parent: -1, at: on(0, 0) },
    { name: 'neck', parent: 0, at: throat },
    { name: 'head', parent: 1, at: head },
    { name: 'tail', parent: 0, at: rump },
    { name: 'wingL', parent: 0, at: wingAt(1) },
    { name: 'wingR', parent: 0, at: wingAt(-1) },
    { name: 'thighL', parent: 0, at: hip(1) },
    { name: 'shinL', parent: 6, at: ankle(1) },
    { name: 'thighR', parent: 0, at: hip(-1) },
    { name: 'shinR', parent: 8, at: ankle(-1) },
    { name: 'jaw', parent: 2, at: head },
  ];
  const soft = g * 0.32;
  const collar = COLLARED.has(species.sci) && !flying ? 0.7 : 0.42;
  const fluff = g * 0.07;
  const lie: P3 = [-cos, -sin, 0];
  const down: P3 = [-0.3, -1, 0];
  const pieces: Piece[] = [
    {
      bone: 0,
      a: on(long * 0.4, -g * 0.06),
      b: on(-long * 0.12, 0),
      ra: g * 0.9,
      rb: g,
      part: PART.breast,
      hair: fluff,
      lie,
    },
    {
      bone: 0,
      a: on(-long * 0.12, 0.02 * g),
      b: rump,
      ra: g * 0.94,
      rb: g * 0.34,
      part: PART.back,
      hair: fluff,
      lie,
    },
    ...(slim
      ? (
          [
            [throat, bend, g * 0.5, headR * 0.78],
            [bend, crook, headR * 0.78, headR * 0.56],
            [crook, head, headR * 0.56, headR * 0.62],
          ] as Array<[P3, P3, number, number]>
        ).map(
          ([a, b, ra, rb]): Piece => ({
            bone: 1,
            a,
            b,
            ra,
            rb,
            part: PART.neck,
            hair: fluff * 0.4,
            lie: down,
            soft: headR * 0.5,
          })
        )
      : ([
          {
            bone: 1,
            a: throat,
            b: crook,
            ra: Math.max(headR * 0.82, reach > headR * 2 ? g * collar : g * 0.6),
            rb: Math.max(headR * 0.62, reach > headR * 3 ? g * collar * 0.7 : headR * 0.85),
            part: PART.neck,
            hair: fluff,
            lie: down,
          },
          {
            bone: 1,
            a: crook,
            b: head,
            ra: Math.max(headR * 0.62, reach > headR * 3 ? g * collar * 0.7 : headR * 0.85),
            rb: headR * 0.74,
            part: PART.neck,
            hair: fluff * 0.8,
            lie: down,
          },
        ] as Piece[])),
    {
      bone: 2,
      a: head,
      b: [head[0] + headR * 0.22, head[1] - headR * 0.06, 0],
      ra: headR,
      rb: headR * 0.88,
      part: PART.head,
      hair: fluff * 0.6,
      lie: [-1, -0.2, 0],
      soft: headR * 0.45,
    },
    // The forehead runs down into the bill.
    {
      bone: 2,
      a: [head[0] + headR * 0.35, head[1] - headR * 0.16, 0],
      b: [head[0] + headR * (family === 'owl' ? 0.6 : 1.06), head[1] - headR * 0.24, 0],
      ra: headR * 0.66,
      rb: headR * (family === 'owl' ? 0.5 : 0.2),
      part: PART.head,
      hair: fluff * 0.4,
      lie: [-1, 0.1, 0],
      soft: headR * 0.5,
    },
  ];
  if (family === 'owl') {
    // The face is a dish.
    pieces.push(
      ...[1, -1].map(
        (z): Piece => ({
          bone: 2,
          a: [head[0] + headR * 0.78, head[1] + headR * 0.02, z * headR * 0.4],
          b: [head[0] + headR * 0.74, head[1] - headR * 0.2, z * headR * 0.38],
          ra: headR * 0.6,
          rb: headR * 0.54,
          thin: { along: [1, 0, 0.32 * z], to: 0.36 },
          part: PART.crest,
          hair: fluff * 0.25,
          lie: [0, 0.1, z],
          soft: headR * 0.12,
        })
      )
    );
    if (/Asio otus|Bubo|Otus/.test(species.sci))
      pieces.push(
        ...[1, -1].map(
          (z): Piece => ({
            bone: 2,
            a: [head[0] + headR * 0.1, head[1] + headR * 0.75, z * headR * 0.5],
            b: [
              head[0] - headR * 0.1,
              head[1] + headR * (species.sci === 'Otus scops' ? 1.45 : 1.75),
              z * headR * 0.72,
            ],
            ra: headR * 0.2,
            rb: headR * 0.05,
            part: PART.head,
            hair: fluff * 0.6,
            lie: [0, 1, 0],
            soft: headR * 0.25,
          })
        )
      );
  }
  const tail = b.tail * half;
  /** How far the folded wing goes out over the tail. */
  const tip = Math.min(1.05, 0.5 + 0.5 * b.point) * half * 0.34;
  const tailWay: P3 = flying
    ? [-1, 0, 0]
    : (on(
        -1,
        family === 'magpie' || family === 'wagtail' || family === 'gamebird' ? 0.12 : -0.02
      ).map((q, i) => (i === 1 ? q - height : q)) as P3);
  const tailUp: P3 = [-tailWay[1], tailWay[0] * -1, 0];
  const fan = b.fan * half * (flying ? 0.8 : 0.42);
  const vanes = flying ? 5 : 3;
  for (let i = 0; i < vanes; i += 1) {
    const q = (i / (vanes - 1)) * 2 - 1;
    // Forked where the outer ones are longer, pointed where the middle ones are.
    const l = tail * (1 + 0.32 * b.fork * (Math.abs(q) - (b.fork > 0 ? 0.6 : 0)));
    pieces.push({
      bone: 3,
      a: [rump[0] - tailWay[0] * g * 0.3, rump[1] - tailWay[1] * g * 0.3, q * fan * 0.4],
      b: [rump[0] + tailWay[0] * l, rump[1] + tailWay[1] * l, q * fan],
      ra: Math.max(fan * (vanes > 3 ? 0.42 : 0.62), g * 0.1),
      rb: Math.max(
        fan * (vanes > 3 ? 0.36 : 0.5) * (b.fork < -1 || b.fork > 0.8 ? 0.4 : 1),
        g * 0.06
      ),
      thin: { along: tailUp, to: 0.3 },
      part: PART.tail,
      hair: 0,
      lie: tailWay,
      soft: g * 0.08,
    });
  }
  if (!flying) {
    // Folded, the wing lies along the body and its tip on the tail.

    for (const z of [1, -1]) {
      const a = on(long * 0.36, g * 0.22, z * g * 0.78);
      const c = on(-long * 0.42, g * 0.34, z * g * 0.72);
      const e = on(-long * 0.8 - tip, g * 0.28, z * g * 0.16);
      const flat: P3 = [0, 0.25, z];
      pieces.push(
        {
          bone: z > 0 ? 4 : 5,
          a,
          b: c,
          ra: g * 0.54,
          rb: g * 0.44,
          thin: { along: flat, to: 0.42 },
          part: PART.wing,
          hair: 0,
          lie,
          soft: g * 0.3,
        },
        {
          bone: z > 0 ? 4 : 5,
          a: c,
          b: e,
          ra: g * 0.42,
          rb: g * 0.07,
          thin: { along: [0.12, 0.35, z], to: 0.36 },
          part: PART.wing,
          hair: 0,
          lie,
          soft: g * 0.15,
        }
      );
    }
    for (const z of [1, -1])
      pieces.push({
        bone: z > 0 ? 6 : 8,
        a: hip(z),
        b: ankle(z),
        ra: g * 0.34,
        rb: g * 0.08,
        part: PART.thigh,
        hair: fluff * 0.6,
        lie: down,
        soft: g * 0.2,
      });
  }

  // ------------------------------------------------------------ bill, legs, crest
  const marks = Object.fromEntries(look.marks);
  const [above, below, tipInk] = [look.above, look.below, look.tip].map(ink);
  const horny =
    marks.bill ??
    BILLS[species.sci] ??
    (family === 'raptor' || family === 'owl' ? '#3b3632' : '#3d3834');
  const shins: Record<string, string> = {
    raptor: '#d8a83a',
    owl: '#c9b48e',
    heron: '#8f8a55',
    gamebird: '#8a7f70',
    dove: '#b8483c',
    rail: '#7d8a4a',
    goose: '#4a443e',
    crane: '#3c3a3a',
  };
  const legs = marks.bill ?? shins[family] ?? '#6b564a';
  const bl =
    Math.max(
      b.bill * half * (species.sci === 'Ciconia ciconia' ? 1.75 : 1.3),
      headR * (family === 'owl' ? 0.5 : 0.72)
    ) * (family === 'swallow' || family === 'martin' || family === 'nightjar' ? 0.7 : 1);
  const thick = bl * (st.thick ?? 0.24);
  const root: P3 = [head[0] + headR * (family === 'owl' ? 1.0 : 1.02), head[1] - headR * 0.22, 0];
  const drop =
    st.bill === 'down' || (family === 'wader' && /Numenius/.test(species.sci))
      ? 0.32
      : species.sci === 'Recurvirostra avosetta'
        ? -0.25
        : 0;
  const curve = (t: number, side: number): [...P3, number] => {
    const hook = st.bill === 'hook' ? 0.75 * t * t : 0;
    return [
      root[0] - headR * 0.25 * (1 - t) + bl * t * (st.bill === 'hook' ? 0.78 : 1),
      root[1] -
        bl * (drop * t * t + hook) -
        (st.bill === 'cone' ? thick * 0.3 * t : 0) +
        side * thick * 0.24 * (1 - t),
      0,
      Math.max(
        thick *
          (1 - t) ** (st.bill === 'cone' || st.bill === 'hook' ? 0.8 : 0.75) *
          (side > 0 ? 0.62 : 0.5),
        thick * 0.05
      ),
    ];
  };
  const T = [0, 0.2, 0.4, 0.6, 0.8, 0.93, 1];
  const horns: Horn[] = [
    {
      bone: 2,
      along: T.map(t => curve(t, 1)),
      colour: horny,
      wide: st.bill === 'flat' ? 1.7 : 0.85,
      rough: 0.35,
    },
    {
      bone: 10,
      along: T.map(t => curve(t * (st.bill === 'hook' ? 0.6 : 0.96), -1)),
      colour: horny,
      wide: st.bill === 'flat' ? 1.6 : 0.8,
      rough: 0.4,
    },
  ];
  if (!flying || b.legs > 0.15) {
    for (const z of [1, -1]) {
      const w = z > 0 ? 7 : 9;
      const r = Math.max(half * 0.0085, g * 0.045);
      if (flying) {
        const h = on(-long * 0.8, -g * 0.2, z * g * 0.2);
        horns.push({
          bone: 0,
          along: [
            [...h, r],
            [h[0] - b.legs * half, h[1] - 0.01 * half, h[2], r * 0.8],
            [h[0] - b.legs * half * 1.15, h[1], h[2], r * 0.3],
          ],
          colour: legs,
        });
        continue;
      }
      const [k, f] = [ankle(z), foot(z)];
      horns.push({
        bone: w,
        along: [
          [...k, r * 1.15],
          [(k[0] + f[0]) / 2, (k[1] + f[1]) / 2, f[2], r * 0.9],
          [f[0], f[1] + r, f[2], r],
        ],
        colour: legs,
        rough: 0.7,
      });
      const toe = g * (family === 'rail' || family === 'heron' ? 0.85 : 0.55);
      for (const [dx, dz] of [
        [1, 0],
        [0.86, 0.45],
        [0.86, -0.45],
        [-0.62, 0],
      ])
        horns.push({
          bone: w,
          along: [
            [f[0], f[1] + r, f[2], r * 0.9],
            [f[0] + dx * toe * 0.55, f[1] + r * 1.1, f[2] + dz * toe * 0.55, r * 0.75],
            [f[0] + dx * toe, f[1] + r * 0.5, f[2] + dz * toe, r * 0.3],
          ],
          colour: legs,
          rough: 0.7,
        });
    }
  }
  if (family === 'hoopoe')
    for (let i = 0; i < 12; i += 1) {
      const a = 0.62 + (i / 11) * 1.85;
      const l = headR * (1.35 + 0.75 * Math.sin((i / 11) * Math.PI * 0.8 + 0.3));
      const r = headR * 0.21;
      const q: P3 = [head[0] + Math.cos(a) * headR * 0.75, head[1] + Math.sin(a) * headR * 0.75, 0];
      const to = (t: number, w: number): [...P3, number] => [
        q[0] + Math.cos(a + 0.12 * t) * l * t,
        q[1] + Math.sin(a + 0.12 * t) * l * t,
        (i % 2 ? 1 : -1) * headR * 0.03,
        w,
      ];
      horns.push(
        {
          bone: 2,
          along: [to(0, r * 0.5), to(0.4, r * 0.85), to(0.78, r)],
          colour: '#c98455',
          wide: 0.16,
          rough: 0.9,
        },
        {
          bone: 2,
          along: [to(0.76, r), to(0.88, r * 0.85), to(1, r * 0.1)],
          colour: '#17151a',
          wide: 0.17,
          rough: 0.9,
        }
      );
    }
  if (species.sci === 'Ardea cinerea' || species.sci === 'Nycticorax nycticorax')
    for (const z of [1, -1])
      horns.push({
        bone: 2,
        along: [
          [head[0] - headR * 0.4, head[1] + headR * 0.5, z * headR * 0.3, headR * 0.12],
          [head[0] - headR * 2, head[1] + headR * 0.1, z * headR * 0.3, headR * 0.09],
          [head[0] - headR * 3.4, head[1] - headR * 0.9, z * headR * 0.2, headR * 0.02],
        ],
        colour: species.sci === 'Ardea cinerea' ? '#1b1a20' : '#f4efe4',
        rough: 0.9,
      });

  // ------------------------------------------------------------ colours
  const mark = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, ink(v)])) as Record<
    string,
    Ink | undefined
  >;
  const trims = TRIM[species.sci] ?? [];
  const ring = RINGS[species.sci] && ink(RINGS[species.sci]);
  const h = { x: head[0], y: head[1], r: headR };
  const paint: Paint = (p, o) => {
    const [dx, dy] = [p.x, p.y - height];
    const u = (dx * cos + dy * sin) / long;
    const v = (-dx * sin + dy * cos) / g;
    /** 1 where the skin looks to the back of the bird, −1 to its breast. */
    const back = -p.nx * sin + p.ny * cos;
    const upper = step(-0.12, 0.3, back);
    o.r = below.r;
    o.g = below.g;
    o.b = below.b;
    over(o, above, upper * (1 - p.of[PART.breast] * 0.2));
    over(o, above, face(p) * step(h.y - h.r * 0.25, h.y + h.r * 0.05, p.y));
    if (mark.breast)
      over(
        o,
        mark.breast,
        (p.of[PART.breast] + p.of[PART.neck] * 0.8) * step(0.25, -0.15, back) * step(0.05, 0.4, u)
      );
    if (mark.head && !CAPPED.has(species.sci))
      over(
        o,
        mark.head,
        face(p) +
          p.of[PART.neck] *
            (family === 'gamebird' || family === 'duck' ? 1 : 0.45) *
            step(-0.4, 0.2, back + 0.2)
      );
    if (mark.rump) over(o, mark.rump, p.of[PART.back] * step(-0.5, -0.72, u) * upper);
    const w = p.of[PART.wing];
    if (w > 0.02) {
      const along = (u - 0.4) / -(1.5 + b.point);
      over(o, above, w);
      over(o, tipInk, w * step(0.42, 0.62, along));
      if (mark.bar)
        over(o, mark.bar, w * step(0.07, 0.035, Math.abs(along - 0.36 - 0.12 * v)) * 0.95);
      // Edges of the long feathers, one over another.
      const seam = Math.sin((v * 1.4 + along * 1.1) * 21);
      over(o, below, w * 0.3 * step(0.7, 1, seam) * step(0.3, 0.45, along));
      over(o, BLACK, w * 0.32 * step(0.55, 0.95, -seam) * step(0.25, 0.4, along));
    }
    const t = p.of[PART.tail];
    if (t > 0.02) {
      over(o, mark.tail ?? tipInk, t);
      if (mark.tailSides)
        over(o, mark.tailSides, t * step(0.62, 0.85, Math.abs(p.z) / Math.max(fan, 1e-4)));
    }
    if (mark.stripes || family === 'owl' || family === 'nightjar') {
      const hue = mark.stripes ?? BONE;
      const n = mottle((p.x * 2.6) / headR, (p.y * 2.6) / headR, (p.z * 2.6) / headR);
      const bars = Math.sin((u * long * (family === 'heron' ? 11 : 5.4)) / headR + n * 2.2);
      over(
        o,
        family === 'hoopoe' ? hue : BLACK,
        0.5 * step(0.35, 0.9, bars) * (family === 'hoopoe' ? w * 1.9 : 1 - face(p) * 0.6)
      );
      if (family !== 'hoopoe') over(o, hue, 0.5 * step(0.4, 0.8, -bars) * (0.4 + 0.6 * upper));
    }
    if (family === 'owl') {
      const dish = p.of[PART.crest];
      const barn = species.sci === 'Tyto alba';
      over(o, barn ? WHITE : below, dish * 1.3);
      const q = Math.hypot(p.y - h.y + h.r * 0.06, Math.abs(p.z) - h.r * 0.4) / h.r;
      const front = step(0.3, 0.6, (p.x - h.x) / h.r);
      // Rings round the eyes, a dark brim, and pale brows that meet over the bill.
      over(o, BLACK, 0.22 * dish * step(0.2, 0.8, Math.sin(q * 34)) * step(0.62, 0.5, q));
      over(o, barn ? ink('#7a4a22') : BLACK, 0.62 * front * step(0.09, 0, Math.abs(q - 0.6)));
      over(
        o,
        WHITE,
        0.6 *
          front *
          step(
            0.14,
            0.05,
            Math.abs(Math.abs(p.z) / h.r - 0.1 - 0.35 * Math.max(0, (p.y - h.y) / h.r))
          ) *
          step(-0.5, -0.2, (p.y - h.y) / h.r) *
          step(0.7, 0.5, (p.y - h.y) / h.r)
      );
    }
    over(o, BLACK, 0.07 * (1 + mottle((p.x * 9) / headR, (p.y * 9) / headR, (p.z * 9) / headR)));
    if (family === 'crow' || family === 'rail') over(o, ink('#3a3c55'), 0.25);
    const at = Object.assign(p, { u, v, back });
    for (const trim of trims) trim(at, o, h);
    for (const q of eyes) {
      const gap = Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]) / er;
      if (ring) over(o, ring, step(1.75, 1.5, gap));
      over(o, BLACK, step(1.5, 1.15, gap) * (ring ? 0 : 0.9));
      o.hair *= step(1, 1.8, gap);
    }
  };
  const owl = family === 'owl';
  const er = headR * (owl ? 0.21 : family === 'nightjar' ? 0.26 : reach > headR * 3 ? 0.2 : 0.2);
  const eyes = [1, -1].map(z =>
    owl
      ? surface(pieces, soft, [head[0], head[1] + headR * 0.04, z * headR * 0.4], [1, 0, 0])
      : surface(pieces, soft, [head[0] + headR * 0.34, head[1] + headR * 0.16, 0], [0.18, 0.08, z])
  );
  const iris = DARK_EYED.has(species.sci)
    ? '#1a100a'
    : (IRIS[species.sci] ?? EYES[family] ?? '#1c100a');
  // ------------------------------------------------------------ the folded wing
  const leaves: Leafage[] = flying
    ? []
    : [1, -1].map(side => ({
        bone: side > 0 ? FOWL.wingL : FOWL.wingR,
        make: () => folded(side),
      }));
  /** Its feathers lie one over another as they do, on the side of the body. */
  function folded(side: number): BufferGeometry {
    const at: number[] = [];
    const tint: number[] = [];
    const index: number[] = [];
    const c = { ...above };
    const reachAt = new Map<string, number>();
    /** Distance of the skin from the axis of the body, at this place along it and this turn round it. */
    const skin = (u: number, a: number) => {
      const key = `${u.toFixed(2)},${a.toFixed(2)}`;
      let r = reachAt.get(key);
      if (r === undefined) {
        const from = on(u * long, 0);
        const q = surface(pieces, soft, from, [
          -sin * Math.sin(a),
          cos * Math.sin(a),
          side * Math.cos(a),
        ]);
        r = Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2]);
        reachAt.set(key, r);
      }
      return r;
    };
    const place = (u: number, a: number, lift: number): P3 => {
      // Past the rump the wing keeps its own way, closing towards the other one.
      const over_ = Math.max(0, -0.62 - u);
      const r =
        Math.max(skin(Math.max(u, -0.62), a) * Math.max(0.16, 1 - over_ * 0.72), g * 0.12) +
        lift * g;
      const p = on(u * long, r * Math.sin(a) + over_ * g * 0.12);
      return [p[0], p[1], side * r * Math.cos(a)];
    };
    interface Vane {
      from: [number, number];
      to: [number, number];
      wide: number;
      lift: number;
      hue: Ink;
      fringe: Ink;
      end?: Ink;
      bars?: Ink;
      blunt?: boolean;
      tuck?: number;
    }
    const vane = (made: Vane) => {
      const v = { tuck: 0.1, ...made };
      const STEPS = 9;
      const first = at.length / 3;
      for (let i = 0; i <= STEPS; i += 1) {
        const t = i / STEPS;
        const u = v.from[0] + (v.to[0] - v.from[0]) * t;
        const a = v.from[1] + (v.to[1] - v.from[1]) * t;
        const w =
          v.wide *
          (t < 0.7
            ? 0.8 + 0.2 * Math.min(1, t * 3)
            : Math.max(
                0.04,
                Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** (v.blunt ? 3.2 : 2.2)))
              ));
        for (const q of [-1, -0.8, 0, 0.8, 1]) {
          const p = place(
            u,
            a + (q * w * g) / Math.max(skin(Math.max(u, -0.62), a), g * 0.3),
            v.lift * step(0, 0.55, t + v.tuck) + (q === 0 ? 0.016 : 0) - 0.03 * (1 - t)
          );
          at.push(...p);
          Object.assign(c, v.hue);
          if (v.bars) over(c, v.bars, 0.75 * step(0.2, 0.6, Math.sin(t * 24)));
          if (v.end) over(c, v.end, step(0.62, 0.78, t));
          over(c, v.fringe, Math.abs(q) > 0.9 ? 0.75 : Math.max(0, step(0.9, 1, t)) * 0.7);
          const level = q === 0 ? 0.72 : 1;
          tint.push(c.r * level, c.g * level, c.b * level);
        }
        if (i < STEPS)
          for (let k = 0; k < 4; k += 1) {
            const n = first + i * 5 + k;
            index.push(n, n + 1, n + 5, n + 1, n + 6, n + 5);
          }
      }
    };
    const blend = (x: Ink, y: Ink, k: number): Ink => ({
      r: x.r + (y.r - x.r) * k,
      g: x.g + (y.g - x.g) * k,
      b: x.b + (y.b - x.b) * k,
    });
    const barred =
      mark.stripes ??
      (family === 'raptor'
        ? blend(above, below, 0.3)
        : ['owl', 'nightjar'].includes(family)
          ? below
          : undefined);
    // A goldfinch: a broad band of gold over a black wing.
    const gilt = species.sci === 'Carduelis carduelis' ? mark.bar : undefined;
    const spotted = /Dendroco|Dryobates/.test(species.sci) ? WHITE : undefined;
    const paler = blend(
      tipInk,
      below,
      /merula|Corvus|Coloeus|Fulica|Melanitta|martius/.test(species.sci) ? 0.1 : 0.42
    );
    const cover = blend(above, tipInk, 0.4);
    const end = -0.78 - tip / long;
    const ragged = (i: number) => 0.012 * (((i * 7) % 5) - 2);
    for (let i = 0; i < 5; i += 1)
      vane({
        from: [-0.12, -0.42 + 0.05 * i],
        to: [end + 0.055 * i * (tip / long) * 2.4, 0.26 + 0.04 * i],
        wide: 0.13,
        lift: 0.02 + 0.006 * i,
        hue: tipInk,
        fringe: paler,
        bars: spotted ?? (family === 'owl' ? barred : undefined),
      });
    for (let i = 0; i < 6; i += 1)
      vane({
        from: [0.06, -0.34 + 0.12 * i],
        to: [-0.66 + ragged(i), 0.02 + 0.1 * i],
        wide: 0.15,
        lift: 0.05 + 0.007 * i,
        hue: blend(tipInk, above, 0.12),
        fringe: paler,
        bars: spotted ?? barred,
        blunt: true,
      });
    for (let i = 0; i < 3; i += 1)
      vane({
        from: [0.1, 0.42 + 0.14 * i],
        to: [-0.56 + 0.12 * i, 0.56 + 0.16 * i],
        wide: 0.2,
        lift: 0.095 + 0.01 * i,
        hue: blend(tipInk, above, 0.35),
        fringe: paler,
        bars: barred,
        blunt: true,
      });
    for (let i = 0; i < 9; i += 1)
      vane({
        from: [0.3, -0.36 + 0.13 * i],
        to: [-0.02 + ragged(i), -0.28 + 0.135 * i],
        wide: 0.12,
        lift: 0.1 + 0.004 * i,
        hue: gilt ?? cover,
        fringe: gilt ?? blend(cover, below, 0.3),
        end: mark.bar,
        bars: barred,
        blunt: true,
      });
    for (let i = 0; i < 8; i += 1)
      vane({
        tuck: 0,
        from: [0.5, -0.3 + 0.14 * i],
        to: [0.18 + ragged(i + 2), -0.24 + 0.145 * i],
        wide: 0.12,
        lift: 0.125 + 0.004 * i,
        hue: blend(above, tipInk, gilt ? 1 : 0.2),
        fringe: gilt ? tipInk : blend(above, below, 0.25),
        end: mark.bar && !gilt && family !== 'crow' ? blend(mark.bar, above, 0.35) : undefined,
        bars: barred,
        blunt: true,
      });
    const shoulder = /Dendrocop|Dendrocoptes|Pica/.test(species.sci) ? WHITE : above;
    for (let i = 0; i < 6; i += 1)
      vane({
        from: [0.5 - 0.07 * i, 0.7 + 0.03 * (i % 2)],
        to: [0.06 - 0.09 * i, 0.76 + 0.05 * (i % 2)],
        wide: 0.22,
        lift: 0.13 - 0.008 * i,
        tuck: 0,
        hue: shoulder,
        fringe: blend(shoulder, below, 0.12),
        bars: barred,
        blunt: true,
      });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  return {
    look,
    family,
    half,
    height,
    bill: curve(1, 1).slice(0, 3) as P3,
    head,
    headR,
    girth: g,
    plan: {
      joints,
      pieces,
      horns,
      leaves,
      soles: [foot(1), foot(-1)],
      cell: Math.min(g / 9, headR / 5.5),
      soft,
      wear: { dense: 11 / g, feathers: true, scales: 5.2 / g },
      paint,
      beads: eyes.map((q, i) => ({
        bone: 2,
        at: (owl
          ? [q[0] - er * 0.82, q[1], q[2]]
          : [q[0], q[1], q[2] - (i ? -1 : 1) * er * 0.5]) as P3,
        r: er,
        colour: iris,
        looks: (owl ? [1, 0, 0.16 * (i ? -1 : 1)] : [0.25, 0.05, i ? -1 : 1]) as P3,
      })),
    },
  };
}

/** One wing spread: an arm and a hand, with a feather for every feather. */
export interface Wing {
  arm: Group;
  hand: Group;
}
export function spreadWings(f: Fowl): { wings: [Wing, Wing]; dispose(): void } {
  const { build: b, above, below, tip, from, marks } = f.look;
  const { half } = f;
  const [up, low, dark, c] = [new Color(above), new Color(below), new Color(tip), new Color()];
  const bar = marks.find(m => m[0] === 'bar')?.[1];
  const stripes = marks.find(m => m[0] === 'stripes')?.[1];
  const wrist = 0.44 * half;
  const made: Array<{ dispose(): void }> = [];
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.75,
  });
  made.push(material);
  const feathers = (part: 'arm' | 'hand', side: number) => {
    const at: number[] = [];
    const paint: number[] = [];
    const index: number[] = [];
    const n = part === 'arm' ? 11 : 10;
    const put = (x: number, y: number, z: number, hue: Color, level: number) => {
      at.push(x, y, z * side);
      paint.push(hue.r * level, hue.g * level, hue.b * level);
    };
    /** A feather from a place on the wing's bone, so long, turned so far from straight back. */
    const vane = (
      x0: number,
      z0: number,
      long: number,
      turn: number,
      wide: number,
      lift: number,
      hue: (t: number) => Color,
      level: number
    ) => {
      const STEPS = 7;
      const first = at.length / 3;
      const [dx, dz] = [-Math.cos(turn), Math.sin(turn)];
      for (let i = 0; i <= STEPS; i += 1) {
        const t = i / STEPS;
        const w =
          wide *
          (t < 0.75
            ? 0.62 + 0.38 * Math.min(1, t * 2.4)
            : Math.sqrt(Math.max(0, 1 - ((t - 0.75) / 0.25) ** 2)) * 0.9 + 0.1);
        for (const q of [-1, 0, 1]) {
          // Bent down a little at the end, with the shaft standing up.
          const y = lift + (q === 0 ? wide * 0.1 : 0) - long * 0.07 * t * t;
          put(
            x0 + dx * long * t + dz * q * w,
            y,
            z0 + dz * long * t - dx * q * w,
            hue(t),
            level * (q === 0 ? 0.82 : 1 + 0.08 * q)
          );
        }
        if (i < STEPS) {
          const k = first + i * 3;
          index.push(
            k,
            k + 1,
            k + 3,
            k + 1,
            k + 4,
            k + 3,
            k + 1,
            k + 2,
            k + 4,
            k + 2,
            k + 5,
            k + 4
          );
        }
      }
    };
    const chord = b.chord * half;
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1);
      const out = part === 'arm' ? (t * wrist) / half : 0.44 + 0.56 * t;
      const level = 0.86 + 0.14 * ((i * 7) % 5) * 0.25;
      const hue = (s: number) => {
        c.copy(up);
        if (part === 'hand' && 0.44 + 0.56 * t * 0.6 + 0.4 * s > from) c.copy(dark);
        else if (part === 'arm' && s > 0.8) c.lerp(dark, 0.65);
        if (bar && s > 0.42 && s < 0.56 && out < 0.9) c.set(bar);
        if (stripes && Math.sin(s * 19 + i) > 0.35) c.set(stripes);
        if (s < 0.2) c.lerp(low, 0.15);
        return c;
      };
      if (part === 'arm')
        vane(
          0.02 * half,
          t * wrist,
          chord * (1.02 - 0.12 * t),
          0.02 + 0.1 * t,
          chord * 0.15,
          -0.004 * half * i,
          hue,
          level
        );
      else {
        // Primaries fan out from the wrist to the tip.
        const turn = 0.12 + (1.38 - 0.3 * b.sweep) * t ** 0.9;
        const long =
          chord +
          (0.56 * half * (1 + 0.1 * b.point) - chord) *
            (b.point > 0.5
              ? t ** 0.85
              : Math.min(1, t * 1.55) * (1 - 0.16 * Math.max(0, t - 0.6) * 2));
        vane(
          0.02 * half * (1 - t),
          t * 0.07 * half,
          long,
          turn,
          chord * (0.13 - 0.045 * t * (0.5 + b.finger)),
          -0.003 * half * i,
          hue,
          level
        );
      }
    }
    // Coverts over their roots, in two rows.
    for (const [row, share, lift] of [
      [0, 0.52, 0.008],
      [1, 0.3, 0.014],
    ]) {
      const m = 9;
      for (let i = 0; i < m; i += 1) {
        const t = i / (m - 1);
        const k = part === 'arm' ? 1 : 1 - 0.55 * t;
        vane(
          0.045 * half,
          part === 'arm' ? t * wrist : t * 0.3 * half * (1 - 0.3 * b.sweep),
          chord * share * k,
          part === 'arm' ? 0.05 : 0.15 + 0.75 * t,
          chord * 0.12,
          lift * half,
          s =>
            bar && row === 0 && s > 0.78 ? c.set(bar) : c.copy(up).multiplyScalar(0.92 + 0.1 * row),
          1
        );
      }
    }
    // The front edge, rounded.
    const L = part === 'arm' ? wrist : 0.34 * half;
    vane(
      0.075 * half,
      0,
      L,
      Math.PI / 2 + (part === 'arm' ? 0 : -0.35 - 0.3 * b.sweep),
      chord * 0.11,
      0.012 * half,
      () => c.copy(up),
      0.9
    );
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    made.push(g);
    const mesh = new Mesh(g, material);
    mesh.castShadow = true;
    return mesh;
  };
  const wings = [1, -1].map(side => {
    const arm = new Group();
    const hand = new Group();
    arm.add(feathers('arm', side), hand);
    hand.position.z = wrist * side;
    hand.add(feathers('hand', side));
    return { arm, hand };
  }) as [Wing, Wing];
  return { wings, dispose: () => made.forEach(m => m.dispose()) };
}
