import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector3 } from 'three';
import { beast } from '../data/bestiary';
import { CAST } from '../data/cast';
import { passages } from '../data/passages';
import senses from '../data/senses.json';
import { kindOf, measure } from './ark';
import { clamp } from './ChapterBase';
import { LAND } from './chorusLand';
import { type Seat, seats, STUMP } from './oak';

/**
 * Who is in the glade of Chapter IX, where they stand, and the ground itself.
 *
 * Not everybody: of the hundred and fifteen birds that were heard, the ones there
 * is room for at a size that does them justice. Of the fifteen animals that were
 * seen, all of them; and in both lists, the four that are in both.
 */

/** Heard, by scientific name, best known first: the first ones get a place on any screen. */
const HEARD_IN_TREE = [
  'Merops apiaster',
  'Strix aluco',
  'Oriolus oriolus',
  'Cuculus canorus',
  'Upupa epops',
  'Otus scops',
  'Carduelis carduelis',
  'Streptopelia turtur',
  'Bubo bubo',
  'Luscinia megarhynchos',
  'Hirundo rustica',
  'Corvus corax',
  'Turdus merula',
  'Chloris chloris',
  'Tyto alba',
  'Phoenicurus phoenicurus',
  'Athene noctua',
  'Coccothraustes coccothraustes',
  'Columba palumbus',
  'Fringilla coelebs',
  'Caprimulgus europaeus',
  'Turdus philomelos',
  'Buteo buteo',
  'Cyanistes caeruleus',
  'Streptopelia decaocto',
  'Nycticorax nycticorax',
  'Muscicapa striata',
  'Asio otus',
  'Linaria cannabina',
  'Corvus frugilegus',
];

/** The four that both know, and the three of them that sit by themselves. */
export const SHARED = [
  'Phasianus colchicus',
  'Parus major',
  'Lanius collurio',
  'Erithacus rubecula',
] as const;

/** On the ground: x and z in the glade's own units, and how large. */
const ON_GROUND: [scientific: string, x: number, z: number, size: number][] = [
  ['Phasianus colchicus', 1.75, -9.7, 1.2],
  ['Vulpes vulpes', 2.55, -11.2, 1.6],
  ['Canis aureus', -1.95, -12.6, 1.75],
  ['Sus scrofa', 3.7, -13.6, 2.15],
  ['Meles meles', 0.3, -11.4, 1.35],
  ['Capreolus capreolus', -0.45, -14.0, 2.4],
  ['Lepus europaeus', 3.85, -11.4, 1.1],
  ['Canis lupus', 2.05, -14.8, 1.8],
  ['Equus caballus', 5.2, -17.0, 3.2],
  ['Martes martes', 1.75, -12.3, 1.05],
  ['Felis catus', 4.65, -12.9, 1.0],
  ['Felis silvestris', -1.05, -11.0, 1.1],
  ['Grus grus', -1.65, -15.4, 2.3],
  ['Coturnix coturnix', 0.75, -9.3, 0.6],
];

/** As they are modelled on their feet, where they were first modelled in mid-bound. */
const BODIES: Record<string, string> = { 'Lepus europaeus': 'Lepus europaeus · au pas' };

export interface Member {
  /** As the survey has it, in French. */
  name: string;
  scientific: string;
  body: string;
  heard: boolean;
  seen: boolean;
  /** Under its feet, and how large it is there. */
  home: Vector3;
  size: number;
  /** From the lowest point of it to the branch it was modelled on. */
  drop: number;
  /** On a bough, up the trunk, on the ground, or on the stump. */
  on: 'bough' | 'trunk' | 'ground' | 'stump';
  /** False where this screen has no room for it. */
  here: boolean;
}

const heardAs = new Map(
  CAST.flatMap(({ name, scientific }) =>
    scientific && name in senses.heard ? [[scientific, name] as const] : []
  )
);
const seenAs = new Map(passages.species.map(each => [each.scientific, each.fr]));

export function gather(): Member[] {
  const member = (
    scientific: string,
    on: Member['on'],
    home: Vector3,
    size: number,
    here: boolean
  ): Member => {
    const { size: natural, drop } = measure(scientific);
    return {
      name: heardAs.get(scientific) ?? seenAs.get(scientific) ?? scientific,
      scientific,
      body: BODIES[scientific] ?? scientific,
      heard: heardAs.has(scientific),
      seen: seenAs.has(scientific),
      home,
      size,
      drop: on === 'ground' || on === 'trunk' ? 0 : drop * (size / natural),
      on,
      here,
    };
  };
  const perched = (scientific: string): number =>
    clamp(measure(scientific).size * 1.72, 0.68, scientific === 'Bubo bubo' ? 1.32 : 1.12);

  return [
    ...ON_GROUND.map(([scientific, x, z, size]) =>
      member(scientific, 'ground', new Vector3(x, 0, z), size, true)
    ),
    member('Erithacus rubecula', 'stump', new Vector3(STUMP.x, STUMP.top, STUMP.z), 0.72, true),
    member('Dendrocopos syriacus', 'trunk', new Vector3(0.88, 1.55, -12.18), 0.78, true),
    ...['Parus major', 'Lanius collurio', ...HEARD_IN_TREE]
      .filter(scientific => beast(scientific) && kindOf(scientific, 1) !== 'water')
      .map(scientific => member(scientific, 'bough', new Vector3(), perched(scientific), false)),
  ];
}

/**
 * Sits the birds down. `shows` says of a place how well it can be seen on this
 * screen, 0..1; the best places are given out first, and whoever is left when
 * they run out is not here today.
 */
export function sitDown(members: Member[], shows: (at: Vector3) => number): void {
  const free = seats().filter(seat => shows(seat.at) > 0.75);
  const first = (bough: number): Seat | undefined => {
    const i = free.findIndex(seat => seat.bough === bough && Math.abs(seat.at.x - 0.95) > 1.6);
    return i < 0 ? undefined : free.splice(i, 1)[0];
  };
  // The two that both instruments know stay by the trunk, one on either side.
  const kept: Record<string, Seat | undefined> = {
    'Parus major': first(0),
    'Lanius collurio': first(3),
  };
  // Over the whole tree, and not one bough after another.
  const order = free
    .map((seat, i) => ({ seat, key: (i * 0.61803) % 1 }))
    .sort((a, b) => a.key - b.key)
    .map(each => each.seat);
  let next = 0;
  for (const member of members) {
    if (member.on !== 'bough') {
      member.here = member.on !== 'ground' || shows(member.home) > 0.3;
      continue;
    }
    const seat = member.scientific in kept ? kept[member.scientific] : order[next++];
    member.here = seat !== undefined;
    if (seat) member.home.copy(seat.at);
  }
}

// -------------------------------------------------------------- the ground --

const NEAR = 1.1;
const FAR = 170;
const WIDE = 1.15;
const MAP = { across: 256, up: 256 };

const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Grass where the glade is, vines from its edge on, and a way in from the house. */
export class Glade {
  /** Red: how much of a vine may stand here. Green: how near the way is. */
  readonly map = new DataTexture(
    new Uint8Array(MAP.across * MAP.up * 4),
    MAP.across,
    MAP.up,
    RGBAFormat,
    UnsignedByteType
  );
  readonly scale: [number, number, number] = [0.5 / WIDE, Math.log(NEAR), 1 / Math.log(FAR / NEAR)];
  private laid = NaN;

  constructor() {
    this.map.minFilter = LinearFilter;
    this.map.magFilter = LinearFilter;
  }

  /** `back` is how far the visitor stands from where a wall has them. */
  lay(back: number, house: number): void {
    if (back === this.laid) return;
    this.laid = back;
    const pixels = this.map.image.data as Uint8Array;
    const { across, up } = MAP;
    for (let j = 0; j < up; j += 1) {
      const d = NEAR * Math.pow(FAR / NEAR, (j + 0.5) / up);
      // From the visitor's left hand round behind the oak, and up to the house.
      const far = ramp(9 + back, 46 + back, d);
      const way =
        Math.tan(house) * d * far + (-2.6 - 1.7 * Math.sin((d - back) * 0.13)) * (1 - far);
      const half = 0.62 + d * 0.012;
      for (let i = 0; i < across; i += 1) {
        const x = ((i + 0.5) / across - 0.5) * 2 * WIDE * d;
        const off = Math.abs(x - way) / half;
        const edge = 0.7 * Math.sin(x * 0.7) + 0.5 * Math.sin(x * 1.9 + 2);
        const grown = Math.min(ramp(1.2, 2.3, off), ramp(19.5 + back, 24 + back, d + edge));
        const o = (j * across + i) * 4;
        pixels[o] = Math.round(clamp(grown, 0, 1) * 255);
        pixels[o + 1] = Math.round(clamp(1 - off / 3, 0, 1) * 255);
        pixels[o + 2] = 0;
        pixels[o + 3] = 255;
      }
    }
    this.map.needsUpdate = true;
  }

  dispose(): void {
    this.map.dispose();
  }
}

/** The eye over the grass: lower than anywhere else, so that they stand tall. */
export const EYE = Math.min(2.2, LAND.eye);
