/**
 * Whom to be careful with: the species of this archive that stand in a red list, and what
 * the list says of them. Three lists, each with its page or table; nothing here is a guess.
 *
 * - `md`: Cartea Roșie a Republicii Moldova, 3rd edition, Chișinău, Știința, 2015. The
 *   category and the numbers are those of the species' own page in the printed book. The
 *   list on the ministry's site gives another category for three of them (barn owl, black
 *   woodpecker, pied flycatcher).
 * - `eu`: BirdLife International, European Red List of Birds, 2021, the column for Europe.
 * - `iucn` in the archive itself: the global list.
 * - `trend`: PanEuropean Common Bird Monitoring Scheme, change 1980–2025 over Europe.
 *
 * A bird a recogniser has heard once is no proof that it lives here: `sure` says so.
 */

import { plural, type Archive, type Species } from './data';

export type Category = 'CR' | 'EN' | 'VU' | 'NT';

export interface RedNote {
  sci: string;
  /** The Red Book of Moldova: its category and the page it is on. */
  md?: { cat: Category; page: number };
  /** The European Red List of Birds. */
  eu?: Category;
  /** Change over Europe since 1980, per cent. */
  trend?: number;
  /** What the European list says is gone, per cent, where the scheme has no figure. */
  fell?: number;
  /** How many are left in the country, by the Red Book: pairs, or animals. */
  left?: { from: number; to: number; of: 'pairs' | 'animals'; once?: string; was?: number };
  /** What the book says of it that its numbers do not. */
  tell: string;
}

/** The book's own order: from those it may lose first. */
export const RED: RedNote[] = [
  {
    sci: 'Bubo bubo',
    md: { cat: 'CR', page: 322 },
    left: { from: 3, to: 4, of: 'pairs', once: 'в 1960-х было\u00a030–40', was: 40 },
    tell: 'Гнездится на скалах и склонах, где его никто не тревожит.',
  },
  {
    sci: 'Columba oenas',
    md: { cat: 'CR', page: 319 },
    trend: 79,
    left: { from: 5, to: 10, of: 'pairs' },
    tell: 'Голубь старых лесов: гнездо устраивает только в дупле.',
  },
  {
    sci: 'Hieraaetus pennatus',
    md: { cat: 'CR', page: 299 },
    left: { from: 15, to: 25, of: 'pairs' },
    tell: 'Самый маленький орёл Европы. Гнездится на высоких деревьях у опушки.',
  },
  {
    sci: 'Dryocopus martius',
    md: { cat: 'EN', page: 325 },
    trend: 32,
    left: { from: 5, to: 10, of: 'pairs' },
    tell: 'Самый большой дятел Европы. Ему нужны высокие старые деревья.',
  },
  {
    sci: 'Tyto alba',
    md: { cat: 'VU', page: 320 },
    left: { from: 2, to: 5, of: 'pairs' },
    tell: 'Почти вся её добыча — мыши и полёвки.',
  },
  {
    sci: 'Tadorna ferruginea',
    md: { cat: 'VU', page: 287 },
    left: { from: 3, to: 3, of: 'pairs' },
    tell: 'Гнездится под землёй, в брошенных норах лис и барсуков.',
  },
  {
    sci: 'Recurvirostra avosetta',
    md: { cat: 'VU', page: 315 },
    left: { from: 1, to: 10, of: 'pairs' },
    tell: 'Кулик мелкой воды. Гнездится колониями рядом с крачками.',
  },
  {
    sci: 'Ardea purpurea',
    md: { cat: 'VU', page: 272 },
    left: { from: 20, to: 30, of: 'pairs', once: 'в 1970-х было несколько сотен' },
    tell: 'Уходит вместе с большими тростниками, когда осушают пруды.',
  },
  {
    sci: 'Botaurus stellaris',
    md: { cat: 'VU', page: 274 },
    left: { from: 40, to: 50, of: 'pairs' },
    tell: 'Прячется стоя: вытягивает клюв вверх и сливается с тростником.',
  },
  {
    sci: 'Zapornia parva',
    md: { cat: 'VU', page: 310 },
    left: { from: 80, to: 150, of: 'pairs', once: 'в начале века было 150–200', was: 200 },
    tell: 'Живёт в залитых водой зарослях. Книга отмечает резкий спад.',
  },
  {
    sci: 'Dendrocoptes medius',
    md: { cat: 'VU', page: 324 },
    left: { from: 120, to: 200, of: 'pairs' },
    tell: 'Дятел сырых дубрав: ищет насекомых в коре старых деревьев.',
  },
  {
    sci: 'Porzana porzana',
    md: { cat: 'VU', page: 311 },
    left: { from: 200, to: 300, of: 'pairs' },
    tell: 'Ночная птица сырых лугов. Книга отмечает резкий спад.',
  },
  {
    sci: 'Ciconia ciconia',
    md: { cat: 'VU', page: 276 },
    trend: 92,
    left: { from: 400, to: 600, of: 'pairs', once: 'в 1980-х было 800–900', was: 900 },
    tell: 'В Европе аистов прибавилось, в Молдове стало меньше.',
  },
  {
    sci: 'Felis silvestris',
    md: { cat: 'VU', page: 260 },
    left: { from: 120, to: 140, of: 'animals', once: 'в 1980-х было около 60' },
    tell: 'Дикий кот прибавляет в числе. Ему нужны коридоры между лесами.',
  },
  {
    sci: 'Ficedula hypoleuca',
    md: { cat: 'VU', page: 329 },
    trend: -24,
    tell: 'В 1960-х была одной из самых обычных мухоловок, теперь бывает только на пролёте.',
  },
  {
    sci: 'Streptopelia turtur',
    eu: 'VU',
    trend: -87,
    tell: 'Зимует к югу от Сахары, и по дороге на неё охотятся.',
  },
  {
    sci: 'Corvus frugilegus',
    eu: 'VU',
    fell: 30,
    tell: 'Европа потеряла больше 30\u00a0% грачей. Главная причина — преследование.',
  },
  {
    sci: 'Numenius arquata',
    eu: 'NT',
    trend: -33,
    tell: 'Кулик сырых лугов. Здесь мог быть только на пролёте.',
  },
  {
    sci: 'Calidris alpina',
    tell: 'Гнездится на севере, летит мимо на зимовку.',
  },
  {
    sci: 'Fulica atra',
    eu: 'NT',
    trend: -20,
    tell: 'Обычная птица прудов, но по всей Европе её становится меньше.',
  },
  {
    sci: 'Coturnix coturnix',
    eu: 'NT',
    tell: 'Живёт на земле в высокой траве и в хлебах. Слышно его чаще, чем видно.',
  },
];

export interface RedEntry extends RedNote {
  /** Its turn in the scene, from 0. */
  n: number;
  species: Species;
  /** The gravest word any of the lists has for it. */
  cat: Category;
  /** Which list that is. */
  by: 'md' | 'world' | 'eu';
  /** Heard or seen more than once or twice. */
  sure: boolean;
}

const known = new WeakMap<Archive, RedEntry[]>();

/** The protected species of this archive, in the order of the book. */
export function redOf(archive: Archive): RedEntry[] {
  const had = known.get(archive);
  if (had) return had;
  const all = RED.flatMap((note): Array<Omit<RedEntry, 'n'>> => {
    const species = archive.species.find(s => s.sci === note.sci);
    if (!species) return [];
    const world = species.iucn as Category | null;
    const cat = note.md?.cat ?? world ?? note.eu;
    if (!cat) return [];
    return [
      {
        ...note,
        species,
        cat,
        by: note.md ? 'md' : world ? 'world' : 'eu',
        sure: species.count > 2 || species.camera > 0,
      },
    ];
  }).map((e, n) => ({ ...e, n }));
  known.set(archive, all);
  return all;
}

export const redNoteOf = (archive: Archive, species: number) =>
  redOf(archive).find(e => e.species.id === species) ?? null;

/** What a category is called, of a species. */
export const CATEGORY: Record<Category, string> = {
  CR: 'на грани исчезновения',
  EN: 'под угрозой исчезновения',
  VU: 'уязвимый',
  NT: 'близок к уязвимому',
};

/** Which list says so, in a few words. */
export const listOf = (e: Pick<RedEntry, 'by' | 'md'>) =>
  e.by === 'md'
    ? `Красная книга Молдовы, 2015, с.\u00a0${e.md?.page}`
    : e.by === 'world'
      ? 'Красный список МСОП'
      : 'Красный список птиц Европы, 2021';

/** How many are left, in words. */
export function leftOf({ left }: Pick<RedNote, 'left'>): string {
  if (!left) return '';
  const { from, to, of } = left;
  const word =
    of === 'pairs'
      ? plural(to, 'пара', 'пары', 'пар').split(' ').pop()
      : plural(to, 'зверь', 'зверя', 'зверей').split(' ').pop();
  if (from === to) return `${to} ${word}`;
  return from === 1 ? `до ${to} ${word}` : `${from}–${to} ${word}`;
}

/** One sentence for wherever a species is spoken of outside its book. */
export const warning = (e: RedEntry) => {
  const says = `${CATEGORY[e.cat][0].toUpperCase()}${CATEGORY[e.cat].slice(1)}: ${listOf(e)}.`;
  return e.left ? `${says} В стране ${leftOf(e)}.` : says;
};
