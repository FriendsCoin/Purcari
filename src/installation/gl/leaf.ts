/** The written page of the book: who it is, how it stands, how many are left, when it was here. */

import { BOOK, SEAL } from '../bookModel';
import { nf, plural, type Archive } from '../data';
import { traceOf } from '../held';
import { CATEGORY, leftOf, listOf, type RedEntry } from '../red';

/** Pixels to a scene unit of the page, at full size. */
export const DENSE = 70;

const INKS = { dark: '#2a201a', soft: '#6d5c4c', red: '#9c1f1c', paper: 'rgb(239, 229, 207)' };
const BOOKFACE = '"Old Standard TT", "Times New Roman", serif';
const PLAIN = 'Golos, system-ui, sans-serif';

/** The faces have to be here before they are painted with. */
export const faces = () =>
  Promise.all(
    [`400 60px ${BOOKFACE}`, `italic 400 60px ${BOOKFACE}`, `400 40px ${PLAIN}`].map(f =>
      document.fonts.load(f, 'Филин 24 Bubo').catch(() => [])
    )
  );

function wrap(x: CanvasRenderingContext2D, text: string, wide: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && x.measureText(longer).width > wide) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

/** Of a hundred that were there in 1980, or of all the pairs left: one mark for each. */
function marksOf(e: RedEntry): { says: string; full: number; all: number } | null {
  if (e.left) {
    const { from, to, once } = e.left;
    return {
      says: `В Молдове осталось ${leftOf(e)}${once ? `, ${once}` : ''}`.replace(
        /(\d) (?=[а-я])/g,
        '$1\u00a0'
      ),
      full: from,
      all: to,
    };
  }
  if (e.trend !== undefined && e.trend < 0)
    return {
      says: `В Европе из ста птиц 1980-го осталось ${100 + e.trend}`,
      full: 100 + e.trend,
      all: 100,
    };
  return null;
}

export function writeLeaf(archive: Archive, e: RedEntry, all: number, k: number) {
  const canvas = document.createElement('canvas');
  const [w, h] = [BOOK.wide * DENSE, BOOK.tall * DENSE];
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const x = canvas.getContext('2d');
  if (!x) return canvas;
  x.scale(k, k);
  x.fillStyle = INKS.paper;
  x.fillRect(0, 0, w, h);
  const [left, right] = [96, w - 104];
  const say = (text: string, y: number, font: string, ink = INKS.dark, at = left) => {
    x.font = font;
    x.fillStyle = ink;
    x.fillText(text, at, y);
  };
  x.textBaseline = 'alphabetic';

  // What lies under the seal is not read but pressed into the wax: white on black.
  const seal = [w - SEAL.s * DENSE, h / 2 + SEAL.z * DENSE, SEAL.r * DENSE * 1.3];
  x.save();
  x.beginPath();
  x.arc(seal[0], seal[1], seal[2], 0, 7);
  x.fillStyle = '#000';
  x.fill();
  x.clip();
  x.filter = 'blur(1.4px)';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  say(e.cat, seal[1] + 6, `400 ${SEAL.r * DENSE * 0.92}px ${BOOKFACE}`, '#fff', seal[0]);
  x.restore();

  // Name.
  let y = 196;
  let size = 150;
  const room = seal[0] - seal[2] - left - 20;
  x.font = `400 112px ${BOOKFACE}`;
  // Too long even so, a double name parts at its hyphen.
  const { ru } = e.species;
  const name = x.measureText(ru).width > room ? ru.replace('-', '- ') : ru;
  let lines: string[];
  do {
    x.font = `400 ${size}px ${BOOKFACE}`;
    lines = wrap(x, name, room);
    size -= 6;
  } while (
    size > 78 &&
    (lines.length > 2 ||
      (lines.length > 1 && size > 116) ||
      lines.some(l => x.measureText(l).width > room))
  );
  size += 6;
  for (const l of lines) {
    say(l, y, `400 ${size}px ${BOOKFACE}`);
    y += size * 0.96;
  }
  y = Math.max(y - 4, 280);
  say(e.sci, y, `italic 400 66px ${BOOKFACE}`, INKS.soft);
  y += 106;

  // Standing, and how many are left. Where there is much to say it is said in smaller letters:
  // the marks under it are to be counted by eye.
  const word = CATEGORY[e.cat];
  const marks = marksOf(e);
  const floor = h - 452;
  const tell = (k: number, from: number, write: boolean) => {
    let at = from;
    const put = (text: string, size: number, weight: number, face: string, ink?: string) => {
      const font = `${weight} ${size * k}px ${face}`;
      x.font = font;
      for (const l of wrap(x, text, right - left)) {
        if (write) say(l, at, font, ink);
        at += size * 1.2 * k;
      }
    };
    put(word[0].toUpperCase() + word.slice(1), 56, 500, PLAIN, INKS.red);
    at -= 6 * k;
    put(listOf(e), 45, 400, PLAIN, INKS.soft);
    at += 44 * k;
    put(e.tell, 64, 400, BOOKFACE);
    at += 24 * k;
    if (marks) put(marks.says, 47, 400, PLAIN);
    return at - 14;
  };
  const tight =
    [1, 0.95, 0.9, 0.85].find(
      k => !marks || floor - tell(k, y, false) > (marks.all > 60 ? 140 : 90)
    ) ?? 0.82;
  y = tell(tight, y, true);
  if (marks) {
    const tall = Math.min(230, floor - y);
    // As large as they can be and still all find room.
    let step = 78;
    while (step > 12 && Math.ceil(marks.all / Math.floor((right - left) / step)) * step > tall)
      step -= 1;
    const across = Math.floor((right - left) / step);
    const r = step * 0.36;
    for (let i = 0; i < marks.all; i += 1) {
      const [cx, cy] = [left + r + (i % across) * step, y + r + Math.floor(i / across) * step];
      x.beginPath();
      x.arc(cx, cy, r, 0, 7);
      if (i < marks.full) {
        x.fillStyle = INKS.red;
        x.fill();
      } else {
        x.lineWidth = Math.max(1.6, step * 0.05);
        x.strokeStyle = INKS.red;
        x.globalAlpha = 0.65;
        x.stroke();
        x.globalAlpha = 1;
      }
    }
  }

  // Its day in this archive, as the face of a clock: midnight at the top.
  const t = traceOf(archive, e.species.id);
  const [cx, cy, r0, r1] = [left + 158, h - 268, 70, 156];
  const most = Math.max(...t.hours, 1);
  x.lineCap = 'round';
  for (let hour = 0; hour < 24; hour += 1) {
    const a = ((hour + 0.5) / 24) * Math.PI * 2 - Math.PI / 2;
    const long = t.hours[hour] ? 0.22 + 0.78 * Math.sqrt(t.hours[hour] / most) : 0;
    const to = r0 + (r1 - r0) * long;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    x.lineTo(cx + Math.cos(a) * (to + 0.1), cy + Math.sin(a) * (to + 0.1));
    x.lineWidth = long ? 14 : 6;
    x.strokeStyle = long ? INKS.dark : 'rgba(109, 92, 76, 0.45)';
    x.stroke();
  }
  x.textAlign = 'center';
  say(`${t.peak} ч`, cy + 16, `400 50px ${BOOKFACE}`, INKS.dark, cx);
  x.textAlign = 'left';
  const beside = left + 356;
  let row = cy - 74;
  const where =
    t.places === 1
      ? `станция\u00a0${archive.stations[t.top].id}`
      : plural(t.places, 'станция', 'станции', 'станций');
  say('Здесь, летом 2025 года', row, `400 45px ${PLAIN}`, INKS.soft, beside);
  row += 72;
  x.font = `400 58px ${BOOKFACE}`;
  for (const l of wrap(
    x,
    `${plural(t.total, 'запись', 'записи', 'записей')}, ${where}`,
    right - beside + 60
  )) {
    say(l, row, `400 58px ${BOOKFACE}`, INKS.dark, beside);
    row += 62;
  }
  x.font = `400 45px ${PLAIN}`;
  const doubt = e.sure ? `Чаще всего в ${t.peak} ч` : 'Находку нужно подтвердить';
  for (const l of wrap(x, doubt, right - beside + 60)) {
    say(l, row, `400 45px ${PLAIN}`, e.sure ? INKS.soft : INKS.red, beside);
    row += 50;
  }
  const hand =
    e.species.kind === 'mammal'
      ? 'Рисунок А. Торбёрна, 1920'
      : 'Рисунок Й. Г. Кёлеманса, 1871–1881';
  say(hand, h - 46, `400 34px ${PLAIN}`, INKS.soft);
  x.textAlign = 'right';
  say(`${nf.format(e.n + 1)} из ${all}`, h - 46, `400 34px ${PLAIN}`, INKS.soft, right);
  x.textAlign = 'left';
  return canvas;
}
