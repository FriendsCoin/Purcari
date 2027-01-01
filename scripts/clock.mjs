/**
 * The one clock of the piece: Moldovan time, as it stood on the wall that summer.
 *
 * The recorders and the camera traps' pictures were exported two hours behind it.
 * As written, 178 of 949 records of strictly diurnal birds fall in the dark; two
 * hours later two of them do, and of seventy-one nightjars one is heard in
 * sunshine and not twenty-six. See *Timestamps* in `docs/INSTALLATION.md`.
 */
export const BEHIND = 2 * 3600;

/** A stamp of `data.geojson`, moved onto that clock. The `Z` it ends in means nothing. */
export function moldovan(stamp) {
  return new Date(Date.parse(stamp) + BEHIND * 1000).toISOString();
}
