import { Vector4 } from 'three';

/** Rings alive on the pond at once: (x, z, birth time, strength). */
export const RIPPLES = 10;
export const makeRipples = () => Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0));
