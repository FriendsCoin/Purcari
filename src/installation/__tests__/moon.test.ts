import payload from '../../../public/installation.json';
import { widen, type Payload } from '../data';
import { moons } from '../layouts';
import {
  LAKE_PHASE,
  SAME,
  apart,
  litOf,
  moonStory,
  nightsUnder,
  phaseAt,
  phaseName,
  towards,
  underMoon,
} from '../moon';

const archive = widen(payload as unknown as Payload, null);

describe('the moon over the summer', () => {
  it('counts its phase steadily, within a day of every quarter the almanac gives', () => {
    const quarters = moons(archive);
    expect(quarters.length).toBeGreaterThan(8);
    for (const q of quarters) expect(apart(phaseAt(archive, q.day), q.phase)).toBeLessThan(0.034);
    // Waxing: a day later it is further on.
    expect(phaseAt(archive, 11) - phaseAt(archive, 10)).toBeCloseTo(1 / 29.530588, 5);
  });

  it('knows how much of the disc is lit, and what that moon is called', () => {
    expect(litOf(0)).toBeCloseTo(0);
    expect(litOf(0.25)).toBeCloseTo(0.5);
    expect(litOf(0.5)).toBeCloseTo(1);
    expect(litOf(0.75)).toBeCloseTo(0.5);
    expect(litOf(LAKE_PHASE)).toBeGreaterThan(0.85);
    expect(phaseName(0)).toBe('Новолуние');
    expect(phaseName(0.97)).toBe('Новолуние');
    expect(phaseName(0.13)).toBe('Растущий серп');
    expect(phaseName(0.25)).toBe('Первая четверть');
    expect(phaseName(0.38)).toBe('Растущая луна');
    expect(phaseName(0.5)).toBe('Полнолуние');
    expect(phaseName(0.62)).toBe('Убывающая луна');
    expect(phaseName(0.75)).toBe('Последняя четверть');
    expect(phaseName(0.88)).toBe('Убывающий серп');
  });

  it('measures phases round the circle, and turns the short way', () => {
    expect(apart(0.98, 0.02)).toBeCloseTo(0.04);
    expect(apart(0.2, 0.7)).toBeCloseTo(0.5);
    expect(apart(towards(0.95, 0.05, 0.5), 0)).toBeLessThan(1e-6);
    expect(apart(towards(0.05, 0.95, 0.5), 0)).toBeLessThan(1e-6);
    expect(towards(0.3, 0.5, 1)).toBeCloseTo(0.5);
    const t = towards(0.9, 0.2, 0.25);
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThan(1);
  });

  it('gives every night to one moon and every night record to its own night', () => {
    const { days } = archive.meta;
    let nights = 0;
    let frames = 0;
    let voices = 0;
    // Eight moons an eighth of the round apart take the whole summer between them.
    for (let k = 0; k < 8; k += 1) {
      const m = underMoon(archive, k / 8);
      nights += m.nights;
      frames += m.frames;
      voices += m.voices;
      expect(m.seen.reduce((sum, [, n]) => sum + n, 0)).toBe(m.frames);
      expect(m.heard.reduce((sum, [, n]) => sum + n, 0)).toBe(m.voices);
      expect(m.heardNights).toBeLessThanOrEqual(m.nights);
      for (const list of [m.seen, m.heard])
        for (let i = 1; i < list.length; i += 1)
          expect(list[i][1]).toBeLessThanOrEqual(list[i - 1][1]);
    }
    expect(nights).toBe(days);
    let dark = 0;
    let shots = 0;
    for (let i = 0; i < archive.count; i += 1) {
      const [rise, set] = archive.sun[archive.day[i]];
      if (archive.minute[i] >= rise && archive.minute[i] <= set) continue;
      dark += 1;
      shots += archive.src[i];
    }
    expect(frames).toBe(shots);
    expect(voices).toBe(dark - shots);
    expect(frames).toBeGreaterThan(100);
  });

  it('finds the nights of a moon in every round of it', () => {
    const full = nightsUnder(archive, 0.5);
    // Three full moons in the summer, three or four nights about each.
    expect(full.length).toBeGreaterThanOrEqual(9);
    expect(full.length).toBeLessThanOrEqual(12);
    for (const night of full) expect(apart(phaseAt(archive, night), 0.5)).toBeLessThanOrEqual(SAME);
    const rounds = new Set(full.map(night => Math.round((night - full[0]) / 29.53)));
    expect(rounds.size).toBe(3);
  });

  it('says what it found in plain words, and owns up to where there was no sound', () => {
    const full = moonStory(archive, 0.5);
    expect(full.name).toBe('Полнолуние');
    expect(full.lit).toBe('100 %');
    expect(full.figures.map(f => f[1])).toEqual([
      expect.stringMatching(/^ноч(ь|и|ей) с такой луной$/),
      expect.stringMatching(/^кадр(|а|ов) ночью$/),
      expect.stringMatching(/^голос(|а|ов) за \d+ ноч(ь|и|ей)$/),
    ]);
    expect(full.figures[0][0]).toBe(String(underMoon(archive, 0.5).nights));
    expect(full.line).toMatch(/^Камеры: \d,\d кадра за ночь при обычных \d,\d\. Чаще всех — /);
    expect(full.line).toMatch(/Громче всех — \S+ и \S+\./);
    // The microphones ran for one fortnight, from a half moon to just past the full one.
    const dark = moonStory(archive, 0);
    expect(dark.name).toBe('Новолуние');
    expect(dark.lit).toBe('0 %');
    expect(dark.line).toContain('Звук в такие ночи не записан.');
    expect(dark.figures[2]).toEqual(['—', 'звука в эти ночи нет']);
    for (const story of [full, dark]) {
      // Eighty nights are not three rounds of the moon, and the scene says so every time.
      expect(story.line).toMatch(/намёк, а не закон\.$/);
      expect(story.line.length).toBeLessThan(190);
    }
    // Said in passing, a fox is a fox.
    expect(dark.line).toMatch(/ лисица \d/);
    expect(dark.line).not.toMatch(/быкновенн/);
  });
});
