/**
 * The book of «Красная книга»: its measure, its plates, and where in the world a point of
 * a standing picture is. The scene draws it, the labels and the hand ask it.
 *
 * The plates are nineteenth-century ones, out of copyright: J. G. Keulemans for H. E.
 * Dresser's «A History of the Birds of Europe» (1871–1881), and A. Thorburn's wildcat from
 * «British Mammals» (1920). `scripts/bake/plates.py` cuts them.
 */

/** Scene units; the pages lie in the book's own plane, x from the spine and z toward us. */
export const BOOK = {
  wide: 17,
  tall: 22,
  /** Height of its middle over the water, and how far it leans toward the reader. */
  y: 7.2,
  z: 1,
  tilt: 0.55,
  /** Where on the right page a picture stands, and how far up from the page it leans. */
  middle: 8.9,
  hinge: 6.6,
  lean: 1.04,
  /** The animal stands off its landscape by this much. */
  gap: 1.7,
  /** The room a picture has. */
  room: [15.4, 15.6],
} as const;

/** The wax seal, from the spine and from the middle of the page, and its radius. */
export const SEAL = { s: 3, z: -7.9, r: 1.85 };

export interface Plate {
  name: string;
  width: number;
  height: number;
}

/** Pixels of the picture itself; the sheet carries its masks under it. */
const SIZE: Record<string, [number, number]> = {
  avosetta: [880, 820],
  purpurea: [880, 880],
  botaurus: [880, 848],
  parva: [880, 656],
  medius: [820, 960],
  bubo: [880, 940],
  oenas: [824, 960],
  pennatus: [876, 676],
  martius: [880, 884],
  tyto: [880, 896],
  ferruginea: [880, 540],
  frugilegus: [880, 836],
  arquata: [876, 864],
  alpina: [880, 844],
  fulica: [880, 928],
  coturnix: [880, 744],
  porzana: [880, 716],
  ciconia: [880, 880],
  silvestris: [880, 688],
  hypoleuca: [852, 960],
  turtur: [880, 916],
};
/** Plates are named by the word of the Latin name that tells them apart. */
const NAMED: Record<string, string> = {
  'Bubo bubo': 'bubo',
  'Tyto alba': 'tyto',
  'Botaurus stellaris': 'botaurus',
  'Fulica atra': 'fulica',
};

export function plateOf(sci: string): Plate | null {
  const name = NAMED[sci] ?? sci.split(' ')[1];
  const size = SIZE[name];
  if (!size) return null;
  const k = Math.min(BOOK.room[0] / size[0], BOOK.room[1] / size[1]);
  return { name, width: size[0] * k, height: size[1] * k };
}

/** How high the page lies at a distance from the spine: it rises out of the gutter. */
export const pageRise = (s: number) =>
  1.05 * (1 - Math.exp(-s * 1.25)) - 0.3 * (s / BOOK.wide) ** 2;

type P3 = [number, number, number];

/** From the plane of the book to the world. */
export function fromBook([x, y, z]: P3): P3 {
  const [c, s] = [Math.cos(BOOK.tilt), Math.sin(BOOK.tilt)];
  return [x, BOOK.y + y * c - z * s, BOOK.z + y * s + z * c];
}
/** And back, for a point or, with `way`, for a direction. */
export function toBook([x, y, z]: P3, way = false): P3 {
  const [c, s] = [Math.cos(BOOK.tilt), Math.sin(BOOK.tilt)];
  const [v, w] = way ? [y, z] : [y - BOOK.y, z - BOOK.z];
  return [x, v * c + w * s, -v * s + w * c];
}

/** A point of the standing picture of a species, by its share of the width and the height. */
export function onPicture(sci: string, u: number, v: number): P3 | null {
  const plate = plateOf(sci);
  if (!plate) return null;
  const [up, back] = [Math.sin(BOOK.lean), Math.cos(BOOK.lean)];
  return fromBook([
    BOOK.middle + (u - 0.5) * plate.width,
    pageRise(BOOK.middle) + up * v * plate.height + back * BOOK.gap,
    BOOK.hinge - back * v * plate.height + up * BOOK.gap,
  ]);
}

/**
 * What of the book is under a ray: the picture, the page to turn on, the page to turn
 * back, or nothing.
 */
export function bookUnder(
  {
    from,
    along,
  }: { from: { x: number; y: number; z: number }; along: { x: number; y: number; z: number } },
  sci: string
): 'picture' | 'next' | 'back' | null {
  const o = toBook([from.x, from.y, from.z]);
  const d = toBook([along.x, along.y, along.z], true);
  const plate = plateOf(sci);
  if (plate) {
    const n: P3 = [0, Math.cos(BOOK.lean), Math.sin(BOOK.lean)];
    const base: P3 = [0, pageRise(BOOK.middle), BOOK.hinge];
    const facing = d[1] * n[1] + d[2] * n[2];
    const t = ((base[1] - o[1]) * n[1] + (base[2] - o[2]) * n[2] + BOOK.gap / 2) / facing;
    if (t > 0) {
      const u = (o[0] + d[0] * t - BOOK.middle) / plate.width;
      const v =
        ((o[1] + d[1] * t - base[1]) * Math.sin(BOOK.lean) -
          (o[2] + d[2] * t - base[2]) * Math.cos(BOOK.lean)) /
        plate.height;
      if (Math.abs(u) < 0.5 && v > 0 && v < 1) return 'picture';
    }
  }
  if (d[1] > -1e-3) return null;
  const t = (0.9 - o[1]) / d[1];
  const [x, z] = [o[0] + d[0] * t, o[2] + d[2] * t];
  if (Math.abs(x) > BOOK.wide + 0.4 || Math.abs(z) > BOOK.tall / 2 + 0.4) return null;
  return x > 0 ? 'next' : 'back';
}
