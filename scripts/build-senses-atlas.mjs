/**
 * What the ear heard and what the eye saw, for Chapter IX.
 *
 * The acoustic export mixes the two: sixteen of its records are pictures. Here
 * they are apart. For every bird a microphone heard: how often, and the one
 * record the machine was surest of, with its day, its minute and its post. For
 * every animal a camera took: a few of its true pictures, so that the frame which
 * closes on it can say when and where.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { moldovan } from './clock.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

/** One species under two spellings, as in `build-installation-atlas.mjs`. */
const SAME = { 'Mesange Charbonniere': 'Mésange charbonnière' };
/** Pictures kept of each animal: enough for a visitor who asks again. */
const KEPT = 6;

const sounds = read('data.geojson')
  .items.filter(item => item.datatype !== 'camera')
  .map(item => ({ ...item, startdate: moldovan(item.startdate) }));
const { stations } = read('src/installation/data/atlas.json');
const codeAt = new Map(stations.map(s => [`${s.lon.toFixed(5)},${s.lat.toFixed(5)}`, s.code]));

const heard = {};
for (const item of sounds) {
  const name = SAME[item.title] ?? item.title;
  const [lon, lat] = item.geojson.coordinates;
  const sure = item.properties.confidence;
  const known = (heard[name] ??= { voices: 0, sure: 0, day: '', minute: 0, post: '' });
  known.voices += 1;
  if (sure <= known.sure) continue;
  known.sure = sure;
  known.day = item.startdate.slice(0, 10);
  known.minute = Number(item.startdate.slice(11, 13)) * 60 + Number(item.startdate.slice(14, 16));
  known.post = codeAt.get(`${lon.toFixed(5)},${lat.toFixed(5)}`) ?? '';
}
for (const each of Object.values(heard)) each.sure = Math.floor(each.sure * 1000) / 1000;

const { species, cameras, days, events } = read('src/installation/data/passages.json');
const seen = {};
species.forEach((taxon, s) => {
  const shots = events.day.flatMap((day, i) =>
    events.species[i] === s
      ? [{ post: cameras[events.camera[i]].code, day: days[day].date, minute: events.minute[i] }]
      : []
  );
  // Spread over the summer, not six of one night.
  const step = Math.max(1, shots.length / KEPT);
  seen[taxon.scientific] = Array.from(
    { length: Math.min(KEPT, shots.length) },
    (_, k) => shots[Math.floor((k + 0.5) * step)]
  );
});

const days_ = new Set(sounds.map(item => item.startdate.slice(0, 10)));
const minutes = sounds.map(item => Number(item.startdate.slice(14, 16)));
const senses = {
  sounds: sounds.length,
  recorders: stations.filter(s => s.heard > 0).length,
  nights: days_.size,
  /** Of every hour, the minutes that were listened to. */
  minutes: Math.max(...minutes) + 1,
  heard,
  seen,
};
writeFileSync(
  resolve(ROOT, 'src/installation/data/senses.json'),
  `${JSON.stringify(senses, null, 1)}\n`
);
console.log(
  `senses.json  ${senses.sounds} sounds of ${Object.keys(heard).length} birds, ` +
    `${senses.recorders} recorders, ${senses.nights} days, first ${senses.minutes} minutes; ` +
    `${Object.keys(seen).length} species photographed`
);
