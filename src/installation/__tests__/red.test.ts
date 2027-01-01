import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { widen, type Landscape, type Payload } from '../data';
import { heldLine, traceOf } from '../held';
import { layoutRed, makeContext } from '../layouts';
import {
  SLOTS,
  animalUnder,
  burning,
  fireNear,
  firesOf,
  lifeOf,
  nameOf,
  onAnimal,
  slotAt,
} from '../rareModel';
import { CATEGORY, RED, leftOf, redNoteOf, redOf, warning } from '../red';
import { ACTS, shotOf } from '../acts';
import { labelsFor } from '../labels';
import { storyOf } from '../stories';

const archive = widen(payload as unknown as Payload, landscape as unknown as Landscape);
const book = redOf(archive);

describe('the red book', () => {
  it('has a page for every species of the archive that a list names, and for no other', () => {
    expect(book).toHaveLength(RED.length);
    expect(new Set(book.map(e => e.species.id)).size).toBe(book.length);
    book.forEach((e, n) => {
      expect(e.n).toBe(n);
      expect(e.species.sci).toBe(e.sci);
      expect(CATEGORY[e.cat]).toBeTruthy();
      expect(redNoteOf(archive, e.species.id)).toBe(e);
    });
    // Whatever the world's list calls threatened has not been left out.
    for (const s of archive.species)
      if (!s.doubtful && (s.iucn === 'VU' || s.iucn === 'NT'))
        expect(redNoteOf(archive, s.id)).not.toBeNull();
  });

  it('goes from those it may lose first', () => {
    const rank = { CR: 0, EN: 1, VU: 2, NT: 3 };
    for (let i = 1; i < book.length; i += 1)
      expect(rank[book[i].cat]).toBeGreaterThanOrEqual(rank[book[i - 1].cat]);
  });

  it('names the list and the page it quotes', () => {
    for (const e of book) {
      if (e.by === 'md') expect(warning(e)).toContain(`с.\u00a0${e.md?.page}`);
      else expect(warning(e)).toMatch(/МСОП|Европы/);
      if (e.left) {
        expect(e.left.from).toBeLessThanOrEqual(e.left.to);
        expect(leftOf(e)).toMatch(/\d/);
      }
    }
  });

  it('says of a bird heard once that this is not enough', () => {
    for (const e of book)
      if (e.species.count === 1 && !e.species.camera) expect(e.sure).toBe(false);
    expect(book.find(e => e.sci === 'Bubo bubo')?.sure).toBe(true);
  });

  it('has a body for each, light enough for a phone and as wide as it is said to be', () => {
    for (const e of book) {
      const heads = ['', '-more'].map(part => {
        const file = join(__dirname, '../assets/clouds', `${nameOf(e.sci)}${part}.bin`);
        const packed = readFileSync(file);
        expect(packed.length).toBeLessThan(900 * 1024);
        const raw = inflateSync(packed);
        const count = raw.readUInt32LE(0);
        // The head, and eighteen planes of bytes.
        expect(raw.length).toBe(36 + count * 17);
        return { count, box: [0, 1, 2, 3, 4, 5].map(k => raw.readFloatLE(4 + k * 4)) };
      });
      expect(heads.map(h => h.count)).toEqual([48000, 72000]);
      expect(heads[0].box).toEqual(heads[1].box);
      const [x0, y0, , x1, y1] = heads[0].box;
      const { tall, wide } = lifeOf(e.sci);
      expect(Math.abs(wide / tall / ((x1 - x0) / (y1 - y0)) - 1)).toBeLessThan(0.12);
      expect(wide).toBeLessThan(18.5);
    }
  });

  it('is there for the hand, and nowhere but where it stands', () => {
    const act = ACTS.find(a => a.key === 'red');
    if (!act) throw new Error('no act');
    for (const [w, h] of [
      [1440, 810],
      [390, 844],
    ]) {
      const { eye } = shotOf(act, w, h);
      const look = (to: [number, number, number]) => {
        const d = to.map((v, k) => v - eye[k]);
        return {
          from: { x: eye[0], y: eye[1], z: eye[2] },
          along: { x: d[0], y: d[1], z: d[2] },
        };
      };
      for (const { sci } of book) {
        expect(animalUnder(look(onAnimal(sci, 0, 0.5)), sci)).toBe(true);
        expect(animalUnder(look(onAnimal(sci, 0.8, 0.5)), sci)).toBe(false);
        expect(animalUnder(look(onAnimal(sci, 0, 1.2)), sci)).toBe(false);
        expect(animalUnder(look([0, 0, 20]), sci)).toBe(false);
      }
    }
  });

  it('burns a light for every pair that is left, and one that is out for those that were', () => {
    for (const e of book) {
      const fires = firesOf(e);
      // Where nobody has a number the water stays dark.
      expect(fires === null).toBe(['Calidris alpina', 'Coturnix coturnix'].includes(e.sci));
      if (!fires) continue;
      const state = burning(fires);
      expect(state).toHaveLength(SLOTS);
      expect(state.filter(v => v === 2)).toHaveLength(fires.lit);
      expect(state.filter(v => v === 1)).toHaveLength(fires.out);
      if (e.left) expect(fires.lit).toBe(e.left.to);
      else expect(fires.lit + fires.out).toBe(100);
      // The word on the water stands by one that burns.
      const [x, , z] = fireNear(fires, [15, 9]);
      const slot = Array.from({ length: SLOTS }, (_, i) => i).find(i => {
        const [sx, sz] = slotAt(i);
        return sx === x && sz === z;
      });
      expect(state[slot ?? -1]).toBe(2);
    }
  });

  it('asks about each of them in the scene, and every question has an answer', () => {
    book.forEach((_, n) => {
      const pins = labelsFor(archive, 'red', -1, false, n);
      expect(pins.length).toBeGreaterThan(1);
      for (const pin of pins) if (pin.opens) expect(storyOf(archive, pin.opens)).not.toBeNull();
    });
  });

  it('leaves the records far out on the water, beyond the lights', () => {
    const { position } = layoutRed(makeContext(archive));
    const [x, z] = slotAt(SLOTS - 1);
    for (let i = 0; i < archive.count; i += 1)
      expect(Math.hypot(position[i * 3], position[i * 3 + 2])).toBeGreaterThan(85);
    expect(Math.hypot(x, z)).toBeGreaterThan(80);
  });

  it('speaks of any species that is in hand', () => {
    for (const s of archive.species) {
      const says = heldLine(archive, traceOf(archive, s.id), 'red');
      expect(says).toMatch(redNoteOf(archive, s.id) ? /Красн/ : /нет/);
    }
  });
});
