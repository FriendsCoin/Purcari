/**
 * How a place that was listened to becomes a bunch of grapes: a berry for every species,
 * the bigger the more often it was recorded. Here is only the shape of it: where on the
 * vine a bunch hangs, and how its berries lie against each other.
 */

/** The old arm of the vine the bunches hang from, out over the lake. */
export const CORDON = { height: 33, /** From the arm to the first berries. */ stalk: 2.1 };

/** A berry's radius: the volume goes up with the count, but far more gently. */
export const berryOf = (count: number) => 0.94 * count ** 0.2;
/** The same for a finger, which needs a little more than there is to see. */
export const SLACK = 0.35;

/** Where the arm is at a share of its length: by the visitor at 0, off in the mist at 1. */
export function armAt(t: number): [x: number, y: number, z: number] {
  const far = Math.max(0, t);
  return [
    36 - 142 * (t < 0 ? t * 0.55 : far ** 1.08),
    CORDON.height + 0.55 * Math.sin(t * 11 + 0.6) + 0.3 * Math.sin(t * 29),
    4 - 100 * t,
  ];
}

/** How far down a bunch of this much fruit reaches, and how wide it is at the shoulders. */
function frame(radii: number[]) {
  const long = 4.3 * Math.cbrt(radii.reduce((n, r) => n + r ** 3, 0));
  return { long, wide: 0.27 * long };
}

/**
 * Packs berries into a bunch: full at the shoulders, tapering to its tip, every berry up
 * against its neighbours. They start as a loose cloud and are drawn together and pushed
 * apart until they lie still. Places are from the point the bunch hangs by.
 */
export function pack(radii: number[], rnd: () => number): Float64Array {
  const n = radii.length;
  const at = new Float64Array(n * 3);
  if (!n) return at;
  const { long, wide } = frame(radii);
  for (let i = 0; i < n; i += 1) {
    const down = rnd() ** 0.8;
    const a = rnd() * Math.PI * 2;
    const r = (1.05 - 0.9 * down) * Math.sqrt(rnd()) * wide;
    at.set([Math.cos(a) * r, -long * down, Math.sin(a) * r], i * 3);
  }
  const ROUNDS = 260;
  for (let round = 0; round < ROUNDS; round += 1) {
    const pull = 0.13 * (1 - round / ROUNDS) ** 1.5 + 0.004;
    for (let i = 0; i < n; i += 1) {
      const o = i * 3;
      const down = Math.min(1, Math.max(0, -at[o + 1] / long));
      // The shoulders are round, and the tip is not a point.
      const room = wide * (1.02 - 0.85 * down) * Math.min(1, (down + 0.1) / 0.16);
      const out = Math.hypot(at[o], at[o + 2]);
      const ease = 1 - pull * 1.2 * Math.max(0, Math.min(1, out / room - 0.55));
      at[o] *= ease;
      at[o + 2] *= ease;
      at[o + 1] += (-0.42 * long - at[o + 1]) * pull * 0.05;
    }
    // Skins give a little where two berries press.
    for (let i = 0; i < n; i += 1)
      for (let j = i + 1; j < n; j += 1) {
        const [a, b] = [i * 3, j * 3];
        const need = (radii[i] + radii[j]) * 0.965;
        const [x, y, z] = [at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]];
        const d2 = x * x + y * y + z * z;
        if (d2 >= need * need) continue;
        const d = Math.sqrt(d2) + 1e-9;
        // The small one gives way to the big one.
        const give = ((need - d) / d) * 0.85;
        const mine = radii[j] / (radii[i] + radii[j]);
        at[a] += x * give * mine;
        at[a + 1] += y * give * mine;
        at[a + 2] += z * give * mine;
        at[b] -= x * give * (1 - mine);
        at[b + 1] -= y * give * (1 - mine);
        at[b + 2] -= z * give * (1 - mine);
      }
  }
  // It hangs by its stalk, whatever the packing has done to its height.
  let top = -Infinity;
  for (let i = 0; i < n; i += 1) top = Math.max(top, at[i * 3 + 1] + radii[i]);
  for (let i = 0; i < n; i += 1) at[i * 3 + 1] -= top + CORDON.stalk;
  return at;
}
