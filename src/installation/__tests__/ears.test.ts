import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { withEars, type Ear } from '../study/ears';

const bald = () => {
  const geometry = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['aTint', 3],
    ['aCoat', 4],
    ['skinIndex', 4],
    ['skinWeight', 4],
  ] as const)
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(0), size));
  geometry.setIndex([]);
  return { geometry, count: 0 };
};
const fox: Ear = {
  bone: 4,
  head: 3,
  part: 4,
  from: [0.3, 0.49, 0.03],
  tip: [0.288, 0.59, 0.047],
  face: [0.75, 0.2, 0.66],
  wide: 0.035,
  round: 0.15,
  hair: 0.006,
};

describe('ears', () => {
  it.each([
    ['pointed', fox],
    ['round', { ...fox, tip: [0.297, 0.52, 0.048] as Ear['tip'], round: 0.7 }],
  ])('are whole, %s, and turned the right way out on both sides', (_, ear) => {
    const { geometry, count } = withEars(bald(), [ear], () => undefined);
    const at = geometry.getAttribute('position');
    const out = geometry.getAttribute('normal');
    expect(at.count).toBe(count);
    for (const name of ['position', 'normal', 'aCoat'])
      expect([...geometry.getAttribute(name).array].every(Number.isFinite)).toBe(true);

    const [a, b, c, n] = [0, 1, 2, 3].map(() => new Vector3());
    const index = [...geometry.index!.array];
    let wrong = 0;
    for (let t = 0; t < index.length; t += 3) {
      a.fromBufferAttribute(at, index[t]);
      b.fromBufferAttribute(at, index[t + 1]).sub(a);
      c.fromBufferAttribute(at, index[t + 2]).sub(a);
      const flat = b.cross(c);
      if (flat.length() < 1e-9) continue;
      if (flat.dot(n.fromBufferAttribute(out, index[t])) < 0) wrong += 1;
    }
    expect(wrong / (index.length / 3)).toBeLessThan(0.02);
  });
});
