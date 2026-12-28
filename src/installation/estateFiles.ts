/**
 * The estate's files. Its pictures come in three sizes: a small one that is on the wall
 * within a moment, then as much as the screen can show. The single-file build has them all
 * in the page already, and carries only the largest.
 */

import shape from './assets/estate/estate-shape.json?url';
import sign from './assets/estate/sign.webp';
import plantsSky from './assets/estate/plants-sky.webp';
import plantsLamps from './assets/estate/plants-lamps.webp';
import facadeSky from './assets/estate/facade-sky.webp';
import facadeLamps from './assets/estate/facade-lamps.webp';
import plantsSkyMid from './assets/estate/plants-sky-mid.webp';
import plantsLampsMid from './assets/estate/plants-lamps-mid.webp';
import facadeSkyMid from './assets/estate/facade-sky-mid.webp';
import facadeLampsMid from './assets/estate/facade-lamps-mid.webp';
import plantsSkySmall from './assets/estate/plants-sky-small.webp';
import plantsLampsSmall from './assets/estate/plants-lamps-small.webp';
import facadeSkySmall from './assets/estate/facade-sky-small.webp';
import facadeLampsSmall from './assets/estate/facade-lamps-small.webp';

export const SHAPE = shape;
export const SIGN = sign;

export type Surface = 'plantsSky' | 'plantsLamps' | 'facadeSky' | 'facadeLamps';
export interface Size {
  files: Record<Surface, string>;
  /** Share of that size to keep in memory. */
  keep: number;
}

const full = { plantsSky, plantsLamps, facadeSky, facadeLamps };

/** What is asked for in turn, given how much of the full size may be kept in memory. */
export const sizesFor: (detail: number) => Size[] =
  import.meta.env.VITE_ONE_FILE === 'yes'
    ? detail => [{ files: full, keep: detail }]
    : detail => [
        {
          files: {
            plantsSky: plantsSkySmall,
            plantsLamps: plantsLampsSmall,
            facadeSky: facadeSkySmall,
            facadeLamps: facadeLampsSmall,
          },
          keep: 1,
        },
        {
          files:
            detail > 0.5
              ? full
              : {
                  plantsSky: plantsSkyMid,
                  plantsLamps: plantsLampsMid,
                  facadeSky: facadeSkyMid,
                  facadeLamps: facadeLampsMid,
                },
          keep: 1,
        },
      ];
