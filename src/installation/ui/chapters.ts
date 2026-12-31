import type { ChapterId, Gesture } from '../engine/Scene';

export interface ChapterEntry {
  id: ChapterId;
  numeral: string;
  name: string;
  /** What a hand does there first. A scene can say otherwise in its readout. */
  hint: { gesture: Gesture; text: string };
}

/**
 * Chapter order as the visitor walks it. The prologue is listed so the way back
 * to the ambient state is always one touch away, never a timeout the visitor has
 * to wait out.
 */
export const CHAPTERS: ChapterEntry[] = [
  {
    id: 'chorus',
    numeral: '\u2014',
    name: 'Le ch\u0153ur',
    hint: { gesture: 'tap', text: 'Touchez : la nuée se pose sur la carte' },
  },
  {
    id: 'terroir',
    numeral: 'I',
    name: 'Terroir',
    hint: { gesture: 'tap', text: 'Touchez un cercle' },
  },
  {
    id: 'circadian',
    numeral: 'II',
    name: 'Circadien',
    hint: { gesture: 'drag', text: 'Faites tourner les heures' },
  },
  {
    id: 'species',
    numeral: 'III',
    name: 'Esp\u00e8ces',
    hint: { gesture: 'tap', text: 'Touchez un oiseau de la vigne' },
  },
  {
    id: 'flux',
    numeral: 'IV',
    name: 'Flux',
    hint: { gesture: 'drag', text: 'Tirez le fleuve : les jours défilent' },
  },
  {
    id: 'overlap',
    numeral: 'V',
    name: 'Chevauchement',
    hint: { gesture: 'tap', text: 'Touchez une espèce de l’anneau' },
  },
  {
    id: 'passages',
    numeral: 'VI',
    name: 'Passages',
    hint: { gesture: 'drag', text: 'Tirez la file : l’été défile' },
  },
  {
    id: 'tail',
    numeral: 'VII',
    name: 'La traîne',
    hint: { gesture: 'drag', text: 'Glissez le long de la traîne' },
  },
  {
    id: 'status',
    numeral: 'VIII',
    name: 'Livre rouge',
    hint: { gesture: 'tap', text: 'Touchez un animal' },
  },
  {
    id: 'methods',
    numeral: 'IX',
    name: 'Méthodes',
    hint: { gesture: 'tap', text: 'Touchez un fil' },
  },
  {
    id: 'call',
    numeral: 'X',
    name: 'L’appel',
    hint: { gesture: 'drag', text: 'Glissez le ciel vers une nuée' },
  },
];
