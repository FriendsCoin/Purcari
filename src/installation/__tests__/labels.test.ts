import payload from '../../../public/installation.json';
import { widen, type Landscape, type Payload } from '../data';
import { labelsFor } from '../labels';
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

  it('gives every label in a scene its own id', () => {
    for (const act of ['land', 'stations', 'dial', 'season', 'choir', 'tail', 'index'] as const) {
      const ids = labelsFor(archive, act).map(l => l.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
