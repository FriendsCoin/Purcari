/**
 * What each bird of the archive looks like in the air: its build, its wingspan, how it
 * flies, and its plumage, a little brighter than life so that it can be told at dusk.
 * Everything is measured in half wingspans.
 */

import { Color } from 'three';
import type { Species } from './data';

export interface Build {
  /** Width of the wing at the body. */
  chord: number;
  /** 0 a rounded wing, 1 a pointed one. */
  point: number;
  /** How far the hand is drawn back from the wrist. */
  sweep: number;
  /** Primaries spread like fingers. */
  finger: number;
  tail: number;
  /** Above 0 forked, below 0 longest in the middle. */
  fork: number;
  /** Half the width of the tail. */
  fan: number;
  neck: number;
  /** Legs, where they trail behind the tail. */
  legs: number;
  head: number;
  girth: number;
  bill: number;
  /** Speed of the beat, radians a second. */
  beat: number;
  /** Share of the time it glides. */
  glide: number;
  /** Shuts its wings between bouts of beating and goes up and down like a thrown ball. */
  bound: number;
}

const BUILD = {
  finch: b(0.44, 0.55, 0.35, 0, 0.34, 0.35, 0.15, 0, 0, 0.115, 0.13, 0.05, 19, 0.1, 1),
  songbird: b(0.42, 0.5, 0.3, 0, 0.38, 0.05, 0.13, 0, 0, 0.1, 0.11, 0.06, 18, 0.15, 0.7),
  thrush: b(0.42, 0.55, 0.32, 0, 0.42, 0, 0.16, 0, 0, 0.095, 0.12, 0.08, 14, 0.2, 0.35),
  wagtail: b(0.4, 0.55, 0.35, 0, 0.78, 0, 0.1, 0, 0, 0.09, 0.1, 0.06, 17, 0.1, 1),
  swallow: b(0.28, 1, 0.75, 0, 0.66, 1, 0.2, 0, 0, 0.075, 0.085, 0.02, 12, 0.5, 0),
  martin: b(0.31, 0.95, 0.6, 0, 0.3, 0.5, 0.14, 0, 0, 0.085, 0.095, 0.015, 14, 0.45, 0),
  beeEater: b(0.37, 0.9, 0.45, 0, 0.56, -1.2, 0.15, 0, 0, 0.08, 0.09, 0.16, 12, 0.6, 0),
  dove: b(0.38, 0.8, 0.5, 0, 0.48, -0.25, 0.22, 0.04, 0, 0.068, 0.115, 0.04, 15, 0.15, 0),
  raptor: b(0.42, 0.1, 0.15, 1, 0.36, -0.1, 0.3, 0, 0, 0.07, 0.09, 0.02, 6, 0.9, 0),
  owl: b(0.48, 0.15, 0.2, 0.4, 0.24, 0, 0.2, 0, 0, 0.135, 0.12, 0, 8, 0.55, 0),
  heron: b(0.4, 0.15, 0.45, 0.7, 0.16, 0, 0.1, 0.14, 0.42, 0.055, 0.075, 0.13, 5.5, 0.1, 0),
  crane: b(0.31, 0.1, 0.1, 1, 0.14, 0, 0.12, 0.44, 0.4, 0.04, 0.075, 0.1, 6, 0.35, 0),
  goose: b(0.28, 0.6, 0.35, 0.3, 0.14, 0, 0.12, 0.34, 0, 0.05, 0.105, 0.06, 8, 0.05, 0),
  duck: b(0.3, 0.85, 0.5, 0, 0.16, 0, 0.1, 0.24, 0, 0.07, 0.13, 0.07, 20, 0, 0),
  crow: b(0.42, 0.3, 0.35, 0.8, 0.38, -0.1, 0.2, 0.04, 0, 0.075, 0.09, 0.08, 8, 0.3, 0),
  magpie: b(0.44, 0.15, 0.2, 0.3, 1, -1.1, 0.16, 0, 0, 0.08, 0.1, 0.06, 14, 0.25, 0),
  jay: b(0.46, 0.1, 0.15, 0.4, 0.42, 0, 0.18, 0, 0, 0.09, 0.1, 0.06, 11, 0.15, 0),
  woodpecker: b(0.44, 0.25, 0.25, 0.2, 0.36, -0.9, 0.12, 0, 0, 0.1, 0.1, 0.11, 14, 0, 1),
  wader: b(0.28, 1, 0.6, 0, 0.2, 0, 0.12, 0.05, 0.07, 0.07, 0.1, 0.18, 15, 0.2, 0),
  tern: b(0.21, 1, 0.8, 0, 0.42, 1, 0.14, 0, 0, 0.065, 0.07, 0.1, 11, 0.3, 0),
  gamebird: b(0.5, 0.1, 0.2, 0.5, 0.2, 0, 0.16, 0.02, 0, 0.07, 0.16, 0.03, 22, 0.5, 0),
  rail: b(0.42, 0.25, 0.2, 0, 0.12, 0, 0.08, 0.08, 0.2, 0.07, 0.13, 0.08, 20, 0, 0),
  nightjar: b(0.31, 0.8, 0.45, 0, 0.56, 0, 0.18, 0, 0, 0.1, 0.08, 0, 9, 0.6, 0),
  cuckoo: b(0.33, 0.9, 0.5, 0, 0.64, -0.7, 0.16, 0, 0, 0.072, 0.08, 0.05, 12, 0.1, 0),
  hoopoe: b(0.52, 0, 0.1, 0.5, 0.42, 0, 0.16, 0, 0, 0.07, 0.085, 0.2, 8, 0.1, 0.3),
} satisfies Record<string, Build>;

function b(...n: number[]): Build {
  const [chord, point, sweep, finger, tail, fork, fan, neck, legs] = n;
  const [head, girth, bill, beat, glide, bound] = n.slice(9);
  // prettier-ignore
  return { chord, point, sweep, finger, tail, fork, fan, neck, legs, head, girth, bill, beat, glide, bound };
}

/** Where a mark is worn. The numbers are read by the shader. */
const PLACE = {
  head: 1,
  rump: 2,
  breast: 3,
  bar: 4,
  tailSides: 5,
  stripes: 6,
  tail: 7,
  /** And the legs, if they show. */
  bill: 8,
};
type Mark = [where: keyof typeof PLACE, colour: string];

export interface Look {
  build: Build;
  /** Wingspan, cm. */
  span: number;
  above: string;
  below: string;
  tip: string;
  /** How far out the wing takes the colour of the tip. */
  from: number;
  marks: Mark[];
}

type Row = [
  build: keyof typeof BUILD,
  span: number,
  colours: string,
  marks?: Partial<Record<keyof typeof PLACE, string>>,
  own?: Partial<Build> & { from?: number },
];

/** Colours: above, below, wingtip. */
const BOOK: Record<string, Row> = {
  'Chloris chloris': ['finch', 26, '9db548 d3d76a 5d6440', { bar: 'ffe23d', tailSides: 'ffe23d' }],
  'Streptopelia decaocto': ['dove', 51, 'd9c7b4 ece2da 8a7a74', { tailSides: 'ffffff' }],
  'Hirundo rustica': ['swallow', 33, '5577dd f7e3cf 3c4f9a', { breast: 'd8573a' }],
  'Delichon urbicum': ['martin', 28, '5a74c8 ffffff 45548f', { rump: 'ffffff' }],
  'Carduelis carduelis': ['finch', 23, 'd0a878 f5ead8 4a4350', { head: 'e8402f', bar: 'ffd42e' }],
  'Merops apiaster': ['beeEater', 42, 'd9823a 49c3c9 3f9fb5', { breast: 'ffd23a', rump: 'f2b84e' }],
  'Oriolus oriolus': [
    'thrush',
    45,
    'ffd21f ffdf4a 4c4a52',
    { tail: '6a6040' },
    { from: 0.3, tail: 0.38 },
  ],
  'Phasianus colchicus': [
    'gamebird',
    78,
    'c9793a b5602c d9b98c',
    { head: '2f8f76' },
    { tail: 1.15, fork: -1.3, fan: 0.13 },
  ],
  'Muscicapa striata': ['songbird', 24, 'b8a998 efe7dc 8e8175'],
  'Columba palumbus': ['dove', 75, '9fadc4 c8bccb 5c6377', { bar: 'ffffff', breast: 'd7a3ae' }],
  'Caprimulgus europaeus': ['nightjar', 57, 'a99378 b09a7d 6f5f52'],
  'Strix aluco': ['owl', 99, 'c09468 e6cda6 8f6c4c', { stripes: 'e8cfa4' }],
  'Otus scops': ['owl', 54, 'b9a48c d8c6ab 87745f', { stripes: 'd9c8ae' }, { point: 0.4 }],
  'Dendrocopos syriacus': [
    'woodpecker',
    36,
    '6a6c80 f3ead9 565868',
    { bar: 'ffffff', rump: 'f07a6a' },
  ],
  'Streptopelia turtur': ['dove', 50, 'd99a62 e8c4b8 6a6470', { tailSides: 'ffffff' }],
  'Linaria cannabina': ['finch', 24, 'b07a4e ecd9c4 5d5148', { breast: 'd9433f' }],
  'Dendrocopos major': [
    'woodpecker',
    36,
    '62647a f5ecdd 50526a',
    { bar: 'ffffff', rump: 'e03a30' },
  ],
  'Ficedula hypoleuca': ['songbird', 23, '5f6275 ffffff 4d5060', { bar: 'ffffff' }],
  'Nycticorax nycticorax': [
    'heron',
    110,
    '8f98b8 eef0f4 aab2c8',
    { head: '4a5578' },
    { neck: 0.05, legs: 0.22, girth: 0.1, head: 0.075 },
  ],
  'Cuculus canorus': ['cuckoo', 58, '9aa6b8 e6e8ec 6d7789', { tailSides: 'dfe4ec' }],
  'Phylloscopus collybita': ['songbird', 18, 'a5a878 eee9c8 7c7d5c'],
  'Ixobrychus minutus': [
    'heron',
    55,
    '5b6a86 f0d9a8 4a5672',
    { bar: 'f7dda0' },
    { neck: 0.07, legs: 0.24, beat: 9, girth: 0.09 },
  ],
  'Phoenicurus phoenicurus': ['songbird', 22, '98a0b4 f08a45 7a7078', { tail: 'f0672c' }],
  'Buteo buteo': ['raptor', 120, 'a2764c e9d3b0 5a4535', { breast: 'b98a5c' }],
  'Turdus merula': ['thrush', 36, '5a5c72 636580 4b4d62', { bill: 'ffa52e' }],
  'Fringilla coelebs': ['finch', 27, '8f7f8c f0a58c 4b4a55', { bar: 'ffffff', head: '8fa6c4' }],
  'Motacilla flava': [
    'wagtail',
    25,
    'a3a850 ffe12b 6b6a50',
    { head: '7f9bb8', tailSides: 'ffffff' },
  ],
  'Luscinia luscinia': ['songbird', 25, 'a67c5a e5d6c2 85654c', { tail: 'b0653c' }],
  'Parus major': ['songbird', 23, '8ea35a ffe344 62748f', { head: '3e4460', bar: 'ffffff' }],
  'Athene noctua': ['owl', 56, 'b39a7c ecdcc2 8a7258', { stripes: 'efe2c8' }, { bound: 0.8 }],
  'Coccothraustes coccothraustes': [
    'finch',
    31,
    'c08a58 e6bd95 3f4564',
    { bar: 'ffffff', tailSides: 'ffffff' },
    { head: 0.13, bill: 0.08, tail: 0.24 },
  ],
  'Cygnus cygnus': [
    'goose',
    230,
    'ffffff f4f6ff eef2ff',
    { bill: 'ffcf2a' },
    { neck: 0.56, beat: 6.5 },
  ],
  'Corvus corax': ['crow', 135, '5a6088 666c94 494e74', {}, { fork: -0.9, tail: 0.44, glide: 0.5 }],
  'Acanthis flammea': ['finch', 22, 'b09a86 f2e8e2 6b5d55', { head: 'd83a48', breast: 'f0a0a4' }],
  'Tringa ochropus': ['wader', 60, '5e6478 ffffff 4d5266', { rump: 'ffffff' }, { bill: 0.13 }],
  'Tyto alba': ['owl', 90, 'f0c27a fffaf0 d8a860', { head: 'fff6e4' }, { legs: 0.16, chord: 0.42 }],
  'Lanius collurio': [
    'songbird',
    26,
    'c46a3c f3d9d4 6a5248',
    { head: '9db0cc', tailSides: 'ffffff' },
    { tail: 0.5 },
  ],
  'Phylloscopus trochilus': ['songbird', 18, 'a9b070 f6efb8 7d8058'],
  'Curruca curruca': ['songbird', 19, 'a8a39f f6f2ee 857c76', { head: '8d95a5' }],
  'Dendrocoptes medius': [
    'woodpecker',
    34,
    '6a6c80 f6e6c8 565868',
    { bar: 'ffffff', head: 'e5463c' },
  ],
  'Turdus philomelos': ['thrush', 35, 'b08e64 f3e2b8 8d7352'],
  'Botaurus stellaris': [
    'heron',
    130,
    'c89a58 e2c388 94693a',
    { stripes: 'e3c07a' },
    { neck: 0.08, legs: 0.24, girth: 0.1 },
  ],
  'Upupa epops': [
    'hoopoe',
    46,
    'f0a878 f2b890 3d3a44',
    { stripes: 'ffffff', tail: '3d3a44' },
    { from: 0.1 },
  ],
  'Aegithalos caudatus': [
    'songbird',
    18,
    '7c6c7c f8ecec 5c5060',
    { head: 'ffffff', breast: 'f3c2c0' },
    { tail: 1.08, fan: 0.08, bound: 1 },
  ],
  'Coturnix coturnix': ['gamebird', 34, 'b99768 e8d2a8 94795a', {}, { point: 0.6, tail: 0.12 }],
  'Grus grus': ['crane', 230, 'a9b2c2 b9c0ce 4b5060', { head: '4a5066' }, { from: 0.55 }],
  'Zapornia parva': ['rail', 37, 'a98a62 8fa0bc 7a6448'],
  'Bubo bubo': ['owl', 170, 'b07c48 e6bf85 6f4e32', { stripes: 'd9a868' }, { beat: 6 }],
  'Corvus frugilegus': ['crow', 90, '5c5f88 686c96 4a4d74', { bill: 'd8d4d4' }],
  'Luscinia megarhynchos': ['songbird', 24, 'b8794c ead7c0 94623e', { tail: 'c2683a' }],
  'Numenius phaeopus': ['wader', 82, 'a8937c e6dac6 7b6b5c', { rump: 'ffffff' }, { bill: 0.3 }],
  'Porzana porzana': ['rail', 40, '9a8a64 9aa4ae 746848', { bill: 'ffd04a' }],
  'Ardea cinerea': ['heron', 185, 'a4b0c4 d5dbe6 4a5268', { bill: 'f2b03c' }, { from: 0.45 }],
  'Cyanistes caeruleus': [
    'songbird',
    19,
    '5aa5e8 ffe84a 4a83c8',
    { head: '8cc8ff', bar: 'ffffff' },
  ],
  'Passer montanus': ['finch', 21, 'b5804e ebe0d2 7d5b3c', { head: 'b0562c' }],
  'Turdus iliacus': ['thrush', 34, 'a08058 f2e6cf 7d6446', { breast: 'd06a42' }],
  'Turdus pilaris': ['thrush', 40, 'a8603c f0e0c4 6e4632', { head: '9fb0c8', rump: 'aebcd2' }],
  'Anthus trivialis': ['songbird', 26, 'b3986c f4e6c0 8b7654', { tailSides: 'ffffff' }],
  'Coloeus monedula': [
    'crow',
    70,
    '5f6488 6c7196 4b5074',
    { head: 'a9b0c6' },
    { beat: 12, tail: 0.32 },
  ],
  'Dryobates minor': ['woodpecker', 26, '6a6c80 f3ead9 565868', { bar: 'ffffff', head: 'e5563c' }],
  'Eremophila alpestris': ['songbird', 32, 'c9a27e ffffff 94785e', { head: 'ffe060' }],
  'Erithacus rubecula': ['songbird', 21, 'a58d68 f0e8dc 7e6c50', { breast: 'ff7a2a' }],
  'Ficedula albicollis': [
    'songbird',
    23,
    '5f6275 ffffff 4d5060',
    { bar: 'ffffff', head: 'ffffff' },
  ],
  'Locustella luscinioides': ['songbird', 20, 'a9835a e8d6bc 84664a', {}, { fork: -0.7 }],
  'Riparia riparia': ['martin', 27, 'b09a82 ffffff 8a7864', { breast: 'a08a72' }, { fork: 0.3 }],
  'Asio otus': ['owl', 95, 'c8945a f0d3a0 7d5a3a', { stripes: 'ecc68c' }, { chord: 0.42 }],
  'Bombycilla garrulus': [
    'thrush',
    34,
    'd3a494 cfa9a0 5a5660',
    { bar: 'ff4a3a', tail: 'ffe030' },
    { tail: 0.28 },
  ],
  'Carpodacus erythrinus': [
    'finch',
    25,
    'a86a58 f4dcd4 6e4a42',
    { head: 'e8304a', breast: 'f05a68' },
  ],
  'Fulica atra': ['rail', 75, '555b74 666c88 474c64', { bill: 'ffffff' }],
  'Glaucidium passerinum': [
    'owl',
    34,
    'a88a6a eee0ca 7c6450',
    { stripes: 'e8dcc4' },
    { bound: 1, beat: 14 },
  ],
  'Motacilla citreola': ['wagtail', 26, 'a9b2bc ffe638 6a7078', { head: 'ffe638', bar: 'ffffff' }],
  'Numenius arquata': ['wader', 90, 'b59a78 ead9c0 7d6a54', { rump: 'ffffff' }, { bill: 0.42 }],
  'Passer domesticus': ['finch', 23, 'a9703f d8d2c8 74502f', { head: '8d8f9a', bar: 'ffffff' }],
  'Aegolius funereus': ['owl', 57, 'a98a68 f0e2c8 7e6650', { stripes: 'f2e6d0' }],
  'Anser anser': ['goose', 165, 'a9a196 cfc7bc 6d675f', { bill: 'ff9a4a', rump: 'ffffff' }],
  'Calidris alpina': [
    'wader',
    36,
    'c08a5a f5ece0 7a5c42',
    { bar: 'ffffff' },
    { bill: 0.14, legs: 0 },
  ],
  'Ciconia ciconia': [
    'crane',
    205,
    'ffffff ffffff 3d3f4c',
    { bill: 'ff4a2a' },
    { from: 0.42, chord: 0.35 },
  ],
  'Emberiza cirlus': ['finch', 24, 'a9803f f5e35a 6c5434', { head: '6d8058' }, { tail: 0.44 }],
  'Garrulus glandarius': ['jay', 55, 'd99c86 e3b2a0 46464f', { bar: '5ab8ff', rump: 'ffffff' }],
  'Motacilla alba': [
    'wagtail',
    28,
    'a8b2be ffffff 5a6070',
    { head: '3f4454', tailSides: 'ffffff' },
  ],
  'Phylloscopus sibilatrix': ['songbird', 21, 'aebf5a fbf6cf 7e8a48', { breast: 'ffee5a' }],
  'Pica pica': [
    'magpie',
    56,
    '5058a0 ffffff ffffff',
    { tail: '3f9f98', head: '464c74' },
    { from: 0.55 },
  ],
  'Recurvirostra avosetta': [
    'wader',
    78,
    'ffffff ffffff 3b3d48',
    { bar: '3b3d48', head: '3b3d48' },
    { bill: 0.26, legs: 0.26 },
  ],
  'Remiz pendulinus': ['songbird', 17, 'b5703f f0dcc0 6e4a32', { head: 'c9cfd8' }],
  'Spilopelia senegalensis': [
    'dove',
    43,
    'cf8a66 e6b9ae 6a5c60',
    { bar: '8fb0d8', tailSides: 'ffffff' },
  ],
  'Sylvia atricapilla': ['songbird', 22, '9a9c9a e2e2de 767876', { head: '45485a' }],
  'Anas crecca': ['duck', 61, 'a5a8a8 f0ece4 767878', { head: 'b8663a', bar: '2fd08a' }],
  'Anthus pratensis': ['songbird', 24, 'a89a70 f2ead0 80764f', { tailSides: 'ffffff' }],
  'Ardea purpurea': ['heron', 135, '8f7288 b8704a 5c4c5c', { head: 'b05a34' }, { neck: 0.18 }],
  'Bucephala clangula': ['duck', 73, '4c5068 ffffff 3f4258', { head: '2f7a66', bar: 'ffffff' }],
  'Columba oenas': ['dove', 66, '9aabc8 b4c0d8 5a6078', { breast: '7fae9e' }],
  'Curruca communis': ['songbird', 21, 'b28a66 f2e6da 86684e', { head: 'a2aab6' }],
  'Curruca nisoria': ['songbird', 25, 'a3a7b2 eef0f2 7c8090'],
  'Dryocopus martius': ['woodpecker', 68, '4d5068 5c5f78 40435a', { head: 'ff3c30' }, { bound: 0 }],
  'Emberiza hortulana': ['finch', 26, 'b98a5c f0a868 7a5c42', { head: 'a5b39a' }, { tail: 0.44 }],
  'Fringilla montifringilla': [
    'finch',
    26,
    '5a5560 ffffff 46424c',
    { breast: 'ff8a3a', rump: 'ffffff' },
  ],
  'Gallinula chloropus': ['rail', 52, '5c5e6c 6a6c80 4a4c5a', { bill: 'ff4330' }],
  'Hieraaetus pennatus': ['raptor', 115, 'a5825c fff3df 4d3f38', {}, { from: 0.45, tail: 0.42 }],
  'Linaria flavirostris': ['finch', 23, 'b8966a efdcc0 6c5843', { rump: 'f0a0a8' }],
  'Locustella naevia': ['songbird', 18, 'a39464 eee4c4 7a6e4c', {}, { fork: -0.7 }],
  'Loxia curvirostra': ['finch', 29, 'd8583c e87050 5c4640', {}, { head: 0.13, bill: 0.07 }],
  'Lullula arborea': ['songbird', 28, 'bd9c70 f6ebd4 86704f', {}, { tail: 0.2, chord: 0.48 }],
  'Melanitta nigra': ['duck', 84, '4b4e62 5a5d74 5f6278', { bill: 'ffb030' }],
  'Perdix perdix': ['gamebird', 46, 'b09878 aab4c2 86725a', { head: 'e08a50', tail: 'c8642f' }],
  'Pluvialis apricaria': ['wader', 70, 'd8b858 f0e6d0 8c7a48', {}, { bill: 0.05, legs: 0 }],
  'Prunella modularis': ['songbird', 20, 'a07c5c b0b6c2 78604a', { head: '98a2b4' }],
  'Ptyonoprogne rupestris': ['martin', 33, 'a89a8c dccfc0 85796c', {}, { fork: 0.05 }],
  'Pyrrhula pyrrhula': ['finch', 25, 'a5b2c6 ff6a55 45485c', { head: '3a3d50', rump: 'ffffff' }],
  'Rallus aquaticus': ['rail', 42, 'a88a5c 8496b4 77623f', { bill: 'ff5040' }, { bill: 0.18 }],
  'Saxicola rubicola': [
    'songbird',
    20,
    '6b5a52 f0a060 524640',
    { head: '3c3a42', breast: 'f07a35' },
  ],
  'Scolopax rusticola': [
    'wader',
    60,
    'b5804e e2c79c 7e5a38',
    { stripes: 'd8aa70' },
    { point: 0.4, chord: 0.42, girth: 0.14, bill: 0.24, legs: 0 },
  ],
  'Somateria mollissima': ['duck', 100, 'ffffff 565a70 4a4d60', { breast: 'ffe0d0' }, { beat: 14 }],
  'Sternula albifrons': [
    'tern',
    53,
    'dfe6f2 ffffff 6a7186',
    { head: '3f4352', bill: 'ffd030' },
    { from: 0.8 },
  ],
  'Tachybaptus ruficollis': ['rail', 42, '8a6f5c c8b49c 6a5648', { head: 'b0503a' }],
  'Tadorna ferruginea': [
    'goose',
    130,
    'ff9a3c ff8a30 3f3f4a',
    { bar: 'ffffff', head: 'ffd9a0' },
    { from: 0.5 },
  ],
};

const PLAIN: Row = ['songbird', 24, 'b8a998 efe7dc 8e8175'];

/** Looks of a species, or of a small brown bird if nobody has described it. */
export function lookOf(species: Pick<Species, 'sci'>): Look {
  const [build, span, colours, marks = {}, own = {}] = BOOK[species.sci] ?? PLAIN;
  const { from = 0.62, ...parts } = own;
  const [above, below, tip] = colours.split(' ').map(c => `#${c}`);
  return {
    build: { ...BUILD[build], ...parts },
    span,
    above,
    below,
    tip,
    from,
    marks: Object.entries(marks).map(([w, c]) => [w as Mark[0], `#${c}`]),
  };
}

/** Name of the build it was given: a finch, an owl. */
export const buildOf = (species: Pick<Species, 'sci'>): keyof typeof BUILD =>
  (BOOK[species.sci] ?? PLAIN)[0];

export const described = (species: Pick<Species, 'sci'>) => species.sci in BOOK;

/**
 * How much bigger or smaller than a sparrow it is drawn. A swan is thirteen times a
 * chiffchaff; drawn so, one of them would be a dot or the other would hide the tower.
 */
export const spread = (species: Pick<Species, 'sci'>) => Math.pow(lookOf(species).span / 28, 0.42);

/** Rows of the table the shader reads, one column to a species. */
export const ROWS = 9;

export function plumage(species: Species[]) {
  const n = species.length;
  const out = new Float32Array(n * ROWS * 4);
  const ink = new Color();
  species.forEach((s, i) => {
    const { build: q, above, below, tip, from, marks } = lookOf(s);
    const row = (r: number, ...v: number[]) => out.set(v, (r * n + i) * 4);
    const paint = (r: number, colour: string, extra: number) => {
      ink.set(colour);
      row(r, ink.r, ink.g, ink.b, extra);
    };
    row(0, q.chord, q.point, q.sweep, q.finger);
    row(1, q.tail, q.fork, q.fan, q.legs);
    row(2, q.neck, q.head, q.girth, q.bill);
    row(3, q.beat, q.glide, q.bound, 0);
    paint(4, above, from);
    paint(5, below, 0);
    paint(6, tip, 0);
    marks.slice(0, 2).forEach(([where, colour], m) => paint(7 + m, colour, PLACE[where]));
  });
  return out;
}
