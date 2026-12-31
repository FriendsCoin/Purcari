import { existsSync } from 'node:fs';
import { join } from 'node:path';
import payload from '../../../public/installation.json';
import landscape from '../../../public/landscape.json';
import { BOOK, bookUnder, fromBook, onPicture, plateOf, toBook } from '../bookModel';
import { widen, type Landscape, type Payload } from '../data';
import { heldLine, traceOf } from '../held';
import { layoutRed, makeContext } from '../layouts';
import { CATEGORY, RED, leftOf, redNoteOf, redOf, warning } from '../red';
import { ACTS, shotOf } from '../acts';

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

  it('has a plate for each', () => {
    for (const e of book) {
      const plate = plateOf(e.sci);
      expect(plate).not.toBeNull();
      if (!plate) continue;
      expect(existsSync(join(__dirname, '../assets/plates', `${plate.name}.webp`))).toBe(true);
      expect(plate.width).toBeLessThanOrEqual(BOOK.room[0] + 1e-6);
      expect(plate.height).toBeLessThanOrEqual(BOOK.room[1] + 1e-6);
    }
  });

  it('answers a hand: the picture, and a page to either side', () => {
    const at = toBook(fromBook([3, 2, 1]));
    [3, 2, 1].forEach((v, k) => expect(at[k]).toBeCloseTo(v, 6));
    const act = ACTS.find(a => a.key === 'red');
    if (!act) throw new Error('no act');
    const { eye } = shotOf(act, 1440, 810);
    const look = (to: [number, number, number] | null) => {
      if (!to) throw new Error('nowhere');
      const d = to.map((v, k) => v - eye[k]);
      return {
        from: { x: eye[0], y: eye[1], z: eye[2] },
        along: { x: d[0], y: d[1], z: d[2] },
      };
    };
    for (const e of book) {
      expect(bookUnder(look(onPicture(e.sci, 0.5, 0.5)), e.sci)).toBe('picture');
      expect(bookUnder(look(fromBook([-8, 0.9, 0])), e.sci)).toBe('back');
      expect(bookUnder(look(fromBook([15.5, 0.9, 9.8])), e.sci)).toBe('next');
      expect(bookUnder(look([-40, 0, 0]), e.sci)).toBeNull();
    }
  });

  it('has a spark for each record of its species, and only those in the ring', () => {
    const { position } = layoutRed(makeContext(archive));
    const own = new Set(book.map(e => e.species.id));
    for (let i = 0; i < archive.count; i += 1) {
      const r = Math.hypot(position[i * 3], position[i * 3 + 2]);
      if (own.has(archive.sp[i])) expect(r).toBeLessThan(45);
      else expect(r).toBeGreaterThan(50);
    }
  });

  it('speaks of any species that is in hand', () => {
    for (const s of archive.species) {
      const says = heldLine(archive, traceOf(archive, s.id), 'red');
      expect(says).toMatch(redNoteOf(archive, s.id) ? /Красн/ : /нет/);
    }
  });
});
