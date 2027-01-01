import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { ACTS } from '../acts';
import { widen, type Landscape, type Payload } from '../data';
import { litOf } from '../moon';
import { LAKE_MOON, SEEN_MOON, hoursUntil, makeWorld, moonlight, updateWorld } from '../world';

const lake = ACTS.slice(ACTS.findIndex(a => a.key === 'season'));

describe('the night on the lake', () => {
  it('goes by once, from dusk to sunrise, as the scenes follow each other', () => {
    expect(lake.every(a => a.stage === 'lake')).toBe(true);
    const steps = lake.slice(1).map((a, i) => hoursUntil(lake[i].hour, a.hour));
    expect(steps.every(h => h > 0.5)).toBe(true);
    expect(steps.reduce((sum, h) => sum + h, 0)).toBeLessThan(12);
  });

  it('has a sky of its own in every scene', () => {
    const at = lake.map(a => {
      const w = makeWorld(a.hour, 'lake');
      updateWorld(w);
      return w.sky.elevation;
    });
    const [season, harp, red, choir, index] = at;
    // Dusk, two different nights, the first light, the sun.
    expect(season).toBeLessThan(-2);
    expect(season).toBeGreaterThan(-8);
    expect(Math.max(harp, red)).toBeLessThan(-12);
    expect(choir).toBeLessThan(-4);
    expect(choir).toBeGreaterThan(-10);
    expect(index).toBeGreaterThan(0);
  });

  it('lets the moon go down behind the woods, and its light with it', () => {
    const w = makeWorld(1.2, 'lake');
    updateWorld(w);
    expect(SEEN_MOON.distanceTo(LAKE_MOON)).toBeLessThan(1e-6);
    expect(moonlight(w)).toBeCloseTo(1, 5);
    w.up = 0;
    updateWorld(w);
    expect(SEEN_MOON.y).toBeLessThan(-0.05);
    expect(LAKE_MOON.y).toBeGreaterThan(0.05);
    expect(moonlight(w)).toBe(0);
  });

  it('has the last of an old moon before the sun, never a full one', () => {
    for (const a of lake.filter(({ hour }) => hour > 4.5 && hour < 7)) {
      expect(a.moon).toBeGreaterThan(0.75);
      expect(litOf(a.moon as number)).toBeLessThan(0.2);
    }
  });
});

describe('the dawn chorus', () => {
  it('is in the records: far more voices at six than at four', () => {
    const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
    const figures = ACTS.find(a => a.key === 'choir')!.figures(archive);
    expect(figures.map(([n]) => n)).toContain('×8');
    expect(archive.hourly.audio[6]).toBeGreaterThan(archive.hourly.audio[4] * 8);
  });
});
