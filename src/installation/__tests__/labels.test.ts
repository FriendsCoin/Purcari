import payload from '../../../public/installation.json';
import { widen, type Landscape, type Payload } from '../data';
import { ACTS } from '../acts';
import { labelsFor } from '../labels';
import { GLASS, levelOf } from '../glassModel';
import { cellar, moons, stringHeight, stringPeg, tailAt, wineY } from '../layouts';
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

describe('glasses', () => {
  const row = cellar(archive);

  it('are one for every station, from the river up', () => {
    expect(row.map(m => m.station).sort((a, b) => a - b)).toEqual(
      archive.stations.map((_, i) => i)
    );
    const heights = row.map(m => archive.stations[m.station].alt);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
  });

  it('fill to the index without spilling, and stay dry where nothing was recorded', () => {
    for (const m of row) {
      expect(levelOf(m.index)).toBeLessThan(GLASS.height - 1);
      const { total, richness } = archive.stations[m.station];
      expect(m.kinds).toBe(richness);
      expect(m.layers.length > 0).toBe(total > 0);
      if (total) expect(wineY(m, 1)).toBeCloseTo(levelOf(m.index));
    }
  });

  it('hold every record of their station, the photographs under the voices', () => {
    for (const { station, layers } of row) {
      const { audio, camera } = archive.stations[station];
      const sum = (seen: boolean) =>
        layers.filter(l => l.seen === seen).reduce((n, l) => n + l.count, 0);
      expect([sum(true), sum(false)]).toEqual([camera, audio]);
      layers.forEach((l, i) => {
        expect(l.from).toBeCloseTo(i ? layers[i - 1].to : 0);
        if (i) expect(Number(l.seen)).toBeLessThanOrEqual(Number(layers[i - 1].seen));
      });
      if (layers.length) expect(layers[layers.length - 1].to).toBeCloseTo(1);
    }
  });

  it('stand clear of one another', () => {
    row.forEach((a, i) =>
      row.slice(i + 1).forEach(b => {
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(GLASS.reach * 2);
      })
    );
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
