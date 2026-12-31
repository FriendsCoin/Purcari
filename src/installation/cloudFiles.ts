/** Where the clouds of the animals are. */

// Where everything has to go into one file, the finer strokes stay out of it.
const files =
  import.meta.env.VITE_ONE_FILE === 'yes'
    ? import.meta.glob<string>(['./assets/clouds/*.bin', '!**/*-more.bin'], {
        eager: true,
        query: '?url',
        import: 'default',
      })
    : import.meta.glob<string>('./assets/clouds/*.bin', {
        eager: true,
        query: '?url',
        import: 'default',
      });

/** The files of an animal: the strokes that matter most, and the finer ones for a big screen. */
export const cloudFiles = (name: string, fine: boolean): string[] =>
  [name, ...(fine ? [`${name}-more`] : [])].flatMap(n => files[`./assets/clouds/${n}.bin`] ?? []);
