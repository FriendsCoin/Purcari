/**
 * Where each camera of the film stands. All ten are on the estate, and the film is worth
 * looking at for that: this hare ran here. The places are true to a hundred metres and no
 * nearer, because the cameras still work, and four before them have gone missing.
 *
 * A place is called what the people who look after the cameras call it, save that of a burrow
 * only the bank it is in is named.
 */

export interface Place {
  lat: number;
  lng: number;
  /** «Снято здесь: …, 400 м к югу от Шато». */
  name: string;
}

export const PLACES: Record<string, Place> = {
  CT41: { lat: 46.523, lng: 29.874, name: 'край рядов' },
  CT44: { lat: 46.531, lng: 29.869, name: 'заросли в низине' },
  CT45: { lat: 46.503, lng: 29.877, name: 'дальние ряды' },
  CT47: { lat: 46.526, lng: 29.872, name: 'поляна под виноградником' },
  CT65: { lat: 46.516, lng: 29.876, name: 'опушка у ручья' },
  CT66: { lat: 46.522, lng: 29.859, name: 'верхние шпалеры' },
  CT67: { lat: 46.528, lng: 29.868, name: 'опушка у рядов' },
  CT68: { lat: 46.514, lng: 29.879, name: 'берег ручья' },
  CT69: { lat: 46.515, lng: 29.865, name: 'фазаний луг' },
  CT70: { lat: 46.512, lng: 29.877, name: 'барсучья тропа' },
};

const DEGREE = 111_320;
/** Metres from one place to another: east, and north. */
export function metresTo(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): [east: number, north: number] {
  const mid = (((from.lat + to.lat) / 2) * Math.PI) / 180;
  return [(to.lng - from.lng) * DEGREE * Math.cos(mid), (to.lat - from.lat) * DEGREE];
}

const SIDES = [
  'северу',
  'северо-востоку',
  'востоку',
  'юго-востоку',
  'югу',
  'юго-западу',
  'западу',
  'северо-западу',
];

/** «400 м к югу», «2 км к юго-востоку»: no more exact than the places are. */
export function wayTo(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): string {
  const [east, north] = metresTo(from, to);
  const far = Math.hypot(east, north);
  const side = SIDES[Math.round((Math.atan2(east, north) / Math.PI) * 4 + 8) % 8];
  const long =
    far < 950
      ? `${Math.max(1, Math.round(far / 100)) * 100}\u00a0м`
      : `${String(Math.round(far / 100) / 10).replace('.', ',')}\u00a0км`;
  return `${long} к\u00a0${side}`;
}

/** Where a camera stands, in words, from the door of the château. */
export function whereIs(camera: string, chateau: { lat: number; lng: number } | null): string {
  const place = PLACES[camera];
  if (!place) return '';
  return chateau ? `${place.name}, ${wayTo(chateau, place)} от\u00a0Шато` : place.name;
}
