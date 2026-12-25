import { Governor, Metronome, STEPS } from '../gl/pace';

/** Runs a machine that needs `cost` ms for a full-size frame on a screen of `hz`. */
function run(
  g: Governor,
  seconds: number,
  { gpu, cpu = 4, hz = 60 }: { gpu: number; cpu?: number; hz?: number }
) {
  const tick = 1000 / hz;
  let changes = 0;
  for (let t = 0; t < seconds * 1000; ) {
    // Between two refreshes, some frames make the sooner one: on average it evens out.
    const ms = Math.max(tick, cpu, gpu * g.scale ** 2);
    if (g.frame(ms / 1000)) changes += 1;
    t += ms;
  }
  return changes;
}

describe('the governor', () => {
  it('leaves a quick machine alone', () => {
    const g = new Governor();
    expect(run(g, 60, { gpu: 9 })).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('brings a slow machine to sixty frames, and keeps still there', () => {
    const g = new Governor();
    run(g, 20, { gpu: 30 });
    expect(30 * g.scale ** 2).toBeLessThan(20.5);
    expect(g.scale).toBeGreaterThan(0.6);
    run(g, 120, { gpu: 30 });
    // Now and then it asks for more, ever more seldom.
    expect(run(g, 120, { gpu: 30 })).toBeLessThanOrEqual(4);
  });

  it('takes the resolution back once there is room', () => {
    const g = new Governor();
    run(g, 20, { gpu: 40 });
    expect(g.scale).toBeLessThan(0.8);
    run(g, 60, { gpu: 8 });
    expect(g.scale).toBe(1);
  });

  it('does not blur the picture for a screen that only draws thirty a second', () => {
    const g = new Governor();
    run(g, 12, { gpu: 9, hz: 30 });
    expect(g.scale).toBe(1);
    expect(run(g, 30, { gpu: 9, hz: 30 })).toBe(0);
  });

  it('does not take scripts for pixels', () => {
    const g = new Governor();
    run(g, 12, { gpu: 9, cpu: 28 });
    expect(g.scale).toBe(1);
  });

  it('leaves out the extras when nothing else helps', () => {
    const g = new Governor();
    run(g, 40, { gpu: 160 });
    expect(g.scale).toBe(STEPS[STEPS.length - 1]);
    expect(g.lean).toBe(true);
  });
});

describe('the metronome', () => {
  const play = (gaps: number[]) => {
    let now = 1000;
    const m = new Metronome(() => now);
    m.tick();
    return gaps.map(gap => {
      now += gap;
      return m.tick() * 1000;
    });
  };
  const spread = (a: number[]) => Math.max(...a) - Math.min(...a);

  it('evens out frames that come early or late', () => {
    const gaps = Array.from({ length: 120 }, (_, i) => 16.7 + (i % 2 ? 3 : -3) + Math.sin(i) * 1.5);
    const out = play(gaps).slice(20);
    expect(spread(out)).toBeLessThan(spread(gaps) / 3);
  });

  it('neither gains nor loses time', () => {
    const gaps = Array.from({ length: 600 }, (_, i) =>
      i % 40 === 0 ? 50 : 16.7 + Math.sin(i * 7) * 4
    );
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    expect(Math.abs(sum(play(gaps)) - sum(gaps))).toBeLessThan(40);
  });

  it('makes up for a dropped frame at once', () => {
    const out = play([...Array(20).fill(16.7), 33.4, ...Array(5).fill(16.7)]);
    expect(out[20]).toBeGreaterThan(30);
  });
});
