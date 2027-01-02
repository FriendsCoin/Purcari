import { CLIPS } from '../film/clips';
import { CUTS } from '../film/cuts';
import { PITCH } from '../film/paths';
import {
  BY,
  GROUPED,
  leftOf,
  rollName,
  rollOf,
  roomOf,
  spread,
  stripKey,
  stripsBy,
  type By,
} from '../film/table';

const ALL: By[] = ['month', 'who', 'camera', 'hour'];
const WINDOWS: Array<[number, number]> = [
  [1600, 900],
  [1920, 1080],
  [1280, 720],
  [3440, 1440],
  [1024, 768],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
];

describe('the roll cut into strips', () => {
  it('has every clip on exactly one strip, however it is cut', () => {
    for (const by of ALL) {
      const clips = stripsBy(by).flatMap(s => s.clips);
      expect([...clips].sort((a, b) => a - b)).toEqual(CLIPS.map(c => c.n));
      expect(new Set(stripsBy(by).map(s => s.key)).size).toBe(stripsBy(by).length);
    }
  });

  it('goes by the calendar, by the clock, and from the many to the few', () => {
    const months = stripsBy('month').map(s => s.key);
    expect(months).toEqual([...months].sort());
    expect(stripsBy('hour').map(s => s.name)).toEqual(['Утро', 'День', 'Вечер', 'Ночь']);
    const who = stripsBy('who');
    expect(who[who.length - 1].key).toBe('view');
    const counts = who.slice(0, -1).map(s => s.clips.length);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it('leaves what was asked for and no more', () => {
    expect(leftOf('day') + leftOf('night')).toBe(CLIPS.length);
    expect(leftOf('print')).toBe(10);
    for (const by of ALL)
      expect(
        stripsBy(by, 'night')
          .flatMap(s => s.clips)
          .every(n => CLIPS[n].dark)
      ).toBe(true);
    const [one] = stripsBy('camera', 'all', 'CT47');
    expect(stripsBy('camera', 'all', 'CT47')).toHaveLength(1);
    expect(one.clips.every(n => CLIPS[n].camera === 'CT47')).toBe(true);
  });
});

describe('the strips on the table', () => {
  const laid = (by: By, w: number, h: number, key: string | null = null) => {
    const room = roomOf(w, h);
    return { room, at: spread(stripsBy(by, 'all', key), room.w, room.h, room.least) };
  };

  it('are all on it, or can be pulled up to', () => {
    for (const [w, h] of WINDOWS)
      for (const by of ALL) {
        const { room, at } = laid(by, w, h);
        expect(at.pieces).toHaveLength(CLIPS.length + stripsBy(by).length);
        for (const p of at.pieces) {
          expect(p.x - at.pitch / 2).toBeGreaterThan(-1);
          expect(p.x + at.pitch / 2).toBeLessThan(room.w + 1);
        }
        expect(at.long).toBe(at.tall > room.h + 1);
        if (!at.long) expect(at.pitch).toBeGreaterThanOrEqual(room.least);
      }
  });

  it('do not lie on one another', () => {
    for (const by of ALL) {
      const { at } = laid(by, 1600, 900);
      const tall = at.pitch / PITCH;
      at.pieces.forEach((a, i) =>
        at.pieces.slice(i + 1).forEach(b => {
          const apart = Math.abs(a.x - b.x) > at.pitch * 0.98 || Math.abs(a.y - b.y) > tall * 0.98;
          expect(apart).toBe(true);
        })
      );
    }
  });

  it('never have a leader at the end of a row without its strip', () => {
    for (const [w, h] of WINDOWS)
      for (const by of ALL) {
        const { pieces } = laid(by, w, h).at;
        pieces.forEach((p, i) => {
          if (p.clip < 0) expect(p.cut).toEqual([true, false]);
          if (p.clip < 0) expect(Math.abs(pieces[i + 1].y - p.y)).toBeLessThan(6);
        });
      }
  });

  it('are larger the fewer there are', () => {
    const all = laid('who', 1600, 900).at.pitch;
    const foxes = laid('who', 1600, 900, 'fox').at.pitch;
    expect(foxes).toBeGreaterThan(all * 1.8);
  });
});

describe('what goes from the table into the scenes', () => {
  it('keeps the order of every scene, and never leaves one without a film', () => {
    const clips = stripsBy('camera', 'all', 'CT45')[0].clips;
    for (const cut of Object.values(CUTS)) {
      const on = rollOf(cut, clips);
      expect(on.length).toBeGreaterThan(0);
      expect(on.every(n => clips.includes(n))).toBe(true);
    }
    const night = stripsBy('month', 'night').flatMap(s => s.clips);
    const on = rollOf(CUTS.dial, night);
    expect(on).toEqual(CUTS.dial.frames.filter(n => CLIPS[n].dark));
  });

  it('is called by its name', () => {
    expect(rollName('camera', stripsBy('camera', 'all', 'CT47')[0], 'all')).toBe(
      'камера\u00a0CT47'
    );
    expect(rollName('month', stripsBy('month', 'all', '2026-07')[0], 'night')).toBe(
      'июль 2026, снятое ночью'
    );
    expect(rollName('who', null, 'print')).toBe('кадры со снимком');
  });

  it('is cut on the table as the film of the scene is', () => {
    expect(Object.keys(BY).sort()).toEqual(Object.keys(CUTS).sort());
    for (const key of GROUPED) {
      // One strip after another, and none of them comes back.
      const keys = CUTS[key].frames.map(n => stripKey(BY[key], n));
      const runs = keys.filter((k, i) => k !== keys[i - 1]);
      expect(runs).toHaveLength(new Set(keys).size);
    }
  });
});
