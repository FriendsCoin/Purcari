import { Vector3 } from 'three';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { dayAt, dialAt, glassAt, onRing, singerAt, type Ray, type Stand } from '../gl/touch';
import {
  DIAL,
  SEASON,
  choirSeats,
  heardOf,
  hourAngle,
  layoutChoir,
  layoutSeason,
  makeContext,
  seasonY,
  singerHeight,
  turnAbout,
} from '../layouts';
import { reliefOf } from '../relief';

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

  it('finds the glass in front and no glass between them', () => {
    const places = [-28.5, -9.5, 9.5, 28.5];
    const eye = new Vector3(0, 14.5, 89);
    places.forEach((x, i) => {
      expect(glassAt(ray(eye, new Vector3(x, 16, 0)), places)).toBe(i);
    });
    expect(glassAt(ray(eye, new Vector3(0, 60, 0)), places)).toBe(-1);
  });

  it('names the day of the turn that is pointed at', () => {
    const { days } = archive.meta;
    const eye = new Vector3(78, 20.5, 36);
    for (const day of [3, 40, 76]) {
      const minute = 560;
      const a = hourAngle(minute);
      const r = SEASON.radius + 1.4;
      const y = seasonY(archive, day + minute / 1440);
      const at = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      expect(Math.abs(dayAt(ray(eye, at), days) - day)).toBeLessThanOrEqual(1);
    }
    expect(dayAt(ray(eye, new Vector3(0, 90, 0)), days)).toBe(-1);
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
  it('keeps each column as tall as its count and off its neighbours', () => {
    const { position, axis } = layoutChoir(makeContext(archive));
    const top = new Map<number, number>();
    for (let i = 0; i < archive.count; i += 1) {
      if (archive.src[i] === 1) continue;
      const seat = seats.get(archive.sp[i]);
      if (!seat || !axis) throw new Error('a bird without a seat');
      expect([axis[i * 3], axis[i * 3 + 1]]).toEqual([Math.fround(seat.x), Math.fround(seat.z)]);
      expect(axis[i * 3 + 2]).not.toBe(0);
      const r = Math.hypot(position[i * 3] - seat.x, position[i * 3 + 2] - seat.z);
      expect(r).toBeLessThan(1.7);
      top.set(archive.sp[i], Math.max(top.get(archive.sp[i]) ?? 0, position[i * 3 + 1]));
    }
    for (const { species } of seats.values()) {
      if (heardOf(species) > 0)
        expect(top.get(species.id)).toBeCloseTo(singerHeight(species) - 0.05, 3);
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

  it('carries every record on its surface, never inside the tower', () => {
    const { position } = layoutSeason(makeContext(archive));
    for (let i = 0; i < archive.count; i += 1) {
      const r = Math.hypot(position[i * 3], position[i * 3 + 2]);
      const rise = relief.at(archive.minute[i], archive.day[i] + archive.minute[i] / 1440);
      expect(r).toBeGreaterThan(SEASON.radius + rise * SEASON.swell);
    }
  });
});
