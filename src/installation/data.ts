/**
 * Runtime data layer. The payload comes from scripts/build-installation-data.mjs;
 * here it is widened once into typed arrays so the render loop never touches
 * plain objects.
 */

import { useEffect, useState } from 'react';
import {
  FALLBACK_BBOX,
  makeProjection,
  type GeoBox,
  type Projection,
  type TerrainGrid,
} from './projection';

export interface GeoShape {
  pts: Array<[number, number]>;
  name?: string;
  kind?: string;
  levels?: number;
}

export interface Place {
  lat: number;
  lng: number;
  name: string;
  kind: string;
}

export interface Landscape {
  bbox: GeoBox;
  terrain: TerrainGrid | null;
  buildings: GeoShape[];
  vineyards: GeoShape[];
  wood: GeoShape[];
  scrub: GeoShape[];
  farmland: GeoShape[];
  water: GeoShape[];
  rivers: GeoShape[];
  roads: GeoShape[];
  places: Place[];
  chateau: Place | null;
}

export type SpeciesKind = 'bird' | 'mammal' | 'domestic';

export interface Species {
  id: number;
  ru: string;
  sci: string;
  kind: SpeciesKind;
  /** Synthesiser patch; `none` for animals only ever photographed. */
  voice: string;
  count: number;
  camera: number;
  iucn: string | null;
  /** Unlikely here in August — probably a recogniser error. */
  doubtful: boolean;
  hours: number[];
}

export interface Station {
  id: string;
  lat: number;
  lng: number;
  alt: number;
  status: 'active' | 'lost' | 'moved';
  since?: string;
  audio: number;
  camera: number;
  total: number;
  richness: number;
}

export interface SiteIndex {
  site: string;
  shannon: number;
  simpson: number;
  richness: number;
}

export interface Payload {
  meta: {
    firstDay: string;
    lastDay: string;
    days: number;
    acousticSpan: [number, number];
    records: number;
    acoustic: number;
    camera: number;
    species: number;
    birds: number;
    mammals: number;
    doubtful: number;
    shannon: number;
  };
  /** Local minute of sunrise and sunset for every day of the survey. */
  sun: Array<[number, number]>;
  stations: Station[];
  species: Species[];
  detections: { sp: number[]; st: number[]; min: number[]; day: number[]; src: number[] };
  hourly: { audio: number[]; camera: number[] };
  daily: Array<{ date: string; audio: number; camera: number }>;
  sites: SiteIndex[];
}

export interface Archive extends Omit<Payload, 'detections'> {
  count: number;
  landscape: Landscape | null;
  projection: Projection;
  sp: Uint16Array;
  st: Int8Array;
  /** Minute of day, Moldovan summer time. */
  minute: Uint16Array;
  day: Uint16Array;
  /** 0 heard, 1 seen. */
  src: Uint8Array;
  /** 0 bird, 1 wild mammal, 2 domestic. */
  kind: Uint8Array;
}

const KIND_CODE: Record<SpeciesKind, number> = { bird: 0, mammal: 1, domestic: 2 };

export function widen(p: Payload, landscape: Landscape | null): Archive {
  const { detections, ...rest } = p;
  return {
    ...rest,
    count: detections.sp.length,
    landscape,
    projection: makeProjection(landscape?.bbox ?? FALLBACK_BBOX, landscape?.terrain ?? null),
    sp: Uint16Array.from(detections.sp),
    st: Int8Array.from(detections.st),
    minute: Uint16Array.from(detections.min),
    day: Uint16Array.from(detections.day),
    src: Uint8Array.from(detections.src),
    kind: Uint8Array.from(detections.sp, (id) => KIND_CODE[p.species[id].kind]),
  };
}

type Inlined = { installation: Payload; landscape: Landscape | null };

export function useArchive(): { archive: Archive | null; error: string | null } {
  const [archive, setArchive] = useState<Archive | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // The single-file build carries both payloads inside the page.
    const inlined = (globalThis as { __PURCARI__?: Inlined }).__PURCARI__;
    if (inlined) {
      setArchive(widen(inlined.installation, inlined.landscape));
      return undefined;
    }
    const grab = async (file: string) => {
      const r = await fetch(`${import.meta.env.BASE_URL}${file}`);
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return r.json();
    };
    Promise.all([
      grab('installation.json') as Promise<Payload>,
      // Without the map the piece still plays; only the valley stays bare.
      (grab('landscape.json') as Promise<Landscape>).catch(() => null),
    ])
      .then(([payload, landscape]) => alive && setArchive(widen(payload, landscape)))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  return { archive, error };
}

export const clock = (minute: number): string => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const dateOf = (archive: Archive, day: number): Date =>
  new Date(Date.parse(`${archive.meta.firstDay}T00:00:00Z`) + day * 86400000);

const LONG_DATE = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
export const formatDate = (archive: Archive, day: number) => LONG_DATE.format(dateOf(archive, day));

export const nf = new Intl.NumberFormat('ru-RU');

/** Russian plural: plural(5, 'вид', 'вида', 'видов') → «5 видов». */
export function plural(n: number, one: string, few: string, many: string): string {
  const t = Math.abs(n) % 100;
  const u = t % 10;
  const word = t > 10 && t < 20 ? many : u === 1 ? one : u > 1 && u < 5 ? few : many;
  return `${nf.format(n)} ${word}`;
}
