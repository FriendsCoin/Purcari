/** The film left out: in a single file there is no room for eighty clips. `vite.standalone.config.ts` puts this in place of `files.ts`. */

export const HAS_FILM = false;

export const clipFile = (_n: number): string => '';

export const printFile = (_n: number): string => '';

export const sheetFiles = (_small: boolean) => ({ film: '', still: '' });

export { PACK } from './pack';
