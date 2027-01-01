import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { makeProjection } from '../projection';
import { bend, inRiver, riverOf } from '../gl/river';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const land = archive.landscape!;
const p = makeProjection(land.bbox, land.terrain);

describe('the Dniester', () => {
  const runs = riverOf(p, land);

  it('is one river, though the map has it in two pieces', () => {
    expect(land.rivers.filter(r => r.kind === 'river').length).toBeGreaterThan(1);
    expect(runs).toHaveLength(1);
  });

  it('goes through every point the map has of it', () => {
    for (const r of land.rivers.filter(one => one.kind === 'river'))
      for (const [lat, lng] of r.pts) {
        const [x, z] = p.project(lat, lng);
        expect(Math.min(...runs[0].map(o => Math.hypot(o.x - x, o.z - z)))).toBeLessThan(1e-3);
      }
  });

  it('turns without corners', () => {
    const way = (a: { x: number; z: number }, b: { x: number; z: number }) =>
      Math.atan2(b.z - a.z, b.x - a.x);
    runs[0].slice(2).forEach((c, i) => {
      const [a, b] = [runs[0][i], runs[0][i + 1]];
      const turn = way(b, c) - way(a, b);
      // The map's own line has corners of thirty-six degrees.
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.42);
    });
  });

  it('is as wide as the Dniester is, and knows what stands in it', () => {
    const wet = inRiver(runs);
    for (const { x, z, half, nx, nz } of runs[0].slice(3, -3)) {
      expect(half * 2).toBeGreaterThan(p.metresToUnits(60));
      expect(half * 2).toBeLessThan(p.metresToUnits(120));
      expect(wet(x, z)).toBe(true);
      expect(wet(x + nx * half * 0.9, z + nz * half * 0.9)).toBe(true);
    }
    const [x, z] = p.project(archive.stations[0].lat, archive.stations[0].lng);
    expect(wet(x, z)).toBe(false);
  });

  it('leaves a line of two points as it is', () => {
    expect(
      bend(
        [
          [0, 0],
          [3, 4],
        ],
        1
      )
    ).toHaveLength(2);
  });
});
