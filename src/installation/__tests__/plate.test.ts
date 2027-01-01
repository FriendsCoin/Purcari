import { BufferGeometry, Vector3 } from 'three';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { PLATE, faceOf, lipsOf } from '../gl/plate';
import { SEASON, seasonDish, seasonNearer, seasonRadius } from '../layouts';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);

/** How many triangles are wound against the normals of their own corners. */
function insideOut(g: BufferGeometry) {
  const [pos, nor, index] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()!];
  const [a, b, c, n, m] = Array.from({ length: 5 }, () => new Vector3());
  let wrong = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [x, y, z] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    a.fromBufferAttribute(pos, x);
    b.fromBufferAttribute(pos, y).sub(a);
    c.fromBufferAttribute(pos, z).sub(a);
    n.crossVectors(b, c);
    if (n.length() < 1e-9) continue;
    if (n.dot(m.fromBufferAttribute(nor, x)) < 0) wrong += 1;
  }
  return wrong / (index.count / 3);
}

describe('the glass of the record', () => {
  const faces = [faceOf(archive, true), faceOf(archive, false)];
  const lips = [lipsOf(true), lipsOf(false)];

  it('is made of numbers and faces outwards', () => {
    for (const g of [...faces, ...lips]) {
      for (const name of Object.keys(g.attributes))
        expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
      expect(insideOut(g)).toBeLessThan(0.02);
    }
  });

  it('lies where the records are laid out: a day at its own distance from the middle', () => {
    for (const g of faces) {
      const [pos, at] = [g.getAttribute('position'), g.getAttribute('aAt')];
      for (let i = 0; i < pos.count; i += 97) {
        const r = Math.hypot(pos.getX(i), pos.getZ(i));
        expect(r).toBeCloseTo(seasonRadius(archive, at.getY(i)), 3);
        // Never sunk under the dish, never higher than the busiest hour is raised.
        const up = pos.getY(i) - seasonDish(r);
        expect(up).toBeGreaterThan(-1e-4);
        expect(up).toBeLessThan(SEASON.swell + 1e-3);
      }
    }
  });

  it('is flat under both lips, which hold it', () => {
    const [pos, at] = [faces[0].getAttribute('position'), faces[0].getAttribute('aAt')];
    for (let i = 0; i < pos.count; i += 1) {
      const day = at.getY(i);
      if (day > -0.5 && day < archive.meta.days + 0.5) continue;
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      expect(pos.getY(i)).toBeCloseTo(seasonDish(r), 4);
    }
    const rim = lips[0].getAttribute('position');
    let [near, far] = [Infinity, 0];
    for (let i = 0; i < rim.count; i += 1) {
      const r = Math.hypot(rim.getX(i), rim.getZ(i));
      [near, far] = [Math.min(near, r), Math.max(far, r)];
    }
    expect(near).toBeCloseTo(SEASON.inner - PLATE.eye, 2);
    expect(far).toBeCloseTo(SEASON.outer + PLATE.lip, 2);
  });

  it('has a flat for every quarter of an hour', () => {
    expect(PLATE.flats).toBe(24 * 4);
  });

  it('is seen whole from the start: the camera only leans in while it fills', () => {
    expect(seasonNearer(archive, 0)).toBeGreaterThan(0);
    expect(seasonNearer(archive, 0)).toBeLessThan(0.2);
    expect(seasonNearer(archive, archive.meta.days)).toBeCloseTo(0, 6);
  });
});
