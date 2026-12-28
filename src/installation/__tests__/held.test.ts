import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { ACTS } from '../acts';
import { widen, type Landscape, type Payload } from '../data';
import { heldFigures, heldLine, traceOf } from '../held';
import { labelsFor } from '../labels';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);

describe('a species in hand', () => {
  it('is counted the same by station, by hour, by day and by day and hour', () => {
    for (const s of archive.species) {
      const t = traceOf(archive, s.id);
      const sum = (list: ArrayLike<number>) => Array.from(list).reduce((a, b) => a + b, 0);
      expect(t.total).toBe(s.count);
      expect(t.heard + t.seen).toBe(t.total);
      expect(sum(t.stations)).toBe(t.total);
      expect(sum(t.hours)).toBe(t.total);
      expect(sum(t.days)).toBe(t.total);
      expect(sum(t.grid)).toBe(t.total);
      expect(t.days[t.first]).toBeGreaterThan(0);
      expect(t.days[t.last]).toBeGreaterThan(0);
      expect(t.first).toBeLessThanOrEqual(t.last);
      expect(t.hours[t.peak]).toBe(Math.max(...t.hours));
      // Its day by voice and by photograph: together they are its hours again.
      expect(sum(t.sung)).toBe(t.heard);
      expect(sum(t.shots)).toBe(t.seen);
      t.hours.forEach((n, h) =>
        expect(t.sung[h] + sum(t.shots.subarray(h * 6, h * 6 + 6))).toBe(n)
      );
      expect(t.loud >= 0).toBe(t.heard > 0);
      expect(t.watched >= 0).toBe(t.seen > 0);
      if (t.heard) expect(t.sung[t.loud]).toBe(Math.max(...t.sung));
    }
  });

  it('folds the flower of the day to its own hours, and says which', () => {
    const both = archive.species.find(s => s.camera > 0 && s.camera < s.count);
    const voice = archive.species.find(s => s.camera === 0);
    const lens = archive.species.find(s => s.camera === s.count);
    expect(both && voice && lens).toBeTruthy();
    if (!both || !voice || !lens) return;
    const [b, v, l] = [both, voice, lens].map(s => traceOf(archive, s.id));
    expect(heldLine(archive, b, 'dial')).toContain(`в ${b.loud} ч`);
    expect(heldLine(archive, b, 'dial')).toContain(`в ${b.watched} ч`);
    expect(heldLine(archive, v, 'dial')).toContain(`в ${v.loud} ч`);
    expect(heldLine(archive, v, 'dial')).not.toMatch(/снимк/);
    expect(heldLine(archive, l, 'dial')).toMatch(/Голоса его нет/);
    // The words over the flower go to its hours, and there are none for what it has not.
    const ids = (held: number) => labelsFor(archive, 'dial', held).map(x => x.id);
    expect(ids(both.id)).toEqual(expect.arrayContaining(['heard', 'seen']));
    expect(ids(voice.id)).toContain('heard');
    expect(ids(voice.id)).not.toContain('seen');
    expect(ids(lens.id)).toContain('seen');
    expect(ids(lens.id)).not.toContain('heard');
    expect(ids(-1)).toEqual(expect.arrayContaining(['heard', 'seen']));
    const note = labelsFor(archive, 'dial', both.id).find(x => x.id === 'heard')?.note;
    expect(note).toBe(`чаще всего в ${b.loud} ч`);
  });

  it('is counted once, however often it is asked for', () => {
    expect(traceOf(archive, 3)).toBe(traceOf(archive, 3));
  });

  it('has something to say in every scene, and never a number that is not a number', () => {
    for (const s of archive.species) {
      const t = traceOf(archive, s.id);
      for (const act of ACTS) {
        const line = heldLine(archive, t, act.key);
        expect(line.length).toBeGreaterThan(20);
        expect(line).not.toMatch(/NaN|undefined|Invalid/);
      }
      expect(heldFigures(archive, t)).toHaveLength(3);
    }
  });

  it('is told apart in the choir: a species only photographed does not sing there', () => {
    const seen = archive.species.find(s => s.count > 0 && s.camera === s.count);
    const sung = archive.species.find(s => s.camera === 0 && s.kind === 'bird');
    expect(seen && sung).toBeTruthy();
    if (!seen || !sung) return;
    expect(heldLine(archive, traceOf(archive, seen.id), 'choir')).toMatch(/его нет/);
    expect(heldLine(archive, traceOf(archive, sung.id), 'choir')).toMatch(/поёт он один/);
  });

  it('is counted at every station under the station names', () => {
    const [common] = [...archive.species].sort((a, b) => b.count - a.count);
    const t = traceOf(archive, common.id);
    for (const act of ['land', 'stations', 'index'] as const) {
      const plain = labelsFor(archive, act);
      const mine = labelsFor(archive, act, common.id);
      expect(mine.map(l => l.id)).toEqual(plain.map(l => l.id));
      const at = new Map(archive.stations.map((s, i) => [s.id, i]));
      let told = 0;
      for (const l of mine) {
        const i = at.get(l.id);
        if (i === undefined || (act === 'index' && /^mark/.test(l.id))) continue;
        told += 1;
        if (t.stations[i]) expect(l.note).toMatch(new RegExp(`^${t.stations[i]} из `));
        else expect(l.note).toBe('не записан');
      }
      expect(told).toBeGreaterThan(3);
    }
  });
});
