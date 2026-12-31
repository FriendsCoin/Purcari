import { SONGS } from '../engine/songs';
import type { Place } from './cellar';

/** Voices most people have heard, whether or not they know whose they are. */
const KNOWN = [
  'Cuculus canorus',
  'Strix aluco',
  'Upupa epops',
  'Streptopelia decaocto',
  'Turdus merula',
  'Phasianus colchicus',
  'Coturnix coturnix',
  'Grus grus',
  'Corvus corax',
  'Pica pica',
  'Otus scops',
  'Bubo bubo',
  'Oriolus oriolus',
  'Hirundo rustica',
  'Parus major',
  'Columba palumbus',
  'Botaurus stellaris',
  'Anser anser',
  'Dendrocopos major',
  'Merops apiaster',
  'Numenius arquata',
  'Ciconia ciconia',
];

/** Told apart by the ear at once, or not at all: never in one round. */
const ALIKE = [
  ['Streptopelia decaocto', 'Columba palumbus', 'Upupa epops', 'Cuculus canorus'],
  ['Strix aluco', 'Bubo bubo', 'Otus scops'],
  ['Corvus corax', 'Pica pica'],
  ['Dendrocopos major', 'Ciconia ciconia'],
  ['Hirundo rustica', 'Merops apiaster'],
  ['Grus grus', 'Anser anser'],
];

export interface Round {
  /** Who is on the three stands, as places in the cellar, and which one sings. */
  guests: number[];
  singer: number;
}

/** Three shadows and one song, never the same singer twice until all have sung. */
export class Tasting {
  private readonly pool: Place[];
  private deck: Place[] = [];

  constructor(places: Place[]) {
    this.pool = KNOWN.flatMap(name => {
      const place = places.find(each => each.scientific === name);
      return place && SONGS[name] ? [place] : [];
    });
  }

  deal(): Round {
    if (this.deck.length === 0) this.deck = shuffled(this.pool);
    const singer = this.deck.pop() as Place;
    const clash = (a: Place, b: Place): boolean =>
      ALIKE.some(kin => kin.includes(a.scientific ?? '') && kin.includes(b.scientific ?? ''));
    const guests = [singer];
    for (const other of shuffled(this.pool)) {
      if (guests.length === 3) break;
      if (!guests.includes(other) && !guests.some(guest => clash(guest, other))) guests.push(other);
    }
    return { guests: shuffled(guests).map(place => place.index), singer: singer.index };
  }
}

function shuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
