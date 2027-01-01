import { Vector3 } from 'three';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { ACTS } from '../acts';
import { widen, type Landscape, type Payload } from '../data';
import {
  dayAt,
  dialAt,
  glassAt,
  lanternAt,
  onRing,
  petalOn,
  singerAt,
  stringAt,
  type Ray,
  type Stand,
} from '../gl/touch';
import {
  CHOIR_STEP,
  COLUMN_HEIGHT,
  DIAL,
  cellar,
  FIGURE,
  PETAL,
  SEASON,
  SECTIONS,
  choirSeats,
  figureOf,
  girthAt,
  HARP,
  heardOf,
  hourAngle,
  lanterns,
  layoutChoir,
  layoutDial,
  layoutSeason,
  layoutStations,
  layoutTail,
  makeContext,
  pegAt,
  petalAt,
  petalLean,
  poseOf,
  seasonAt,
  seasonDish,
  seasonRadius,
  singerHeight,
  scrollFrom,
  stringHeight,
  tailAt,
  tipBack,
  turnAbout,
} from '../layouts';
import { FIELD, glassField, innerRadius } from '../glassModel';
import { reliefOf } from '../relief';
import { ribbonOf } from '../gl/singers';
import { RECORDINGS, recordingOf } from '../voices';
import { PAGE, cutPages, pageOf } from '../writing';

jest.mock('../assets/voices-writing.webp', () => 'writing.webp');

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const ray = (from: Vector3, to: Vector3): Ray => ({
  from,
  along: to.clone().sub(from).normalize(),
});

describe('touch', () => {
  it('reads the minute under a finger on the ring', () => {
    const r = (DIAL.inner + DIAL.outer) / 2;
    for (const minute of [0, 90, 540, 1200, 1439]) {
      const a = hourAngle(minute);
      const hit = dialAt(
        ray(new Vector3(20, 40, 60), new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
      );
      expect(hit?.minute).toBeCloseTo(minute, 3);
      expect(onRing(hit?.radius ?? 0)).toBe(true);
    }
    expect(dialAt(ray(new Vector3(0, 10, 0), new Vector3(0, 20, 30)))).toBeNull();
  });

  it('hangs every record in the lantern of its day, as tall as the day was full', () => {
    const all = lanterns(archive);
    const max = Math.max(...archive.stations.map(s => s.total));
    const held = all.flatMap(l => l.records);
    expect(held).toHaveLength(archive.count);
    expect(new Set(held).size).toBe(archive.count);
    const { position } = layoutStations(makeContext(archive));
    for (const l of all) {
      // The gap between two days is a share of the day, so the ruler stays straight.
      expect((l.to - l.from) / l.records.length).toBeCloseTo((COLUMN_HEIGHT / max) * 0.86, 6);
      for (const i of l.records) {
        expect(archive.st[i]).toBe(l.station);
        expect(archive.day[i]).toBe(l.day);
        expect(position[i * 3 + 1]).toBeGreaterThan(l.from - 1e-3);
        expect(position[i * 3 + 1]).toBeLessThan(l.to + 1e-3);
      }
    }
  });

  it('takes the lantern in front, and none beside the string', () => {
    const all = lanterns(archive);
    const eye = new Vector3(-6, 24, 74);
    const tall = all.filter(l => l.records.length > 60);
    expect(tall.length).toBeGreaterThan(10);
    for (const l of tall) {
      const got = lanternAt(ray(eye, new Vector3(l.x, (l.from + l.to) / 2, l.z)), all);
      const { x, z } = all[got];
      // Another string may stand in the way, but never one behind.
      expect(Math.hypot(x - eye.x, z - eye.z)).toBeLessThan(
        Math.hypot(l.x - eye.x, l.z - eye.z) + 1e-6
      );
      if (all[got].station === l.station) expect(all[got].day).toBe(l.day);
    }
    expect(lanternAt(ray(eye, new Vector3(-60, 40, 0)), all)).toBe(-1);
  });

  it('opens the petal the hand has come to and finds it where it opened', () => {
    const { audio } = archive.hourly;
    expect(petalLean(7, 7 * 60 + 5)).toBeCloseTo(PETAL.open);
    expect(petalLean(7, 19 * 60)).toBeCloseTo(PETAL.shut);
    expect(petalLean(23, 5)).toBeCloseTo(petalLean(1, 5 + 0), 1);
    const eye = new Vector3(0, 37, 60);
    // Those that face the viewer; from here the others are seen edge on.
    for (const now of [-1, 605, 725])
      for (const hour of [10, 11, 12, 13, 14]) {
        const [r, y] = petalAt(audio[hour] * DIAL.audioStep * 0.6, petalLean(hour, now));
        const a = hourAngle(hour * 60 + 5);
        const at = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        expect(petalOn(ray(eye, at), audio, now)).toBe(hour);
      }
    expect(petalOn(ray(eye, new Vector3(0, 0, 0)), audio, 420)).toBe(-1);
  });

  it('lays the flower open for a phone, where the camera looks down on it', () => {
    const { audio } = archive.hourly;
    const { eye, at: to } = ACTS.find(act => act.key === 'dial')!.tall!;
    const down = new Vector3(...to).sub(new Vector3(...eye)).normalize();
    // How much of a petal's length is seen across the line of sight, of the hours by day.
    const seen = (upright: boolean, hour: number) => {
      const [r0, y0] = petalAt(0, poseOf(upright).shut);
      const [r1, y1] = petalAt(audio[hour] * DIAL.audioStep, poseOf(upright).shut);
      const a = hourAngle(hour * 60 + 5);
      const along = new Vector3(Math.cos(a) * (r1 - r0), y1 - y0, Math.sin(a) * (r1 - r0));
      return along.clone().cross(down).length() / along.length();
    };
    for (const hour of [9, 11, 12, 14, 16]) {
      expect(seen(true, hour)).toBeGreaterThan(0.38);
      expect(seen(true, hour)).toBeGreaterThan(1.2 * seen(false, hour));
    }
    const pose = poseOf(true);
    for (const now of [-1, 425, 725])
      for (const hour of [7, 8, 10, 12, 14, 17]) {
        const [r, y] = petalAt(audio[hour] * DIAL.audioStep * 0.6, petalLean(hour, now, pose));
        const a = hourAngle(hour * 60 + 5);
        const at = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        expect(petalOn(ray(new Vector3(...eye), at), audio, now, pose)).toBe(hour);
      }
  });

  it('keeps each voice on the petal of its hour, in proportion to its length', () => {
    const { position, axis } = layoutDial(makeContext(archive));
    for (let i = 0; i < archive.count; i += 1) {
      if (archive.src[i] === 1) continue;
      const hour = Math.floor(archive.minute[i] / 60);
      expect(axis?.[i * 3]).toBe(-1 - hour);
      const along = axis?.[i * 3 + 1] ?? 0;
      expect(along).toBeLessThan(archive.hourly.audio[hour] * DIAL.audioStep);
      const [r, y] = petalAt(along, PETAL.shut);
      expect(Math.hypot(position[i * 3], position[i * 3 + 2])).toBeCloseTo(r, 3);
      expect(position[i * 3 + 1]).toBeCloseTo(y, 3);
    }
  });

  it('blows a glass of its own for each kind of voice', () => {
    const shapes = SECTIONS.map((_, i) => [...figureOf(i)]);
    for (const shape of shapes) {
      expect(shape).toHaveLength(FIGURE.steps);
      // Never wider than the room it was given, and never a stem.
      expect(Math.max(...shape)).toBeLessThanOrEqual(1.02);
      expect(Math.min(...shape)).toBeGreaterThan(0.55);
    }
    expect(new Set(shapes.map(s => s.map(v => v.toFixed(2)).join())).size).toBe(SECTIONS.length);
    for (const { species } of choirSeats(archive).seats.values()) {
      const tall = singerHeight(species);
      expect(girthAt(species, tall * 0.5)).toBeGreaterThan(0.2);
      expect(girthAt(species, tall + 0.01)).toBe(0);
    }
  });

  it('has a page of writing for every voice that could be had, and none for the rest', () => {
    const birds = archive.species.filter(s => heardOf(s) > 0);
    for (const s of birds) expect(pageOf(s.sci) >= 0).toBe(recordingOf(s.sci) !== null);
    const pages = birds.map(s => pageOf(s.sci)).filter(p => p >= 0);
    expect(new Set(pages).size).toBe(pages.length);
    expect(Math.max(...pages)).toBeLessThan(RECORDINGS.length);
  });

  it('cuts the sheet into the pages it was made of', () => {
    const { wide, tall, across } = PAGE;
    const many = across + 2;
    const width = wide * across;
    const sheet = new Uint8ClampedArray(width * tall * 2 * 4);
    const ink = (page: number, x: number, y: number) => (page * 17 + x * 3 + y * 5) % 251;
    for (let page = 0; page < many; page += 1)
      for (let y = 0; y < tall; y += 1)
        for (let x = 0; x < wide; x += 1) {
          const top = Math.floor(page / across) * tall + y;
          sheet[(top * width + (page % across) * wide + x) * 4] = ink(page, x, y);
        }
    const pages = cutPages(sheet, width, many);
    expect(pages).toHaveLength(wide * tall * many);
    for (const [page, x, y] of [
      [0, 0, 0],
      [3, 200, 95],
      [9, 255, 41],
    ])
      expect(pages[(page * tall + y) * wide + x]).toBe(ink(page, x, y));
  });

  it('winds the voice up the glass and leaves the rim and the foot clear', () => {
    for (const s of archive.species.filter(x => heardOf(x) > 0)) {
      const tall = singerHeight(s);
      const [foot, line, turns] = ribbonOf(tall, heardOf(s));
      expect(foot).toBeGreaterThan(0);
      expect(line).toBeGreaterThan(0.2);
      // A ribbon that climbs ends a line above where its last turn began.
      expect(foot + line * (turns ? turns + 1 : 1)).toBeLessThan(tall);
    }
  });

  it('knows which way the wall of a glass faces, without facets', () => {
    const field = glassField();
    const at = (r: number, y: number) => {
      const i = Math.floor((r / FIELD.r) * FIELD.w);
      const j = Math.floor(((y - FIELD.y0) / (FIELD.y1 - FIELD.y0)) * FIELD.h);
      return field.subarray((j * FIELD.w + i) * 4, (j * FIELD.w + i) * 4 + 4);
    };
    let last = 0;
    for (let y = 13; y < 24; y += 0.04) {
      const inside = at(innerRadius(y) - 0.02, y);
      // The inner wall looks at the axis.
      expect(inside[2]).toBeLessThan(-0.5);
      expect(Math.hypot(inside[2], inside[3])).toBeCloseTo(1, 1);
      if (last) expect(Math.abs(inside[3] - last)).toBeLessThan(0.04);
      last = inside[3];
    }
  });

  it('finds the glass in front and no glass between them', () => {
    const places = cellar(archive);
    const eye = new Vector3(0, 15, 92);
    places.forEach(({ x, z }, i) => {
      expect(glassAt(ray(eye, new Vector3(x, 16, z)), places)).toBe(i);
    });
    expect(glassAt(ray(eye, new Vector3(0, 60, 0)), places)).toBe(-1);
  });

  it('names the day of the turn that is pointed at', () => {
    const relief = reliefOf(archive);
    const eye = new Vector3(0, 32, 87);
    // The record stands before the viewer: midnight at its top, noon at its foot.
    for (const [day, minute] of [
      [3, 720],
      [40, 720],
      [40, 1080],
      [55, 360],
      [58, 10],
      [79, 700],
    ]) {
      // A hair under the crest, or the line would only graze it.
      const lift = relief.at(minute, day + minute / 1440) * SEASON.swell - 0.03;
      const at = new Vector3(...seasonAt(archive, minute, day, lift));
      expect(dayAt(ray(eye, at), archive)).toBe(day);
    }
    expect(dayAt(ray(eye, new Vector3(0, 90, 0)), archive)).toBe(-1);
    // Through the hole in the middle there is only water.
    expect(dayAt(ray(eye, new Vector3(0, SEASON.hub, 0)), archive)).toBe(-1);
  });

  it('stands the record of the summer in the lake, its hours as on the dial', () => {
    const last = archive.meta.days - 1;
    const [, top] = seasonAt(archive, 0, last);
    const [right, six] = seasonAt(archive, 360, last);
    const [left] = seasonAt(archive, 1080, last);
    expect(top).toBeGreaterThan(SEASON.hub + SEASON.outer * 0.9);
    expect(right).toBeGreaterThan(SEASON.outer * 0.95);
    expect(left).toBeLessThan(-SEASON.outer * 0.95);
    expect(Math.abs(six - SEASON.hub)).toBeLessThan(2);
    // Its foot is in the water; the first day stands well clear of it.
    expect(seasonAt(archive, 720, last)[1]).toBeLessThan(0);
    expect(seasonAt(archive, 720, 0)[1]).toBeGreaterThan(20);
  });
});

describe('choir', () => {
  const { seats } = choirSeats(archive);
  const stands = [...seats.values()].map(
    ({ species, x, z }): Stand => ({ species: species.id, x, z, height: singerHeight(species) })
  );
  const eye = new Vector3(0, 16, 46);

  it('hands the baton to the singer under it, louder the higher', () => {
    const loud = stands.filter(s => s.height > 5);
    expect(loud.length).toBeGreaterThan(3);
    for (const s of loud) {
      const top = singerAt(ray(eye, new Vector3(s.x, s.height * 0.9, s.z)), stands);
      expect(top?.stand.species).toBe(s.species);
      expect(top?.high).toBeCloseTo(0.9, 1);
    }
    expect(singerAt(ray(eye, new Vector3(0, 60, -20)), stands)).toBeNull();
    expect(singerAt(ray(eye, new Vector3(0, 8, 90)), stands)).toBeNull();
  });

  // The column's shape is free; how tall it is, is the number of records.
  it('stands nobody in another singer', () => {
    const all = [...seats.values()].filter(s => heardOf(s.species) > 0);
    all.forEach((a, i) =>
      all.slice(i + 1).forEach(b => {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        const top = Math.min(singerHeight(a.species), singerHeight(b.species));
        for (let y = 0; d < 4 && y <= top; y += 0.1)
          expect(d - girthAt(a.species, y) - girthAt(b.species, y)).toBeGreaterThan(0.5);
      })
    );
  });

  it('keeps each voice at the height of its hour and off its neighbours', () => {
    const { position, axis } = layoutChoir(makeContext(archive));
    for (let i = 0; i < archive.count; i += 1) {
      if (archive.src[i] === 1) continue;
      const seat = seats.get(archive.sp[i]);
      if (!seat || !axis) throw new Error('a bird without a seat');
      expect([axis[i * 3], axis[i * 3 + 1]]).toEqual([Math.fround(seat.x), Math.fround(seat.z)]);
      expect(axis[i * 3 + 2]).not.toBe(0);
      const r = Math.hypot(position[i * 3] - seat.x, position[i * 3 + 2] - seat.z);
      const tall = singerHeight(seat.species);
      const hour = (archive.minute[i] / 60 - FIGURE.dawn + 24) % 24;
      const y = position[i * 3 + 1];
      expect(y).toBeLessThan(tall);
      // Its whole round is in the open: outside its own glass, and outside everyone else's.
      expect(r).toBeGreaterThan(girthAt(seat.species, y));
      expect(r).toBeLessThan(3.3);
      for (const near of seats.values()) {
        const glass = near === seat ? 0 : girthAt(near.species, y);
        if (glass > 0)
          expect(Math.hypot(near.x - seat.x, near.z - seat.z) - r).toBeGreaterThan(glass);
      }
      if (hour > 6 && hour < 23) {
        expect((y / tall) * 24).toBeGreaterThan(hour - 1e-3);
        expect((y / tall) * 24).toBeLessThan(hour + 0.51);
      }
    }
    for (const { species } of seats.values()) {
      // The figure itself is as tall as the count.
      expect(singerHeight(species) - 0.5).toBeCloseTo(heardOf(species) * CHOIR_STEP, 6);
    }
  });

  it('turns a grain about its column and nothing else', () => {
    const p = [9, 9, 9, 5, 2, 3];
    turnAbout(p, 1, 4, 3, Math.PI / 2);
    expect(p.slice(0, 3)).toEqual([9, 9, 9]);
    expect(p[3]).toBeCloseTo(4);
    expect(p[4]).toBe(2);
    expect(p[5]).toBeCloseTo(4);
  });
});

describe('relief of the summer', () => {
  const relief = reliefOf(archive);

  it('stands out furthest where there are most records', () => {
    const perDay = new Array<number>(archive.meta.days).fill(0);
    for (let i = 0; i < archive.count; i += 1) perDay[archive.day[i]] += 1;
    const ridge = (day: number) =>
      Math.max(...Array.from({ length: 48 }, (_, k) => relief.at(k * 30, day + k / 48)));
    const busiest = perDay.indexOf(Math.max(...perDay));
    const quiet = perDay.indexOf(Math.min(...perDay));
    expect(ridge(busiest)).toBeGreaterThan(0.8);
    expect(ridge(busiest)).toBeGreaterThan(ridge(quiet) * 2);
  });

  it('stays between the bare thread and its full height, and joins at midnight', () => {
    for (let day = 0; day <= archive.meta.days; day += 1) {
      for (let m = 0; m < 1440; m += 45) {
        const h = relief.at(m, day);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(1);
      }
      expect(relief.at(1439.99, day)).toBeCloseTo(relief.at(0, day), 2);
    }
  });

  it('carries every record above its own turn, never under it', () => {
    const { position } = layoutSeason(makeContext(archive));
    for (let i = 0; i < archive.count; i += 1) {
      const [x, y, z] = tipBack(
        position[i * 3],
        position[i * 3 + 1] - SEASON.hub,
        position[i * 3 + 2]
      );
      const r = Math.hypot(x, z);
      const day = archive.day[i] + archive.minute[i] / 1440;
      // The recorder's minutes are spread over their hour, so a little to either side.
      expect(Math.abs(r - seasonRadius(archive, day))).toBeLessThan(0.02);
      const rise = relief.at(archive.minute[i], day) * SEASON.swell;
      expect(y).toBeGreaterThan(seasonDish(r) + rise + 0.2);
      expect(position[i * 3 + 1]).toBeGreaterThan(1);
    }
  });
});

describe('harp', () => {
  const strings = archive.species.map(s => {
    const [x, z, foot] = tailAt(archive, s.id);
    return { species: s.id, x, z, height: stringHeight(s), foot };
  });
  const eye = new Vector3(31, 8, 50);
  const from = scrollFrom(archive);

  it('sounds the string that is touched, or its reflection', () => {
    for (const s of strings.slice(0, 40)) {
      for (const y of [s.height * 0.6, -s.height * 0.6]) {
        const hit = stringAt(ray(eye, new Vector3(s.x, y, s.z)), strings);
        expect(hit?.species).toBe(s.species);
        expect(hit?.high).toBeCloseTo(0.6, 1);
      }
    }
    expect(stringAt(ray(eye, new Vector3(0, 60, -20)), strings)).toBeNull();
  });

  it('sounds a string that hangs in the scroll, and not the turn above it', () => {
    for (const s of strings.slice(from)) {
      for (const way of [1, -1]) {
        const y = way * (s.foot + s.height * 0.5);
        expect(stringAt(ray(eye, new Vector3(s.x, y, s.z)), strings)?.species).toBe(s.species);
      }
    }
  });

  it('stands the common species in a row and hangs the rare ones in the scroll', () => {
    expect(from).toBeGreaterThan(40);
    expect(archive.species.length - from).toBeGreaterThan(40);
    const centre = [HARP.run + HARP.past, HARP.low + HARP.rim];
    archive.species.forEach((s, i) => {
      const [u, v] = pegAt(archive, i);
      const [, , foot] = tailAt(archive, i);
      if (i < from) {
        // On the water, each further along than the last, and as tall as its count.
        expect(foot).toBe(0);
        expect(v).toBeCloseTo(stringHeight(s), 6);
        if (i > 0) expect(u).toBeGreaterThan(pegAt(archive, i - 1)[0] + 0.1);
        return;
      }
      expect(s.count).toBeLessThanOrEqual(HARP.few);
      // Hung from the scroll, clear of the water, with room between it and the next.
      const out = Math.hypot(u - centre[0], v - centre[1]);
      expect(out).toBeLessThanOrEqual(HARP.rim + 1e-6);
      expect(out).toBeGreaterThan(HARP.eye);
      expect(foot).toBeGreaterThan(0.05);
      expect(foot + stringHeight(s)).toBeCloseTo(v, 6);
      if (i > from) {
        const [pu, pv] = pegAt(archive, i - 1);
        expect(Math.hypot(u - pu, v - pv)).toBeGreaterThan(0.5);
      }
    });
    // A turn of the scroll is further from the next than its longest string is long.
    const turn = (HARP.rim - HARP.eye) / HARP.turns;
    expect(turn).toBeGreaterThan(stringHeight(archive.species[from]) * 1.6);
  });

  it('strings every record in the order of the day, as tall as the count', () => {
    const { position, axis } = layoutTail(makeContext(archive));
    const last = new Map<number, [number, number]>();
    const order = Array.from({ length: archive.count }, (_, i) => i).sort(
      (a, b) => position[a * 3 + 1] - position[b * 3 + 1]
    );
    for (const i of order) {
      const sp = archive.sp[i];
      const [x, z, foot] = tailAt(archive, sp);
      expect(position[i * 3]).toBeCloseTo(x, 4);
      expect(position[i * 3 + 2]).toBeCloseTo(z, 4);
      expect(archive.minute[i]).toBeGreaterThanOrEqual(last.get(sp)?.[0] ?? 0);
      last.set(sp, [archive.minute[i], position[i * 3 + 1]]);
      expect(axis?.[i * 3]).toBeCloseTo(stringHeight(archive.species[sp]), 4);
      expect(axis?.[i * 3 + 1]).toBeCloseTo(foot, 4);
      expect(axis?.[i * 3 + 2]).toBe(0);
    }
    for (const s of archive.species) {
      const top = last.get(s.id)?.[1] ?? 0;
      expect(Math.abs(top - tailAt(archive, s.id)[2] - stringHeight(s))).toBeLessThan(0.13);
    }
  });
});
