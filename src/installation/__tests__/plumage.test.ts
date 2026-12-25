import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { layoutEstate, layoutIndex, makeContext } from '../layouts';
import { ROWS, described, lookOf, plumage, spread } from '../plumage';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const birds = archive.species.filter(s => s.kind === 'bird');
const named = (sci: string) => {
  const found = birds.find(s => s.sci === sci);
  if (!found) throw new Error(`no ${sci} in the archive`);
  return found;
};

describe('looks of the birds', () => {
  it('are described for every kind that was heard', () => {
    expect(birds.length).toBeGreaterThan(100);
    expect(birds.filter(s => !described(s)).map(s => s.sci)).toEqual([]);
  });

  it('tell nearly all kinds apart', () => {
    const seen = new Set(birds.map(s => JSON.stringify(lookOf(s))));
    expect(seen.size).toBe(birds.length);
  });

  it('are made of colours and of sizes a bird can have', () => {
    for (const s of birds) {
      const look = lookOf(s);
      for (const c of [look.above, look.below, look.tip, ...look.marks.map(m => m[1])])
        expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(look.marks.length).toBeLessThanOrEqual(2);
      expect(look.span).toBeGreaterThanOrEqual(15);
      expect(look.span).toBeLessThanOrEqual(240);
      const { point, sweep, finger, glide, bound, fork, beat, chord } = look.build;
      for (const share of [point, sweep, finger, glide, bound]) {
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(fork)).toBeLessThanOrEqual(1.5);
      expect(chord).toBeGreaterThan(0.15);
      expect(beat).toBeGreaterThan(4);
    }
  });

  it('follow the living bird', () => {
    const of = (sci: string) => lookOf(named(sci)).build;
    const swallow = of('Hirundo rustica');
    expect(swallow.fork).toBeGreaterThan(of('Delichon urbicum').fork);
    expect(of('Grus grus').neck).toBeGreaterThan(of('Ardea cinerea').neck);
    expect(of('Ardea cinerea').legs).toBeGreaterThan(0.2);
    expect(of('Buteo buteo').glide).toBeGreaterThan(of('Streptopelia decaocto').glide);
    expect(of('Buteo buteo').beat).toBeLessThan(of('Chloris chloris').beat);
    expect(of('Strix aluco').head).toBeGreaterThan(of('Columba palumbus').head);
    expect(of('Pica pica').tail).toBeGreaterThan(of('Garrulus glandarius').tail);
  });

  it('keep the order of sizes and draw it in', () => {
    const [small, dove, swan] = ['Phylloscopus collybita', 'Streptopelia decaocto', 'Cygnus cygnus']
      .map(named)
      .map(spread);
    expect(small).toBeLessThan(dove);
    expect(dove).toBeLessThan(swan);
    expect(swan / small).toBeLessThan(4);
  });

  it('are written one column to a species', () => {
    const n = archive.species.length;
    const table = plumage(archive.species);
    expect(table).toHaveLength(n * ROWS * 4);
    expect(table.every(Number.isFinite)).toBe(true);
    const swallow = named('Hirundo rustica');
    expect(table[swallow.id * 4]).toBeCloseTo(lookOf(swallow).build.chord);
    expect(table[(n + swallow.id) * 4 + 1]).toBeCloseTo(lookOf(swallow).build.fork);
    expect(archive.species.every((s, i) => s.id === i)).toBe(true);
  });

  it('come out in the sizes of the flocks', () => {
    const context = makeContext(archive);
    const mean = (size: Float32Array, id: number) => {
      const own = Array.from(size).filter((_, i) => archive.sp[i] === id && archive.src[i] === 0);
      return own.reduce((a, b) => a + b, 0) / own.length;
    };
    for (const { size } of [layoutEstate(context), layoutIndex(context)])
      expect(mean(size, named('Cygnus cygnus').id)).toBeGreaterThan(
        1.8 * mean(size, named('Chloris chloris').id)
      );
  });
});

describe('birds of a feather', () => {
  const guide = layoutEstate(makeContext(archive)).guide;
  if (!guide) throw new Error('nobody flies over the château');
  const at = Array.from({ length: guide.birds.length }, (_, k) => {
    const out = new Float32Array(3);
    guide.want(k, 20, out);
    return [...out];
  });
  const kind = (k: number) => archive.sp[guide.birds[k]];

  it('fly together inside the big flock', () => {
    const finches = at.map((_, k) => k).filter(k => kind(k) === named('Chloris chloris').id);
    const near = finches.map(k => {
      const by = at
        .map((p, j) => ({ j, d: Math.hypot(p[0] - at[k][0], p[1] - at[k][1], p[2] - at[k][2]) }))
        .sort((a, b) => a.d - b.d)
        .slice(1, 8);
      return by.filter(({ j }) => kind(j) === kind(k)).length / by.length;
    });
    const share = near.reduce((a, b) => a + b, 0) / near.length;
    // At random it would be one in ten.
    expect(share).toBeGreaterThan(0.25);
  });
});
