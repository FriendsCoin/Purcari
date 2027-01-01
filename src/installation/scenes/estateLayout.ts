/**
 * Finds room for every circle on the map.
 *
 * A circle belongs to a spot, and the spots are where they are: some of the
 * cameras stood three hundred metres apart, which from over the village is less
 * than a fingertip. So the circle hangs off to one side of its spot, on a longer
 * needle if it has to, wherever it and its name are clear of every other circle,
 * of the house and of the type.
 */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Circle {
  /** Radius, with its dial, in pixels. */
  r: number;
  /** Its name, which is written under it: width and height. None has no width. */
  name: [w: number, h: number];
  /** Where it may belong, the best first. A camera has one. */
  spots: [x: number, y: number][];
}

export interface Placing {
  spot: number;
  /** From the spot to the middle of the circle: right, and up. */
  dx: number;
  dy: number;
}

interface Option extends Placing {
  own: number;
  cx: number;
  cy: number;
}

const TURNS = 24;
const GAP = 5;

/** How far one box reaches into another, or 0. */
function into(a: Box, b: Box, gap: number): number {
  const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + gap;
  const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + gap;
  return x > 0 && y > 0 ? Math.min(x, y) : 0;
}

/** How near a line passes to a point. */
function past(ax: number, ay: number, bx: number, by: number, x: number, y: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}

const disc = (o: Option, c: Circle): Box => ({
  x0: o.cx - c.r,
  y0: o.cy - c.r,
  x1: o.cx + c.r,
  y1: o.cy + c.r,
});
const name = (o: Option, c: Circle): Box => ({
  x0: o.cx - c.name[0] / 2,
  y0: o.cy + c.r,
  x1: o.cx + c.name[0] / 2,
  y1: o.cy + c.r + c.name[1],
});

/**
 * `type` is where nothing may be; `dear` is what had better not be covered.
 * `needle` is the least distance from a spot to the rim over it.
 */
export function arrange(
  circles: Circle[],
  frame: [w: number, h: number],
  type: Box[],
  dear: Box[],
  needle: number
): Placing[] {
  const [width, height] = frame;
  const options = circles.map(c => {
    const list: Option[] = [];
    c.spots.forEach(([x, y], spot) => {
      for (const far of [0, 0.35, 0.75, 1.25, 1.9, 2.7])
        for (let k = 0; k < TURNS; k += 1) {
          const a = (k / TURNS) * Math.PI * 2;
          const reach = c.r * (1 + far) + needle;
          const o: Option = {
            spot,
            dx: Math.sin(a) * reach,
            dy: Math.cos(a) * reach,
            cx: x + Math.sin(a) * reach,
            cy: y - Math.cos(a) * reach,
            own: far * 0.55 + (1 - Math.cos(a)) * 0.34 + spot * 0.07,
          };
          for (const box of [disc(o, c), name(o, c)]) {
            if (box.x0 === box.x1) continue;
            const out = Math.max(
              8 - box.x0,
              box.x1 - width + 8,
              8 - box.y0,
              box.y1 - height + 8,
              0
            );
            if (out > 0) o.own += 5 + out * 0.1;
            for (const t of type) {
              const d = into(box, t, GAP * 1.5);
              if (d > 0) o.own += 5 + d * 0.1;
            }
            for (const t of dear) {
              const d = into(box, t, GAP);
              if (d > 0) o.own += 2 + d * 0.1;
            }
          }
          if (x < 0 || x > width || y < 0 || y > height) o.own += 8;
          for (const t of type) if (x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1) o.own += 2;
          list.push(o);
        }
    });
    return list.sort((a, b) => a.own - b.own);
  });

  const chosen = options.map(list => list[0]);
  const between = (o: Option, i: number, j: number): number => {
    const a = circles[i];
    const b = circles[j];
    const p = chosen[j];
    let sum = 0;
    for (const s of [disc(o, a), name(o, a)])
      for (const t of [disc(p, b), name(p, b)]) {
        const d = s.x0 === s.x1 || t.x0 === t.x1 ? 0 : into(s, t, GAP);
        if (d > 0) sum += 2.4 + d * 0.1;
      }
    const sx = o.cx - o.dx;
    const sy = o.cy + o.dy;
    const tx = p.cx - p.dx;
    const ty = p.cy + p.dy;
    if (past(sx, sy, o.cx, o.cy, p.cx, p.cy) < b.r) sum += 1.1;
    if (past(tx, ty, p.cx, p.cy, o.cx, o.cy) < a.r) sum += 1.1;
    return sum;
  };
  // Each in turn takes the best place the others leave it, until nobody moves.
  for (let round = 0; round < 8; round += 1) {
    let moved = false;
    circles.forEach((_, i) => {
      let best = chosen[i];
      let least = Infinity;
      for (const o of options[i]) {
        if (o.own >= least) break;
        let cost = o.own;
        for (let j = 0; j < circles.length && cost < least; j += 1)
          if (j !== i) cost += between(o, i, j);
        if (cost < least) {
          least = cost;
          best = o;
        }
      }
      if (best !== chosen[i]) moved = true;
      chosen[i] = best;
    });
    if (!moved) break;
  }
  return chosen.map(({ spot, dx, dy }) => ({ spot, dx, dy }));
}
