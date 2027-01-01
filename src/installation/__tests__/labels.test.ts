import payload from '../../../public/installation.json';
import { widen, type Landscape, type Payload } from '../data';
import { ACTS } from '../acts';
import { labelsFor } from '../labels';
import { harvest, moons, stringHeight, stringPeg, tailAt } from '../layouts';
import landscape from '../../../public/landscape.json';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const text = (act: Parameters<typeof labelsFor>[1]) =>
  labelsFor(archive, act).map(l => `${l.text} ${[l.note, l.more].filter(Boolean).join(', ')}`);

describe('labels', () => {
  it('declines the month a station was lost in', () => {
    const lost = text('stations').filter(t => t.includes('потеряна'));
    expect(lost).toHaveLength(4);
    for (const t of lost) expect(t).toMatch(/потеряна в (июне|августе)$/);
  });

  it("puts the river's name on the river", () => {
    const name = labelsFor(archive, 'land').find(l => l.id === 'dniester');
    const nearest = Math.min(
      ...landscape.rivers
        .filter(r => r.kind === 'river')
        .flatMap(r => r.pts.map(([lat, lng]) => archive.projection.project(lat, lng)))
        .map(([x, z]) => Math.hypot(x - name!.at[0], z - name!.at[2]))
    );
    expect(nearest).toBeLessThan(0.1);
  });

  // Half the pheasants were photographed; the choir shows only what was heard.
  it('counts voices, not photographs, in the choir', () => {
    for (const l of labelsFor(archive, 'choir').filter(x => x.species !== undefined)) {
      const s = archive.species[l.species ?? -1];
      const heard = archive.sp.reduce(
        (n, id, i) => n + (id === s.id && archive.src[i] === 0 ? 1 : 0),
        0
      );
      expect(Number(l.note?.replace(/\D/g, ''))).toBe(heard);
    }
  });

  it('hangs the name of a species over the top of its string', () => {
    const named = labelsFor(archive, 'tail').filter(l => l.species !== undefined);
    expect(named.length).toBeGreaterThan(4);
    for (const l of named) {
      const id = l.species ?? -1;
      expect(l.at[1]).toBeCloseTo(1 + tailAt(archive, id)[2] + stringHeight(archive.species[id]));
      // The name of the one singing stands on the same peg, or it would hide its own point.
      expect(l.at).toEqual(stringPeg(archive, id));
    }
  });

  it('writes the hours round the record of the summer, but not the one under water', () => {
    const hours = labelsFor(archive, 'season').filter(l => /^h\d+$/.test(l.id));
    expect(hours.map(l => l.text)).toEqual(['00', '06', '18']);
    for (const l of hours) expect(l.at[1]).toBeGreaterThan(20);
    const [midnight, six, eighteen] = hours;
    expect(midnight.at[1]).toBeGreaterThan(six.at[1] + 30);
    expect(six.at[0]).toBeGreaterThan(30);
    expect(eighteen.at[0]).toBeLessThan(-30);
  });

  it('has a name for everything that can be opened, written by it or not', () => {
    ACTS.forEach(({ key }) =>
      labelsFor(archive, key)
        .filter(l => l.opens)
        .forEach(l => expect(l.text || l.spoken).toBeTruthy())
    );
  });

  it('gives every label in a scene its own id', () => {
    for (const { key: act } of ACTS) {
      const ids = labelsFor(archive, act).map(l => l.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('bunches', () => {
  it('are named under their lowest berry, and the bare ones are said to be bare', () => {
    const names = labelsFor(archive, 'index');
    for (const m of harvest(archive)) {
      const { id, total } = archive.stations[m.station];
      const name = names.find(l => l.id === id)!;
      expect(name.at[1]).toBeLessThan(m.tip);
      expect(name.opens).toBe(`bunch:${m.station}`);
      if (!total) expect(name.note).toBe('пусто');
      else expect(name.note).toMatch(new RegExp(`^${m.berries.length}.вид`));
    }
  });
});

describe('moon', () => {
  it('keeps to its month', () => {
    const full = moons(archive).filter(q => q.phase === 0.5);
    expect(full).toHaveLength(3);
    for (let i = 1; i < full.length; i += 1) {
      expect(full[i].day - full[i - 1].day).toBeGreaterThan(29.2);
      expect(full[i].day - full[i - 1].day).toBeLessThan(29.9);
    }
  });
});
