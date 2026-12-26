#!/usr/bin/env node
/**
 * The country round the valley, twenty-odd kilometres each way: what stands on the
 * horizon when the sun comes up. Same open sources as fetch-landscape.mjs, coarser.
 *
 *   assets/horizon.jpg  Sentinel-2 cloudless 2016 (EOX, CC BY 4.0)
 *   assets/horizon.png  red: height in metres + 20; green: water
 *
 * Run with `npm run horizon`. Output is committed.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'src', 'installation', 'assets');
const CACHE = join(ROOT, 'scripts', '.cache');

/** Mirrored in src/installation/gl/horizon.ts. */
const BOX = { lat0: 46.3235, lat1: 46.7195, lng0: 29.588, lng1: 30.162 };
const N = 512;
const ZOOM = 11;

const tileX = (lng, z) => ((lng + 180) / 360) * 2 ** z;
const tileY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

async function get(url, options) {
  for (let i = 0; ; i += 1) {
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise(r => setTimeout(r, 1500 * 2 ** i));
    }
  }
}

/** 8-bit RGB, non-interlaced: every terrarium tile is. */
function decode(buffer) {
  const idat = [];
  let width = 0;
  let height = 0;
  for (let at = 8; at < buffer.length; ) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('ascii', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 2 || body[12] !== 0) throw new Error('unexpected PNG');
    } else if (type === 'IDAT') idat.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 3;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 3 ? out[y * stride + x - 3] : 0;
      const b = y ? out[(y - 1) * stride + x] : 0;
      const c = x >= 3 && y ? out[(y - 1) * stride + x - 3] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * stride + x] = v + [0, a, b, (a + b) >> 1, paeth][filter];
    }
  }
  return { width, height, data: out };
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = b =>
  (b.reduce((c, v) => TABLE[(c ^ v) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
function chunk(type, body) {
  const head = Buffer.from(type, 'ascii');
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  head.copy(out, 4);
  body.copy(out, 8);
  out.writeUInt32BE(crc(Buffer.concat([head, body])), 8 + body.length);
  return out;
}
function encode(rgb, w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  // Each row as its difference from the one above, which hills compress well by.
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 3 + 1)] = 2;
    for (let x = 0; x < w * 3; x += 1) {
      raw[y * (w * 3 + 1) + 1 + x] = rgb[y * w * 3 + x] - (y ? rgb[(y - 1) * w * 3 + x] : 0);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(CACHE, { recursive: true });

// Height
const tiles = new Map();
const span = (a, b) =>
  Array.from({ length: Math.floor(b) - Math.floor(a) + 1 }, (_, i) => Math.floor(a) + i);
const xs = span(tileX(BOX.lng0, ZOOM), tileX(BOX.lng1, ZOOM));
const ys = span(tileY(BOX.lat1, ZOOM), tileY(BOX.lat0, ZOOM));
await Promise.all(
  xs.flatMap(x =>
    ys.map(async y => {
      const file = join(CACHE, `terrarium-${ZOOM}-${x}-${y}.png`);
      if (!existsSync(file)) {
        writeFileSync(
          file,
          await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`)
        );
      }
      tiles.set(`${x}/${y}`, decode(readFileSync(file)));
    })
  )
);
const metres = (lat, lng) => {
  const tx = tileX(lng, ZOOM);
  const ty = tileY(lat, ZOOM);
  const t = tiles.get(`${Math.floor(tx)}/${Math.floor(ty)}`);
  const i = (Math.floor((ty % 1) * t.height) * t.width + Math.floor((tx % 1) * t.width)) * 3;
  return t.data[i] * 256 + t.data[i + 1] + t.data[i + 2] / 256 - 32768;
};
const rgb = Buffer.alloc(N * N * 3);
let [low, high] = [Infinity, -Infinity];
for (let j = 0; j < N; j += 1) {
  for (let i = 0; i < N; i += 1) {
    const h = metres(
      BOX.lat1 - ((BOX.lat1 - BOX.lat0) * (j + 0.5)) / N,
      BOX.lng0 + ((BOX.lng1 - BOX.lng0) * (i + 0.5)) / N
    );
    low = Math.min(low, h);
    high = Math.max(high, h);
    rgb[(j * N + i) * 3] = Math.max(0, Math.min(255, Math.round(h + 20)));
  }
}
console.log(`height ${low.toFixed(0)}–${high.toFixed(0)} m from ${tiles.size} tiles`);

// Water: the outlines and the river's own line
const box = `${BOX.lat0},${BOX.lng0},${BOX.lat1},${BOX.lng1}`;
const query = `[out:json][timeout:90];(way["natural"="water"](${box});relation["natural"="water"](${box});way["waterway"="river"](${box}););out geom;`;
const file = join(CACHE, 'horizon-water.json');
if (!existsSync(file)) {
  for (const mirror of [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ]) {
    try {
      const body = await get(mirror, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
      });
      if (!JSON.parse(body).elements?.length) throw new Error('empty');
      writeFileSync(file, body);
      break;
    } catch (e) {
      console.warn(`${new URL(mirror).host}: ${e.message}`);
    }
  }
}
const toPx = ({ lat, lon }) => [
  ((lon - BOX.lng0) / (BOX.lng1 - BOX.lng0)) * N,
  ((BOX.lat1 - lat) / (BOX.lat1 - BOX.lat0)) * N,
];
const wet = (x, y, v = 255) => {
  if (x >= 0 && y >= 0 && x < N && y < N) {
    const k = (Math.floor(y) * N + Math.floor(x)) * 3 + 1;
    rgb[k] = Math.max(rgb[k], v);
  }
};
/**
 * Even-odd fill of a set of rings, eight lines to the pixel, by how much of a pixel they
 * cover: a pixel is 86 metres, and the drained meadows by the river are ruled all over with
 * ditches a few metres wide, which would otherwise come out as one lake.
 */
const cover = new Float32Array(N * N);
function fill(rings) {
  const LINES = 8;
  for (let s = 0; s < N * LINES; s += 1) {
    const y = (s + 0.5) / LINES;
    const cuts = [];
    for (const r of rings) {
      for (let i = 0; i + 1 < r.length; i += 1) {
        const [[ax, ay], [bx, by]] = [r[i], r[i + 1]];
        if (ay > y !== by > y) cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const [from, to] = [Math.max(0, cuts[i]), Math.min(N, cuts[i + 1])];
      for (let x = Math.floor(from); x < to; x += 1)
        cover[Math.floor(y) * N + x] += (Math.min(to, x + 1) - Math.max(from, x)) / LINES;
    }
  }
}
if (existsSync(file)) {
  const { elements } = JSON.parse(readFileSync(file, 'utf8'));
  for (const e of elements) {
    if (e.type === 'relation') {
      fill(e.members.filter(m => m.geometry).map(m => m.geometry.map(toPx)));
    } else if (e.tags?.waterway === 'river') {
      const line = e.geometry.map(toPx);
      const broad = /Дністер|Днестр|Nistru|Dniester/i.test(JSON.stringify(e.tags));
      for (let i = 0; i + 1 < line.length; i += 1) {
        const n =
          Math.ceil(Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) * 3) || 1;
        for (let k = 0; k <= n; k += 1) {
          const x = line[i][0] + ((line[i + 1][0] - line[i][0]) * k) / n;
          const y = line[i][1] + ((line[i + 1][1] - line[i][1]) * k) / n;
          wet(x, y, broad ? 255 : 60);
          if (broad)
            for (const [dx, dy] of [
              [0.7, 0],
              [-0.7, 0],
              [0, 0.7],
              [0, -0.7],
            ])
              wet(x + dx, y + dy, 200);
        }
      }
    } else if (e.geometry) fill([e.geometry.map(toPx)]);
  }
  cover.forEach((part, i) => wet(i % N, Math.floor(i / N), Math.round(Math.min(1, part) * 255)));
  console.log(`water from ${elements.length} shapes`);
}
const png = encode(rgb, N, N);
writeFileSync(join(ASSETS, 'horizon.png'), png);

const jpg = await get(
  'https://tiles.maps.eox.at/wms?service=wms&request=getmap&version=1.1.1&layers=s2cloudless' +
    `&styles=&srs=EPSG:4326&bbox=${BOX.lng0},${BOX.lat0},${BOX.lng1},${BOX.lat1}` +
    '&width=1536&height=1536&format=image/jpeg'
);
if (jpg.readUInt16BE(0) !== 0xffd8) throw new Error('imagery is not a JPEG');
writeFileSync(join(ASSETS, 'horizon.jpg'), jpg);
console.log(
  `horizon.png ${(png.length / 1024).toFixed(0)} KB, horizon.jpg ${(jpg.length / 1024).toFixed(0)} KB`
);
