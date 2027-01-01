import { atlas, points } from '../data/atlas';
import { beast } from '../data/bestiary';
import { CAST } from '../data/cast';

/**
 * Who is aboard, and where.
 *
 * Seventeen days, seventeen boats. A kind has the same place on every boat it
 * comes with, so that a day without it is a day with a gap. There are more kinds
 * than places: those that never travelled together may share one.
 */

/** The arms of the vine, as they are carved in `scripts/bestiary/boat.mjs`. */
const ARMS: [height: number, reach: number][] = [
  [1.25, 2.52],
  [1.72, 2.55],
  [2.18, 2.18],
  [2.62, 1.78],
  [3.04, 1.38],
  [3.42, 0.6],
];
/** From one bird on a branch to the next, in metres of boat. */
const ELBOW = 0.42;
const HALF = 3.3;

export const RECORDERS = atlas.stations.length;

export interface Seat {
  /** Metres from amidships at the waterline: to the bow, up, to starboard. */
  x: number;
  y: number;
  z: number;
  /** Looks to the bow, or back. */
  ahead: boolean;
  kind: Kind;
}

type Kind = 'branch' | 'rail' | 'deck' | 'trunk' | 'water' | 'air';

export interface Passenger {
  species: number;
  scientific: string;
  /** Height, or length for a long one, in metres of boat. */
  size: number;
  /** From the lowest point of it to the branch it was modelled on. */
  drop: number;
  seat: Seat;
  /** The recorders that heard it that day, one bit each. */
  heardBy: number;
  voices: number;
}

export interface Boat {
  day: number;
  date: string;
  /** Hours since the first midnight: the busiest hour of its day. */
  hour: number;
  voices: number;
  species: number;
  passengers: Passenger[];
  /** Voices and pictures by recorder. */
  heard: number[];
  /** Of them, the pictures. */
  pictures: number[];
  /** How many kinds nobody but this recorder heard. */
  alone: number[];
}

/** Those modelled on their own feet, with nothing under them. */
const STANDS = new Set([
  'Phasianus colchicus',
  'Numenius arquata',
  'Calidris alpina',
  'Tringa ochropus',
  'Botaurus stellaris',
  'Coturnix coturnix',
  'Grus grus',
  'Ardea cinerea',
  'Ciconia ciconia',
  'Zapornia parva',
  'Porzana porzana',
  'Numenius phaeopus',
  'Fulica atra',
  'Recurvirostra avosetta',
  'Anser anser',
  'Scolopax rusticola',
  'Gallinula chloropus',
  'Bucephala clangula',
  'Tachybaptus ruficollis',
  'Ardea purpurea',
  'Melanitta nigra',
  'Pluvialis apricaria',
  'Rallus aquaticus',
  'Anas crecca',
  'Sternula albifrons',
  'Tadorna ferruginea',
  'Perdix perdix',
]);
/** And those that hold on to a trunk. */
const CLIMBS = /^(Dryocopus|Dendrocopos|Leiopicus|Dryobates) /;

/** Small ones a little large, large ones a little small, so that all are seen. */
export function measure(scientific: string): { size: number; drop: number } {
  const b = beast(scientific);
  if (!b) return { size: 0.3, drop: 0 };
  const tall = b.hi[1] - (b.water ? 0 : b.lo[1]);
  const natural = Math.max(tall, (b.hi[0] - b.lo[0]) * 0.78);
  const size = 0.48 * Math.pow(natural / 0.2, CLIMBS.test(scientific) ? 0.3 : 0.47);
  return { size, drop: b.perch ? ((b.perch - b.lo[1]) * size) / natural : 0 };
}

export function kindOf(scientific: string, size: number): Kind {
  const b = beast(scientific);
  if (b?.water) return 'water';
  if (b?.flies) return 'air';
  if (CLIMBS.test(scientific)) return 'trunk';
  if (CAST_GROUNDED.has(scientific) || (STANDS.has(scientific) && size > 0.6)) return 'deck';
  return STANDS.has(scientific) ? 'rail' : 'branch';
}

const CAST_GROUNDED = new Set(['Vulpes vulpes', 'Lepus europaeus', 'Canis lupus']);

const rail = (x: number): number => 0.64 + (x > 0 ? 0.66 : 0.5) * Math.pow(Math.abs(x / HALF), 3.2);
export const beam = (x: number): number =>
  0.03 + 0.93 * Math.pow(1 - Math.pow(Math.abs(x / HALF), 2.7), 0.62);

/** Where the five lanterns hang, over the side the visitor sees. */
export const IRONS = [-2, -1, 0, 1, 2].map(x => ({
  x,
  y: rail(x) - 0.17,
  z: beam(x) + 0.2,
}));

function places(): Record<Kind, Seat[]> {
  const seats: Record<Kind, Seat[]> = {
    branch: [],
    rail: [],
    deck: [],
    trunk: [],
    water: [],
    air: [],
  };
  const put = (kind: Kind, x: number, y: number, z: number, ahead = x >= 0): void => {
    seats[kind].push({ x, y, z, ahead, kind });
  };
  ARMS.forEach(([y, reach], tier) => {
    for (let x = 0.4; x < reach - 0.02; x += ELBOW)
      for (const side of [1, -1]) {
        const turned = (Math.round(x * 10) + tier * 3) % 5 === 0;
        put('branch', side * x, y + 0.045, 0.05, side > 0 !== turned);
      }
  });
  // From the middle of the vine outward.
  const off = (seat: Seat): number => Math.hypot(seat.x - 0.5, (seat.y - 1.9) * 1.4);
  seats.branch.sort((a, b) => off(a) - off(b));
  for (let i = 0; i < 12; i += 1) {
    // Out from the middle, between the irons.
    const x = (i % 2 ? -1 : 1) * (0.25 + 0.5 * (i >> 1));
    if (Math.abs(x) < 2.6) put('rail', x, rail(x) + 0.05, beam(x) - 0.02);
  }
  for (const [x, z] of [
    [1.25, 0.42],
    [-1.35, 0.42],
    [2.5, 0.05],
    [-2.45, 0.05],
    [0.45, 0.5],
    [-0.5, 0.52],
    [1.85, 0.2],
    [-1.95, 0.2],
  ])
    put('deck', x, 0.42, z);
  for (const [y, side] of [
    [2.24, 1],
    [1.3, -1],
    [1.77, 1],
    [2.68, -1],
    [0.8, 1],
  ])
    put('trunk', side * 0.05, y, 0.1, side < 0);
  put('water', -3.7, 0, 0.9, true);
  put('water', -2.5, 0, 2.5, true);
  put('air', 0.9, 4.75, 0.3, true);
  return seats;
}

export function embark(): Boat[] {
  const days = atlas.days.map(() => new Map<string, Omit<Passenger, 'seat' | 'size' | 'drop'>>());
  const hours = atlas.days.map(() => new Uint16Array(24));
  const boats: Boat[] = atlas.days.map((day, i) => ({
    day: i,
    date: day.date,
    hour: 0,
    voices: 0,
    species: day.species,
    passengers: [],
    heard: new Array<number>(RECORDERS).fill(0),
    pictures: new Array<number>(RECORDERS).fill(0),
    alone: new Array<number>(RECORDERS).fill(0),
  }));

  for (let i = 0; i < points.count; i += 1) {
    const boat = boats[points.day[i]];
    const by = 1 << points.station[i];
    boat.heard[points.station[i]] += 1;
    if (i < points.voices) boat.voices += 1;
    else boat.pictures[points.station[i]] += 1;
    hours[boat.day][Math.floor(points.minute[i] / 60)] += 1;
    const scientific = CAST[points.species[i]]?.scientific;
    if (!scientific) continue;
    const known = days[boat.day].get(scientific);
    if (known) {
      known.heardBy |= by;
      known.voices += 1;
    } else
      days[boat.day].set(scientific, {
        species: points.species[i],
        scientific,
        heardBy: by,
        voices: 1,
      });
  }

  for (const boat of boats) {
    const most = Math.max(...hours[boat.day]);
    boat.hour = boat.day * 24 + hours[boat.day].indexOf(most) + 0.5;
    for (const { heardBy } of days[boat.day].values())
      for (let s = 0; s < RECORDERS; s += 1) if (heardBy === 1 << s) boat.alone[s] += 1;
  }

  // The most faithful choose first, and sit nearest the middle: before them the
  // scops owl, who has the first boat almost to itself. Large birds go to the
  // ends of the branches, where there is sky over them.
  const kinds = new Map<string, number[]>();
  days.forEach((aboard, day) => {
    for (const scientific of aboard.keys())
      kinds.set(scientific, [...(kinds.get(scientific) ?? []), day]);
  });
  const free = places();
  const taken = new Map<Seat, Set<number>>();
  const seated = new Map<string, { seat: Seat; size: number; drop: number }>();
  const early = (name: string): number => (name === 'Otus scops' ? 0 : 1);
  const order = [...kinds].sort(
    (a, b) => early(a[0]) - early(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0])
  );
  for (const [scientific, on] of order) {
    const { size, drop } = measure(scientific);
    const kind = kindOf(scientific, size);
    const own = kind === 'branch' && size > 0.72 ? [...free.branch].reverse() : free[kind];
    const wanted = [...own, ...(kind === 'rail' ? free.deck : free.rail)];
    const seat = wanted.find(each => !on.some(day => taken.get(each)?.has(day)));
    if (!seat) continue;
    const days_ = taken.get(seat) ?? new Set<number>();
    for (const day of on) days_.add(day);
    taken.set(seat, days_);
    seated.set(scientific, { seat, size, drop: kind === 'branch' ? drop : 0 });
  }

  days.forEach((aboard, day) => {
    for (const passenger of aboard.values()) {
      const place = seated.get(passenger.scientific);
      if (place) boats[day].passengers.push({ ...passenger, ...place });
    }
    // Far side first, so that the ones made first are the ones hidden first.
    boats[day].passengers.sort((a, b) => a.seat.z - b.seat.z);
  });
  return boats;
}

/** Hours since the first midnight, for every voice. */
export function when(i: number): number {
  return points.day[i] * 24 + points.minute[i] / 60;
}

/** Where on the line of boats an hour is: the boats are even, the days are not. */
export function placeOf(boats: Boat[], hour: number): number {
  const last = boats.length - 1;
  if (hour <= boats[0].hour) return (hour - boats[0].hour) / 24;
  for (let i = 0; i < last; i += 1)
    if (hour <= boats[i + 1].hour)
      return i + (hour - boats[i].hour) / (boats[i + 1].hour - boats[i].hour);
  return last + (hour - boats[last].hour) / 24;
}

/** And the hour it is at a place on the line. */
export function hourAt(boats: Boat[], place: number): number {
  const last = boats.length - 1;
  if (place <= 0) return boats[0].hour + place * 24;
  if (place >= last) return boats[last].hour + (place - last) * 24;
  const i = Math.floor(place);
  return boats[i].hour + (place - i) * (boats[i + 1].hour - boats[i].hour);
}
