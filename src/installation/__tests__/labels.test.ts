import payload from '../../../public/installation.json';
import { widen, type Landscape, type Payload } from '../data';
import { labelsFor } from '../labels';
import { GLASS, levelOf } from '../glassModel';
import { moons, strata, wineY } from '../layouts';
import landscape from '../../../public/landscape.json';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const text = (act: Parameters<typeof labelsFor>[1]) =>
  labelsFor(archive, act).map(l => `${l.text} ${l.note ?? ''}`);

describe('labels', () => {
  it('declines the month a station was lost in', () => {
    const lost = text('stations').filter(t => t.includes('потеряна'));
    expect(lost).toHaveLength(4);
    for (const t of lost) expect(t).toMatch(/потеряна в (июне|августе)$/);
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

  // They are drawn only in the mirror, so their names have to hang there too.
  it('names doubtful species under the water and no others', () => {
    const named = labelsFor(archive, 'tail').filter(l => l.species !== undefined);
    expect(named.some(l => l.at[1] < 0)).toBe(true);
    for (const l of named) {
      expect(l.at[1] < 0).toBe(archive.species[l.species ?? -1].doubtful);
    }
  });

  it('gives every label in a scene its own id', () => {
    for (const act of ['land', 'stations', 'dial', 'season', 'choir', 'tail', 'index'] as const) {
      const ids = labelsFor(archive, act).map(l => l.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('glasses', () => {
  it('fill to the index, in order, without spilling', () => {
    const levels = [...archive.sites]
      .sort((a, b) => a.shannon - b.shannon)
      .map(s => levelOf(s.shannon));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(levels[0]).toBeGreaterThan(GLASS.bottom);
    expect(levels[levels.length - 1]).toBeLessThan(GLASS.height);
  });

  it('stack every photographed species, and nothing else, up to the brim of the wine', () => {
    const layers = strata(archive);
    const shown = layers.reduce((n, l) => n + l.species.camera, 0);
    expect(shown).toBe(archive.src.reduce((n, src) => n + src, 0));
    layers.forEach((l, i) => expect(l.from).toBeCloseTo(i ? layers[i - 1].to : 0));
    expect(layers[layers.length - 1].to).toBeCloseTo(1);
    const home = archive.sites.find(s => s.site === 'Purcari');
    expect(wineY(archive, 1)).toBeCloseTo(levelOf(home?.shannon ?? 0));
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
