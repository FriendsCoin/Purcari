import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { hash } from './callSky';

/**
 * What is lettered in the margins of the Red Book: the name the animal has in it,
 * in Romanian and in Latin, the stamp of its category, and the hours it was met at,
 * a dot of ink for each time.
 *
 * It is the book's own language, whatever the visitor's: what there is to read is
 * written beside the picture. One sheet holds four spreads, which is one more than
 * can ever be seen at a time.
 */
const ROWS = 4;
const WIDE = 2048;
const HIGH = 320;

export interface Lettering {
  name: string;
  latin: string;
  stamp: string;
  /** CSS colour of the stamp. */
  tone: string;
  /** Times it was met, by hour; none for a spread that has none. */
  hours: number[] | null;
}

const SERIF =
  "Didot, 'Bodoni MT', 'Playfair Display', 'Hoefler Text', Georgia, 'Times New Roman', serif";
const BROWN = '#2c140c';
const RED = '#7d1420';

export class Ink {
  readonly texture: CanvasTexture;
  private readonly pen: CanvasRenderingContext2D;
  /** Which spread each row has, and when it was last asked for. */
  private readonly rows = Array.from({ length: ROWS }, () => ({ spread: -1, used: 0 }));
  private clock = 0;

  constructor(private readonly write: (spread: number) => Lettering) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDE;
    canvas.height = HIGH * ROWS;
    this.pen = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.premultiplyAlpha = true;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.magFilter = LinearFilter;
    // It is looked at along the page, not down on it.
    this.texture.anisotropy = 8;
  }

  /** The row a spread is lettered on, counted from the foot of the sheet. */
  row(spread: number): number {
    this.clock += 1;
    let at = this.rows.findIndex(row => row.spread === spread);
    if (at < 0) {
      at = this.rows.reduce((old, row, i) => (row.used < this.rows[old].used ? i : old), 0);
      this.rows[at].spread = spread;
      this.letter(at, this.write(spread));
      this.texture.needsUpdate = true;
    }
    this.rows[at].used = this.clock;
    return ROWS - 1 - at;
  }

  private letter(row: number, { name, latin, stamp, tone, hours }: Lettering): void {
    const { pen } = this;
    pen.save();
    pen.translate(0, row * HIGH);
    pen.beginPath();
    pen.rect(0, 0, WIDE, HIGH);
    pen.clip();
    pen.clearRect(0, 0, WIDE, HIGH);
    pen.textBaseline = 'alphabetic';

    // -- left: who it is --
    pen.textAlign = 'center';
    const middle = 480;
    const room = 820;
    pen.fillStyle = RED;
    let size = 138;
    pen.font = `700 ${size}px ${SERIF}`;
    const long = pen.measureText(name.toUpperCase()).width;
    if (long > room) size = Math.floor((size * room) / long);
    pen.font = `700 ${size}px ${SERIF}`;
    pen.fillText(name.toUpperCase(), middle, 104 + size * 0.36);
    pen.fillStyle = BROWN;
    pen.font = `italic 78px ${SERIF}`;
    pen.fillText(latin, middle, 268, room);

    // -- right: the stamp, put on by hand --
    const x = 1024 + 290;
    pen.save();
    pen.translate(x, 158);
    pen.rotate(-0.12);
    pen.strokeStyle = tone;
    pen.fillStyle = tone;
    pen.lineWidth = 13;
    ring(pen, 138);
    pen.lineWidth = 5;
    ring(pen, 114);
    pen.font = `700 142px ${SERIF}`;
    pen.fillText(stamp, 0, 50);
    pen.restore();
    // No pad is evenly wet.
    pen.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i += 1) {
      pen.globalAlpha = 0.25 + 0.5 * hash(i + 0.7);
      pen.beginPath();
      pen.arc(
        x - 150 + hash(i * 1.7 + row) * 300,
        8 + hash(i * 3.1 + row) * 300,
        1.5 + 5 * hash(i * 5.9),
        0,
        Math.PI * 2
      );
      pen.fill();
    }
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = 'source-over';

    // -- and the hours --
    if (hours) {
      const [from, to, foot] = [1024 + 500, WIDE - 70, 236];
      const each = (to - from) / 24;
      const most = Math.max(...hours);
      pen.fillStyle = BROWN;
      pen.fillRect(from - 6, foot + 10, to - from + 12, 5);
      hours.forEach((count, hour) => {
        const at = from + (hour + 0.5) * each;
        if (hour % 6 === 0) pen.fillRect(from + hour * each - 2, foot + 10, 4, 22);
        const dots = most > 6 ? Math.ceil((count / most) * 6) : count;
        for (let k = 0; k < dots; k += 1) {
          pen.beginPath();
          pen.arc(at, foot - 12 - k * 31, 12.5 + hash(hour * 7 + k) * 2.5, 0, Math.PI * 2);
          pen.fill();
        }
      });
      pen.fillRect(to - 2, foot + 10, 4, 22);
      pen.font = `46px ${SERIF}`;
      [0, 6, 12, 18].forEach(hour => pen.fillText(String(hour), from + hour * each, foot + 72));
      pen.fillText('24', to, foot + 72);
    }
    pen.restore();
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function ring(pen: CanvasRenderingContext2D, r: number): void {
  pen.beginPath();
  pen.arc(0, 0, r, 0, Math.PI * 2);
  pen.stroke();
}

/** The front of the cover, as it is stamped in gold. */
export function titleTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [700, 1024];
  const pen = canvas.getContext('2d')!;
  pen.strokeStyle = '#fff';
  pen.fillStyle = '#fff';
  pen.lineWidth = 10;
  pen.strokeRect(44, 44, 612, 936);
  pen.lineWidth = 3;
  pen.strokeRect(64, 64, 572, 896);
  for (const [x, y] of [
    [64, 64],
    [636, 64],
    [64, 960],
    [636, 960],
  ]) {
    pen.beginPath();
    pen.arc(x, y, 34, 0, Math.PI * 2);
    pen.fill();
  }
  pen.textAlign = 'center';
  const line = (text: string, y: number, size: number, wide: number): void => {
    pen.font = `700 ${size}px ${SERIF}`;
    pen.fillText(text, 350, y, wide);
  };
  line('CARTEA', 330, 132, 500);
  line('ROȘIE', 470, 150, 500);
  pen.fillRect(200, 520, 300, 6);
  line('A REPUBLICII', 610, 62, 440);
  line('MOLDOVA', 700, 86, 440);
  // A bunch of grapes, since it lies where it lies.
  for (const [row, count] of [4, 3, 2, 1].entries())
    for (let k = 0; k < count; k += 1) {
      pen.beginPath();
      pen.arc(350 + (k - (count - 1) / 2) * 38, 790 + row * 33, 17, 0, Math.PI * 2);
      pen.fill();
    }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
