import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { growVine, hoursOf, neckLine } from '../gl/vine';
import { HARP, pegAt, scrollFrom } from '../layouts';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const from = scrollFrom(archive);
const vine = growVine(archive, false);

describe('the vine the harp is strung on', () => {
  it('hangs clear of the end of every string, and never far from it', () => {
    const line = neckLine(archive);
    const at = (u: number) => {
      const i = line.findIndex(([x]) => x >= u);
      const [a, b] = [line[Math.max(0, i - 1)], line[i]];
      return a[1] + ((b[1] - a[1]) * (u - a[0])) / Math.max(1e-6, b[0] - a[0]);
    };
    for (let i = 0; i < from; i += 1) {
      const [u, v] = pegAt(archive, i);
      expect(at(u)).toBeGreaterThan(v);
      expect(at(u)).toBeLessThan(v + 3);
    }
    // It falls all the way along the row, as the counts do.
    const row = line.filter(([u]) => u > 1 && u < HARP.run);
    for (let i = 1; i < row.length; i += 1) expect(row[i][1]).toBeLessThan(row[i - 1][1]);
  });

  it('is grown from the root, past the strings in their order, to the eye', () => {
    vine.place.forEach((p, i) => {
      expect(p).toBeGreaterThan(i ? vine.place[i - 1] - 1e-9 : 0.1);
      expect(p).toBeLessThanOrEqual(1);
    });
    const position = vine.wood.getAttribute('position').array;
    expect(position.every(Number.isFinite)).toBe(true);
    expect(vine.wood.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
  });

  it('has one leaf for each string that stands, and a berry for each record that hangs', () => {
    const rib = vine.leaves.getAttribute('aRib');
    const own = Array.from({ length: rib.count }, (_, i) => rib.getW(i)).filter(s => s >= 0);
    expect(own).toEqual(archive.species.slice(0, from).map(s => s.id));
    const berry = vine.berries.getAttribute('aBerry');
    const hung = new Map<number, number>();
    for (let i = 0; i < berry.count; i += 1)
      hung.set(berry.getX(i), (hung.get(berry.getX(i)) ?? 0) + 1);
    for (const s of archive.species.slice(from)) expect(hung.get(s.id)).toBe(s.count);
    expect(hung.size).toBe(archive.species.length - from);
  });

  it('colours a leaf by an hour its species was recorded in', () => {
    const hours = hoursOf(archive);
    archive.species.forEach(s => {
      const near = Array.from(archive.minute).some((m, i) => {
        const off = Math.abs(m / 60 - hours[s.id]);
        return archive.sp[i] === s.id && Math.min(off, 24 - off) < 1.5;
      });
      expect(near).toBe(true);
    });
  });
});
