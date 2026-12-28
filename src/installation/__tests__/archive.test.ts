import archive from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { makeProjection } from '../projection';
import { solarAt } from '../world';

const { meta, species, stations } = archive;
const detections: Record<string, number[]> = archive.detections;
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('installation archive', () => {
  it('draws exactly the records it counts', () => {
    for (const column of ['sp', 'st', 'min', 'day', 'src']) {
      expect(detections[column]).toHaveLength(meta.records);
    }
    expect(meta.acoustic + meta.camera).toBe(meta.records);
    expect(total(species.map(s => s.count))).toBe(meta.records);
    expect(total(stations.map(s => s.total))).toBe(meta.records);
  });

  it('lists every species once, by scientific name', () => {
    const names = species.map(s => s.sci);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(meta.species);
    for (const s of species) expect(s.ru).toMatch(/^[А-ЯЁ]/);
  });

  it('calls the martens of CT49 what the specialists called them', () => {
    const marten = species.find(s => s.sci === 'Martes foina');
    expect(marten).toMatchObject({ ru: 'Каменная куница', count: 5, camera: 5 });
    expect(species.some(s => s.sci === 'Martes martes')).toBe(false);
    const at = detections.sp.flatMap((sp, i) => (sp === marten?.id ? [detections.st[i]] : []));
    expect(new Set(at.map(i => stations[i].id))).toEqual(new Set(['CT49']));
  });

  // Receivers count height from the ellipsoid, thirty metres under the sea's level here.
  it('gives the heights of the stations from the level of the sea, as the terrain does', () => {
    const land = makeProjection(landscape.bbox, landscape.terrain);
    for (const s of stations) expect(Math.abs(s.alt - land.metres(s.lat, s.lng))).toBeLessThan(12);
    const off = total(stations.map(s => s.alt - land.metres(s.lat, s.lng))) / stations.length;
    expect(Math.abs(off)).toBeLessThan(4);
  });

  it('knows when the sun rose and set on the day the dial shows', () => {
    expect(archive.sun[67].map(m => Math.round(m))).toEqual([5 * 60 + 45, 20 * 60 + 27]);
  });

  // The export carries no time zone. These two families settle it: read the stamps
  // an hour or two out and nightjars sing at noon.
  it('keeps nocturnal and diurnal birds on their own side of the sun', () => {
    const elevation = (sci: string) => {
      const id = species.findIndex(s => s.sci === sci);
      return detections.min
        .filter((_, i) => detections.sp[i] === id)
        .map(m => solarAt(m / 60).elevation);
    };
    const nightjar = elevation('Caprimulgus europaeus');
    const beeEater = elevation('Merops apiaster');
    expect(nightjar.length).toBeGreaterThan(20);
    expect(beeEater.length).toBeGreaterThan(20);
    expect(nightjar.filter(e => e > 0).length / nightjar.length).toBeLessThan(0.05);
    expect(beeEater.filter(e => e < -6).length / beeEater.length).toBeLessThan(0.05);
  });
});
