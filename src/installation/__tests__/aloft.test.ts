import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { ALOFT, ROUND, aloft, lanternsOf, streamed } from '../aloft';
import { widen, type Landscape, type Payload } from '../data';
import { layoutStations, makeContext } from '../layouts';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);

describe('the lanterns', () => {
  const { streams, releases, release, seat } = lanternsOf(archive);

  it('are one for each record, let go with the rest of its day', () => {
    const held = releases.flatMap(r => r.records);
    expect(held).toHaveLength(archive.count);
    expect(new Set(held).size).toBe(archive.count);
    releases.forEach((r, k) => {
      for (const i of r.records) {
        expect(release[i]).toBe(k);
        expect(archive.st[i]).toBe(r.station);
        expect(archive.day[i]).toBe(r.day);
      }
    });
  });

  it('leave in the order they were recorded in', () => {
    archive.stations.forEach((_, station) => {
      const own = releases.filter(r => r.station === station).flatMap(r => r.records);
      for (let k = 1; k < own.length; k += 1) {
        expect(seat[own[k] * 4]).toBeLessThan(seat[own[k - 1] * 4]);
        const when = (i: number) => archive.day[i] * 1440 + archive.minute[i];
        expect(when(own[k])).toBeGreaterThanOrEqual(when(own[k - 1]));
      }
    });
  });

  it('start at their station, rise, and never run into the ground', () => {
    for (let i = 0; i < archive.count; i += 1) {
      const s = streams[archive.st[i]];
      const time = (1 - seat[i * 4] + 1e-4) * ROUND;
      const [x, y, z, along] = aloft(archive, i, time);
      expect(along).toBeLessThan(0.001);
      expect(Math.hypot(x - s.foot[0], z - s.foot[2])).toBeLessThan(1);
      expect(Math.abs(y - s.foot[1])).toBeLessThan(0.6);
      for (const t of [0, 60, 150]) {
        const [px, py, pz, q] = aloft(archive, i, t);
        if (q > 0.05) expect(py).toBeGreaterThan(archive.projection.groundAt(px, pz));
      }
    }
  });

  it('are where the grains of the act land', () => {
    const layout = layoutStations(makeContext(archive));
    for (let i = 0; i < archive.count; i += 97) {
      const spot = layout.aloft?.(i, 0) ?? [];
      for (let k = 0; k < 3; k += 1) expect(layout.position[i * 3 + k]).toBeCloseTo(spot[k], 4);
    }
  });

  it('are told to the shader in full', () => {
    expect(streamed(lanternsOf(archive))).toHaveLength(archive.stations.length * 12);
    expect(ALOFT(archive.stations.length)).toContain(`uStreams[${archive.stations.length * 3}]`);
  });
});
