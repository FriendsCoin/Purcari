import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { ACTS } from '../acts';
import { CLIPS } from '../film/clips';
import { CUTS } from '../film/cuts';
import { PRINTS, hasPrint, nearestPrint, nextPrint, printsOf } from '../film/prints';
import { LEADER } from '../film/reel';
import { makeInside } from '../film/state';

const here = join(__dirname, '../assets/film/prints');
const all = Object.keys(PRINTS).map(Number);

describe('the photographs', () => {
  it('are there, one for each, and no more', () => {
    for (const n of all)
      expect(existsSync(join(here, `${String(n).padStart(2, '0')}.webp`))).toBe(true);
    expect(readdirSync(here)).toHaveLength(all.length);
  });

  it('were taken from a moment of their clip, and say what was drawn', () => {
    for (const n of all) {
      const { at, drawn } = PRINTS[n]!;
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(CLIPS[n].seconds);
      expect(drawn).toMatch(/\.$/);
    }
  });

  it('can be got to from every scene', () => {
    for (const { key } of ACTS) {
      const { frames } = CUTS[key];
      expect(printsOf(frames).length).toBeGreaterThan(0);
      for (const n of frames) expect(hasPrint(nearestPrint(n, frames))).toBe(true);
    }
  });
});

describe('from one photograph to another', () => {
  const frames = [5, 18, 6, 7, 25, 8, 34, LEADER];

  it('goes by the order of the cut, and round', () => {
    expect(printsOf(frames)).toEqual([18, 25, 34]);
    expect(nextPrint(18, 1, frames)).toBe(25);
    expect(nextPrint(34, 1, frames)).toBe(18);
    expect(nextPrint(18, -1, frames)).toBe(34);
    expect(nextPrint(18, 1, [18, 5])).toBe(18);
  });

  it('finds the nearest, the one in the gate first, and round the end of the film', () => {
    expect(nearestPrint(18, frames)).toBe(18);
    expect(nearestPrint(7, frames)).toBe(25);
    expect(nearestPrint(5, [5, 6, 7, 8, 9, 34])).toBe(34);
    expect(nearestPrint(5, [5, 6, 7])).toBe(-1);
  });

  it('looks no farther than it is told to', () => {
    expect(nearestPrint(6, frames, 1)).toBe(18);
    expect(nearestPrint(7, [18, 5, 7, 6, 8, 9], 1)).toBe(-1);
  });

  it('shows the camera before it shows itself', () => {
    expect(makeInside(18)).toMatchObject({ print: false, dev: 0, shown: -1 });
    expect(makeInside(18, true)).toMatchObject({ print: true, dev: 0, line: 0, shown: 0 });
  });
});
