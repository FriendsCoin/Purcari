import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { KIND, sowBeads } from '../gl/beads';
import { layTiles } from '../gl/slab';
import { labelsFor } from '../labels';
import { filledBy, VIAL, layoutMap, makeContext } from '../layouts';
import { redOf } from '../red';
import { EARSHOT, ZONES, heartOf, planOf, within, zoneAt } from '../zones';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const plan = planOf(archive);
const { width, depth } = archive.projection.extent;

describe('the map', () => {
  it('leaves no ground without a zone', () => {
    let bare = 0;
    let all = 0;
    for (let i = 1; i < 40; i += 1)
      for (let j = 1; j < 60; j += 1) {
        all += 1;
        if (zoneAt(archive, (i / 40 - 0.5) * width, (j / 60 - 0.5) * depth) < 0) bare += 1;
      }
    // What is bare is the joints between the pieces.
    expect(bare / all).toBeLessThan(0.03);
  });

  it('writes the name of a zone on ground of that zone', () => {
    ZONES.forEach((_, zone) => {
      const at = heartOf(archive, zone);
      expect(at).not.toBeNull();
      const [x, z] = at as [number, number];
      expect(plan.parcels.some(q => q.zone === zone && within(q, x, z))).toBe(true);
    });
  });

  it('gives a zone the stations that hear it, and their records', () => {
    const red = redOf(archive);
    plan.facts.forEach((f, zone) => {
      const sum = f.stations.reduce((n, i) => n + archive.stations[i].total, 0);
      expect(f.records).toBe(sum);
      f.red.forEach(n => expect(red[n]).toBeDefined());
      const reach = archive.projection.metresToUnits(EARSHOT);
      archive.stations.forEach((s, i) => {
        const [x, z] = archive.projection.project(s.lat, s.lng);
        // Standing on it is hearing it.
        if (zoneAt(archive, x, z) === zone) expect(f.stations).toContain(i);
      });
      expect(reach).toBeGreaterThan(0);
    });
  });

  it('is laid in loads, every tile of it once', () => {
    let stops = 0;
    let corners = 0;
    let loads = 0;
    for (const load of layTiles(archive)) {
      stops += 1;
      if (!load) continue;
      loads += 1;
      corners += load.attributes.position.count;
      const index = load.index?.array ?? [];
      expect(Math.max(...Array.from(index.slice(0, 3000)))).toBeLessThan(
        load.attributes.position.count
      );
    }
    expect(stops).toBe(plan.parcels.length);
    expect(loads).toBeGreaterThan(4);
    expect(corners).toBeGreaterThan(50_000);
  });

  it('plants every ball on ground of its own zone', () => {
    const planted = (fine: boolean) => {
      for (const load of sowBeads(archive, fine)) if (load) return load.attributes;
      throw new Error('nothing was planted');
    };
    const { position, aBead, aSpot } = planted(true);
    const vines = ZONES.findIndex(z => z.key === 'vines');
    let strays = 0;
    let looked = 0;
    for (let i = 0; i < position.count; i += 37) {
      const zone = Math.floor(aSpot.getW(i));
      expect(aBead.getY(i) === KIND.vine).toBe(zone === vines);
      looked += 1;
      if (zoneAt(archive, position.getX(i), position.getZ(i)) !== zone) strays += 1;
    }
    expect(looked).toBeGreaterThan(500);
    // A crown may lean over the joint, no more.
    expect(strays / looked).toBeLessThan(0.02);
    expect(planted(false).position.count).toBeLessThan(position.count * 0.75);
  });

  it('fills the tube of a station the higher the more records there are', () => {
    const totals = archive.stations
      .map(s => s.total)
      .filter(Boolean)
      .sort((a, b) => a - b);
    totals.slice(1).forEach((n, i) => {
      if (n > totals[i]) expect(filledBy(n)).toBeGreaterThan(filledBy(totals[i]));
    });
    expect(VIAL.foot + filledBy(totals[totals.length - 1])).toBeLessThan(VIAL.tall);
    const { position } = layoutMap(makeContext(archive));
    for (let i = 0; i < archive.count; i += 1) {
      const s = archive.stations[archive.st[i]];
      const [x, z] = archive.projection.project(s.lat, s.lng);
      const off = Math.hypot(position[i * 3] - x, position[i * 3 + 2] - z);
      // It is in the glass, and no higher than so many would lie.
      expect(off + VIAL.bead).toBeLessThan(VIAL.glass);
      const high = position[i * 3 + 1] - archive.projection.groundAt(x, z) - VIAL.foot;
      expect(high).toBeGreaterThan(0);
      expect(high + VIAL.bead).toBeLessThan(filledBy(s.total) + VIAL.bead);
    }
  });

  it('names every zone and every station once', () => {
    const labels = labelsFor(archive, 'map');
    expect(labels.filter(l => l.id.startsWith('zone'))).toHaveLength(ZONES.length);
    expect(labels.filter(l => l.station !== undefined)).toHaveLength(archive.stations.length);
    expect(new Set(labels.map(l => l.id)).size).toBe(labels.length);
  });
});
