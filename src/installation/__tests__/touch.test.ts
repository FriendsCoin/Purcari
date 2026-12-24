import { Vector3 } from 'three';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { dayAt, dialAt, glassAt, onRing, type Ray } from '../gl/touch';
import { DIAL, SEASON, hourAngle, makeContext, layoutSeason, seasonY } from '../layouts';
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
