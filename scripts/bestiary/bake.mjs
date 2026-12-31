/**
 * Fires the clay: models every species and writes the dabs the installation
 * draws them with.
 *
 *   npm run bestiary               all of it, about a minute
 *   npm run bestiary -- merula     only the species whose name matches; the rest
 *                                  are carried over from the last firing
 *
 * Out come `public/installation/bestiary.bin`, sixteen bytes a dab, and
 * `src/installation/data/bestiary.json`, which says where each animal starts.
 * Seeded throughout, so the same clay always fires to the same file.
 *
 *   0  u16 x3  position inside the animal's own bounding box
 *   6  i8  x2  normal, octahedral
 *   8  i8  x2  direction the coat lies, octahedral
 *  10  u8  x3  coat colour, sRGB
 *  13  u8      dab radius, as a share of the species' largest
 *  14  u8      low nibble: how much sky it sees; high nibble: head weight
 *  15  u8      low nibble: tail weight; high nibble: 15 marks an eye glint,
 *             8 a round mark that keeps its own colour, such as a pupil,
 *             1 a foreleg, 2 a hind one
 */
import fs from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import os from 'node:os';
import { clamp, rng, V } from './sculpt.mjs';
import { POSE, SPECIES } from './species.mjs';

const STRIDE = 16;
const round = (v, n = 5) => Number(v.toFixed(n));

const octahedral = n => {
  const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1;
  let x = n[0] / s;
  let y = n[1] / s;
  if (n[2] < 0)
    [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [Math.round(clamp(x, -1, 1) * 127), Math.round(clamp(y, -1, 1) * 127)];
};

const LEG = { foreleg: 1, hindleg: 2, thigh: 2, leg: 2, foot: 2 };

/**
 * Where a pair of legs swings from: over the middle of its feet, at the top of
 * what was painted as leg.
 */
function hinge(dabs, which) {
  const leg = dabs.filter(d => LEG[d.tag] === which).sort((a, b) => b.p[1] - a.p[1]);
  if (leg.length < 40) return null;
  const top = leg.slice(0, Math.ceil(leg.length * 0.12));
  return [top.reduce((sum, d) => sum + d.p[0], 0) / top.length, top[0].p[1]];
}

function fire(name) {
  const pose = { ...POSE.default, ...POSE[name] };
  const clay = SPECIES[name]();
  const { dabs } = clay.cover(pose.dabs, clay.paint, 7);
  const c = Math.cos(pose.roll);
  const s = Math.sin(pose.roll);
  const roll = v => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
  for (const d of dabs) for (const key of ['p', 'n', 'flow']) d[key] = roll(d[key]);

  // Shuffled, so that drawing only the first part of an animal still draws all
  // of it, more coarsely. That is the whole level-of-detail scheme.
  const rand = rng(99);
  for (let i = dabs.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [dabs[i], dabs[j]] = [dabs[j], dabs[i]];
  }
  // Glints go first: an eye must survive any amount of thinning.
  dabs.sort((a, b) => (b.mark ? 1 : 0) - (a.mark ? 1 : 0));

  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  let big = 0;
  for (const d of dabs) {
    big = Math.max(big, d.size);
    for (let i = 0; i < 3; i += 1) {
      lo[i] = Math.min(lo[i], d.p[i]);
      hi[i] = Math.max(hi[i], d.p[i]);
    }
  }
  const out = Buffer.alloc(dabs.length * STRIDE);
  dabs.forEach((d, i) => {
    const o = i * STRIDE;
    for (let k = 0; k < 3; k += 1)
      out.writeUInt16LE(Math.round(((d.p[k] - lo[k]) / (hi[k] - lo[k])) * 65535), o + k * 2);
    const n = octahedral(d.n);
    const f = octahedral(V.norm(d.flow));
    out.writeInt8(n[0], o + 6);
    out.writeInt8(n[1], o + 7);
    out.writeInt8(f[0], o + 8);
    out.writeInt8(f[1], o + 9);
    for (let k = 0; k < 3; k += 1) out[o + 10 + k] = Math.round(clamp(d.rgb[k]) * 255);
    out[o + 13] = Math.max(1, Math.round((d.size / big) * 255));
    out[o + 14] = Math.round(d.ao * 15) | (Math.round(clamp(d.rig[0]) * 15) << 4);
    out[o + 15] =
      Math.round(clamp(d.rig[1]) * 15) |
      (d.mark ? (Math.min(...d.rgb) > 0.85 ? 240 : 128) : (LEG[d.tag] ?? 0) << 4);
  });
  const hind = hinge(dabs, 2);
  const twig = dabs.filter(d => d.tag === 'perch').map(d => d.p[1]);
  const fore = hinge(dabs, 1);
  return {
    name,
    out,
    meta: {
      count: dabs.length,
      lo: lo.map(v => round(v)),
      hi: hi.map(v => round(v)),
      dab: round(big),
      yaw: pose.yaw,
      head: roll(clay.headPivot).map(v => round(v)),
      tail: roll(clay.tailPivot ?? [lo[0], hi[1] / 2, 0]).map(v => round(v)),
      ...(hind && { legs: [...(fore ?? hind), ...hind].map(v => round(v)) }),
      // The height of what it sits on, for a chapter that has a branch for it.
      ...(twig.length > 40 && { perch: round(twig.sort((a, b) => a - b)[twig.length >> 1]) }),
      ...(clay.water && { water: true }),
      ...(clay.flies && { flies: true }),
    },
  };
}

if (!isMainThread) {
  for (const name of workerData) parentPort.postMessage(fire(name));
} else {
  const names = Object.keys(SPECIES);
  const BIN = 'public/installation/bestiary.bin';
  const INDEX = 'src/installation/data/bestiary.json';
  const only = process.argv[2] && new RegExp(process.argv[2], 'i');
  const last = only && {
    index: JSON.parse(fs.readFileSync(INDEX, 'utf8')).species,
    bytes: fs.readFileSync(BIN),
  };
  const stale = names.filter(name => !only || only.test(name) || !last.index[name]);
  const crew = Math.min(4, os.cpus().length);
  const fired = {};
  await Promise.all(
    Array.from(
      { length: crew },
      (_, k) =>
        new Promise((done, fail) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: stale.filter((_, i) => i % crew === k),
          });
          w.on('message', m => {
            fired[m.name] = m;
          });
          w.on('error', fail);
          w.on('exit', done);
        })
    )
  );
  for (const name of names)
    if (!fired[name]) {
      const { first: from, ...meta } = last.index[name];
      fired[name] = {
        out: last.bytes.subarray(from * STRIDE, (from + meta.count) * STRIDE),
        meta,
      };
    }
  let first = 0;
  const index = {};
  const parts = [];
  for (const name of names) {
    const { out, meta } = fired[name];
    index[name] = { first, ...meta };
    first += meta.count;
    parts.push(Buffer.from(out));
  }
  fs.writeFileSync(BIN, Buffer.concat(parts));
  fs.writeFileSync(
    INDEX,
    `${JSON.stringify({ stride: STRIDE, dabs: first, species: index }, null, 1)}\n`
  );
  console.log(
    `${names.length} species, ${first} dabs, ${((first * STRIDE) / 1048576).toFixed(2)} MB`
  );
}
