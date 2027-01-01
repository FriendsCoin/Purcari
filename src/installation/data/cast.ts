import { atlas } from './atlas';
import { passages } from './passages';
import { SINGERS } from './singers';

/**
 * Everything the recorders put a name to, with the sculpture that stands for it.
 * `SINGERS` are the birds a visitor can call by name in other chapters; these are
 * the rest of the list, down to the ones heard a single time.
 */
const OTHERS: readonly [name: string, scientific: string][] = [
  ["Chevêchette d'Europe", 'Glaucidium passerinum'],
  ['Hibou moyen-duc', 'Asio otus'],
  ['Nyctale de Tengmalm', 'Aegolius funereus'],
  ['Marouette poussin', 'Zapornia parva'],
  ['Courlis corlieu', 'Numenius phaeopus'],
  ['Marouette ponctuée', 'Porzana porzana'],
  ['Foulque macroule', 'Fulica atra'],
  ['Avocette élégante', 'Recurvirostra avosetta'],
  ['Oie cendrée', 'Anser anser'],
  ['Bécasse des bois', 'Scolopax rusticola'],
  ["Gallinule poule-d'eau", 'Gallinula chloropus'],
  ["Garrot à oeil d'or", 'Bucephala clangula'],
  ['Grèbe castagneux', 'Tachybaptus ruficollis'],
  ['Héron pourpré', 'Ardea purpurea'],
  ['Macreuse noire', 'Melanitta nigra'],
  ['Pluvier doré', 'Pluvialis apricaria'],
  ["Râle d'eau", 'Rallus aquaticus'],
  ["Sarcelle d'hiver", 'Anas crecca'],
  ['Sterne naine', 'Sternula albifrons'],
  ['Tadorne casarca', 'Tadorna ferruginea'],
  ['Corbeau freux', 'Corvus frugilegus'],
  ['Rossignol philomèle', 'Luscinia megarhynchos'],
  ['Grive litorne', 'Turdus pilaris'],
  ['Grive mauvis', 'Turdus iliacus'],
  ['Moineau friquet', 'Passer montanus'],
  ['Choucas des tours', 'Coloeus monedula'],
  ['Pic épeichette', 'Dryobates minor'],
  ['Pipit des arbres', 'Anthus trivialis'],
  ['Alouette hausse-col', 'Eremophila alpestris'],
  ['Gobemouche à collier', 'Ficedula albicollis'],
  ['Hirondelle de rivage', 'Riparia riparia'],
  ['Locustelle luscinioïde', 'Locustella luscinioides'],
  ['Bergeronnette citrine', 'Motacilla citreola'],
  ['Jaseur boréal', 'Bombycilla garrulus'],
  ['Moineau domestique', 'Passer domesticus'],
  ['Roselin cramoisi', 'Carpodacus erythrinus'],
  ['Bergeronnette grise', 'Motacilla alba'],
  ['Bruant zizi', 'Emberiza cirlus'],
  ['Fauvette à tête noire', 'Sylvia atricapilla'],
  ['Laughing Dove', 'Spilopelia senegalensis'],
  ['Pouillot siffleur', 'Phylloscopus sibilatrix'],
  ['Rémiz penduline', 'Remiz pendulinus'],
  ['Accenteur mouchet', 'Prunella modularis'],
  ['Alouette lulu', 'Lullula arborea'],
  ['Bec-croisé des sapins', 'Loxia curvirostra'],
  ['Bouvreuil pivoine', 'Pyrrhula pyrrhula'],
  ['Bruant ortolan', 'Emberiza hortulana'],
  ['Fauvette épervière', 'Curruca nisoria'],
  ['Fauvette grisette', 'Curruca communis'],
  ['Hirondelle de rochers', 'Ptyonoprogne rupestris'],
  ['Linotte à bec jaune', 'Linaria flavirostris'],
  ['Locustelle tachetée', 'Locustella naevia'],
  ['Perdrix grise', 'Perdix perdix'],
  ['Pinson du Nord', 'Fringilla montifringilla'],
  ['Pipit farlouse', 'Anthus pratensis'],
  ['Tarier pâtre', 'Saxicola rubicola'],
  ['Renard', 'Vulpes vulpes'],
  ['Lievre', 'Lepus europaeus'],
  ['Chien', 'Canis lupus'],
];

const BODIES = new Map([...SINGERS, ...OTHERS]);

/** Not built for sitting on a shoot: they stay on the ground under it. */
const GROUNDED = new Set([
  'Vulpes vulpes',
  'Lepus europaeus',
  'Canis lupus',
  'Cygnus cygnus',
  'Somateria mollissima',
]);

export interface CastMember {
  /** Index into `atlas.species`. */
  species: number;
  name: string;
  /** Null for the voices nobody could put a name to. */
  scientific: string | null;
  grounded: boolean;
}

/** One entry to a species, in the order of `atlas.species`. */
export const CAST: CastMember[] = atlas.species.map(({ name }, species) => {
  const scientific = BODIES.get(name) ?? null;
  return { species, name, scientific, grounded: scientific !== null && GROUNDED.has(scientific) };
});

/** How many kinds both surveys know: heard by a recorder and seen by a camera. */
export const SHARED = CAST.filter(
  ({ species, scientific }) =>
    atlas.species[species].heard > 0 &&
    passages.species.some(each => each.scientific === scientific)
).length;

/** And how many were met on the estate at all. */
export const KINDS = atlas.meta.heardSpecies + passages.species.length - SHARED;
