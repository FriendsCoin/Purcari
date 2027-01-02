import { ACTS, framingOf } from '../acts';
import { CLIPS, SHEET, someone } from '../film/clips';
import { CUTS, frameBy, framesOf, minuteAt, only, stampOf, startOf } from '../film/cuts';
import { BEFORE, MANY, PITCH, STEP, lay, layFilm, wayOf } from '../film/paths';
import { frameAt, makeReel, nearestTurn, pull, run, step, windOver } from '../film/reel';

describe('the clips', () => {
  it('fill the sheet, and are numbered by the calendar', () => {
    expect(CLIPS).toHaveLength(SHEET * SHEET);
    CLIPS.forEach((c, i) => expect(c.n).toBe(i));
    const days = CLIPS.map(c => c.at);
    expect([...days].sort()).toEqual(days);
  });

  it('begin after the last day of the archive', () => {
    expect(CLIPS[0].at > '2025-08-16').toBe(true);
  });

  it('say of everyone what is known, and of the rest nothing', () => {
    for (const c of CLIPS) {
      expect(c.tell).toMatch(/\.$/);
      for (const v of [...c.eye, c.best, c.near]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      // What has no name is a view or a bird nobody could make out.
      if (!someone(c.who).sci) expect(c.near).toBeLessThanOrEqual(0.1);
      // In the dark there is no daylight to see by.
      const hour = Number(c.at.slice(11, 13));
      if (!c.dark) expect(hour >= 4 && hour <= 21).toBe(true);
    }
  });

  it('are stamped as the camera stamps them', () => {
    expect(stampOf({ at: '2025-11-14T07:17', degrees: 0 })).toBe(
      '14\u00a0ноября\u00a02025, 07:17, 0\u00a0°C'
    );
    expect(stampOf({ at: '2026-01-17T23:25', degrees: -14 })).toContain('−14\u00a0°C');
    expect(stampOf({ at: '2026-04-11T06:28' })).toBe('11\u00a0апреля\u00a02026, 06:28');
  });
});

describe('the cuts', () => {
  it('are there for every scene, with no frame twice', () => {
    for (const { key } of ACTS) {
      const { frames, title, line } = CUTS[key];
      expect(frames.length).toBeGreaterThan(5);
      expect(new Set(frames).size).toBe(frames.length);
      expect(title).toBeTruthy();
      expect(line).toMatch(/\.$/);
    }
    expect(new Set(ACTS.map(a => CUTS[a.key].title)).size).toBe(ACTS.length);
  });

  const of = (key: string) => CUTS[key].frames.map(n => CLIPS[n]);

  it('go by what they say they go by', () => {
    const climbs = (v: number[]) =>
      v.forEach((x, i) => i && expect(x).toBeGreaterThanOrEqual(v[i - 1]));
    climbs(of('season').map(c => c.degrees!));
    climbs(of('land').map(c => -c.near));
    climbs(of('dial').map(c => Number(c.at.slice(11).replace(':', ''))));
    climbs(of('index').map(c => -c.near));
    expect(CUTS.season.line).toContain('от −14 до +31');
    expect(of('stations').every(c => c.dark)).toBe(true);
    expect(of('choir').every(c => someone(c.who).bird)).toBe(true);
    expect(new Set(of('index').map(c => c.who)).size).toBe(of('index').length);
  });

  it('open on somebody who can be seen well, whatever is left on them', () => {
    for (const { key } of ACTS) {
      const { start, frames } = CUTS[key];
      expect(frames).toContain(start);
      expect(someone(CLIPS[start].who).sci).toBeTruthy();
      expect(CLIPS[start].near).toBeGreaterThan(0.1);
      const foxes = only(CUTS[key], 'Vulpes vulpes');
      expect(foxes).toContain(startOf(CUTS[key], foxes));
    }
    // Without its own it is the nearest of them.
    const rest = CUTS.land.frames.slice(3);
    expect(startOf({ ...CUTS.land, start: CUTS.land.frames[0] }, rest)).toBe(rest[0]);
  });

  it('keep those of one kind together', () => {
    for (const [key, kind] of [
      ['map', 'camera'],
      ['tail', 'who'],
      ['red', 'who'],
    ] as const) {
      const runs = of(key).map(c => c[kind]);
      const turns = runs.filter((v, i) => v !== runs[i - 1]).length;
      expect(turns).toBe(new Set(runs).size);
    }
  });

  it('give a species its own frames, wherever it is', () => {
    expect(framesOf('Vulpes vulpes').map(n => CLIPS[n].beside ?? CLIPS[n].who)).toContain('fox');
    // The hare of the first of March has a fox behind it.
    expect(framesOf('Vulpes vulpes')).toHaveLength(10);
    expect(framesOf('Upupa epops')).toHaveLength(1);
    expect(framesOf('Merops apiaster')).toHaveLength(0);
    // A cut without it gives way to all there is of it.
    expect(only(CUTS.choir, 'Canis aureus')).toEqual(framesOf('Canis aureus'));
    const by = only(CUTS.season, 'Canis aureus').map(n => CLIPS[n].degrees!);
    expect([...by].sort((a, b) => a - b)).toEqual(by);
  });
});

describe('the clock of the film', () => {
  const day = [...CUTS.dial.frames, -1];
  const of = (n: number) => Number(CLIPS[n].at.slice(11, 13)) * 60 + Number(CLIPS[n].at.slice(14));

  it('goes once round for once through the cut, and never back', () => {
    let gone = 0;
    for (let at = 0; at < day.length - 0.01; at += 0.05) {
      const by = (minuteAt(at + 0.05, day) - minuteAt(at, day) + 1440) % 1440;
      expect(by).toBeLessThan(720);
      gone += by;
    }
    expect(gone).toBeCloseTo(1440, 3);
  });

  it('says of a frame in the gate what the camera said', () => {
    day.forEach((n, i) => {
      if (n < 0) return;
      expect(minuteAt(i, day)).toBe(of(n));
      // However often it has been round.
      expect(minuteAt(i - 3 * day.length, day)).toBe(of(n));
    });
  });

  it('finds the frame of an hour', () => {
    for (const to of [0, 300, 745, 1439]) {
      const off = (n: number) => Math.min(Math.abs(of(n) - to), 1440 - Math.abs(of(n) - to));
      const best = Math.min(...CUTS.dial.frames.map(off));
      expect(off(day[frameBy(to, day)])).toBe(best);
    }
  });
});

describe('the reel', () => {
  const settle = (r = makeReel(), seconds = 4) => {
    for (let t = 0; t < seconds; t += 1 / 60) run(r, 1 / 60);
    return r;
  };

  it('comes to rest with a frame in the gate, however it was let go', () => {
    for (const speed of [0.3, -0.9, 2, 7.3, -16]) {
      const r = { ...makeReel(5.2), speed };
      settle(r);
      expect(r.at).toBeCloseTo(Math.round(r.at), 3);
      expect(r.speed).toBeCloseTo(0, 2);
      // Hardly pushed it falls back to the frame it is on; otherwise it goes the way it was let go.
      expect(Math.sign(r.at - 5.2)).toBe(Math.abs(speed) < 1 ? -1 : Math.sign(speed));
    }
  });

  it('follows the hand and no more', () => {
    const r = makeReel(3);
    r.held = true;
    for (let i = 0; i < 30; i += 1) {
      pull(r, 0.05, 1 / 60);
      run(r, 1 / 60);
    }
    expect(r.at).toBeCloseTo(4.5, 5);
    expect(r.speed).toBeGreaterThan(1);
  });

  it('steps on from where it was going, not from where it is', () => {
    const r = makeReel(0);
    step(r, 1);
    step(r, 1);
    step(r, 1);
    settle(r);
    expect(r.at).toBe(3);
  });

  it('is wound over to another cut in the middle of its run', () => {
    const r = makeReel(40);
    windOver(r, 7, 3, 1);
    let turned = 0;
    let fastest = 0;
    for (let t = 0; t < 3.1; t += 1 / 60) {
      if (run(r, 1 / 60)) turned += 1;
      fastest = Math.max(fastest, Math.abs(r.speed));
    }
    expect(turned).toBe(1);
    expect(fastest).toBeGreaterThan(10);
    expect(fastest).toBeLessThan(20);
    expect(r.at).toBe(7);
    expect(r.over).toBeNull();
  });

  it('finds the nearest turn of an endless film', () => {
    expect(nearestTurn(100, 3, 10)).toBe(103);
    expect(nearestTurn(-7.6, 3, 10)).toBe(-7);
    expect(frameAt(-1, [5, 6, 7])).toBe(7);
    expect(frameAt(3.2, [5, 6, 7])).toBe(5);
  });
});

describe('the way of the film', () => {
  const sizes = [
    [1600, 900],
    [1280, 800],
    [390, 844],
    [844, 390],
    [1024, 1366],
  ];

  it('has the gate where there is room for it, in every window', () => {
    for (const act of ACTS)
      for (const [w, h] of sizes) {
        const way = wayOf(act.key, w, h);
        const framing = framingOf(act, w, h);
        const film = layFilm(way, framing, w / h, lay());
        const half = Math.tan((framing.fov * Math.PI) / 360);
        const on = (i: number) => {
          const [x, y, z] = film.spine.slice(i * 3, i * 3 + 3);
          return [
            x / (-z * half * (w / h)) + framing.shift[0] * 2,
            y / (-z * half) + framing.shift[1] * 2,
          ];
        };
        const [x, y] = on(BEFORE);
        expect(x).toBeCloseTo(way.knots[way.at][0], 3);
        expect(y).toBeCloseTo(way.knots[way.at][1], 3);
        // All of the picture in the gate is in the window.
        const wide = (way.size * PITCH * h) / w;
        expect(Math.abs(x) + wide).toBeLessThan(w > h ? 1.02 : 1.2);
      }
  });

  it('keeps under the menu on a phone on its side', () => {
    for (const act of ACTS) {
      const way = wayOf(act.key, 844, 390);
      const [x, y, far] = way.knots[way.at];
      // The menu is at the top of the page, 68 pixels of it.
      if (x > -0.2) expect(((1 - y - way.size / far) * 390) / 2).toBeGreaterThan(67.9);
      expect(wayOf(act.key, 844, 390)).toBe(way);
      expect(wayOf(act.key, 1600, 900).knots[way.at][0]).toBe(x);
    }
  });

  it('is as long everywhere as the frames on it', () => {
    for (const act of ACTS)
      for (const [w, h] of sizes) {
        const film = layFilm(wayOf(act.key, w, h), framingOf(act, w, h), w / h, lay());
        const step = STEP * PITCH * film.width;
        for (let i = 1; i < MANY; i += 1) {
          const d = Math.hypot(
            ...[0, 1, 2].map(n => film.spine[i * 3 + n] - film.spine[i * 3 - 3 + n])
          );
          expect(Math.abs(d / step - 1)).toBeLessThan(0.03);
          const a = film.across.slice(i * 3, i * 3 + 3);
          const b = film.across.slice(i * 3 - 3, i * 3);
          expect(Math.hypot(...a)).toBeCloseTo(1, 4);
          // No kinks in it.
          expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(0.95);
        }
        expect(film.before).toBeGreaterThan(2);
        expect(film.after).toBeGreaterThan(0.8);
      }
  });
});
