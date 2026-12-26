import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Archive, Species } from '../data';
import { scenarioOf } from '../study/plays';
import { toldOf, written, type Role } from '../study/roles';
import { Stage, type Craft } from '../study/stage';

const { species } = JSON.parse(
  readFileSync(resolve(__dirname, '../../../public/installation.json'), 'utf8')
) as Archive;

/** As rough as it can be: here only the movement matters. */
const ROUGH: Craft = { shells: 0, strands: 0, coarse: 4, shadows: 0, cover: false, sparse: 0.02 };
const make = (s: Species) => {
  const steps = Stage.make(s, 12, ROUGH);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
};
const byRole = new Map<Role, Species>();
for (const s of species) if (!byRole.has(toldOf(s).role)) byRole.set(toldOf(s).role, s);

describe('what is told of a species', () => {
  it('has something of its own to say of every one of them', () => {
    expect(species.filter(s => !written(s)).map(s => s.sci)).toEqual([]);
  });

  it('says it in three short lines, and what would help', () => {
    for (const s of species) {
      const told = toldOf(s);
      expect(told.does).toHaveLength(3);
      for (const line of [...told.does, told.help]) {
        expect(line).toMatch(/^[А-ЯЁ].*[.]$/);
        expect(line).not.toMatch(/undefined|—|!/);
      }
      expect(new Set(told.does).size).toBe(3);
      expect(Math.max(...told.does.map(line => line.length))).toBeLessThan(90);
      expect(told.is.length).toBeLessThan(40);
      expect(told.help.length).toBeLessThan(150);
    }
  });

  it('gives no figures: none of this was measured here', () => {
    for (const s of species) {
      const { is, does, help, but } = toldOf(s);
      expect([is, ...does, help, but ?? ''].join(' ')).not.toMatch(/\d/);
    }
  });
});

describe('the stage of a species', () => {
  it('has an action for every one of them', () => {
    for (const s of species) expect(scenarioOf(s, toldOf(s).role)).toBeDefined();
  });

  it.each([...byRole])('plays through: %s', (_, s) => {
    const stage = make(s);
    const room = { left: 0.3, bottom: 0.1 };
    stage.begin();
    const { camera } = stage;
    const sound = () => {
      const seen: number[] = [...camera.position.toArray(), ...camera.quaternion.toArray()];
      stage.scene.traverse(o => seen.push(...o.position.toArray(), ...o.scale.toArray()));
      return seen.every(Number.isFinite);
    };
    for (const frame of [0, 1, 2] as const) {
      stage.show(frame);
      const lines = new Set<number>();
      for (let t = 0; t < (frame === 1 ? 16 : 2); t += 0.2) {
        stage.step(0.2, false, 1440, 810, room);
        lines.add(stage.line);
        expect(sound()).toBe(true);
      }
      if (frame === 1) {
        expect([...lines]).toEqual([0, 1, 2]);
        expect(stage.over).toBe(true);
        expect(stage.share).toBe(1);
      }
    }
    stage.dispose();
  });

  it('is photographed without anything of it being left behind', () => {
    const stage = make(species[0]);
    for (const frame of [0, 1, 2] as const) stage.pose(frame, 1440, 810);
    stage.begin();
    expect([stage.t, stage.line, stage.over]).toEqual([0, 0, false]);
    stage.dispose();
  });
});
