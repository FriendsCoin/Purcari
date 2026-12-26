#!/usr/bin/env node
/**
 * Builds public/installation.json from the raw Every1Counts exports.
 *
 *   data.geojson         acoustic detections (BirdNET) + 16 camera triggers
 *   20251110_100018.csv  camera traps, 350 triggers
 *   20251110_100150.csv  indices at Purcari and at three other E1C sites
 *
 * Three things about these files are not obvious and all three used to be wrong
 * here:
 *
 * THE FILES OVERLAP. 14 of the 16 camera triggers in the GeoJSON are the same
 * records, by id, as rows in the CSV. Counting both inflated the total and split
 * the fox, the hare and the pheasant into a French and an English species each.
 * The other two are "Inconnu" — a trigger nobody could name — and are left out.
 *
 * THE CLOCK IS UTC+1. The acoustic stamps end in "Z" and the camera stamps carry
 * no zone, but neither UTC nor local time fits the animals: read either way,
 * nightjars churr in full sun. At UTC+1 every independent check agrees at once —
 * see `auditClock`, which runs on every build and fails it if that stops holding.
 * Everything downstream is Moldovan summer time, UTC+3.
 *
 * THE ACOUSTIC FILE IS PARTIAL. It covers 31 July – 13 August only. That is the
 * extent of the export, not of the recording, so nothing may be concluded from
 * the empty weeks.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOK, DOUBTFUL, IUCN, REVIEWED } from './species-book.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const EXPORT_UTC_OFFSET = 1;
const LOCAL_UTC_OFFSET = 3; // EEST; the whole survey falls inside summer time
const SITE = { lat: 46.52, lng: 29.873 };

/**
 * Field reference for the network. `lost` covers stolen and missing equipment;
 * CT47 was relocated rather than lost, which is not the same thing.
 *
 * `gps` is the height the receivers wrote down. A receiver measures from the ellipsoid, and
 * the sea lies GEOID metres above that here (EGM96 at 46.52° N, 29.87° E), so heights over
 * the sea are that much less. The terrain model says the same to within six metres.
 */
const GEOID = 29.5;
const STATIONS = {
  CT41: { lat: 46.5229, lng: 29.87434, gps: 105, status: 'active' },
  CT42: { lat: 46.52783, lng: 29.86744, gps: 129, status: 'lost', since: 'июнь' },
  CT43: { lat: 46.51911, lng: 29.86366, gps: 168, status: 'lost', since: 'август' },
  CT44: { lat: 46.53128, lng: 29.86926, gps: 64, status: 'active' },
  CT45: { lat: 46.50326, lng: 29.8767, gps: 190, status: 'active' },
  CT46: { lat: 46.51381, lng: 29.87948, gps: 127, status: 'active' },
  CT47: { lat: 46.53061, lng: 29.87206, gps: 53, status: 'moved', since: 'август' },
  CT48: { lat: 46.50836, lng: 29.87452, gps: 171, status: 'active' },
  CT49: { lat: 46.51642, lng: 29.87586, gps: 79, status: 'lost', since: 'август' },
  CT50: { lat: 46.52168, lng: 29.85947, gps: 174, status: 'lost', since: 'июнь' },
};

function place(id) {
  const { gps, ...rest } = STATIONS[id];
  return { ...rest, alt: Math.round(gps - GEOID) };
}

// --------------------------------------------------------------------- sun

/** Solar elevation in degrees at a UTC instant; good to a few hundredths. */
export function solarElevation(ms) {
  const rad = Math.PI / 180;
  const n = ms / 86400000 + 2440587.5 - 2451545;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 4e-7 * n) * rad;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const ha = (gmst * 15 + SITE.lng) * rad - ra;
  const lat = SITE.lat * rad;
  return (
    Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)) / rad
  );
}

/** Local minute of day nearest to the sun's crossing the horizon, morning and evening. */
function sunTimes(dayMs) {
  const over = (m) => solarElevation(dayMs + (m - LOCAL_UTC_OFFSET * 60) * 60000) + 0.833;
  let rise = 0;
  let set = 0;
  for (let m = 1; m < 1440; m += 1) {
    const [was, is] = [over(m - 1), over(m)];
    const nearest = Math.abs(was) < Math.abs(is) ? m - 1 : m;
    if (is > 0 && was <= 0) rise = nearest;
    if (is <= 0 && was > 0) set = nearest;
  }
  return [rise, set];
}

// ------------------------------------------------------------------ records

const wallClock = (raw) => Date.parse(`${raw.slice(0, 19).replace(' ', 'T')}Z`);
const toUtc = (raw, offset = EXPORT_UTC_OFFSET) => wallClock(raw) - offset * 3600000;

function parseCsv(file) {
  const [head, ...rows] = readFileSync(join(ROOT, file), 'utf8').trim().split(/\r?\n/);
  const keys = head.split(',').map((k) => k.trim());
  return rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [keys[i], v])));
}

function stationAt(lat, lng) {
  for (const [id, s] of Object.entries(STATIONS)) {
    if (Math.abs(s.lat - lat) < 2e-4 && Math.abs(s.lng - lng) < 2e-4) return id;
  }
  throw new Error(`no station at ${lat}, ${lng}`);
}

function readRecords() {
  const cameraRows = parseCsv('20251110_100018.csv');
  const geo = JSON.parse(readFileSync(join(ROOT, 'data.geojson'), 'utf8'));
  const seen = new Set();
  const records = [];
  const add = (id, title, raw, station, camera, flaggedNight) => {
    if (seen.has(id)) return;
    seen.add(id);
    const review = REVIEWED.get(id);
    if (review && review.was !== title) throw new Error(`${id} is "${title}", not "${review.was}"`);
    const entry = BOOK.get(review ? review.is : title);
    if (!entry) throw new Error(`"${title}" is not in scripts/species-book.mjs`);
    records.push({ ...entry, raw, utc: toUtc(raw), station, camera, flaggedNight });
  };
  for (const r of cameraRows) add(r.id, r['Common Name'], r.startdate, r.Hotspot.toUpperCase(), true);
  let unnamed = 0;
  for (const it of geo.items) {
    if (it.title === 'Inconnu') {
      unnamed += 1;
      continue;
    }
    const [lng, lat] = it.geojson.coordinates;
    add(it.id, it.title, it.startdate, stationAt(lat, lng), it.datatype !== 'sound');
  }
  for (const id of REVIEWED.keys()) if (!seen.has(id)) throw new Error(`no record ${id} to rename`);
  const duplicates = cameraRows.length + geo.items.length - unnamed - records.length;
  return { records: records.sort((a, b) => a.utc - b.utc), duplicates, unnamed, geo };
}

/**
 * The animals set the clock. Strictly diurnal birds must not sing in the dark,
 * nightjars must not churr in daylight, and the platform's own day/night flag has
 * to agree with the sun. Returns the share of contradictions for an offset.
 */
export function auditClock(records, geo, offset) {
  const DIURNAL = new Set([
    'Merops apiaster', 'Hirundo rustica', 'Delichon urbicum', 'Carduelis carduelis',
    'Chloris chloris', 'Buteo buteo', 'Linaria cannabina', 'Phasianus colchicus', 'Parus major',
  ]);
  const elev = (raw) => solarElevation(toUtc(raw, offset));
  const day = records.filter((r) => DIURNAL.has(r.sci));
  const nightjar = records.filter((r) => r.sci === 'Caprimulgus europaeus');
  const flagged = geo.items.filter((i) => i.datatype !== 'sound');
  return {
    diurnalInDark: day.filter((r) => elev(r.raw) < -4).length / day.length,
    nightjarInSun: nightjar.filter((r) => elev(r.raw) > -3).length / nightjar.length,
    flagDisagrees:
      flagged.filter((i) => elev(i.startdate) < -4 !== i.properties.isnight).length / flagged.length,
  };
}

// --------------------------------------------------------------------- build

const shannon = (counts) => {
  const total = counts.reduce((a, b) => a + b, 0);
  return -counts.reduce((h, n) => (n ? h + (n / total) * Math.log(n / total) : h), 0);
};

export function build() {
  const { records, duplicates, unnamed, geo } = readRecords();

  const audit = auditClock(records, geo, EXPORT_UTC_OFFSET);
  if (audit.diurnalInDark > 0.01 || audit.nightjarInSun > 0.03 || audit.flagDisagrees > 0.07) {
    throw new Error(`the clock no longer fits the animals: ${JSON.stringify(audit)}`);
  }

  const localDay = (utc) => Math.floor((utc + LOCAL_UTC_OFFSET * 3600000) / 86400000);
  const localMinute = (utc) => Math.floor((utc / 60000 + LOCAL_UTC_OFFSET * 60) % 1440);
  const day0 = localDay(records[0].utc);
  const days = localDay(records[records.length - 1].utc) - day0 + 1;
  const iso = (d) => new Date((day0 + d) * 86400000).toISOString().slice(0, 10);

  const bySci = new Map();
  for (const r of records) {
    const s = bySci.get(r.sci) ?? {
      ru: r.ru, sci: r.sci, kind: r.kind, voice: r.voice, count: 0, camera: 0,
      iucn: IUCN[r.sci] ?? null, doubtful: DOUBTFUL.has(r.sci), hours: Array(24).fill(0),
    };
    s.count += 1;
    if (r.camera) s.camera += 1;
    s.hours[Math.floor(localMinute(r.utc) / 60)] += 1;
    bySci.set(r.sci, s);
  }
  const species = [...bySci.values()]
    .sort((a, b) => b.count - a.count || a.sci.localeCompare(b.sci))
    .map((s, id) => ({ id, ...s }));
  const speciesId = new Map(species.map((s) => [s.sci, s.id]));

  const stationIds = Object.keys(STATIONS);
  const stations = stationIds.map((id) => {
    const own = records.filter((r) => r.station === id);
    return {
      id, ...place(id), audio: own.filter((r) => !r.camera).length,
      camera: own.filter((r) => r.camera).length, total: own.length,
      richness: new Set(own.map((r) => r.sci)).size,
    };
  });

  const hourly = { audio: Array(24).fill(0), camera: Array(24).fill(0) };
  const daily = Array.from({ length: days }, (_, d) => ({ date: iso(d), audio: 0, camera: 0 }));
  for (const r of records) {
    const net = r.camera ? 'camera' : 'audio';
    hourly[net][Math.floor(localMinute(r.utc) / 60)] += 1;
    daily[localDay(r.utc) - day0][net] += 1;
  }

  // Species heard or seen at the same station, strongest pairs first.
  const pairs = new Map();
  for (const id of stationIds) {
    const counts = new Map();
    for (const r of records) {
      if (r.station === id) counts.set(r.sci, (counts.get(r.sci) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
    top.forEach(([a, na], i) =>
      top.slice(i + 1).forEach(([b, nb]) => {
        const key = [speciesId.get(a), speciesId.get(b)].sort((x, y) => x - y).join('-');
        pairs.set(key, (pairs.get(key) ?? 0) + Math.min(na, nb));
      })
    );
  }
  const edges = [...pairs]
    .map(([key, w]) => [...key.split('-').map(Number), w])
    .sort((a, b) => b[2] - a[2])
    .slice(0, 180);

  const acousticDays = daily.flatMap((d, i) => (d.audio ? [i] : []));
  const counts = species.map((s) => s.count);
  const acoustic = records.filter((r) => !r.camera).length;

  return {
    meta: {
      firstDay: iso(0), lastDay: iso(days - 1), days,
      acousticSpan: [acousticDays[0], acousticDays[acousticDays.length - 1]],
      records: records.length, acoustic, camera: records.length - acoustic,
      species: species.length, birds: species.filter((s) => s.kind === 'bird').length,
      mammals: species.filter((s) => s.kind === 'mammal').length,
      doubtful: species.filter((s) => s.doubtful).length,
      shannon: Number(shannon(counts).toFixed(2)),
      duplicates, unnamed,
    },
    sun: Array.from({ length: days }, (_, d) => sunTimes((day0 + d) * 86400000)),
    stations, species,
    detections: {
      sp: records.map((r) => speciesId.get(r.sci)),
      st: records.map((r) => stationIds.indexOf(r.station)),
      min: records.map((r) => localMinute(r.utc)),
      day: records.map((r) => localDay(r.utc) - day0),
      src: records.map((r) => (r.camera ? 1 : 0)),
    },
    hourly, daily, edges,
    sites: parseCsv('20251110_100150.csv')
      .filter((r) => r.filtre === 'all species')
      .map((r) => ({
        site: r.site, shannon: Number(r['MAX(shannon)']),
        simpson: Number(r['MAX(simpson)']), richness: Number(r['MAX(richesse)']),
      })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const payload = build();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'installation.json'), JSON.stringify(payload));

  // The analytical dashboard fetches these straight from the site root.
  const geo = JSON.parse(readFileSync(join(ROOT, 'data.geojson'), 'utf8'));
  writeFileSync(
    join(OUT, 'data.geojson'),
    JSON.stringify({
      count: geo.count,
      items: geo.items.map(({ id, title, datatype, startdate, enddate, properties, geojson }) => ({
        id, title, datatype, startdate, enddate, properties, geojson,
      })),
    })
  );
  for (const f of ['20251110_100109.csv', '20251110_100135.csv', '20251110_100150.csv']) {
    writeFileSync(join(OUT, f), readFileSync(join(ROOT, f)));
  }
  const m = payload.meta;
  const peak = (a) => `${a.indexOf(Math.max(...a))}:00`;
  console.log(
    `installation.json: ${m.records} records (${m.acoustic} heard, ${m.camera} seen), ` +
      `${m.species} species, ${m.doubtful} doubtful; dropped ${m.duplicates} duplicates and ` +
      `${m.unnamed} unnamed; peaks ${peak(payload.hourly.audio)} / ${peak(payload.hourly.camera)} local`
  );
}
