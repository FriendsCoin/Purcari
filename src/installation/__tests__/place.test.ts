import { ACTS } from '../acts';
import { CLIPS, someone } from '../film/clips';
import { follow, keepsTo, makeShot, widen } from '../film/follow';
import { pace } from '../film/store';
import { PLACES, metresTo, wayTo, whereIs } from '../film/places';
import { contour } from '../film/survey';
import { KEYS, TRACKS } from '../film/tracks';

describe('where a clip was taken', () => {
  const home = { lat: 46.5294, lng: 29.8726 };

  it('is known for every one of them, to a hundred metres and no nearer', () => {
    for (const c of CLIPS) expect(PLACES[c.camera]).toBeDefined();
    for (const { lat, lng, name } of Object.values(PLACES)) {
      for (const v of [lat, lng])
        expect(Math.abs(v * 1000 - Math.round(v * 1000))).toBeLessThan(1e-6);
      expect(Math.hypot(...metresTo(home, { lat, lng }))).toBeLessThan(3200);
      // A burrow is nobody's business.
      expect(name).not.toMatch(/нора/);
    }
  });

  it('is told as the way from the door', () => {
    const from = { lat: 46.5, lng: 29.9 };
    expect(wayTo(from, { lat: 46.5036, lng: 29.9 })).toBe('400\u00a0м к\u00a0северу');
    expect(wayTo(from, { lat: 46.49, lng: 29.9145 })).toBe('1,6\u00a0км к\u00a0юго-востоку');
    expect(wayTo(from, { lat: 46.5, lng: 29.8738 })).toBe('2\u00a0км к\u00a0западу');
    expect(whereIs('CT41', home)).toMatch(/^край рядов, .+ от\u00a0Шато$/);
    expect(whereIs('CT41', null)).toBe('край рядов');
    expect(whereIs('CT00', home)).toBe('');
  });

  it('is drawn with lines that are as high all along', () => {
    const at = (x: number, y: number) => x + y * 0.5;
    const [line, ...rest] = contour(at, 20, 20, 9);
    // One line from edge to edge, not its pieces.
    expect(rest).toHaveLength(0);
    expect(line.length).toBeGreaterThan(8);
    for (const [x, y] of line) expect(at(x, y)).toBeCloseTo(9, 5);
  });
});

describe('the window kept on an animal', () => {
  it('is there for everyone who can be told from the ground', () => {
    expect(TRACKS).toHaveLength(CLIPS.length);
    CLIPS.forEach((c, n) => {
      if (someone(c.who).sci) expect(TRACKS[n]).not.toBeNull();
      const track = TRACKS[n];
      if (!track) return;
      expect(track).toHaveLength(KEYS * 4);
    });
  });

  it('never looks past the picture, and goes without a jolt', () => {
    const [a, b] = [makeShot(), makeShot()];
    TRACKS.forEach((track, n) => {
      if (!track) return;
      for (let t = 0; t <= 1; t += 1 / 50) {
        follow(n, t, a);
        expect(a.any).toBe(true);
        for (const v of [a.x, a.y]) {
          expect(v - a.half).toBeGreaterThanOrEqual(-0.002);
          expect(v + a.half).toBeLessThanOrEqual(1.002);
        }
        follow(n, t + 1 / 50, b);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.09);
      }
    });
  });

  it('opens as far as the picture goes', () => {
    const shot = { x: 0.2, y: 0.9, half: 0.2, foot: 0.95, any: true, ground: 0.5 };
    const out = widen(shot, 2, makeShot());
    expect(out).toEqual({ x: 0.4, y: 0.6, half: 0.4, foot: 0.95, any: true, ground: 0.5 });
    expect(widen(shot, 9, out)).toMatchObject({ x: 0.5, y: 0.5, half: 0.5 });
  });

  it('leaves room for the words on the side where nobody is', () => {
    const shot = { x: 0.6, y: 0.5, half: 0.2, foot: 0.7, any: true, ground: 0.5 };
    const out = widen(shot, 1, makeShot(), 0.5, 0.25);
    expect(out.x).toBeCloseTo(0.5);
    expect(out.y).toBeCloseTo(0.55);
    // The pheasant stands on the left all the time, the fox that turns round on the right.
    expect(keepsTo(4)).toBe(-1);
    expect(keepsTo(18)).toBe(1);
  });
});

it('every scene is named where the film is thrown', () => {
  expect(ACTS.map(a => a.key)).toEqual(expect.arrayContaining(['land', 'stations', 'map', 'dial']));
});

it('those who cross in a second are played slower, and the others as they were', () => {
  expect(pace(3)).toBe(1);
  expect(pace(1.2)).toBeCloseTo(0.6);
  expect(pace(1.8)).toBeCloseTo(0.75);
  expect(pace(Number.NaN)).toBe(1);
});
