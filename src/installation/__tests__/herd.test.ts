import { Vector3 } from 'three';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { bankAt, bearing, herdOf, lowered, roams, seated, type Sitter } from '../herd';
import { layoutChoir, layoutEstate, makeContext } from '../layouts';
import { beast, BEAST_OF } from '../study/beasts';
import { makeGlow } from '../study/coat';
import { poseBeast, stand } from '../study/poses';
import { buildRig } from '../study/rig';
import { sculpt, sculpting, spareOf, type Clay } from '../study/sculpt';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const IDLE = { look: 0, nod: 0, weight: 0 };
const STILL = { gone: 0, share: 0, sniff: 0 };
const rough = (s: Sitter) =>
  buildRig(s.beast, beast(s.beast), makeGlow(false), { shells: 0, strands: 0, coarse: 4 });

describe('the animals that have come out of the dark', () => {
  for (const act of ['estate', 'choir'] as const)
    it(`are each a photograph of their own kind (${act})`, () => {
      const herd = herdOf(archive, act);
      expect(herd.length).toBeGreaterThan(3);
      expect(new Set(herd.map(s => s.record)).size).toBe(herd.length);
      for (const { record, sci, beast: name } of herd) {
        expect(archive.src[record]).toBe(1);
        expect(archive.species[archive.sp[record]].sci).toBe(sci);
        expect(name).toBe(BEAST_OF[sci]);
      }
    });

  it('take their pair of eyes with them, so that there are as many as photographs', () => {
    for (const [act, build] of [
      ['estate', layoutEstate],
      ['choir', layoutChoir],
    ] as const) {
      const { size } = build(makeContext(archive));
      const whole = new Set(herdOf(archive, act).map(s => s.record));
      let eyes = 0;
      for (let i = 0; i < archive.count; i += 1) {
        if (archive.src[i] !== 1) continue;
        expect(size[i] === 0).toBe(whole.has(i));
        if (size[i] > 0) eyes += 1;
      }
      expect(eyes + whole.size).toBe(archive.meta.camera);
    }
  });

  it('come to nobody in the scenes that are not theirs', () => {
    expect(herdOf(archive, 'dial')).toEqual([]);
  });
});

describe('how they hold themselves', () => {
  it('sit with every foot on the ground and the chest over the forelegs', () => {
    for (const s of herdOf(archive, 'estate').filter(one => one.way === 'sit')) {
      const rig = rough(s);
      const low = lowered(rig);
      poseBeast(rig, bearing(s, seated(rig), low, 3, IDLE, STILL));
      rig.group.updateMatrixWorld(true);
      const at = (i: number) => rig.bones[i].getWorldPosition(new Vector3());
      // Haunches near the ground, shoulders well above them.
      expect(at(0).y).toBeLessThan(0.6 * rig.joints[0].at[1]);
      expect(at(1).y).toBeGreaterThan(at(0).y);
      for (const foot of [11, 14]) {
        expect(at(foot).y).toBeGreaterThan(0);
        expect(at(foot).y).toBeLessThan(rig.joints[foot].at[1] + 0.03);
      }
      rig.dispose();
    }
  });

  it('bring their noses to the grass to graze, and not into it', () => {
    for (const s of herdOf(archive, 'choir').filter(one => one.way === 'graze')) {
      const rig = rough(s);
      const low = lowered(rig);
      const p = stand();
      p.pitch = low.pitch;
      p.neck = low.neck;
      p.head = low.head;
      poseBeast(rig, p);
      rig.group.updateMatrixWorld(true);
      const [sx, sy] = rig.joints[3].at;
      const { front } = rig.reach;
      const nose = rig.bones[3].localToWorld(new Vector3(front - sx, -0.35 * (front - sx), 0));
      expect(sy).toBeGreaterThan(nose.y);
      expect(nose.y).toBeGreaterThan(-0.01);
      expect(nose.y).toBeLessThan(0.16);
      rig.dispose();
    }
  });

  it('walk along their path without a leap, and turn back at its ends', () => {
    const { at, seed } = herdOf(archive, 'estate').find(s => s.at.to)!;
    const [ax, az] = at.to!;
    const long = Math.hypot(ax - at.x, az - at.z);
    let was = roams(at, 0, seed);
    for (let t = 0.05; t < 95; t += 0.05) {
      const now = roams(at, t, seed);
      expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeLessThan(0.03);
      // Never off the line from one end to the other.
      const off = Math.abs((now.x - at.x) * (az - at.z) - (now.z - at.z) * (ax - at.x)) / long;
      expect(off).toBeLessThan(1e-6);
      const turn = Math.abs(now.turn - was.turn) % (Math.PI * 2);
      expect(Math.min(turn, Math.PI * 2 - turn)).toBeLessThan(0.1);
      was = now;
    }
  });

  it('have ground under them, above the water', () => {
    for (const { at, tall } of herdOf(archive, 'estate'))
      for (const place of [at, tall]) {
        if (!place) continue;
        expect(bankAt(place.x, place.z)).toBeGreaterThan(-1.2);
        expect(bankAt(place.x, place.z)).toBeLessThan(-0.55);
      }
  });
});

describe('the clay they are made of', () => {
  it('is the same made a little at a time as all at once', () => {
    const { pieces, soft, paint } = beast('HARE');
    const cell = beast('HARE').cell * 4;
    const steps = sculpting(pieces, cell, soft, paint);
    let n = 0;
    let step = steps.next();
    while (!step.done) {
      n += 1;
      step = steps.next();
    }
    expect(n).toBeGreaterThan(20);
    const whole = sculpt(pieces, cell, soft, paint);
    const places = (c: Clay) => Array.from(c.geometry.getAttribute('position').array);
    expect(step.value.count).toBe(whole.count);
    expect(places(step.value)).toEqual(places(whole));
  });

  it('takes about as long to come on a slow device as its slowness asks, and no longer', () => {
    // Milliseconds of work done in a second, at so many frames a second.
    const done = (fps: number) => fps * spareOf(1 / fps);
    expect(done(60)).toBeGreaterThanOrEqual(210);
    for (const fps of [30, 15, 7]) expect(done(fps)).toBeGreaterThanOrEqual(done(60) * 0.99);
    // Even where hardly anything moves it does not stop the picture.
    expect(spareOf(2)).toBeLessThanOrEqual(40);
  });
});
