/**
 * Colour comes from the place: lime plaster, tile, vine, pond, and the hour.
 *
 * Voices take the colour of the sky at the minute they were recorded. Animals
 * caught by a camera are ember whatever the hour, because that is the other half
 * of the archive — the half that was seen rather than heard.
 */

import { Color } from 'three';

export const INK = {
  lime: '#f1ebdf',
  stone: '#c9b28c',
  tile: '#a8472f',
  ember: '#ff7546',
  amber: '#ffb65c',
  vine: '#8fae6a',
  dusk: '#8d9bd6',
  ash: '#8c8f96',
  doubt: '#8a6fb0',
};

/** Tuned to 4 August: sunrise 05:46, sunset 20:28. */
const HOURS: Array<[number, string]> = [
  [0, '#5570d6'],
  [4.2, '#6f7fe0'],
  [5.4, '#d58fb4'],
  [6.2, '#ffab5e'],
  [8, '#ffd08a'],
  [13, '#fff0d6'],
  [18, '#ffd596'],
  [20.2, '#ff9560'],
  [21.2, '#b47fd0'],
  [22.5, '#5f76dc'],
  [24, '#5570d6'],
];
const stops = HOURS.map(([at, hex]) => ({ at, color: new Color(hex) }));

export function hourColor(hour: number, out = new Color()): Color {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (h > stops[i + 1].at) i += 1;
  return out.lerpColors(
    stops[i].color,
    stops[i + 1].color,
    (h - stops[i].at) / (stops[i + 1].at - stops[i].at)
  );
}

const EMBER = new Color(INK.ember);
const ASH = new Color(INK.ash);

export function grainColor(minute: number, seen: boolean, kind: number, out = new Color()): Color {
  if (kind === 2) return out.copy(ASH);
  if (seen) return out.copy(EMBER);
  return hourColor(minute / 60, out);
}
