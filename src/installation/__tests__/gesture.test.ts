import { flick, Tilt } from '../ui/gesture';

describe('a stroke on the screen', () => {
  it('turns the page when it is quick and upright', () => {
    expect(flick(10, -120, 180)).toBe(1);
    expect(flick(-20, 90, 240)).toBe(-1);
  });
  it('is left to the camera when it is slow, short or goes sideways', () => {
    expect(flick(0, -200, 900)).toBe(0);
    expect(flick(0, -30, 100)).toBe(0);
    expect(flick(120, -100, 150)).toBe(0);
  });
});

describe('a phone being tipped', () => {
  const settle = (t: Tilt) => {
    for (let i = 0; i < 120; i += 1) t.follow(1 / 60);
  };
  it('starts level however it is held, and follows without a jump', () => {
    const t = new Tilt();
    t.hear(48, 3, 0);
    settle(t);
    expect(t.x).toBeCloseTo(0);
    t.hear(48, 23, 0);
    expect(Math.abs(t.follow(1 / 60))).toBeLessThan(0.15);
    settle(t);
    expect(t.x).toBeGreaterThan(0.9);
    expect(t.y).toBeCloseTo(0);
  });
  it('knows right from left when the phone lies on its side', () => {
    const t = new Tilt();
    t.hear(0, -40, 90);
    t.hear(15, -40, 90);
    settle(t);
    expect(t.x).toBeGreaterThan(0.5);
    const u = new Tilt();
    u.hear(0, 40, 270);
    u.hear(-15, 40, 270);
    settle(u);
    expect(u.x).toBeGreaterThan(0.5);
  });
  it('takes the way it is held for level after a while, and ignores a missing sensor', () => {
    const t = new Tilt();
    t.hear(null, null, 0);
    t.hear(40, 0, 0);
    for (let i = 0; i < 2000; i += 1) t.hear(40, 15, 0);
    settle(t);
    expect(Math.abs(t.x)).toBeLessThan(0.05);
  });
});
