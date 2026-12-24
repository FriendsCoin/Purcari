import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { Murmuration, type Guide } from '../flock';
import { flocks, layoutEstate, layoutLand, makeContext } from '../layouts';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const context = makeContext(archive);
const estate = layoutEstate(context).guide as Guide;
const valley = layoutLand(context).guide as Guide;

const seconds = (flock: Murmuration, n: number) => {
  for (let i = 0; i < n * 10; i += 1) flock.fly(0.1, null);
};
const speedOf = (m: Murmuration, k: number) =>
  Math.hypot(m.speed[k * 3], m.speed[k * 3 + 1], m.speed[k * 3 + 2]);
const between = (m: Murmuration, a: number, b: number) =>
  Math.hypot(...[0, 1, 2].map(c => m.at[a * 3 + c] - m.at[b * 3 + c]));
/** The nearest few of a bird's own flock. */
const company = (m: Murmuration, guide: Guide, k: number, many: number) =>
  Array.from({ length: m.count }, (_, j) => j)
    .filter(j => j !== k && guide.school[j] === guide.school[k])
    .map(j => ({ j, d: between(m, j, k) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, many);

describe.each([
  ['over the château', estate],
  ['over the valley', valley],
])('birds %s', (_, guide) => {
  const flock = new Murmuration(guide);
  const before = Float32Array.from(flock.at);
  seconds(flock, 5);
  const some = Array.from({ length: 120 }, (_x, q) => Math.floor((q / 120) * flock.count));

  it('are every voice in the archive, and only those', () => {
    const heard = Array.from({ length: archive.count }, (_x, i) => i).filter(
      i => archive.src[i] === 0
    );
    expect([...guide.birds]).toEqual(heard);
  });

  it('go somewhere, at the pace of a bird', () => {
    for (const k of some) {
      expect(Number.isFinite(flock.at[k * 3])).toBe(true);
      expect(speedOf(flock, k)).toBeGreaterThan(guide.speed * 0.5);
      expect(speedOf(flock, k)).toBeLessThan(guide.speed * 2.6);
    }
    const moved = some.filter(k => {
      const d = [0, 1, 2].map(c => flock.at[k * 3 + c] - before[k * 3 + c]);
      return Math.hypot(...d) > guide.room;
    });
    expect(moved.length).toBeGreaterThan(some.length * 0.9);
  });

  it('fly the way their neighbours fly and leave them room', () => {
    let alike = 0;
    let near = 0;
    for (const k of some) {
      const next = company(flock, guide, k, 6);
      near += next[0].d / some.length;
      for (const { j } of next) {
        const dot = [0, 1, 2].reduce(
          (n, c) => n + flock.speed[j * 3 + c] * flock.speed[k * 3 + c],
          0
        );
        alike += dot / speedOf(flock, j) / speedOf(flock, k) / next.length / some.length;
      }
    }
    expect(alike).toBeGreaterThan(0.8);
    expect(near).toBeGreaterThan(guide.room * 0.6);
  });

  it('point where they are going', () => {
    let agree = 0;
    for (const k of some) {
      const f = [0, 1, 2].map(c => flock.facing[k * 3 + c]);
      const dot = f.reduce((n, x, c) => n + x * flock.speed[k * 3 + c], 0);
      agree += dot / Math.hypot(...f) / speedOf(flock, k) / some.length;
    }
    expect(agree).toBeGreaterThan(0.95);
  });
});

describe('a flock over the valley', () => {
  it('stays by the station that heard it', () => {
    const flock = new Murmuration(valley);
    seconds(flock, 7);
    for (const home of flocks(archive)) {
      const own = [...valley.school.keys()].filter(k => valley.school[k] === home.station);
      const mean = [0, 2].map(c => own.reduce((n, k) => n + flock.at[k * 3 + c], 0) / own.length);
      expect(Math.hypot(mean[0] - home.x, mean[1] - home.z)).toBeLessThan(3);
      const [low, high] = [Math.min, Math.max].map(of => of(...own.map(k => flock.at[k * 3 + 1])));
      expect(low).toBeGreaterThan(home.from - 2);
      expect(high).toBeLessThan(home.to + 4);
    }
  });

  it('goes up when somebody claps, alone, and comes back', () => {
    const [calm, up] = [new Murmuration(valley), new Murmuration(valley)];
    seconds(calm, 1);
    seconds(up, 1);
    const [home, other] = flocks(archive);
    const height = (m: Murmuration, station: number) => {
      const own = [...valley.school.keys()].filter(k => valley.school[k] === station);
      return own.reduce((n, k) => n + m.at[k * 3 + 1], 0) / own.length;
    };
    up.startle(home.station);
    seconds(calm, 1.5);
    seconds(up, 1.5);
    expect(height(up, home.station)).toBeGreaterThan(height(calm, home.station) + 1);
    // Next door they hardly look up.
    expect(height(up, other.station)).toBeCloseTo(height(calm, other.station), 1);
    seconds(calm, 8);
    seconds(up, 8);
    expect(Math.abs(height(up, home.station) - height(calm, home.station))).toBeLessThan(1);
  });
});

it('birds make way for a hand', () => {
  const [left, met] = [new Murmuration(estate), new Murmuration(estate)];
  const ray = { from: [2, 4.3, 71], along: [0, 0, 0], reach: 5, strength: 1 };
  const crowd = (m: Murmuration, along: number[]) => {
    let n = 0;
    for (let k = 0; k < m.count; k += 1) {
      const r = [0, 1, 2].map(c => m.at[k * 3 + c] - ray.from[c]);
      const t = r.reduce((s, x, c) => s + x * along[c], 0);
      if (Math.hypot(...r.map((x, c) => x - along[c] * t)) < 2.5) n += 1;
    }
    return n;
  };
  for (let i = 0; i < 20; i += 1) {
    // Straight at the middle of the flock.
    const mid = [0, 1, 2].map(c => {
      let n = 0;
      for (let k = 0; k < met.count; k += 1) n += left.at[k * 3 + c] / met.count;
      return n - ray.from[c];
    });
    const d = Math.hypot(...mid);
    ray.along = mid.map(x => x / d);
    left.fly(0.1, null);
    met.fly(0.1, ray);
  }
  expect(crowd(met, ray.along)).toBeLessThan(crowd(left, ray.along) * 0.5);
});
