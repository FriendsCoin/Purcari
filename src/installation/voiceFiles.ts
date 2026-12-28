/** Where the recordings themselves are, a file to a species. */

const files = import.meta.glob<string>('./assets/voices/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const voiceOf = (sci: string) =>
  files[`./assets/voices/${sci.toLowerCase().replace(/ /g, '-')}.mp3`];
