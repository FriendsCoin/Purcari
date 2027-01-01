import { Vector3 } from 'three';
import { ACTS } from '../acts';
import { MODEL } from '../layouts';
import { makeWorld } from '../world';
import {
  fly,
  groundOf,
  pose,
  readGround,
  routeOf,
  skyOver,
  stageFor,
  toModel,
  toValley,
  type Pose,
  type Route,
} from '../gl/routes';

const act = (key: string) => {
  const found = ACTS.find(a => a.key === key);
  if (!found) throw new Error(`no act ${key}`);
  return found;
};
const between = (from: string, to: string) => routeOf(act(from).stage, act(from), act(to));
const shot = (key: string): Pose => {
  const { eye, at, fov } = act(key).shot;
  const p = pose();
  p.eye.set(...eye);
  p.look.set(...at);
  p.fov = fov;
  return p;
};

describe('passages', () => {
  it('give neighbours a shot of their own, and the way back its reverse', () => {
    expect(between('land', 'stations')).toBe('round');
    expect(between('stations', 'land')).toBe('round');
    expect(between('land', 'map')).toBe('inlay');
    expect(between('map', 'stations')).toBe('outlay');
    expect(between('choir', 'tail')).toBe('orbit');
    expect(between('stations', 'dial')).toBe('shrink');
    expect(between('dial', 'stations')).toBe('unfurl');
    expect(between('dial', 'season')).toBe('flood');
    expect(between('season', 'dial')).toBe('drain');
    expect(between('index', 'estate')).toBe('wine');
    expect(between('estate', 'index')).toBe('pour');
    expect(between('estate', 'choir')).toBe('sky');
  });

  it('carry a view to the model and back unchanged', () => {
    const there = toModel(shot('stations'));
    expect(there.eye.distanceTo(there.look)).toBeCloseTo(
      shot('stations').eye.distanceTo(shot('stations').look) * MODEL.scale
    );
    const back = toValley(there);
    expect(back.eye.distanceTo(shot('stations').eye)).toBeLessThan(1e-6);
    expect(back.look.distanceTo(shot('stations').look)).toBeLessThan(1e-6);
  });

  const all: Array<[Route, string, string]> = [
    ['round', 'land', 'stations'],
    ['round', 'stations', 'land'],
    ['inlay', 'land', 'map'],
    ['outlay', 'map', 'land'],
    ['inlay', 'stations', 'map'],
    ['outlay', 'map', 'stations'],
    ['sky', 'map', 'choir'],
    ['sky', 'season', 'map'],
    ['orbit', 'choir', 'tail'],
    ['sky', 'estate', 'choir'],
    ['shrink', 'stations', 'dial'],
    ['unfurl', 'dial', 'stations'],
    ['flood', 'dial', 'season'],
    ['drain', 'season', 'dial'],
    ['wine', 'index', 'estate'],
    ['pour', 'estate', 'index'],
  ];

  it.each(all)('%s arrives where the next act stands', (route, from, to) => {
    const w = makeWorld(12, act(from).stage);
    const was = { ...readGround(w), ...groundOf(act(from).stage) };
    stageFor(w, route, 1, was, act(to).stage);
    expect(w.stage).toBe(act(to).stage);
    const ground = readGround(w);
    if (act(to).stage === 'model') {
      expect(ground.aloft).toBeCloseTo(1);
      expect(ground.disc).toBeCloseTo(MODEL.radius);
      expect(ground.sunk).toBeCloseTo(0);
      expect(ground.flood).toBeCloseTo(0);
    } else if (act(to).stage === 'chart') {
      expect(ground.aloft).toBeCloseTo(1);
      expect(ground.chart).toBeCloseTo(1);
    } else if (route !== 'unfurl') expect(ground.aloft).toBeCloseTo(0);
    if (act(to).stage !== 'chart') expect(ground.chart).toBeCloseTo(0);
  });

  it.each(all)('%s is one unbroken shot on each side of its cut', (route, from, to) => {
    const model = route === 'shrink' || route === 'unfurl';
    const a = model && from === 'stations' ? toModel(shot(from)) : shot(from);
    const b = model && to === 'stations' ? toModel(shot(to)) : shot(to);
    const w = makeWorld(12, act(from).stage);
    const bowl = new Vector3(35.5, 24, 9);
    const now = pose();
    const last = pose();
    fly(last, route, 0, a, b, bowl, w);
    expect(last.eye.distanceTo(a.eye)).toBeLessThan(1e-3);
    const length = a.eye.distanceTo(b.eye) + 120;
    for (let i = 1; i <= 400; i += 1) {
      fly(now, route, i / 400, a, b, bowl, w);
      const cut = (route === 'wine' || route === 'pour') && Math.abs(i / 400 - 0.5) < 0.004;
      // The only cut is taken with the lens full of juice.
      if (cut) expect(w.wine.full).toBeGreaterThan(0.9);
      else expect(now.eye.distanceTo(last.eye)).toBeLessThan(length * 0.02);
      last.eye.copy(now.eye);
    }
    expect(now.eye.distanceTo(b.eye)).toBeLessThan(1e-3);
    expect(w.wine.full).toBe(0);
  });

  // The table of the map has no sky over it, and the way there goes by the sky.
  it.each([
    ['estate', 'map'],
    ['map', 'estate'],
    ['season', 'map'],
    ['map', 'choir'],
  ])('never leaves the lens in the dark between %s and %s', (from, to) => {
    expect(between(from, to)).toBe('sky');
    const [a, b] = [shot(from), shot(to)];
    const w = makeWorld(12, act(from).stage);
    const was = { ...readGround(w), ...groundOf(act(from).stage) };
    const now = pose();
    const ahead = new Vector3();
    let last = -1;
    for (let i = 0; i <= 400; i += 1) {
      stageFor(w, 'sky', i / 400, was, act(to).stage);
      fly(now, 'sky', i / 400, a, b, new Vector3(), w);
      const up = ahead.subVectors(now.look, now.eye).normalize().y;
      const sky = skyOver(w.chart, up);
      if (up >= 0) expect(sky).toBe(1);
      // It comes and goes with the lens, not at a stroke.
      if (last >= 0) expect(Math.abs(sky - last)).toBeLessThan(0.15);
      last = sky;
    }
    expect(last).toBe(to === 'map' ? 0 : 1);
  });

  it('walks round the valley the way the sun goes, keeping its distance', () => {
    for (const [from, to] of [
      ['land', 'stations'],
      ['stations', 'land'],
    ]) {
      const [a, b] = [shot(from), shot(to)];
      const w = makeWorld(12, 'valley');
      const now = pose();
      const heading = () => Math.atan2(now.look.z - now.eye.z, now.look.x - now.eye.x);
      const near = Math.min(a.eye.distanceTo(a.look), b.eye.distanceTo(b.look));
      let last = 0;
      for (let i = 0; i <= 200; i += 1) {
        fly(now, 'round', i / 200, a, b, new Vector3(), w);
        const h = heading();
        if (i) expect(Math.sin(h - last)).toBeGreaterThan(0);
        expect(now.eye.distanceTo(now.look)).toBeGreaterThan(near * 0.95);
        last = h;
      }
    }
  });

  // Someone swipes twice: the valley is still being cut down to the model.
  it.each<[Route, 'lake' | 'valley' | 'model' | 'estate']>([
    ['flood', 'lake'],
    ['unfurl', 'valley'],
    ['orbit', 'model'],
    ['sky', 'estate'],
  ])('%s takes the ground over as it finds it', (route, to) => {
    const w = makeWorld(12, 'model');
    const was = { aloft: 0.1, disc: 104, flood: 0, sunk: 0, chart: 0, air: 7 };
    stageFor(w, route, 0, was, to);
    let last = readGround(w);
    expect(last.disc).toBeCloseTo(was.disc);
    expect(last.air).toBeCloseTo(was.air);
    expect(last.aloft).toBeCloseTo(was.aloft);
    // Up to the middle, where the sky or the water hides the change of stage.
    for (let i = 1; i < 200; i += 1) {
      stageFor(w, route, i / 400, was, to);
      const now = readGround(w);
      expect(Math.abs(now.disc - last.disc)).toBeLessThan(3);
      expect(Math.abs(now.air - last.air)).toBeLessThan(0.4);
      last = now;
    }
  });
});
