/**
 * Ten frames of the film made into photographs: a neural network was given the camera's own
 * frame and told to take the same moment as a photographer would have. They lie over their
 * frames to a pixel, so one can be held against the other, and each says what in it was
 * never on the film.
 */

export interface Print {
  /** Second of the clip the frame was taken from. */
  at: number;
  /** What the network drew that the camera had not seen. */
  drawn: string;
}

/** By the number of the clip, which is also the name of the file. */
export const PRINTS: Partial<Record<number, Print>> = {
  15: { at: 1.38, drawn: 'Облака и часть жёлтых листьев дорисованы.' },
  18: { at: 0.02, drawn: 'Дорисованы небо и глаза: на кадре небо засвечено, а морда в тени.' },
  25: { at: 0.06, drawn: 'Облака и провод над рядами дорисованы: на кадре небо засвечено.' },
  34: { at: 0.02, drawn: 'Глаз и щетина на морде дорисованы: на кадре кабан почти силуэт.' },
  42: { at: 0.66, drawn: 'Шерсть прочерчена заново: так близко камера не даёт резкости.' },
  47: { at: 0.5, drawn: 'Листья на кустах и трава прорисованы гуще, чем были на кадре.' },
  60: { at: 1.38, drawn: 'Глаза дорисованы: на кадре вместо них белые блики подсветки.' },
  69: { at: 0.58, drawn: 'Морды дорисованы: на кадре шакалы смазаны движением.' },
  72: { at: 0.02, drawn: 'Глаз и мех дорисованы: на кадре их выбелила подсветка.' },
  74: { at: 0.34, drawn: 'Глаз, нос и мех дорисованы: на кадре их выбелила подсветка.' },
};

export const hasPrint = (clip: number): boolean => PRINTS[clip] !== undefined;

/** Those of a cut that have one, in its order. */
export const printsOf = (frames: number[]): number[] => frames.filter(hasPrint);

/** The frame with a print that is nearest along the film to where it stands, or −1. */
export function nearestPrint(clip: number, frames: number[], within = Infinity): number {
  const here = frames.indexOf(clip);
  let best = -1;
  let least = within;
  frames.forEach((n, i) => {
    if (!hasPrint(n)) return;
    const d = Math.abs(i - here);
    const off = Math.min(d, frames.length - d);
    if (off < least || (off === least && best < 0)) [best, least] = [n, off];
  });
  return best;
}

/** The one after it, or before, going from photograph to photograph of a cut. */
export function nextPrint(clip: number, by: -1 | 1, frames: number[]): number {
  const all = printsOf(frames);
  const i = all.indexOf(clip);
  return all.length ? all[(i + by + all.length) % all.length] : clip;
}
