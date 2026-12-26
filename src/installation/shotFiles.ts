/** Where the photographs themselves are. */

import type { Shot } from './shots';

const files = import.meta.glob<string>('./assets/shots/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const pictureOf = (s: Shot, small = false) =>
  files[`./assets/shots/${s.id}${small ? '-small' : ''}.webp`];
