/** Where the film itself is: a file for every clip, the sheets on which all of them
 * move, and the photographs made from ten of them. */

import lowSheet from '../assets/film/sheet-low.mp4';
import lowStill from '../assets/film/sheet-low.webp';
import sheet from '../assets/film/sheet.mp4';
import still from '../assets/film/sheet.webp';

/** Whether this build of the page has the film with it. */
export const HAS_FILM = true;

const clips = import.meta.glob<string>('../assets/film/clips/*.mp4', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const clipFile = (n: number): string =>
  clips[`../assets/film/clips/${String(n).padStart(2, '0')}.mp4`];

const prints = import.meta.glob<string>('../assets/film/prints/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** The photograph made from a frame of this clip. */
export const printFile = (n: number): string =>
  prints[`../assets/film/prints/${String(n).padStart(2, '0')}.webp`];

export const sheetFiles = (small: boolean) =>
  small ? { film: lowSheet, still: lowStill } : { film: sheet, still };

export { PACK } from './pack';
