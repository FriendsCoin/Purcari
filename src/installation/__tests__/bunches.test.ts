/**
 * «Мера»: every station is a bunch, every species there a berry. What the berries say has
 * to be what was recorded, and they have to lie as berries do.
 */

import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { CORDON, berryOf, pack } from '../bunches';
import { widen, type Landscape, type Payload } from '../data';
import { harvest, isRed, mulberry32, wayIn } from '../layouts';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const row = harvest(archive);

describe('the harvest', () => {
  it('has a place on the vine for every station, from the river up', () => {
    expect(row.map(m => m.station).sort((a, b) => a - b)).toEqual(
      archive.stations.map((_, i) => i)
    );
    const alt = row.map(m => archive.stations[m.station].alt);
    expect(alt).toEqual([...alt].sort((a, b) => a - b));
  });

  it('gives every species recorded there one berry and leaves no record out', () => {
    for (const m of row) {
      const s = archive.stations[m.station];
      expect(new Set(m.berries.map(b => b.species.id)).size).toBe(m.berries.length);
      expect(m.berries.length).toBe(m.kinds);
      expect(m.kinds).toBe(s.richness);
      expect(m.berries.reduce((n, b) => n + b.heard, 0)).toBe(s.audio);
      expect(m.berries.reduce((n, b) => n + b.seen, 0)).toBe(s.camera);
      for (const b of m.berries) expect(b.count).toBe(b.seen + b.heard);
    }
  });

  it('makes a berry bigger the more often its species was recorded, and red for the camera', () => {
    for (const { berries } of row)
      berries.forEach((b, i) => {
        expect(b.r).toBeCloseTo(berryOf(b.count));
        if (i) expect(b.r).toBeLessThanOrEqual(berries[i - 1].r);
        expect(isRed(b)).toBe(b.seen > b.heard);
      });
    // Where the microphone brought nothing there is nothing golden.
    for (const m of row.filter(x => archive.stations[x.station].audio === 0))
      expect(m.berries.every(isRed)).toBe(true);
  });

  it('packs them close, but not into each other', () => {
    for (const { berries } of row)
      berries.forEach((a, i) => {
        let near = Infinity;
        berries.forEach((b, j) => {
          if (i === j) return;
          const d = Math.hypot(...a.at.map((v, k) => v - b.at[k]));
          near = Math.min(near, d - a.r - b.r);
          expect(d).toBeGreaterThan((a.r + b.r) * 0.8);
        });
        // None hangs in the air by itself.
        if (berries.length > 1) expect(near).toBeLessThan(0.9);
      });
  });

  it('hangs them over the water and under the arm, clear of the next bunch', () => {
    row.forEach((m, k) => {
      // Clear of the lake by more than it swings or the water heaves.
      expect(m.tip).toBeGreaterThan(2);
      const wide = Math.max(
        0,
        ...m.berries.map(b => Math.hypot(b.at[0] - m.x, b.at[2] - m.z) + b.r)
      );
      for (const b of m.berries)
        expect(b.at[1] + b.r).toBeLessThanOrEqual(m.y - CORDON.stalk + 1e-6);
      const next = row[k + 1];
      if (!next) return;
      const other = Math.max(
        0,
        ...next.berries.map(b => Math.hypot(b.at[0] - next.x, b.at[2] - next.z) + b.r)
      );
      expect(Math.hypot(m.x - next.x, m.z - next.z)).toBeGreaterThan(wide + other);
    });
  });

  it('is the same bunch every time', () => {
    const radii = row[0].berries.map(b => b.r);
    expect([...pack(radii, mulberry32(7))]).toEqual([...pack(radii, mulberry32(7))]);
  });

  it('turns a golden berry to the visitor, big enough to go into', () => {
    const berry = wayIn(archive);
    expect(isRed(berry)).toBe(false);
    expect(berry.r).toBeGreaterThan(2);
    const eye = [-2.6, 15, 92];
    const far = Math.hypot(...berry.at.map((v, k) => v - eye[k]));
    const ray = berry.at.map((v, k) => (v - eye[k]) / far);
    for (const b of row[0].berries) {
      if (b === berry) continue;
      const to = b.at.map((v, k) => v - eye[k]);
      const along = to.reduce((n, v, k) => n + v * ray[k], 0);
      const off = Math.hypot(...to.map((v, k) => v - along * ray[k]));
      // Nothing stands in the way to its middle.
      if (along < far) expect(off).toBeGreaterThan(b.r);
    }
  });
});
