/**
 * Birds that fly. Each one goes forward on its own wings, keeps clear of the few birds
 * next to it, turns when they turn, and is drawn back to wherever its flock is bound.
 * Nobody leads, so the shapes a flock makes in the air are not drawn anywhere.
 *
 * Craig Reynolds' rules, with the finding of the starling studies that a bird minds a
 * handful of neighbours and not everyone within some distance.
 */

/** What an act tells its birds. */
export interface Guide {
  /** Index in the archive of every bird; animals are not in it. */
  birds: Int32Array;
  /** Flock of each bird. Those of another flock are not its concern. */
  school: Int32Array;
  /** Where the bird would be at this moment if it flew alone. */
  want(k: number, time: number, out: Float32Array): void;
  /** Cruising speed, units a second. */
  speed: number;
  /** How far a bird sees its neighbours, and how much room it wants. */
  sight: number;
  room: number;
  /** Ground under a point, to stay above. */
  floor(x: number, z: number): number;
  /** Something the whole sky gives way to now and then, if it is there at this moment. */
  falcon?(time: number, out: Float32Array): boolean;
}

/** Someone's line of sight, for the birds to shy away from. */
export interface Threat {
  from: ArrayLike<number>;
  /** Unit length. */
  along: ArrayLike<number>;
  reach: number;
  strength: number;
}

const STEP = 1 / 30;
/** Neighbours a bird keeps an eye on. */
const HEED = 7;
/** How long a flinch lasts, and how long before the same bird will flinch again. */
const FLINCH = 0.55;
const CALM = 2.6;
const CELLS = 4096;

/** Own cell first, then the faces, edges and corners round it. */
const AROUND = (() => {
  const all: Array<[number, number, number]> = [];
  for (let x = -1; x <= 1; x += 1)
    for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) all.push([x, y, z]);
  const far = ([x, y, z]: [number, number, number]) => x * x + y * y + z * z;
  return all.sort((a, b) => far(a) - far(b));
})();

const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const cellOf = (x: number, y: number, z: number) =>
  ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) % CELLS;

export class Murmuration {
  /** Seconds this flock has been flying. */
  time = 0;
  readonly count: number;
  readonly at: Float32Array;
  readonly speed: Float32Array;
  /** Which way each bird points, slower to change than where it goes, and its bank. */
  readonly facing: Float32Array;
  readonly bank: Float32Array;
  private readonly was: Float32Array;
  private readonly push: Float32Array;
  /** Seconds until a startled bird notices, and how frightened it is. */
  private readonly alarm: Float32Array;
  private readonly fright: Float32Array;
  /**
   * A flinch goes from bird to neighbour faster than any of them flies: each rolls over
   * for a moment and is level again. When it did, and how hard.
   */
  private readonly flinched: Float32Array;
  private readonly hard: Float32Array;
  private readonly heads = new Int32Array(CELLS + 1);
  private readonly order: Int32Array;
  private readonly cell: Int32Array;
  private readonly goal = new Float32Array(3);
  private readonly hunter = new Float32Array(3);
  private readonly ahead = new Float32Array(3);
  private left = 0;
  private turn = 0;

  constructor(private readonly guide: Guide) {
    const n = guide.birds.length;
    this.count = n;
    this.at = new Float32Array(n * 3);
    this.was = new Float32Array(n * 3);
    this.speed = new Float32Array(n * 3);
    this.facing = new Float32Array(n * 3);
    this.push = new Float32Array(n * 3);
    this.bank = new Float32Array(n);
    this.alarm = new Float32Array(n).fill(-1);
    this.fright = new Float32Array(n);
    this.flinched = new Float32Array(n).fill(-99);
    this.hard = new Float32Array(n);
    this.order = new Int32Array(n);
    this.cell = new Int32Array(n);
    const next = new Float32Array(3);
    for (let k = 0; k < n; k += 1) {
      guide.want(k, 0, this.goal);
      guide.want(k, 0.1, next);
      const d = len(next[0] - this.goal[0], next[1] - this.goal[1], next[2] - this.goal[2]);
      for (let c = 0; c < 3; c += 1) {
        this.at[k * 3 + c] = this.goal[c];
        this.speed[k * 3 + c] = d > 1e-5 ? ((next[c] - this.goal[c]) / d) * guide.speed : 0;
        this.facing[k * 3 + c] = this.speed[k * 3 + c];
      }
    }
    this.was.set(this.at);
  }

  /** Puts up a flock: a clap somebody hears at once and somebody else a moment later. */
  startle(school: number) {
    for (let k = 0; k < this.count; k += 1)
      if (this.guide.school[k] === school) this.alarm[k] = ((k * 0.618) % 1) * 0.55;
  }

  /** Share of a flinch a bird is in the middle of, 0 to 1. */
  rolling(k: number) {
    const age = this.time - this.flinched[k];
    return age < FLINCH ? Math.sin((age / FLINCH) * Math.PI) * this.hard[k] : 0;
  }

  /** Moves everyone on by `delta` seconds, in even steps however uneven the frames are. */
  fly(delta: number, threat: Threat | null) {
    this.left = Math.min(this.left + delta, STEP * 4);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.step(threat);
    }
  }

  /** Places between the last two steps, written over the birds of the whole archive. */
  write(position: Float32Array, going: Float32Array) {
    const { birds } = this.guide;
    const a = this.left / STEP;
    for (let k = 0; k < this.count; k += 1) {
      const i = birds[k];
      for (let c = 0; c < 3; c += 1) {
        const w = this.was[k * 3 + c];
        position[i * 3 + c] = w + (this.at[k * 3 + c] - w) * a;
        going[i * 4 + c] = this.facing[k * 3 + c];
      }
      going[i * 4 + 3] = this.bank[k] + this.rolling(k) * 1.35;
    }
  }

  private sort() {
    const { at, cell, heads, order, count } = this;
    const { sight } = this.guide;
    heads.fill(0);
    for (let k = 0; k < count; k += 1) {
      const c = cellOf(
        Math.floor(at[k * 3] / sight),
        Math.floor(at[k * 3 + 1] / sight),
        Math.floor(at[k * 3 + 2] / sight)
      );
      cell[k] = c;
      heads[c + 1] += 1;
    }
    for (let c = 0; c < CELLS; c += 1) heads[c + 1] += heads[c];
    // Filled from the back, so that `heads` ends up at the start of every cell.
    for (let k = 0; k < count; k += 1) {
      heads[cell[k] + 1] -= 1;
      order[heads[cell[k] + 1]] = k;
    }
    for (let c = 0; c < CELLS; c += 1) heads[c] = heads[c + 1];
    heads[CELLS] = count;
  }

  private step(threat: Threat | null) {
    const { at, was, speed, push, facing, bank, alarm, fright, order, heads, goal, count } = this;
    const { guide, hunter, ahead, flinched, hard } = this;
    const { school, sight, room, speed: cruise } = guide;
    this.time += STEP;
    this.turn ^= 1;
    was.set(at);
    this.sort();
    const hunted = guide.falcon?.(this.time, hunter) ?? false;
    // Every few seconds one of them sees something nobody else does.
    const round = Math.floor(this.time / 3.4);
    if (count && round !== Math.floor((this.time - STEP) / 3.4)) {
      const k = Math.floor(((round * 0.618034) % 1) * count);
      flinched[k] = this.time;
      hard[k] = 1;
    }
    const seen2 = sight * sight;
    for (let k = 0; k < count; k += 1) {
      const o = k * 3;
      // Written out by hand: this runs for every bird, thirty times a second.
      const x = at[o];
      const y = at[o + 1];
      const z = at[o + 2];
      // Half of them look round at a time; the other half fly on as they meant to.
      if ((k & 1) === this.turn) {
        let n = 0;
        let ax = 0;
        let ay = 0;
        let az = 0;
        let cx = 0;
        let cy = 0;
        let cz = 0;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let nudge = 0;
        const gx = Math.floor(x / sight);
        const gy = Math.floor(y / sight);
        const gz = Math.floor(z / sight);
        for (let q = 0; q < 27 && n < HEED; q += 1) {
          const side = AROUND[q];
          const c = cellOf(gx + side[0], gy + side[1], gz + side[2]);
          const many = heads[c + 1] - heads[c];
          for (let j = 0; j < many && n < HEED; j += 1) {
            // Starting anywhere in the cell, or everyone would mind the same few.
            const m = order[heads[c] + ((j + k) % many)];
            if (m === k || school[m] !== school[k]) continue;
            const rx = at[m * 3] - x;
            const ry = at[m * 3 + 1] - y;
            const rz = at[m * 3 + 2] - z;
            const d2 = rx * rx + ry * ry + rz * rz;
            if (d2 > seen2) continue;
            n += 1;
            ax += speed[m * 3];
            ay += speed[m * 3 + 1];
            az += speed[m * 3 + 2];
            cx += rx;
            cy += ry;
            cz += rz;
            const since = this.time - flinched[m];
            if (since > STEP / 2 && since < 0.17 && hard[m] > nudge) nudge = hard[m];
            const near = room * room - d2;
            if (near > 0) {
              const w = near / (room * room * (Math.sqrt(d2) + room * 0.08));
              sx -= rx * w;
              sy -= ry * w;
              sz -= rz * w;
            }
          }
        }
        let px = 0;
        let py = 0;
        let pz = 0;
        if (n) {
          px = (ax / n - speed[o]) * 1.7 + (cx / n) * 0.35 + sx * cruise * 1.15;
          py = (ay / n - speed[o + 1]) * 1.7 + (cy / n) * 0.35 + sy * cruise * 1.15;
          pz = (az / n - speed[o + 2]) * 1.7 + (cz / n) * 0.35 + sz * cruise * 1.15;
        }
        // Passed on a little weaker every time, or it would never die down.
        if (nudge > 0.2 && this.time - flinched[k] > CALM) {
          flinched[k] = this.time;
          hard[k] = nudge * 0.975;
        }
        push[o] = px;
        push[o + 1] = py;
        push[o + 2] = pz;
      }
      let fx = push[o];
      let fy = push[o + 1];
      let fz = push[o + 2];

      guide.want(k, this.time, goal);
      const wx = goal[0] - x;
      const wy = goal[1] - y;
      const wz = goal[2] - z;
      const far = len(wx, wy, wz) + 1e-6;
      if (far > sight * 25) {
        // Its road is over, somewhere out of sight, and starts again somewhere else.
        guide.want(k, this.time + 0.1, ahead);
        const d = len(ahead[0] - goal[0], ahead[1] - goal[1], ahead[2] - goal[2]) + 1e-6;
        for (let c = 0; c < 3; c += 1) {
          at[o + c] = goal[c];
          was[o + c] = goal[c];
          speed[o + c] = ((ahead[c] - goal[c]) / d) * cruise;
          facing[o + c] = speed[o + c];
        }
        bank[k] = 0;
        continue;
      }
      // Far from home it hurries, near it the bird pleases itself.
      const home = (cruise * 1.6 * Math.min(1.7, far / (sight * 2))) / far;
      fx += wx * home;
      fy += wy * home;
      fz += wz * home;

      let fear = 0;
      if (hunted) {
        const rx = x - hunter[0];
        const ry = y - hunter[1];
        const rz = z - hunter[2];
        const d = len(rx, ry, rz) + 1e-6;
        const w = Math.max(0, 1 - d / (sight * 3.4));
        fear = w;
        fx += (rx / d) * w * cruise * 5;
        fy += (ry / d) * w * cruise * 5;
        fz += (rz / d) * w * cruise * 5;
      }
      if (threat) {
        const { from, along, reach, strength } = threat;
        const rx = x - from[0];
        const ry = y - from[1];
        const rz = z - from[2];
        const t = Math.max(0, rx * along[0] + ry * along[1] + rz * along[2]);
        const ex = rx - along[0] * t;
        const ey = ry - along[1] * t;
        const ez = rz - along[2] * t;
        const d = len(ex, ey, ez) + 1e-6;
        const w = Math.max(0, 1 - d / reach) * strength;
        fear = Math.max(fear, w);
        fx += (ex / d) * w * cruise * 7;
        fy += (ey / d) * w * cruise * 7;
        fz += (ez / d) * w * cruise * 7;
      }
      if (alarm[k] >= 0) {
        alarm[k] -= STEP;
        if (alarm[k] < 0) {
          // Straight up and away from where it stood in the flock.
          fright[k] = 1;
          flinched[k] = this.time;
          hard[k] = 1;
          speed[o] -= (wx / far) * cruise * 0.6;
          speed[o + 1] += cruise * 0.9;
          speed[o + 2] -= (wz / far) * cruise * 0.6;
        }
      }
      if (fear > 0.35 && this.time - flinched[k] > CALM) {
        flinched[k] = this.time;
        hard[k] = 1;
      }
      const scared = Math.max(fright[k], Math.min(1, fear));
      fright[k] *= 0.978;
      if (fright[k] > 0.02) {
        fx -= wx * home * fright[k] * 0.9;
        fy += cruise * 1.1 * fright[k] - wy * home * fright[k] * 0.6;
        fz -= wz * home * fright[k] * 0.9;
      }

      // Wings can only do so much, and a bird cannot stop in the air.
      const most = cruise * (3.4 + 5 * scared);
      const f = len(fx, fy, fz);
      if (f > most) {
        fx *= most / f;
        fy *= most / f;
        fz *= most / f;
      }
      let nx = speed[o] + fx * STEP;
      let ny = (speed[o + 1] + fy * STEP) * 0.992;
      let nz = speed[o + 2] + fz * STEP;
      const v = len(nx, ny, nz) + 1e-6;
      const hold =
        v + (Math.min(cruise * (1.5 + 0.9 * scared), Math.max(cruise * 0.62, v)) - v) * 0.6;
      const keep = (hold + (cruise * (1 + 0.5 * scared) - hold) * 0.035) / v;
      nx *= keep;
      ny *= keep;
      nz *= keep;
      speed[o] = nx;
      speed[o + 1] = ny;
      speed[o + 2] = nz;
      at[o] = x + nx * STEP;
      at[o + 1] = y + ny * STEP;
      at[o + 2] = z + nz * STEP;
      const ground = guide.floor(at[o], at[o + 2]);
      if (at[o + 1] < ground) {
        at[o + 1] = ground;
        speed[o + 1] = Math.abs(ny) * 0.5;
      }

      // It leans into a turn as far as the turn is tight.
      const flat = Math.hypot(facing[o], facing[o + 2]) + 1e-6;
      const aside = (fx * -facing[o + 2] + fz * facing[o]) / flat;
      const lean = Math.max(-1.25, Math.min(1.25, (aside / cruise) * 0.62));
      bank[k] += (lean - bank[k]) * 0.14;
      facing[o] += (nx - facing[o]) * 0.3;
      facing[o + 1] += (ny - facing[o + 1]) * 0.3;
      facing[o + 2] += (nz - facing[o + 2]) * 0.3;
    }
  }
}
