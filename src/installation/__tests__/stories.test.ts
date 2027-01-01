import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { ACTS } from '../acts';
import { widen, type Landscape, type Payload } from '../data';
import { labelsFor } from '../labels';
import { harvest } from '../layouts';
import { storyOf } from '../stories';

const a = widen(payload as unknown as Payload, landscape as unknown as Landscape);

describe('stories', () => {
  it('give every scene a few points to open, and something behind each', () => {
    for (const { key } of ACTS) {
      const points = labelsFor(a, key).filter(l => l.opens);
      expect(points.length).toBeGreaterThan(2);
      for (const p of points) {
        // A piece of ground rises by itself and is told of in the caption.
        if (p.opens?.startsWith('zone:')) continue;
        const story = storyOf(a, p.opens ?? '');
        expect(story).not.toBeNull();
        expect(story?.name).toBeTruthy();
        expect(`${story?.name} ${story?.also} ${story?.tell}`).not.toMatch(
          /NaN|null|Infinity|\(0\)/
        );
      }
      expect(new Set(points.map(p => p.opens)).size).toBe(points.length);
    }
  });

  it('name every ring that lies in the valley', () => {
    const points = labelsFor(a, 'land').map(l => l.opens);
    a.stations.forEach((_, i) => expect(points).toContain(`station:${i}`));
  });

  it('add up to the archive', () => {
    const count = (key: string) =>
      (storyOf(a, key)?.beams ?? []).reduce(
        (n, b) => n + [...b.says.split(': ')[1].matchAll(/\d+/g)].reduce((m, x) => m + +x[0], 0),
        0
      );
    for (const s of a.species) expect(count(`species:${s.id}`)).toBe(s.count);
    a.stations.forEach((s, i) => {
      expect(count(`station:${i}`)).toBe(s.total);
      expect(count(`bunch:${i}`)).toBe(s.total);
    });
    // A berry is one species at one place.
    for (const m of harvest(a))
      for (const b of m.berries) expect(count(`berry:${m.station}:${b.species.id}`)).toBe(b.count);
    expect(count('sound')).toBe(a.meta.acoustic);
    expect(count('cams')).toBe(a.meta.camera);
  });

  it('read a record back with its own hour lit', () => {
    for (let i = 0; i < a.count; i += 97) {
      const story = storyOf(a, `record:${i}`);
      expect(story?.record).toBe(i);
      expect(story?.lit).toBe(Math.floor(a.minute[i] / 60));
      expect(story?.beams[story?.lit ?? -1].size).toBeGreaterThan(0);
    }
  });

  it('declines the number it is one of and keeps the two on one line', () => {
    const of = (count: number) => {
      const s = a.species.find(x => x.count === count);
      return storyOf(a, `record:${a.sp.indexOf(s?.id ?? -1)}`)?.tell;
    };
    expect(of(241)).toContain('Одна из 241\u00a0записи вида.');
    expect(of(255)).toContain('Одна из 255\u00a0записей вида.');
  });

  it('knows nothing of a key that is not there', () => {
    expect(storyOf(a, 'species:999')).toBeNull();
    expect(storyOf(a, 'nothing')).toBeNull();
  });
});
