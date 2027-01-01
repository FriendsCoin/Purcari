import { status, type Tier } from '../data/status';
import type { Shape } from './silhouettes';

/**
 * The forty-four animals that are in Moldova's Red Book and were not met here: the
 * holes in the last spread of Chapter VIII.
 *
 * The book gives each of them a name, a category and a line about where it lives.
 * This gives it an outline, a French name where the transcription has only the
 * Latin one, and that line cut down to what can be read standing up. The outlines
 * are those of its kind rather than of its kind alone: a spotted eagle and a
 * steppe eagle are told apart by things that do not show in a hole in a card.
 */
export interface Missing {
  scientific: string;
  fr: string;
  tier: Tier;
  place: string;
  shape: Shape;
}

const PLACES = {
  centre: 'Dans les forêts du centre du pays.',
  orhei: 'Dans les forêts d’Orhei et de Cornești.',
  y1963: 'Signalé pour la dernière fois en 1963.',
  y1965: 'Signalé pour la dernière fois en 1965.',
  woods: 'Dans les Codri, le long du Prut et du Dniestr.',
  cuhnesti: 'Sur le bas Dniestr et dans la forêt de Cuhnești.',
  rocks: 'Dans les rochers du Dniestr, vers Orhei.',
  middle: 'Au centre du pays.',
  south: 'Au centre et au sud du pays.',
  mouths: 'Sur le bas Prut et le bas Dniestr.',
  rare: 'Partout dans le pays, mais rarement.',
  prut: 'Sur le bas Prut.',
  y1962: 'Dans les steppes de Bălți et du Boudjak, en 1962.',
  valleys: 'Dans les vallées du Prut et du Dniestr.',
  straseni: 'Vers Orhei et Strășeni.',
  caves: 'Dans quelques grottes vers Orhei.',
  codri: 'Dans les Codri, au centre du pays.',
  y1982: 'Signalée dans le sud en 1982.',
  north: 'Au nord et au centre du pays.',
  soroca: 'Près du Dniestr, vers Soroca.',
  steppes: 'Dans les steppes de Bălți et du Boudjak.',
  upper: 'Sur le haut et le moyen Dniestr.',
  all: 'Dans tout le pays.',
  floods: 'Dans les Codri et les plaines inondables.',
  slopes: 'Sur les pentes du Dniestr et du Răut.',
} as const;

/** Name, place and outline, by the scientific name the transcription carries. */
const KNOWN: Record<string, [fr: string, place: keyof typeof PLACES, shape: Shape]> = {
  'Aquila clanga': ['Aigle criard', 'centre', { raptor: { chord: 0.3, tail: 0.24 }, lean: 0.3 }],
  'Aquila heliaca': [
    'Aigle impérial',
    'orhei',
    { raptor: { chord: 0.29, tail: 0.32 }, lean: -0.25 },
  ],
  'Aquila rapax': [
    'Aigle des steppes',
    'y1963',
    { raptor: { chord: 0.31, tail: 0.27 }, lean: 0.55 },
  ],
  'Aquila chrysaetus': [
    'Aigle royal',
    'y1965',
    { raptor: { chord: 0.33, tail: 0.38 }, lean: -0.5 },
  ],
  'Aquila pomarina': ['Aigle pomarin', 'woods', { raptor: { chord: 0.28, tail: 0.25 }, lean: 0.1 }],
  'Pandion haliaetus': [
    'Balbuzard pêcheur',
    'cuhnesti',
    { raptor: { chord: 0.21, tail: 0.24, sweep: 0.22 }, lean: 0.4 },
  ],
  'Barbastella barbastellus': [
    'Barbastelle d’Europe',
    'rocks',
    { bat: { ears: 0.2, wide: 0.13 }, lean: 0.2 },
  ],
  'Circus pygargus': [
    'Busard cendré',
    'middle',
    { raptor: { chord: 0.17, tail: 0.46, sweep: 0.1 }, lean: -0.4 },
  ],
  'Circus cyaneus': [
    'Busard Saint-Martin',
    'south',
    { raptor: { chord: 0.2, tail: 0.44 }, lean: 0.35 },
  ],
  'Ciconia nigra': ['Cigogne noire', 'woods', { beast: 'Ciconia ciconia' }],
  'Circaetus gallicus': [
    'Circaète Jean-le-Blanc',
    'centre',
    { raptor: { chord: 0.3, tail: 0.34 }, lean: -0.15 },
  ],
  'Ardeola ralloides': ['Crabier chevelu', 'mouths', { beast: 'Nycticorax nycticorax' }],
  'Crocidura leucodon': ['Crocidure leucode', 'rare', { shrew: true }],
  'Egretta alba': ['Grande Aigrette', 'prut', { beast: 'Ardea cinerea', flip: true }],
  'Falco naumanni': [
    'Faucon crécerellette',
    'prut',
    { raptor: { chord: 0.19, tail: 0.44, sweep: 0.3, sharp: true }, lean: 0.5 },
  ],
  'Falco cherrug': [
    'Faucon sacre',
    'rare',
    { raptor: { chord: 0.23, tail: 0.36, sweep: 0.28, sharp: true }, lean: -0.55 },
  ],
  'Aythya nyroca': ['Fuligule nyroca', 'mouths', { beast: 'Bucephala clangula' }],
  'Otis tarda': ['Grande Outarde', 'y1962', { bustard: 1 }],
  'Asio flammeus': ['Hibou des marais', 'valleys', { beast: 'Asio otus' }],
  'Plegadis falcinellus': ['Ibis falcinelle', 'mouths', { beast: 'Numenius arquata' }],
  'Lutra lutra': ['Loutre d’Europe', 'mouths', { otter: true }],
  'Milvus milvus': [
    'Milan royal',
    'centre',
    { raptor: { chord: 0.23, tail: 0.5, fork: 0.24, sweep: 0.14 }, lean: 0.25 },
  ],
  'Mustela lutreola': [
    'Vison d’Europe',
    'mouths',
    { beast: 'Martes martes', across: 1.12, flip: true },
  ],
  'Myotis bechsteinii': [
    'Murin de Bechstein',
    'straseni',
    { bat: { ears: 0.33, wide: 0.1 }, lean: -0.15 },
  ],
  'Myotis nattereri': [
    'Murin de Natterer',
    'caves',
    { bat: { ears: 0.24, wide: 0.08 }, lean: 0.35 },
  ],
  'Nyctalus lasiopterus': [
    'Grande Noctule',
    'codri',
    { bat: { ears: 0.13, wide: 0.12, long: 1.15 }, lean: -0.3 },
  ],
  'Tetrax tetrax': ['Outarde canepetière', 'y1982', { bustard: 0.72, flip: true }],
  'Pelecanus onocrotalus': ['Pélican blanc', 'mouths', { pelican: 0 }],
  'Pelecanus crispus': ['Pélican frisé', 'mouths', { pelican: 1, flip: true }],
  'Neophron percnopterus': [
    'Percnoptère',
    'north',
    { raptor: { chord: 0.26, tail: 0.34, wedge: 0.16 }, lean: 0.15 },
  ],
  'Phalacrocorax pygmeus': ['Cormoran pygmée', 'mouths', { cormorant: true }],
  'Haliaeetus albicilla': [
    'Pygargue à queue blanche',
    'mouths',
    { raptor: { chord: 0.36, tail: 0.22, wedge: 0.1 }, lean: -0.35 },
  ],
  'Crex crex': ['Râle des genêts', 'valleys', { beast: 'Porzana porzana' }],
  'Rhinolophus ferrumequinum': [
    'Grand rhinolophe',
    'soroca',
    { bat: { ears: 0.22, wide: 0.15, long: 0.9 }, lean: 0.1 },
  ],
  'Platalea leucorodia': ['Spatule blanche', 'mouths', { spoonbill: true }],
  'Vespertilio murinus': [
    'Sérotine bicolore',
    'codri',
    { bat: { ears: 0.15, wide: 0.1 }, lean: -0.25 },
  ],
  'Pernis apivorus': [
    'Bondrée apivore',
    'rare',
    { raptor: { chord: 0.26, tail: 0.42 }, lean: 0.45 },
  ],
  'Mustela eversmanni': ['Putois des steppes', 'steppes', { beast: 'Martes martes', across: 0.94 }],
  'Monticola saxatilis': ['Monticole merle-de-roche', 'upper', { beast: 'Turdus merula · au sol' }],
  'Picus viridis': ['Pic vert', 'north', { beast: 'Dryocopus martius' }],
  'Serinus serinus': ['Serin cini', 'all', { beast: 'Linaria cannabina' }],
  'Cygnus olor': ['Cygne tuberculé', 'mouths', { beast: 'Cygnus cygnus', flip: true }],
  'Mustela erminea': ['Hermine', 'floods', { beast: 'Martes martes', across: 1.3 }],
  'Spermophilus citellus': ['Souslik d’Europe', 'slopes', { souslik: true }],
};

export const MISSING: Missing[] = status.redbook
  .filter(entry => !entry.found)
  .map(entry => {
    const [fr, place, shape] = KNOWN[entry.scientific];
    return { scientific: entry.scientific, fr, tier: entry.category, place: PLACES[place], shape };
  });
