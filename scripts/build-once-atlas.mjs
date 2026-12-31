/**
 * The voices heard a single time, and how sure the machine was of each.
 *
 * `atlas.json` keeps what was heard, where and when, and drops the score BirdNET
 * gave it. For a species with 255 records that is a footnote; for one with a
 * single record it is half of what there is to say, so Chapter VII says it.
 * Pictures from the camera traps carry no score and are not in the list.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { items } = JSON.parse(readFileSync(resolve(ROOT, 'data.geojson'), 'utf8'));

const heard = new Map();
for (const item of items) heard.set(item.title, [...(heard.get(item.title) ?? []), item]);

const once = {};
for (const [name, records] of [...heard].sort((a, b) => a[0].localeCompare(b[0], 'fr'))) {
  const score = records[0].properties?.confidence;
  if (records.length === 1 && typeof score === 'number') once[name] = Number(score.toFixed(3));
}

const out = resolve(ROOT, 'src/installation/data/once.json');
writeFileSync(out, `${JSON.stringify(once, null, 2)}\n`);
console.log(`once.json  ${Object.keys(once).length} voices`);
