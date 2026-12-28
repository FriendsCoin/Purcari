/** What the scene moves about. */
export interface LeafNodes {
  leaf: HTMLElement | null;
  line: SVGPathElement | null;
  /** Midnight, six, noon, eighteen. */
  marks: Array<HTMLElement | null>;
  /** What the beam under the hand says. */
  says: HTMLElement | null;
}

export const makeLeaf = (): LeafNodes => ({ leaf: null, line: null, marks: [], says: null });
