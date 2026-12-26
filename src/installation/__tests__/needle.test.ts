import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import {
  DAY_SECONDS,
  drop,
  grooveOf,
  heard,
  lengthOf,
  lifted,
  paceAt,
  play,
  seek,
} from '../needle';
import { dayAt, momentAt, needleAt } from '../gl/touch';
import { Vector3 } from 'three';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const groove = grooveOf(archive);

describe('the record of the summer under the needle', () => {
  it('has every record on it once, in the order they were made', () => {
    expect(groove.order).toHaveLength(archive.count);
    expect(new Set(groove.order).size).toBe(archive.count);
    for (let k = 1; k < groove.when.length; k += 1)
      expect(groove.when[k]).toBeGreaterThanOrEqual(groove.when[k - 1]);
    const i = groove.order[100];
    expect(groove.when[100]).toBeCloseTo(archive.day[i] + archive.minute[i] / 1440, 9);
  });

  it('passes over an empty day and listens to a full one', () => {
    const [from, to] = archive.meta.acousticSpan;
    for (let d = 0; d < groove.days; d += 1) {
      // Kept as single floats: a hair off the round numbers.
      expect(groove.seconds[d]).toBeGreaterThanOrEqual(DAY_SECONDS.empty - 1e-5);
      expect(groove.seconds[d]).toBeLessThanOrEqual(DAY_SECONDS.full + 1e-5);
    }
    // A day the microphones filled is heard out; one with a few photographs is not.
    const full = new Array<number>(groove.days).fill(0);
    for (let i = 0; i < archive.count; i += 1) full[archive.day[i]] += 1;
    full.forEach((n, d) => {
      if (n >= 200) expect(groove.seconds[d]).toBeCloseTo(DAY_SECONDS.full, 4);
      if (n <= 24) expect(groove.seconds[d]).toBeLessThan(2.5);
    });
    expect(full.filter(n => n >= 200).length).toBeGreaterThan(5);
    expect(from).toBeLessThan(to);
    // The whole of it is a few minutes, not a quarter of an hour.
    expect(lengthOf(groove)).toBeGreaterThan(120);
    expect(lengthOf(groove)).toBeLessThan(330);
    for (let at = 0; at < groove.days; at += 0.37) expect(paceAt(groove, at)).toBeGreaterThan(0);
  });

  it('finds the first record at or after a moment', () => {
    expect(seek(groove, 0)).toBe(0);
    expect(seek(groove, groove.days + 1)).toBe(archive.count);
    for (const at of [3.2, 40.5, 64.25, 70.01]) {
      const k = seek(groove, at);
      if (k < archive.count) expect(groove.when[k]).toBeGreaterThanOrEqual(at);
      if (k > 0) expect(groove.when[k - 1]).toBeLessThan(at);
    }
  });

  it('lets out each record once as it plays, and stops at the end of the last groove', () => {
    const needle = lifted();
    expect(play(groove, needle, 1)).toEqual([]);
    const [from] = archive.meta.acousticSpan;
    drop(groove, needle, from);
    needle.playing = true;
    const first = seek(groove, from);
    const out: number[] = [];
    let frames = 0;
    while (needle.playing && frames < 200000) {
      out.push(...play(groove, needle, 1 / 30));
      frames += 1;
    }
    expect(needle.playing).toBe(false);
    expect(needle.at).toBeLessThan(groove.days);
    expect(out).toEqual(Array.from(groove.order.slice(first)));
    // As long as the days it went through take, give or take the lean into the next.
    const seconds = frames / 30;
    const due = Array.from(groove.seconds.slice(from)).reduce((a, b) => a + b, 0);
    expect(seconds).toBeGreaterThan(due * 0.8);
    expect(seconds).toBeLessThan(due * 1.2);
  });

  it('is not carried past a quick day by one long frame', () => {
    const needle = lifted();
    drop(groove, needle, 2.5);
    needle.playing = true;
    play(groove, needle, 30);
    expect(needle.at - 2.5).toBeLessThan(0.5 / DAY_SECONDS.empty + 1e-6);
  });

  it('does not let one bird sing twice running when another is there', () => {
    const species = [4, 4, 7, 4];
    expect(heard([], species, 4)).toBe(-1);
    expect(heard([0, 1, 2], species, 4)).toBe(2);
    expect(heard([0, 1], species, 4)).toBe(0);
    expect(heard([0, 1, 2], species, 9)).toBe(0);
  });

  it('stands where a finger finds it again: the same day and minute', () => {
    const eye = new Vector3(-24, 40, 168);
    for (const at of [5.25, 33.6, 64.4, 71.9]) {
      const [x, y, z] = needleAt(archive, at);
      const along = new Vector3(x, y, z).sub(eye).normalize();
      const found = momentAt({ from: eye, along }, archive);
      expect(found).not.toBeNull();
      if (!found) continue;
      const back = found.day + found.minute / 1440;
      expect(Math.abs(back - at)).toBeLessThan(0.02);
      expect(dayAt({ from: eye, along }, archive)).toBe(found.day);
    }
  });
});
