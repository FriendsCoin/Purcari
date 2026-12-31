import raw from './overlap.json';

export type OverlapKind = 'mammal' | 'bird' | 'domestic';

export interface OverlapSpecies {
  en: string;
  fr: string;
  kind: OverlapKind;
}

interface OverlapFile {
  meta: {
    source: string;
    measure: string;
    period: string;
    recovered: string;
    maxAsymmetry: number;
    maxColourDistance: number;
  };
  species: OverlapSpecies[];
  matrix: number[][];
}

export const overlap = raw as unknown as OverlapFile;

export const overlapSpecies = overlap.species;
export const overlapMatrix = overlap.matrix;
export const overlapCount = overlapSpecies.length;

/**
 * Where each species stands along the dominant eigenvector of the correlation
 * matrix, -1..1.
 *
 * This is not a chosen arrangement — it is the axis the data itself is built
 * around, recovered by power iteration. Seven mammals come out on one side of it,
 * nine birds and the dog on the other, and the red fox almost exactly at zero.
 */
export const overlapAxis = (() => {
  const n = overlapCount;
  let v = new Array(n).fill(1 / Math.sqrt(n));

  for (let iteration = 0; iteration < 400; iteration += 1) {
    const w = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let j = 0; j < n; j += 1) sum += overlapMatrix[i][j] * v[j];
      w[i] = sum;
    }
    const norm = Math.hypot(...w) || 1;
    v = w.map(x => x / norm);
  }

  // Sign of an eigenvector is arbitrary; pin it so mammals always land first.
  const mammalMean =
    overlapSpecies.reduce((sum, s, i) => (s.kind === 'mammal' ? sum + v[i] : sum), 0) /
    Math.max(1, overlapSpecies.filter(s => s.kind === 'mammal').length);
  if (mammalMean > 0) v = v.map(x => -x);

  const max = Math.max(...v.map(Math.abs)) || 1;
  return v.map(x => x / max);
})();

/** Every unordered pair, strongest agreement first. */
export const overlapPairs = (() => {
  const pairs: { i: number; j: number; rho: number }[] = [];
  for (let i = 0; i < overlapCount; i += 1) {
    for (let j = i + 1; j < overlapCount; j += 1) {
      pairs.push({ i, j, rho: overlapMatrix[i][j] });
    }
  }
  return pairs.sort((a, b) => b.rho - a.rho);
})();
