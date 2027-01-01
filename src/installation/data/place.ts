import { atlas } from './atlas';

/** One scene unit is thirty metres of ground, in every chapter that stands on it. */
export const METRES_PER_UNIT = 30;

const RAD = Math.PI / 180;
const EARTH_R = 6378137;

/** Scene position of a coordinate, from the survey origin: x east, z south. */
export function lonLatToScene(lon: number, lat: number): { x: number; z: number } {
  const { lon: refLon, lat: refLat } = atlas.meta.origin;
  return {
    x: ((lon - refLon) * RAD * EARTH_R * Math.cos(refLat * RAD)) / METRES_PER_UNIT,
    z: (-(lat - refLat) * RAD * EARTH_R) / METRES_PER_UNIT,
  };
}

/**
 * The estate itself.
 *
 * Coordinate from OpenStreetMap. It lands on the manor range beside the two ponds
 * in the park — which matters, because the recorder that logged more than any
 * other in the survey stands at those ponds.
 */
export const CHATEAU = {
  lon: 29.871919,
  lat: 46.5294968,
  name: 'Château Purcari',
  founded: 1827,
};
