/** Where the plates of the book are. */

const files = import.meta.glob<string>('./assets/plates/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const plateFile = (name: string): string | undefined =>
  files[`./assets/plates/${name}.webp`];
