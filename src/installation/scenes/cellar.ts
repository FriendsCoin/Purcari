import { Vector3 } from 'three';
import { atlas, points } from '../data/atlas';
import { beast } from '../data/bestiary';
import { CAST } from '../data/cast';
import once from '../data/once.json';
import { kindOf, measure } from './ark';

/**
 * Chapter VII is laid down in the cellar of the house, and this is the plan of it.
 *
 * A voice is a bottle. A barrel of the size every cellar has holds three hundred
 * of them, so the greenfinch, heard 255 times, very nearly fills one; and the
 * volume of every cask here is its count and nothing else. Up to six voices are
 * not poured together, they stand as so many bottles. They line a long vault, the
 * most heard at the door and the rest behind, and at the end of it is a round hall
 * for the twenty-nine that were heard a single time.
 *
 * One unit is half a metre.
 */

/** Bottles in a barrel of 225 litres, and what one of them holds. */
const BARREL = 300;
export const LITRES = 0.75;
/** That barrel, in units: from head to head, and across the belly. */
export const LONG = 1.9;
export const WIDE = 1.4;

/** The vault, the ledges on either side of it, and the arches that carry it. */
export const VAULT = {
  wall: 3.7,
  spring: 1.3,
  ledge: 1.5,
  step: 0.26,
  bay: 6.4,
  rib: 0.34,
  arch: 0.72,
};
/** The round hall: its wall, where its ledge begins, and where the dome does. */
export const HALL = { r: 8, ledge: 5.7, spring: 2.3 };
/** The way out of it, on the far side: half its width, and where its arch begins. */
export const GATE = { half: 2.4, spring: 2.1 };
/** The front door, behind the visitor. */
export const FRONT = 9;
/** The stands before the gate: how far off the middle of the hall, and how far apart. */
export const STANDS = { out: 3.1, apart: 1.18, scale: 0.56 };

/** Turn of a cask on its ledge, toward whoever comes in, in radians. */
const TOWARD = 0.72;
/** Animals are a little larger here than their casks would have them. */
const LARGER = 1.66;
/** What the machine never heard: these were taken by the camera traps. */
const PICTURED = new Set(['Renard', 'Lievre', 'Chien', 'Inconnu']);
/** Entered twice under two spellings, or by the number in the picture. */
const SAME: Record<string, string> = {
  'Mesange Charbonniere': 'Mésange charbonnière',
  '2 Chiens': 'Chien',
  '3 Chiens': 'Chien',
};

export interface Place {
  index: number;
  name: string;
  /** Null for the two pictures nobody could put a name to. */
  scientific: string | null;
  guild: string;
  count: number;
  hourly: number[];
  kind: 'cask' | 'bottles' | 'single';
  /** Heard, or caught on a picture. */
  seen: boolean;
  /** Its cask, or the middle of its bottles; and which way that is turned. */
  at: Vector3;
  turn: number;
  /** Of a cask, against the full barrel. */
  scale: number;
  /** One for each bottle, where there are bottles. */
  bottles: Vector3[];
  /** Under the animal's feet, and how large it is. */
  stand: Vector3;
  size: number;
  /** From the lowest point of it to the branch it was modelled on. */
  drop: number;
  candle: Vector3;
  /** Of one heard a single time: the day, the hour, and how sure the machine was. */
  once: { day: number; hour: number; sure: number } | null;
}

interface Kept {
  name: string;
  scientific: string | null;
  guild: string;
  count: number;
  hourly: number[];
  species: number[];
}

function inventory(): Kept[] {
  const kept = new Map<string, Kept>();
  atlas.species.forEach((species, i) => {
    const name = SAME[species.name] ?? species.name;
    const known = kept.get(name);
    if (known) {
      known.count += species.count;
      known.hourly = known.hourly.map((v, h) => v + species.hourly[h]);
      known.species.push(i);
    } else
      kept.set(name, {
        name,
        scientific: CAST[i].scientific,
        guild: species.guild,
        count: species.count,
        hourly: species.hourly,
        species: [i],
      });
  });
  return [...kept.values()].sort((a, b) => b.count - a.count);
}

/** The minute a kind was heard for the only time. */
function minuteOf(species: number): { day: number; hour: number } {
  for (let i = 0; i < points.count; i += 1)
    if (points.species[i] === species) return { day: points.day[i], hour: points.minute[i] / 60 };
  return { day: 0, hour: 0 };
}

export interface Cellar {
  places: Place[];
  /** The middle of the hall, down the axis of the vault. */
  hall: number;
  /** Where the vault opens into it. */
  arch: number;
  /** The gate. */
  gate: number;
  stands: Vector3[];
  /** Where half of all the voices are behind you, then three quarters, then nine tenths. */
  marks: { share: number; z: number; place: number }[];
}

export function layCellar(): Cellar {
  const kept = inventory();
  const places: Place[] = [];
  // Either side has its own reckoning, and whoever is next goes where there is room
  // nearest the door.
  const reach = { left: -5.2, right: -6.1 };
  const marks: Cellar['marks'] = [];
  let sum = 0;

  kept.forEach((each, index) => {
    const { size: natural, drop } = each.scientific
      ? measure(each.scientific)
      : { size: 0.4, drop: 0 };
    const size = Math.min(1.7, natural * LARGER);
    const sits = each.scientific ? kindOf(each.scientific, natural) : 'branch';
    const place: Place = {
      index,
      name: each.name,
      scientific: each.scientific,
      guild: each.guild,
      count: each.count,
      hourly: each.hourly,
      kind: each.count === 1 ? 'single' : each.count <= 6 ? 'bottles' : 'cask',
      seen: PICTURED.has(each.name),
      at: new Vector3(),
      turn: 0,
      scale: Math.cbrt(each.count / BARREL),
      bottles: [],
      stand: new Vector3(),
      size,
      drop: sits === 'branch' ? drop * (size / natural) : 0,
      candle: new Vector3(),
      once: null,
    };
    places.push(place);
    sum += each.count;

    if (place.kind === 'single') {
      const score = (once as Record<string, number>)[each.name] ?? 0;
      place.once = { ...minuteOf(each.species[0]), sure: score };
      return;
    }

    const side = reach.left >= reach.right ? -1 : 1;
    const key = side < 0 ? 'left' : 'right';
    const from = reach[key];
    const width = wide(place);
    if (place.kind === 'cask') {
      const { scale } = place;
      const cask = scale * (WIDE * Math.cos(TOWARD) + LONG * Math.sin(TOWARD));
      const x = side * Math.max(2.02, VAULT.wall - 0.3 - scale * LONG * 0.62 - 0.5 * (1 - scale));
      place.at.set(x, VAULT.step, from - cask / 2);
      place.turn = Math.atan2(-Math.sin(TOWARD), -side * Math.cos(TOWARD));
      if (besideIt(place)) {
        place.stand.set(side * 2.3, VAULT.step, from - cask - width / 2 + 0.05);
        reach[key] = from - cask - width - 0.1;
      } else {
        place.stand.set(x, VAULT.step + scale * WIDE, from - cask / 2);
        reach[key] = from - Math.max(cask, width) - 0.34;
      }
    } else {
      const cluster = Math.ceil(each.count / 2) * 0.2;
      place.stand.set(side * 2.36, VAULT.step, from - width / 2);
      place.at.set(side * 1.98, VAULT.step, from - width - cluster / 2);
      for (let i = 0; i < each.count; i += 1)
        place.bottles.push(
          new Vector3(
            side * (1.9 + 0.2 * (i % 2)),
            VAULT.step,
            from - width - 0.1 - Math.floor(i / 2) * 0.2 - (i % 2) * 0.09
          )
        );
      reach[key] = from - width - cluster - 0.34;
    }
    place.candle.set(side * (VAULT.ledge + 0.2), VAULT.step, reach[key] + 0.12);

    for (const share of [0.5, 0.75, 0.9])
      if (sum / atlas.meta.total >= share && !marks.some(mark => mark.share === share))
        marks.push({ share, z: Math.min(reach.left, reach.right) + 0.1, place: index });
  });

  // -- the hall, in the order they were heard -----------------------------------
  const last = Math.min(reach.left, reach.right);
  const arch = last - 1.3;
  const hall = arch - Math.sqrt(HALL.r ** 2 - VAULT.wall ** 2);
  const singles = places.filter(place => place.once).sort((a, b) => stamp(a) - stamp(b));
  // Round by the left of the gate to the arch, and on from the arch to its right.
  const half = Math.ceil(singles.length / 2);
  [singles.slice(0, half), singles.slice(half).reverse()].forEach((row, i) => {
    const side = i === 0 ? -1 : 1;
    const from = 0.42;
    const to = Math.PI - 0.58;
    const room = row.reduce((total, place) => total + wide(place) + 0.24, 0);
    let along = 0;
    for (const place of row) {
      const own = wide(place) + 0.24;
      const angle = side * (from + ((along + own / 2) / room) * (to - from));
      const step = ((to - from) / room) * own;
      along += own;
      const put = (out: Vector3, r: number, off: number): Vector3 =>
        out.set(
          Math.sin(angle + side * off) * r,
          VAULT.step,
          hall - Math.cos(angle + side * off) * r
        );
      put(place.stand, 6.95, -0.1 * step);
      put(place.at, 6.3, 0.3 * step);
      put(place.candle, 5.95, -0.42 * step);
      place.turn = Math.atan2(place.at.x, place.at.z - hall) + Math.PI;
      place.bottles.push(place.at.clone());
    }
  });

  return {
    places,
    hall,
    arch,
    gate: hall - HALL.r,
    stands: [0, -1, 1].map(
      i => new Vector3(i * STANDS.apart, 0, hall - STANDS.out - Math.abs(i) * 0.12)
    ),
    marks,
  };
}

const stamp = (place: Place): number => (place.once ? place.once.day * 24 + place.once.hour : 0);

/** Room along the ledge for the animal alone. */
function wide(place: Place): number {
  const found = place.scientific ? beast(place.scientific) : undefined;
  if (!found) return 0.2;
  const tall = found.hi[1] - (found.water ? 0 : found.lo[1]);
  const long = found.hi[0] - found.lo[0];
  const scale = place.size / Math.max(tall, long * 0.78);
  return Math.max(0.5, Math.min(1.7, long * scale * 0.8));
}

/** Too large to sit on what it filled. */
function besideIt(place: Place): boolean {
  return place.size > 1.02 && place.scale < 0.75;
}
