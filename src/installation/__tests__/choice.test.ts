import { Choice } from '../gl/choice';

const run = (c: Choice, goal: number, frames: number, glides = false) => {
  let most = 0;
  for (let i = 0; i < frames; i += 1) {
    const { y } = c;
    c.follow(goal, 1 / 60, glides);
    most = Math.max(most, Math.abs(c.y - y));
  }
  return most;
};

describe('a choice in the scene', () => {
  it('takes hold and lets go without a jump, and is known until it is gone', () => {
    const c = new Choice();
    expect(run(c, 7, 60)).toBeLessThan(0.15);
    expect(c.x).toBe(7);
    expect(c.y).toBeGreaterThan(0.98);
    expect(run(c, -1, 20)).toBeLessThan(0.15);
    expect(c.x).toBe(7);
    run(c, -1, 90);
    expect([c.x, c.y]).toEqual([-1, 0]);
  });

  it('never shows one choice at the strength of another', () => {
    const c = new Choice();
    run(c, 3, 60);
    let before = c.y;
    for (let i = 0; i < 60; i += 1) {
      const was = c.x;
      c.follow(9, 1 / 60);
      if (c.x !== was) expect(before).toBeLessThan(0.05);
      before = c.y;
    }
    expect(c.x).toBe(9);
    expect(c.y).toBeGreaterThan(0.95);
  });

  it('goes along with a hand that moves', () => {
    const c = new Choice();
    for (let i = 0; i < 60; i += 1) c.follow(400 + i, 1 / 60, true);
    expect(c.x).toBe(459);
    expect(c.y).toBeGreaterThan(0.98);
  });
});
