/**
 * Plumage as it is close by. In the flocks the colours are lifted so that a bird can be
 * told at dusk; on a branch a metre away it wears its own.
 */

import type { Species } from '../data';
import { lookOf, type Look } from '../plumage';

type Mark = Look['marks'][number][0];
/** Above, below, long feathers of the wing; then the marks that differ. */
const REAL: Record<string, [string, Partial<Record<Mark, string>>?]> = {
  'Hirundo rustica': ['24336c f0dcc0 1a2140', { breast: '93381f' }],
  'Delichon urbicum': ['25305a f7f5f0 1c2238'],
  'Turdus merula': ['2a2728 332f30 211e20'],
  'Corvus corax': ['22232d 2a2b36 1a1b24'],
  'Corvus frugilegus': ['24252f 2c2d39 1b1c26', { bill: '9f9893' }],
  'Coloeus monedula': ['20212a 2c2d36 17181f', { head: '8a8f9b' }],
  'Pica pica': ['17181f f7f5f0 1c3358', { tail: '1f5a50', head: '14151c' }],
  'Dendrocopos major': ['18191e efe4d0 1a1b20', { rump: 'cf2a1f' }],
  'Dendrocopos syriacus': ['18191e efe4d0 1a1b20', { rump: 'd9705e' }],
  'Dendrocoptes medius': ['1b1c21 efdcb8 1c1d22'],
  'Dryobates minor': ['1b1c21 e8dcc6 1c1d22'],
  'Dryocopus martius': ['232329 2a2a32 1b1b21'],
  'Fulica atra': ['1d1f26 292b32 17191f'],
  'Gallinula chloropus': ['2f2a26 3b3f49 231f1c'],
  'Cuculus canorus': ['78828f dfe2e4 4b515c'],
  'Buteo buteo': ['5f4330 cdb28c 3b2a20', { breast: '7b5638' }],
  'Hieraaetus pennatus': ['7d5d42 f1e3cc 2f2520'],
  'Strix aluco': ['8a6240 d3b487 5d4129', { stripes: 'd9bd92' }],
  'Bubo bubo': ['7f5730 cf9f63 48321f', { stripes: 'b98a50' }],
  'Asio otus': ['8d653c d9b57e 54391f', { stripes: 'c79c62' }],
  'Nycticorax nycticorax': ['1f2735 e9ebec 8d96a6', { head: '1c2230' }],
  'Ixobrychus minutus': ['1c1f28 dfbf8b 15171d', { bar: 'e5cd9c' }],
  'Ardea cinerea': ['8792a2 dfe2e6 2b303c'],
  'Ardea purpurea': ['5a5266 9c5a38 33303c', { head: 'a5603a' }],
  'Grus grus': ['8b919b a3a8b0 33363e', { head: '2a2c33' }],
  'Ciconia ciconia': ['f7f5f0 fbfaf6 17181d', { bill: 'd8371f' }],
  'Ficedula hypoleuca': ['222228 f6f4ef 1b1b20'],
  'Ficedula albicollis': ['1d1d22 f6f4ef 1a1a1e'],
  'Phoenicurus phoenicurus': ['7c8492 dd7636 5a4c48', { tail: 'b9502a' }],
  'Parus major': ['6d8748 f0d23a 46566c', { head: '15171e' }],
  'Cyanistes caeruleus': ['6f9460 f2dc48 3b6bb0', { head: '3f7fd0' }],
  'Bucephala clangula': ['1a1c23 f7f7f4 17181e', { head: '1c4c3e' }],
  'Melanitta nigra': ['212229 282932 2e2f38'],
  'Somateria mollissima': ['f5f3ee 1b1c22 1b1c22'],
  'Motacilla alba': ['8b939c f7f7f5 33363e', { head: '17181d' }],
  'Carduelis carduelis': ['a87a4a f0e4d0 17161a', { head: 'f1e8dc', bar: 'ffcf1e' }],
  'Fringilla coelebs': ['7f5644 c9876c 25252b', { head: '6c84a3' }],
  'Fringilla montifringilla': ['2b292d f5f2ec 1f1e22', { breast: 'ee8432' }],
  'Pyrrhula pyrrhula': ['8791a0 e55f4b 17181e', { head: '14151b' }],
  'Merops apiaster': ['a85a26 35a3b4 2c7485', { breast: 'f5c828', rump: 'd99a3a' }],
  'Oriolus oriolus': ['f3c214 f8d030 1b1b20', { tail: '1f1d18' }],
  'Phasianus colchicus': ['a85d2c 8a401e a9845a', { head: '14473e' }],
  'Luscinia luscinia': ['7f5f45 d5c9b8 63462f', { tail: '8d4f30' }],
  'Luscinia megarhynchos': ['93603a dccbb4 704a2f', { tail: 'a5522b' }],
  'Upupa epops': ['d5956c dfa37d 1f1d22'],
  'Caprimulgus europaeus': ['75624c 8a745a 4b3f33'],
  'Streptopelia decaocto': ['c2b09c ddd0c6 675c59'],
  'Streptopelia turtur': ['b9743c dcb4a6 4b4850'],
  'Spilopelia senegalensis': ['a9643f d9a99c 4d454c', { bar: '7c95b5' }],
  'Columba palumbus': ['7d889a b6a5b2 484e5a', { breast: 'b88690' }],
  'Columba oenas': ['73829a 98a4b7 434956', { breast: '6b9486' }],
  'Perdix perdix': ['86704f 959da7 5f4f3a', { head: 'bd6c36' }],
  'Coturnix coturnix': ['8f6f44 d9bf8e 68502f'],
  'Linaria cannabina': ['8a5936 dfccb3 3c332d', { breast: 'c0322c' }],
  'Chloris chloris': ['7f9038 b7bd52 454a33', { bar: 'f3d324' }],
  'Muscicapa striata': ['8f8176 ebe4da 685d54'],
  'Erithacus rubecula': ['7b6647 ece4d6 5d4e39', { breast: 'e06a22' }],
  'Loxia curvirostra': ['b23f28 cf5a3e 41302b'],
  'Saxicola rubicola': ['3c2f28 ec9c5c 2b231f', { head: '18171a', breast: 'e06a2c' }],
  'Sylvia atricapilla': ['85877f d3d3ce 62645e', { head: '17181c' }],
  'Lanius collurio': ['9c5230 ecc9bd 4a382f', { head: '8b9db8' }],
  'Tringa ochropus': ['3c3f45 f7f7f4 2c2e35'],
};

const deep = (hex: string) =>
  `#${[1, 3, 5]
    .map(i => {
      const c = 255 * (parseInt(hex.slice(i, i + 2), 16) / 255) ** 1.28;
      return Math.round(c).toString(16).padStart(2, '0');
    })
    .join('')}`;

export function closeLook(species: Pick<Species, 'sci'>): Look {
  const look = lookOf(species);
  const [colours, own] = REAL[species.sci] ?? [];
  const [above, below, tip] = colours
    ? colours.split(' ').map(c => `#${c}`)
    : [look.above, look.below, look.tip].map(deep);
  const marks = new Map(look.marks.map(([where, hue]) => [where, colours ? hue : deep(hue)]));
  for (const [where, hue] of Object.entries(own ?? {})) marks.set(where as Mark, `#${hue}`);
  return { ...look, above, below, tip, marks: [...marks] };
}
