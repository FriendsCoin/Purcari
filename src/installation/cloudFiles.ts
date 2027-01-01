/** Where the clouds of the animals are. */

const files = import.meta.glob<string>('./assets/clouds/*.bin', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** The files of an animal: the strokes that matter most, and the finer ones for a big screen. */
export const cloudFiles = (name: string, fine: boolean): string[] =>
  [name, ...(fine ? [`${name}-more`] : [])].flatMap(n => files[`./assets/clouds/${n}.bin`] ?? []);
